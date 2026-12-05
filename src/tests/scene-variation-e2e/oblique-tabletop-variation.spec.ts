import { createHash } from "node:crypto";
import { expect, test, type Locator, type Page } from "@playwright/test";

const path = "/simulator/free/oblique-tabletop";
const diagnostics = "rttDiagnostics=1&sceneCapacityProfiling=1&dofProfiling=1";

async function waitForFrame(rtt: Locator, previous?: string | null): Promise<string> {
  if (previous !== undefined) {
    await expect.poll(() => rtt.getAttribute("data-frame-request-id"), { timeout: 120_000 }).not.toBe(previous);
  }
  await expect.poll(async () => {
    const requested = await rtt.getAttribute("data-frame-request-id");
    const completed = await rtt.getAttribute("data-last-completed-request-id");
    return Boolean(requested && requested === completed);
  }, { timeout: 120_000 }).toBe(true);
  await expect(rtt).toHaveAttribute("data-frame-result-status", "completed");
  return (await rtt.getAttribute("data-frame-request-id"))!;
}

async function ready(page: Page, seed?: number) {
  const scene = page.getByTestId("scene-canvas");
  const rtt = page.getByTestId("ground-glass-rtt");
  await expect(scene).toHaveAttribute("data-scene-subject-id", "oblique-tabletop");
  await expect(scene).toHaveAttribute("data-observer-renderer-status", "active", { timeout: 120_000 });
  await expect(rtt).toHaveAttribute("data-rtt-scene-id", "oblique-tabletop");
  await expect(rtt.locator("canvas")).toBeVisible();
  await waitForFrame(rtt);
  if (seed !== undefined) {
    await expect(page.getByTestId("scene-variation-controls")).toHaveAttribute("data-active-seed", String(seed));
    await expect(page.getByTestId("scene-variation-controls")).toHaveAttribute("data-active-schema", "1");
  }
  return { scene, rtt };
}

async function subjectGeneration(rtt: Locator): Promise<number> {
  const value = (await rtt.getAttribute("data-rtt-sanity-state"))?.match(/subject-generation:(\d+)/)?.[1];
  if (!value) throw new Error("Missing actual mounted RTT subject generation");
  return Number(value);
}

async function capacity(page: Page) {
  const element = page.getByTestId("scene-capacity-snapshot").first();
  let previous = "";
  let consecutive = 0;
  await expect.poll(async () => {
    const value = await element.textContent();
    if (!value) return false;
    const result = JSON.parse(value);
    const viewport = result.viewportSubject;
    const subject = result.rttSubject;
    const renderer = result.rendererResources;
    if (!viewport?.renderableMeshCount || !subject?.renderableMeshCount ||
        !renderer?.geometries || !(renderer?.textures > 1)) {
      previous = ""; consecutive = 0; return false;
    }
    const current = JSON.stringify({ viewportSubject: viewport, rttSubject: subject, rendererResources: renderer });
    consecutive = current === previous ? consecutive + 1 : 0;
    previous = current;
    return consecutive >= 2;
  }, { timeout: 90_000, intervals: [250, 500, 1000] }).toBe(true);
  return JSON.parse(previous);
}

const hashCanvas = async (canvas: Locator) => createHash("sha256").update(await canvas.screenshot()).digest("hex");

test("Oblique Tabletop regeneration and history preserve controls, renderer and independently replaced subjects", async ({ page }) => {
  test.setTimeout(600_000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${path}?seed=284719&sv=1&keep=yes&${diagnostics}#observer`);
  const { scene, rtt } = await ready(page, 284719);
  const controls = page.getByTestId("scene-variation-controls");
  const initialTimeOrigin = await page.evaluate(() => performance.timeOrigin);
  const observerCanvas = await scene.locator("canvas").elementHandle();
  const glassCanvas = await rtt.locator("canvas").elementHandle();
  const rendererGeneration = await rtt.getAttribute("data-renderer-generation");
  const targetGeneration = await rtt.getAttribute("data-rtt-resource-generation");
  const rttOwner = await rtt.getAttribute("data-rtt-owner-id");
  let previousFrame = await rtt.getAttribute("data-frame-request-id");
  const initialSubject = await subjectGeneration(rtt);

  // Exercise publicly reachable steps rather than injecting values.
  const tilt = page.getByRole("slider", { name: "Tilt", exact: true });
  const focus = page.getByRole("slider", { name: "Focus distance" });
  await tilt.focus(); await tilt.press("ArrowRight");
  await focus.focus(); await focus.press("ArrowRight");
  previousFrame = await waitForFrame(rtt, previousFrame);
  const tiltValue = await tilt.inputValue();
  const focusValue = await focus.inputValue();
  expect(Number(tiltValue)).not.toBe(0);
  expect(Number(focusValue)).not.toBe(4540);
  expect(await subjectGeneration(rtt)).toBe(initialSubject);
  const cameraPosition = await scene.getAttribute("data-observer-camera-position");
  const aperture = await page.getByRole("radiogroup", { name: "Aperture" }).getAttribute("data-selected-aperture");
  const initialImage = await hashCanvas(scene.locator("canvas"));
  const initialGlass = await hashCanvas(rtt.locator("canvas"));
  const initialCapacity = await capacity(page);

  const regenerate = page.getByRole("button", { name: "Regenerate scene" });
  let previousSeed = 284719;
  let previousSubject = initialSubject;
  const seeds = [previousSeed];
  for (let index = 0; index < 3; index++) {
    await regenerate.click();
    await expect(controls).not.toHaveAttribute("data-active-seed", String(previousSeed), { timeout: 90_000 });
    const nextSeed = Number(await controls.getAttribute("data-active-seed"));
    expect(Number.isInteger(nextSeed) && nextSeed >= 0 && nextSeed <= 0xffff_ffff).toBe(true);
    expect(nextSeed).not.toBe(previousSeed);
    await expect(controls).toHaveAttribute("data-active-schema", "1");
    const url = new URL(page.url());
    expect(url.searchParams.get("seed")).toBe(String(nextSeed));
    expect(url.searchParams.get("sv")).toBe("1");
    expect(url.searchParams.get("keep")).toBe("yes");
    expect(url.hash).toBe("#observer");
    previousFrame = await waitForFrame(rtt, previousFrame);
    await expect.poll(() => subjectGeneration(rtt), { timeout: 90_000 }).toBeGreaterThan(previousSubject);
    previousSubject = await subjectGeneration(rtt);
    expect(await rtt.getAttribute("data-renderer-generation")).toBe(rendererGeneration);
    expect(await rtt.getAttribute("data-rtt-resource-generation")).toBe(targetGeneration);
    expect(await rtt.getAttribute("data-rtt-owner-id")).toBe(rttOwner);
    expect(await scene.getAttribute("data-observer-camera-position")).toBe(cameraPosition);
    await expect(tilt).toHaveValue(tiltValue);
    await expect(focus).toHaveValue(focusValue);
    await expect(page.getByRole("radiogroup", { name: "Aperture" })).toHaveAttribute("data-selected-aperture", aperture!);
    expect(await page.evaluate(() => performance.timeOrigin)).toBe(initialTimeOrigin);
    expect(await scene.locator("canvas").evaluate((node, original) => node === original, observerCanvas)).toBe(true);
    expect(await rtt.locator("canvas").evaluate((node, original) => node === original, glassCanvas)).toBe(true);
    await capacity(page);
    previousSeed = nextSeed;
    seeds.push(nextSeed);
  }

  // History changes the subject in the same document; restored identity must
  // reconstruct the same mounted-resource footprint and Observer pixels.
  for (let index = seeds.length - 2; index >= 0; index--) {
    await page.goBack();
    await expect(controls).toHaveAttribute("data-active-seed", String(seeds[index]), { timeout: 90_000 });
    previousFrame = await waitForFrame(rtt, previousFrame);
  }
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(initialTimeOrigin);
  await expect.poll(() => capacity(page), { timeout: 90_000 }).toEqual(initialCapacity);
  expect(await hashCanvas(scene.locator("canvas"))).toBe(initialImage);
  expect(await hashCanvas(rtt.locator("canvas"))).toBe(initialGlass);
  await page.goForward();
  await expect(controls).toHaveAttribute("data-active-seed", String(seeds[1]), { timeout: 90_000 });
  previousFrame = await waitForFrame(rtt, previousFrame);
  const beforeResetSubject = await subjectGeneration(rtt);
  await page.getByRole("button", { name: "Reset movements", exact: true }).click();
  await expect(tilt).toHaveValue("0");
  await expect(controls).toHaveAttribute("data-active-seed", String(seeds[1]));
  await waitForFrame(rtt, previousFrame);
  expect(await subjectGeneration(rtt)).toBe(beforeResetSubject);

  // A client-side departure actually detaches the old canvases; no reload is
  // used to establish lifecycle or renderer recovery.
  await page.getByRole("link", { name: "All Scenes", exact: true }).click();
  await expect(page).toHaveURL(/\/scenes$/);
  await expect.poll(() => page.evaluate((node) => !node?.isConnected, observerCanvas)).toBe(true);
  await expect.poll(() => page.evaluate((node) => !node?.isConnected, glassCanvas)).toBe(true);
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(initialTimeOrigin);
  await page.goBack();
  const reentered = await ready(page, seeds[1]);
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(initialTimeOrigin);
  expect(await reentered.rtt.getAttribute("data-rtt-owner-id")).not.toBe(rttOwner);
  expect(errors).toEqual([]);
});

// A reload is used only for explicit seed replay, not for the SPA cleanup proof above.
test("Oblique Tabletop replays the same explicit seed after reload", async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`${path}?seed=284719&sv=1&${diagnostics}`);
  const first = await ready(page, 284719);
  const firstObserver = await hashCanvas(first.scene.locator("canvas"));
  const firstGlass = await hashCanvas(first.rtt.locator("canvas"));
  const firstCounts = await capacity(page);
  await page.reload();
  const replay = await ready(page, 284719);
  expect(await hashCanvas(replay.scene.locator("canvas"))).toBe(firstObserver);
  expect(await hashCanvas(replay.rtt.locator("canvas"))).toBe(firstGlass);
  expect(await capacity(page)).toEqual(firstCounts);
});

test("Oblique Tabletop seed URLs normalize and unsupported or Guided routes remain canonical", async ({ page }) => {
  test.setTimeout(600_000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  for (const query of ["", "?seed=bad", "?seed=1&seed=2"]) {
    await page.goto(`${path}${query}`);
    const controls = page.getByTestId("scene-variation-controls");
    await expect(controls).toHaveAttribute("data-active-schema", "1", { timeout: 90_000 });
    const seed = Number(await controls.getAttribute("data-active-seed"));
    expect(Number.isInteger(seed) && seed >= 0 && seed <= 0xffff_ffff).toBe(true);
    expect(new URL(page.url()).searchParams.get("seed")).toBe(String(seed));
    expect(new URL(page.url()).searchParams.get("sv")).toBe("1");
  }
  await page.goto(`${path}?seed=284719&keep=yes#observer`);
  await expect(page.getByTestId("scene-variation-controls")).toHaveAttribute("data-active-seed", "284719");
  expect(new URL(page.url()).searchParams.get("sv")).toBe("1");
  expect(new URL(page.url()).searchParams.get("keep")).toBe("yes");
  expect(new URL(page.url()).hash).toBe("#observer");

  await page.goto(`${path}?seed=1&sv=2`);
  const controls = page.getByTestId("scene-variation-controls");
  await expect(controls.getByRole("status")).toContainText("unsupported");
  await expect(controls).not.toHaveAttribute("data-active-seed", /.+/);
  await expect(page.getByRole("button", { name: "Regenerate scene" })).toHaveCount(0);
  await page.goto(`${path}?seed=1&sv=1&sv=1`);
  await expect(page.getByTestId("scene-variation-controls").getByRole("status")).toContainText("invalid");

  await page.goto("/simulator/guided/oblique-tabletop/oblique-tabletop-focus-01?seed=284719&sv=1");
  await ready(page);
  expect(new URL(page.url()).searchParams.has("seed")).toBe(false);
  expect(new URL(page.url()).searchParams.has("sv")).toBe(false);
  await expect(page.getByTestId("scene-variation-controls")).toHaveCount(0);
  await page.goto(`${path}?lesson=1&seed=284719&sv=1`);
  await expect(page.getByTestId("scene-variation-controls")).toHaveCount(0);
  expect(new URL(page.url()).searchParams.has("seed")).toBe(false);
  expect(new URL(page.url()).searchParams.has("sv")).toBe(false);
});
