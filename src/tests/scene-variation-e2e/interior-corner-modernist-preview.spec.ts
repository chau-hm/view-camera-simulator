import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { expect as playwrightExpect, test, type Locator, type Page, type TestInfo } from "@playwright/test";
import type { SceneCapacitySnapshot } from "../../render/sceneCapacityProfiling";
import { captureContentfulCanvas } from "../helpers/interiorCornerCanvas";
import { setRangeByPointerAndKeys } from "../helpers/interiorCornerRangeInput";

const expect = playwrightExpect.configure({ timeout: 50_000 });

const root = "/simulator/free/interior-corner";
const diagnostics = "sceneCapacityProfiling=1&rttDiagnostics=1";
const pathFor = (seed: number, version = 3) => `${root}?keep=one&${diagnostics}&seed=${seed}&sv=${version}#observer`;
const canonicalPath = `${root}?lesson=1&${diagnostics}`;
const historicalMax = 0xffff_ffff;

async function retainCapture(testInfo: TestInfo, name: string, canvas: Locator) {
  const screenshot = await captureContentfulCanvas(canvas);
  const path = testInfo.outputPath(name);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, screenshot);
  await testInfo.attach(name, { path, contentType: "image/png" });
}

const frameId = (rtt: Locator) => rtt.getAttribute("data-frame-request-id");

async function frame(rtt: Locator, previous?: string | null) {
  await expect(rtt).toHaveAttribute("data-rtt-camera-ok", "true");
  if (test.info().project.name !== "chromium-scene-variation-production") {
    await expect(rtt).toHaveAttribute("data-rtt-final-contentful", "true");
  }
  await expect.poll(async () => {
    const request = await frameId(rtt);
    return Boolean(request && request !== previous &&
      request === await rtt.getAttribute("data-last-completed-request-id"));
  }).toBe(true);
  return frameId(rtt);
}

async function readSnapshot(page: Page): Promise<SceneCapacitySnapshot> {
  return JSON.parse((await page.getByTestId("scene-capacity-snapshot").textContent()) ?? "null");
}

async function mounted(page: Page, seed: number | null, version = 3) {
  const observer = page.getByTestId("scene-canvas");
  const rtt = page.getByTestId("ground-glass-rtt").first();
  const identity = seed === null ? null : { sceneId: "interior-corner", seed, schemaVersion: version };
  const generation = seed === null ? "modernist-canonical" : version === 3 ? "modernist-v3" : "historical";
  const targetAppearance = { identity, generation, lightNames: generation === "historical" ? [] : ["interior-corner-window-daylight"] };
  await expect(observer).toHaveAttribute("data-scene-subject-id", "interior-corner");
  await expect(observer).toHaveAttribute("data-observer-renderer-status", "active");
  await expect(observer).toHaveAttribute("data-observer-execution-backend", "webgl2");
  await expect(rtt).toHaveAttribute("data-rtt-scene-id", "interior-corner");
  await expect(rtt).toHaveAttribute("data-mounted-renderer-family", "webgl-renderer");
  await expect(rtt).toHaveAttribute("data-actual-execution-api", "webgl2");
  await expect.poll(async () => {
    const snapshot = await readSnapshot(page);
    return {
      route: snapshot?.variationRoute,
      observer: snapshot?.viewportSubject?.mountedAppearance,
      rtt: snapshot?.rttSubject?.mountedAppearance,
    };
  }).toMatchObject({
    route: { identity, status: seed === null ? "disabled" : "resolved", previewEnabled: true },
    observer: targetAppearance,
    rtt: targetAppearance,
  });
  if (identity) {
    const controls = page.getByTestId("scene-variation-controls");
    await expect(controls).toContainText(`Seed ${seed} · schema v${version}`);
    await expect(controls.getByRole("button", { name: "Regenerate scene" })).toBeEnabled();
  }
  const request = await frame(rtt);
  const capacity = await readSnapshot(page);
  expect(capacity.viewportSubject?.mountedAppearance?.renderableMeshCount).toBeGreaterThan(0);
  expect(capacity.rttSubject?.mountedAppearance).toEqual(capacity.viewportSubject?.mountedAppearance);
  return { observer, rtt, capacity, request };
}

async function sameDocument(page: Page, route: string) {
  await page.evaluate((url) => {
    history.pushState(null, "", url);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, route);
}

test.use({
  viewport: { width: 1440, height: 1000 },
  deviceScaleFactor: 1,
  launchOptions: { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] },
});

test.describe("Modernist Interior Corner schema V3", () => {
  test.beforeEach(async ({ page }) => {
    page.setDefaultTimeout(50_000);
    page.setDefaultNavigationTimeout(80_000);
  });

  test("mounts both consumers, shares its exact identity, and restores schema history", async ({ page }, testInfo) => {
    test.setTimeout(420_000);
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto(`${root}?${diagnostics}`);
    const controls = page.getByTestId("scene-variation-controls");
    await expect(controls).toHaveAttribute("data-active-schema", "3");
    const defaultSeed = Number(await controls.getAttribute("data-active-seed"));
    expect(Number.isInteger(defaultSeed) && defaultSeed >= 0 && defaultSeed <= historicalMax).toBe(true);
    await mounted(page, defaultSeed, 3);

    await page.goto(`${root}?${diagnostics}&seed=284719`);
    await mounted(page, 284719, 1);
    expect(new URL(page.url()).searchParams.get("sv")).toBe("1");

    await page.goto(pathFor(0));
    const v3 = await mounted(page, 0);
    await retainCapture(testInfo, "modernist-v3-observer.png", v3.observer.locator("canvas").first());
    await retainCapture(testInfo, "modernist-v3-ground-glass.png", v3.rtt.locator("canvas").first());
    await page.getByRole("button", { name: "Copy share URL" }).click();
    await expect(page.getByTestId("scene-variation-controls").getByRole("status")).toHaveText("Share URL copied");
    const sharedUrl = await page.evaluate(() => navigator.clipboard.readText());
    expect(sharedUrl).toBe(page.url());
    expect(new URL(sharedUrl).hash).toBe("#observer");
    expect(new URL(sharedUrl).searchParams.get("keep")).toBe("one");

    await page.goto(sharedUrl);
    const replay = await mounted(page, 0);
    await page.reload();
    expect((await mounted(page, 0)).capacity.viewportSubject).toEqual(replay.capacity.viewportSubject);

    const documentStart = await page.evaluate(() => performance.timeOrigin);
    await sameDocument(page, pathFor(historicalMax, 1));
    await mounted(page, historicalMax, 1);
    await sameDocument(page, pathFor(historicalMax));
    await mounted(page, historicalMax, 3);
    await sameDocument(page, pathFor(historicalMax, 2));
    await mounted(page, historicalMax, 2);
    await page.goBack();
    await mounted(page, historicalMax, 3);
    await page.goBack();
    await mounted(page, historicalMax, 1);
    await page.goForward();
    const restored = await mounted(page, historicalMax, 3);
    await sameDocument(page, pathFor(0));
    const ceramic = await mounted(page, 0);
    await setRangeByPointerAndKeys(page, "Rise", 33);
    await setRangeByPointerAndKeys(page, "Swing", -3.6);
    await frame(ceramic.rtt, ceramic.request);
    expect(await page.evaluate(() => performance.timeOrigin)).toBe(documentStart);
    await testInfo.attach("mounted-v3-replay", {
      body: JSON.stringify({ sharedUrl, restored: restored.capacity, highestSeed: historicalMax }),
      contentType: "application/json",
    });
  });

  test("keeps camera, orbit, renderer and one owned daylight across active regeneration", async ({ page }, testInfo) => {
    test.setTimeout(600_000);
    await page.goto(canonicalPath);
    const canonical = await mounted(page, null);
    await retainCapture(testInfo, "modernist-canonical-observer.png", canonical.observer.locator("canvas").first());
    await retainCapture(testInfo, "modernist-canonical-ground-glass.png", canonical.rtt.locator("canvas").first());
    await sameDocument(page, pathFor(38));
    const sparse = await mounted(page, 38);
    await sameDocument(page, pathFor(4));
    const dense = await mounted(page, 4);
    expect(dense.capacity.viewportSubject?.meshCount).toBeGreaterThan(sparse.capacity.viewportSubject?.meshCount ?? 0);
    await page.goBack();
    const restoredSparse = await mounted(page, 38);
    expect(restoredSparse.capacity.viewportSubject).toEqual(sparse.capacity.viewportSubject);
    expect(restoredSparse.capacity.rttSubject).toEqual(sparse.capacity.rttSubject);

    const { observer, rtt } = restoredSparse;
    const documentStart = await page.evaluate(() => performance.timeOrigin);
    const renderer = await rtt.getAttribute("data-renderer-generation");
    const resources = await rtt.getAttribute("data-rtt-resource-generation");
    const owner = await rtt.getAttribute("data-rtt-owner-id");
    const initialFrame = await frameId(rtt);
    await sameDocument(page, pathFor(0));
    const cluster = await mounted(page, 0);
    const clusterFrame = await frame(cluster.rtt, initialFrame);
    await sameDocument(page, pathFor(2));
    const gallery = await mounted(page, 2);
    const galleryFrame = await frame(gallery.rtt, clusterFrame);
    expect(cluster.capacity.viewportSubject?.mountedAppearance?.profileId).toBe("ceramic");
    expect(gallery.capacity.viewportSubject?.mountedAppearance?.profileId).toBe("ceramic");
    expect(cluster.capacity.viewportSubject?.renderableEffectiveTriangleCount)
      .not.toBe(gallery.capacity.viewportSubject?.renderableEffectiveTriangleCount);
    expect(cluster.capacity.rttSubject?.renderableEffectiveTriangleCount)
      .not.toBe(gallery.capacity.rttSubject?.renderableEffectiveTriangleCount);
    await sameDocument(page, pathFor(0));
    const restoredCluster = await mounted(page, 0);
    const restoredClusterFrame = await frame(restoredCluster.rtt, galleryFrame);
    expect(restoredCluster.capacity.viewportSubject).toEqual(cluster.capacity.viewportSubject);
    expect(restoredCluster.capacity.rttSubject).toEqual(cluster.capacity.rttSubject);
    expect(await rtt.getAttribute("data-renderer-generation")).toBe(renderer);
    expect(await rtt.getAttribute("data-rtt-resource-generation")).toBe(resources);
    expect(await rtt.getAttribute("data-rtt-owner-id")).toBe(owner);
    expect(await page.evaluate(() => performance.timeOrigin)).toBe(documentStart);
    await sameDocument(page, pathFor(38));
    const activeSparse = await mounted(page, 38);
    const activeSparseFrame = await frame(activeSparse.rtt, restoredClusterFrame);

    const matrix = [];
    let request = activeSparseFrame;
    for (const focus of [5800, 8000, 10400]) {
      await setRangeByPointerAndKeys(page, "Focus distance", focus);
      for (const aperture of [5.6, 11, 22]) {
        await page.getByRole("radio", { name: `f/${aperture}`, exact: true }).check();
        request = await frame(rtt, request);
        matrix.push({ focus, aperture, request });
      }
    }
    expect(new Set(matrix.map((row) => row.request)).size).toBe(9);

    await setRangeByPointerAndKeys(page, "Rise", 33);
    await setRangeByPointerAndKeys(page, "Swing", 3.6);
    await page.getByRole("radio", { name: "Upright Assist" }).check();
    await frame(rtt, request);
    const canvas = observer.locator("canvas").first();
    const box = await canvas.boundingBox();
    if (!box) throw new Error("The Observer canvas is unavailable");
    await page.mouse.move(box.x + box.width * 0.55, box.y + box.height * 0.55);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.61, box.y + box.height * 0.59, { steps: 4 });
    await page.mouse.up();
    const orbit = await observer.getAttribute("data-observer-camera-position");
    const overlays = await Promise.all(["optical-geometry", "focus-overlay", "dof-overlay"].map(
      (key) => observer.getAttribute(`data-${key}-visible`)));
    const replace = page.getByRole("button", { name: "Regenerate scene" });
    const replacements = [];
    let currentSeed = 38;
    for (let i = 0; i < 10; i++) {
      const previousRequest = await frameId(rtt);
      const control = page.getByTestId("scene-variation-controls");
      await replace.click();
      await expect(control).not.toHaveAttribute("data-active-seed", String(currentSeed));
      currentSeed = Number(new URL(page.url()).searchParams.get("seed"));
      const next = await mounted(page, currentSeed);
      const accepted = await frame(rtt, previousRequest);
      expect(await rtt.getAttribute("data-renderer-generation")).toBe(renderer);
      expect(await rtt.getAttribute("data-rtt-resource-generation")).toBe(resources);
      expect(await rtt.getAttribute("data-rtt-owner-id")).toBe(owner);
      expect(await observer.getAttribute("data-observer-camera-position")).toBe(orbit);
      await expect(page.getByRole("slider", { name: "Rise" })).toHaveValue("33");
      await expect(page.getByRole("slider", { name: "Swing" })).toHaveValue("3.6");
      await expect(page.getByRole("slider", { name: "Focus distance" })).toHaveValue("10400");
      await expect(page.getByRole("radio", { name: "f/22", exact: true })).toBeChecked();
      await expect(page.getByRole("radio", { name: "Upright Assist" })).toBeChecked();
      expect(await Promise.all(["optical-geometry", "focus-overlay", "dof-overlay"].map(
        (key) => observer.getAttribute(`data-${key}-visible`)))).toEqual(overlays);
      replacements.push({ seed: currentSeed, accepted, capacity: next.capacity });
    }
    await sameDocument(page, pathFor(38));
    const afterRegeneration = await mounted(page, 38);
    expect(afterRegeneration.capacity.viewportSubject).toEqual(sparse.capacity.viewportSubject);
    const heldObserver = await canvas.elementHandle();
    const heldGroundGlass = await rtt.locator("canvas").first().elementHandle();

    await page.getByRole("link", { name: "All Scenes" }).click();
    await page.locator('a[href$="/simulator/free/architecture-rise"]').first().click();
    await expect(observer).toHaveAttribute("data-scene-subject-id", "architecture-rise");
    await expect(observer).toHaveAttribute("data-observer-renderer-status", "active");
    expect(await heldObserver?.evaluate((node) => node.isConnected)).toBe(false);
    expect(await heldGroundGlass?.evaluate((node) => node.isConnected)).toBe(false);
    await page.getByRole("link", { name: "All Scenes" }).click();
    await page.locator('a[href$="/simulator/free/interior-corner?lesson=1"]').first().click();
    await expect(page).toHaveURL(/\/simulator\/free\/interior-corner\?lesson=1$/);
    // The catalog link intentionally has no diagnostic query.
    await sameDocument(page, canonicalPath);
    await mounted(page, null);
    await sameDocument(page, pathFor(38));
    const remount = await mounted(page, 38);
    expect(await remount.rtt.getAttribute("data-rtt-owner-id")).not.toBe(owner);
    expect(await page.evaluate(() => performance.timeOrigin)).toBe(documentStart);
    const lifecycle = testInfo.outputPath("mounted-v3-lifecycle.json");
    await mkdir(dirname(lifecycle), { recursive: true });
    await writeFile(lifecycle, JSON.stringify({
      canonical: canonical.capacity, sparse: sparse.capacity, dense: dense.capacity,
      afterRegeneration: afterRegeneration.capacity, remount: remount.capacity, renderer, owner, matrix, replacements,
      sameProfile: [
        { seed: 0, accepted: clusterFrame, capacity: cluster.capacity },
        { seed: 2, accepted: galleryFrame, capacity: gallery.capacity },
        { seed: 0, accepted: restoredClusterFrame, capacity: restoredCluster.capacity },
      ],
    }, null, 2));
    await testInfo.attach("mounted-v3-lifecycle", { path: lifecycle, contentType: "application/json" });
  });
});
