import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { expect as playwrightExpect, test, type Locator, type Page } from "@playwright/test";
import type { SceneCapacitySnapshot } from "../../render/sceneCapacityProfiling";

const expect = playwrightExpect.configure({ timeout: 50_000 });

const root = "/simulator/free/interior-corner";
const diagnostics = "sceneCapacityProfiling=1&rttDiagnostics=1";
const pathFor = (seed: number, version = 3) => `${root}?keep=one&${diagnostics}&seed=${seed}&sv=${version}#observer`;
const canonicalPath = `${root}?lesson=1&${diagnostics}`;
const historicalMax = 0xffff_ffff;

const frameId = (rtt: Locator) => rtt.getAttribute("data-frame-request-id");

async function frame(rtt: Locator, previous?: string | null) {
  await expect(rtt).toHaveAttribute("data-rtt-camera-ok", "true");
  await expect(rtt).toHaveAttribute("data-rtt-final-contentful", "true");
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
  await expect(rtt).toHaveAttribute("data-rtt-scene-id", "interior-corner");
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

/** Use the reachable public control grid and the browser's range keyboard behavior. */
async function changeSlider(page: Page, label: string, next: number) {
  const slider = page.getByRole("slider", { name: label, exact: true });
  const { min, max, step } = await slider.evaluate((input: HTMLInputElement) =>
    ({ min: Number(input.min), max: Number(input.max), step: Number(input.step) }));
  expect(next >= min && next <= max).toBe(true);
  expect(Math.abs((next - min) / step - Math.round((next - min) / step))).toBeLessThan(0.0001);
  if (Math.abs(Number(await slider.inputValue()) - next) > 20 * step) {
    await slider.scrollIntoViewIfNeeded();
    const box = await slider.boundingBox();
    if (!box) throw new Error("The public slider was not displayed");
    await page.mouse.click(box.x + 9 + (box.width - 18) * (next - min) / (max - min), box.y + box.height / 2);
  }
  const count = Math.round((next - Number(await slider.inputValue())) / step);
  const key = count < 0 ? "ArrowLeft" : "ArrowRight";
  for (let i = 0; i < Math.floor(Math.abs(count) / 10); i++) await slider.press("Shift+" + key);
  for (let i = 0; i < Math.abs(count) % 10; i++) await slider.press(key);
  await expect(slider).toHaveValue(String(next));
}

test.use({
  viewport: { width: 1440, height: 1000 },
  deviceScaleFactor: 1,
  launchOptions: { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] },
});

test.describe("Modernist preview schema V3", () => {
  test.skip(process.env.VITE_INTERIOR_CORNER_BLOCKOUT !== "true", "Requires the development review flag");
  test.beforeEach(async ({ page }) => {
    page.setDefaultTimeout(50_000);
    page.setDefaultNavigationTimeout(80_000);
  });

  test("mounts both consumers, shares its exact identity, and restores schema history", async ({ page }, testInfo) => {
    test.setTimeout(420_000);
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto(pathFor(0));
    await mounted(page, 0);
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
    await changeSlider(page, "Rise", 33);
    await changeSlider(page, "Swing", -3.6);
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
      await changeSlider(page, "Focus distance", focus);
      for (const aperture of [5.6, 11, 22]) {
        await page.getByRole("radio", { name: `f/${aperture}`, exact: true }).check();
        request = await frame(rtt, request);
        matrix.push({ focus, aperture, request });
      }
    }
    expect(new Set(matrix.map((row) => row.request)).size).toBe(9);

    await changeSlider(page, "Rise", 33);
    await changeSlider(page, "Swing", 3.6);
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
