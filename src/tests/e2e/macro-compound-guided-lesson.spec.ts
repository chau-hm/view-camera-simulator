import { expect, test } from "@playwright/test";
import { getLearningDrawer, openLearningFeedback } from "./helpers/learningOverlay";
import { setStepRangeInput } from "./helpers/stepRangeInput";

const scene = "macro-compound-movements";
const observe = `/simulator/free/${scene}?lesson=1`;
const names = ["Rear Tilt", "Rear Swing", "Front Tilt", "Front Swing", "Focus distance"];

test("Compound Macro learns shape, orientation, placement and aperture with public steps", async ({
  page,
}, info) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 1440, height: 960 });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  const drawer = getLearningDrawer(page);
  const slider = (index: number) => page.getByRole("slider", { name: names[index], exact: true });
  const aperture = page.getByRole("radiogroup", { name: "Aperture" });
  const language = page.getByRole("combobox", { name: /^(Language|語言)$/ });
  const stage = async (n: number, enabled: number[]) => {
    await expect(drawer).toContainText(`Step ${n} of 7`);
    for (const i of names.keys())
      await expect(slider(i)).toBeEnabled({ enabled: enabled.includes(i) });
    await expect(aperture).toBeEnabled({ enabled: n === 7 });
    await expect(page.getByRole("checkbox", { name: "Grid" })).toBeEnabled();
  };
  const next = () => drawer.getByRole("link", { name: "Continue" }).click();
  const back = () => drawer.getByRole("link", { name: "Previous" }).click();
  const blocked = () => expect(drawer.getByRole("button", { name: "Continue" })).toBeDisabled();
  const set = (i: number, v: number) => setStepRangeInput(page, names[i], v);
  const glass = page.getByTestId("ground-glass-rtt").first();
  const shot = async (name: string) => {
    await expect
      .poll(
        () =>
          glass.evaluate((el) => {
            const d = (el as HTMLElement).dataset;
            return Boolean(
              d.frameRequestId &&
              d.frameRequestId === d.lastCompletedRequestId &&
              d.frameResultStatus === "completed",
            );
          }),
        { timeout: 45000 },
      )
      .toBe(true);
    await page.mouse.move(4, 4);
    await page.screenshot({ path: info.outputPath(name + ".png"), animations: "disabled" });
  };
  // Leave a different live scene using client-side navigation.
  await page.goto("/simulator/free/interior-corner");
  await expect(page.getByTestId("scene-canvas")).toHaveAttribute(
    "data-scene-subject-id",
    "interior-corner",
  );
  const documentHandle = await page.evaluateHandle(() => document);
  await page.getByRole("link", { name: "All Scenes" }).click();
  const card = page
    .getByRole("article")
    .filter({ has: page.getByRole("heading", { name: "Compound Macro Still Life" }) });
  await expect(card.getByRole("link", { name: "Open Scene" })).toHaveAttribute(
    "href",
    observe.split("?")[0],
  );
  const lesson = card.getByRole("link", { name: "Guided Lesson" });
  await expect(lesson).toHaveAttribute("href", observe);
  await lesson.click();
  await stage(1, []);
  expect(await documentHandle.evaluate((node) => node === document)).toBe(true);
  await expect(drawer).toContainText("opposite outer gold borders");
  await expect(slider(4)).toHaveValue("500");
  await expect(aperture.getByRole("radio", { name: "f/5.6" })).toBeChecked();
  await expect(page.getByRole("slider", { name: /rise|shift/i })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /infinity reset/i })).toHaveCount(0);
  await page.getByRole("combobox", { name: "Render quality" }).selectOption({ label: "Standard" });
  await expect(page.getByTestId("ground-glass-grid")).toBeVisible();
  await page.getByRole("radio", { name: "Raw Ground Glass" }).check();
  await expect(page.getByTestId("focus-distribution-orientation")).toHaveText("Raw");
  await page.getByRole("radio", { name: "Upright Assist" }).check();
  await expect(page.getByTestId("focus-distribution-orientation")).toHaveText("Upright");
  await shot("observe");
  await next();
  await stage(2, [0]);
  await set(0, -1);
  await blocked();
  await drawer.getByText("One-step hint").click();
  await expect(drawer).toContainText("Try Rear Tilt at -0.9°");
  await set(0, 6.9);
  await drawer.getByText("One-step hint").click();
  await shot("rear-tilt");
  await next();
  await stage(3, [0, 1]);
  await blocked();
  await set(1, -7.4);
  await expect(drawer).toContainText("sides 0.00° · top/bottom 0.00°");
  await drawer.getByText("One-step hint").scrollIntoViewIfNeeded();
  await shot("rear-swing");
  await page.getByRole("button", { name: "Expand Ground Glass" }).click();
  await expect(page.getByRole("button", { name: "Restore Ground Glass" })).toBeVisible();
  await page.keyboard.press("Escape");
  await next();
  await stage(4, [2]);
  await blocked();
  await expect(page.locator("section.geometry-viewport")).toHaveAttribute(
    "data-geometry-view",
    "side",
  );
  await set(2, 3.4);
  await shot("front-tilt");
  await next();
  await stage(5, [2, 3]);
  await expect(page.locator("section.geometry-viewport")).toHaveAttribute(
    "data-geometry-view",
    "top",
  );
  await blocked();
  await page.getByRole("button", { name: "Scheimpflug Section" }).click();
  await set(3, 3.2);
  await expect(page.locator("section.geometry-viewport")).toHaveAttribute(
    "data-geometry-view",
    "scheimpflug",
  );
  await language.selectOption("zh-HK");
  await expect(drawer).toContainText("橫向轉動焦平面");
  await shot("front-swing-zh");
  await drawer.getByRole("button", { name: /^回饋/ }).click();
  await expect(drawer).toContainText("焦平面方向合適");
  await shot("feedback-zh");
  await language.selectOption("en");
  await drawer.getByRole("button", { name: "Task", exact: true }).click();
  await next();
  await stage(6, [2, 3, 4]);
  await blocked();
  await expect(drawer).toContainText("0/3");
  await set(4, 490);
  await expect(drawer).toContainText("3/3");
  await expect(await openLearningFeedback(page)).toContainText("f/5.6 check 3/3");
  await shot("refine");
  await drawer.getByRole("button", { name: "Task", exact: true }).click();
  await next();
  await stage(7, []);
  const stop = (n: number) => aperture.getByRole("radio", { name: `f/${n}`, exact: true }).check();
  await page.getByRole("checkbox", { name: "Grid" }).uncheck();
  const loupe = page.getByLabel("GroundGlassViewport").locator("[data-zoomed]");
  await loupe.click({ position: { x: 52, y: 213 } });
  await expect(loupe).toHaveAttribute("data-focus-loupe-window-width", "0.25");
  const center = await loupe.getAttribute("data-focus-loupe-center-u");
  await expect(loupe).toHaveAttribute("data-zoomed", "true");
  await drawer.getByText("One-step hint").scrollIntoViewIfNeeded();
  await shot("wide");
  for (const f of [8, 16, 11]) {
    await stop(f);
    await expect(loupe).toHaveAttribute("data-focus-loupe-center-u", center!);
    await expect(drawer.getByText("Lesson complete", { exact: true })).toHaveCount(
      f === 11 ? 1 : 0,
    );
    if (f !== 11) await drawer.getByText("One-step hint").scrollIntoViewIfNeeded();
    else await drawer.getByText("Lesson complete", { exact: true }).scrollIntoViewIfNeeded();
    await shot("f" + f);
  }
  await back();
  await stage(6, [2, 3, 4]);
  await expect(aperture.getByRole("radio", { name: "f/5.6" })).toBeChecked();
  await expect(slider(4)).toHaveValue("490");
  await set(2, 3.6);
  await blocked();
  await set(2, 3.4);
  await back();
  await back();
  await back();
  await stage(3, [0, 1]);
  await set(1, -3);
  await blocked();
  await set(1, -7.4);
  await next();
  await next();
  await next();
  await expect(await openLearningFeedback(page)).toContainText("All three print patches are Sharp");
  await drawer.getByRole("button", { name: "Task", exact: true }).click();
  await next();
  await stop(11);
  await expect(drawer).toContainText("Lesson complete");
  await page.getByRole("link", { name: "Restart lesson" }).click();
  await stage(1, []);
  for (const i of [0, 1, 2, 3]) await expect(slider(i)).toHaveValue("0");
  await next();
  await stage(2, [0]);
  await set(0, 6.9);
  await next();
  await stage(3, [0, 1]);
  await page.reload();
  await stage(1, []);
  await expect(slider(0)).toHaveValue("0");
  expect(errors).toEqual([]);
});
