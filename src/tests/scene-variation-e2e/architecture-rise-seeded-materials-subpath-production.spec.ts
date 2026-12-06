import { expect, test, type Locator, type Page } from "@playwright/test";

const DEPLOYMENT_BASE = "/view-camera-simulator/";
const SCENE_PATH = `${DEPLOYMENT_BASE}simulator/free/architecture-rise`;
const GUIDED_PATH = `${DEPLOYMENT_BASE}simulator/guided/architecture-rise/rise-01`;
const INITIAL_SEED = 284719;
const SEEDED_ROUTE = `${SCENE_PATH}?seed=${INITIAL_SEED}&sv=1&keep=one#pilot`;

test.use({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });

const waitForCurrentFrame = async (rtt: Locator) => {
  await expect.poll(async () => {
    const requestId = await rtt.getAttribute("data-frame-request-id");
    const completedRequestId = await rtt.getAttribute("data-last-completed-request-id");
    return Boolean(requestId && requestId === completedRequestId);
  }, { timeout: 90_000 }).toBe(true);
};

const waitForSeededScene = async (page: Page, seed: number) => {
  expect(new URL(page.url()).pathname).toBe(SCENE_PATH);
  const observer = page.getByTestId("scene-canvas");
  const rtt = page.getByTestId("ground-glass-rtt");
  const controls = page.getByTestId("scene-variation-controls");
  const quality = page.getByRole("combobox", { name: "Render quality", exact: true });
  await expect(controls).toHaveAttribute("data-active-seed", String(seed));
  await expect(controls).toHaveAttribute("data-active-schema", "1");
  await expect(observer).toHaveAttribute("data-observer-renderer-status", "active", { timeout: 90_000 });
  await expect(observer).toHaveAttribute("data-observer-renderer-family", "webgl-renderer");
  await expect(observer).toHaveAttribute("data-observer-execution-backend", "webgl2");
  await expect(rtt).toHaveAttribute("data-mounted-renderer-family", "webgl-renderer", { timeout: 90_000 });
  await expect(rtt).toHaveAttribute("data-actual-execution-api", "webgl2");
  await quality.selectOption("standard");
  await expect(quality).toHaveValue("standard");
  await waitForCurrentFrame(rtt);
  return controls;
};

test("production subpath preserves the Architecture Rise share URL and reopens the seed", async ({ page }) => {
  test.setTimeout(300_000);
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await test.step("Open original seed and verify rendering", async () => {
    await page.goto(SEEDED_ROUTE);
    await waitForSeededScene(page, INITIAL_SEED);
  });

  const copiedUrl = await test.step("Copy and verify actual clipboard URL", async () => {
    await page.getByRole("button", { name: "Copy share URL", exact: true }).click();
    const url = await page.evaluate(() => navigator.clipboard.readText());
    const copied = new URL(url);
    expect(copied.pathname).toBe(SCENE_PATH);
    expect(copied.searchParams.getAll("seed")).toEqual([String(INITIAL_SEED)]);
    expect(copied.searchParams.getAll("sv")).toEqual(["1"]);
    expect(copied.searchParams.getAll("keep")).toEqual(["one"]);
    expect(copied.hash).toBe("#pilot");
    return url;
  });

  await test.step("Reopen copied URL and verify rendering", async () => {
    await page.goto(copiedUrl);
    await waitForSeededScene(page, INITIAL_SEED);
    expect(page.url()).toBe(copiedUrl);
  });
});

test("production subpath restores Architecture Rise rendering across regeneration, Back and Forward", async ({ page }) => {
  // Hosted prebuilt timing reached Forward after 245 s on this four-stage
  // journey. Reserve time for Forward without changing individual assertions.
  test.setTimeout(420_000);
  const controls = await test.step("Open original seed and verify rendering", async () => {
    await page.goto(SEEDED_ROUTE);
    return waitForSeededScene(page, INITIAL_SEED);
  });
  const initialUrl = page.url();
  const documentStart = await page.evaluate(() => performance.timeOrigin);
  const regeneratedSeed = await test.step("Regenerate the seed and verify rendering", async () => {
    await controls.getByRole("button", { name: "Regenerate scene", exact: true }).click();
    await expect(controls).not.toHaveAttribute("data-active-seed", String(INITIAL_SEED), { timeout: 90_000 });
    const seed = Number(await controls.getAttribute("data-active-seed"));
    expect(Number.isInteger(seed)).toBe(true);
    expect(seed).not.toBe(INITIAL_SEED);
    await waitForSeededScene(page, seed);
    expect(new URL(page.url()).searchParams.getAll("seed")).toEqual([String(seed)]);
    return seed;
  });
  const regeneratedUrl = page.url();

  await test.step("Browser Back restores original seed and renders a current frame", async () => {
    await page.goBack();
    expect(page.url()).toBe(initialUrl);
    await waitForSeededScene(page, INITIAL_SEED);
    expect(await page.evaluate(() => performance.timeOrigin)).toBe(documentStart);
  });
  await test.step("Browser Forward restores regenerated seed and renders a current frame", async () => {
    await page.goForward();
    expect(page.url()).toBe(regeneratedUrl);
    await waitForSeededScene(page, regeneratedSeed);
    expect(await page.evaluate(() => performance.timeOrigin)).toBe(documentStart);
  });
});

test("production guided subpath removes free-mode seed parameters and controls", async ({ page }) => {
  await page.goto(`${GUIDED_PATH}?seed=${INITIAL_SEED}&sv=1`);
  await expect(page.getByTestId("scene-variation-controls")).toHaveCount(0);
  await expect(page).toHaveURL((url) =>
    url.pathname === GUIDED_PATH && !url.searchParams.has("seed") && !url.searchParams.has("sv"));
});
