import { expect, test } from "@playwright/test";
import { exerciseCompoundGuidedLesson } from "./helpers/compoundGuidedLesson";
import { readFocusDistributionScores } from "./helpers/focusDistribution";
import { openPinnedLearningDrawer } from "./helpers/learningOverlay";
import { setStepRangeInput } from "./helpers/stepRangeInput";

const TARGET_IDS = [
  "macro-compound-near-left",
  "macro-compound-centre",
  "macro-compound-far-right",
] as const;

test("Macro 4 teaches compound Tilt + Swing + Focus through the public route", async ({ page }, info) => {
  test.setTimeout(240_000);
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });

  await page.goto("/simulator/free/macro-compound-movements");

  const sceneCanvas = page.getByTestId("scene-canvas");
  await expect(sceneCanvas.locator("canvas")).toHaveCount(1);
  await expect(page.locator(".groundglass-renderer-host canvas")).toHaveCount(1);
  await expect(sceneCanvas).toHaveAttribute("data-scene-subject-id", "macro-compound-movements");

  const focus = page.getByRole("slider", { name: "Focus distance" });
  const angles = ["Rear Tilt", "Rear Swing", "Front Tilt", "Front Swing"];
  const aperture = page.getByRole("radiogroup", { name: "Aperture" });
  const readout = page.getByRole("region", { name: "Macro focus" });
  const panel = page.getByTestId("focus-distribution-panel");
  const reset = page.getByRole("button", { name: "Reset movements" });

  for (const name of angles) {
    const slider = page.getByRole("slider", { name, exact: true });
    await expect(slider).toBeEnabled();
    await expect(slider).toHaveValue("0");
    await expect(slider).toHaveAttribute("step", "0.1");
  }
  await expect(page.getByRole("slider", { name: "Rise" })).toHaveCount(0);
  await expect(page.getByRole("slider", { name: "Shift" })).toHaveCount(0);
  await expect(focus).toHaveValue("500");
  await expect(focus).toHaveAttribute("min", "450");
  await expect(focus).toHaveAttribute("max", "540");
  await expect(focus).toHaveAttribute("step", "10");
  await expect(aperture).toHaveAttribute("data-selected-aperture", "5.6");
  await expect(aperture.getByRole("radio", { name: "f/16" })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Infinity Reset" })).toHaveCount(0);
  await expect(page.getByRole("combobox", { name: /focal length/i })).toHaveCount(0);
  await expect(page.getByRole("group", { name: "Focus standard" })).toHaveCount(0);
  await expect(readout).toBeVisible();
  await expect(readout).toContainText("0.43×");
  await expect(panel.locator("[data-focus-target-id]")).toHaveCount(3);
  for (const targetId of TARGET_IDS) {
    await expect(panel.locator(`[data-focus-target-id="${targetId}"]`)).toBeVisible();
  }
  await expect(page.getByTestId("focus-distribution-orientation")).toHaveText("Raw");

  await page.getByRole("button", { name: "Top", exact: true }).click();
  await expect(page.locator("section.geometry-viewport")).toHaveAttribute("data-geometry-view", "top");
  await page.getByRole("button", { name: "Scheimpflug Section", exact: true }).click();
  await expect(page.locator("section.geometry-viewport")).toHaveAttribute("data-geometry-view", "scheimpflug");
  await page.getByRole("button", { name: "Side", exact: true }).click();
  await expect(page.locator("section.geometry-viewport")).toHaveAttribute("data-geometry-view", "side");

  await openPinnedLearningDrawer(page);
  const teaching = page.getByTestId("macro-compound-teaching");
  await expect(teaching).toHaveAttribute("data-stage", "shape");
  await expect(teaching).toHaveAttribute("data-strongest-region", "centre");
  await expect(teaching).toContainText("Full coverage");
  await expect(teaching).toContainText("Star · Acceptable");

  // Sharp print with a neutral rear standard cannot pass shape correction.
  await setStepRangeInput(page, "Front Tilt", -1.5);
  await setStepRangeInput(page, "Front Swing", 8.4);
  await setStepRangeInput(page, "Focus distance", 470);
  await expect(teaching).toHaveAttribute("data-sharp-count", "3");
  await expect(teaching).toContainText("Check shape");
  await reset.click();

  await setStepRangeInput(page, "Rear Tilt", 6.9);
  await expect(teaching).toHaveAttribute("data-corrected", "false");
  await setStepRangeInput(page, "Rear Swing", -7.4);
  await expect(teaching).toContainText("Shape corrected");
  await expect(teaching).toHaveAttribute("data-sharp-count", "0");
  await setStepRangeInput(page, "Focus distance", 490);
  await setStepRangeInput(page, "Front Tilt", 3.4);
  await expect(teaching).toHaveAttribute("data-stage", "focus");
  await setStepRangeInput(page, "Front Swing", 3.2);
  await expect(teaching).toHaveAttribute("data-stage", "aligned");
  await expect(teaching).toContainText("Shape, focus and framing aligned");
  await expect(teaching).toContainText("Sharp at f/5.6 · 3/3");

  const alignedScores = await readFocusDistributionScores(page, TARGET_IDS);
  for (const targetId of TARGET_IDS) {
    expect(alignedScores[targetId]).toBeGreaterThanOrEqual(80);
    await expect(panel.locator(`[data-focus-target-id="${targetId}"]`)).toHaveAttribute(
      "aria-label",
      /Sharp/,
    );
  }

  await page.getByRole("button", { name: "Feedback", exact: true }).click();
  const feedback = page.getByTestId("macro-compound-feedback");
  await expect(feedback).toHaveAttribute("data-stage", "aligned");
  await expect(feedback).toContainText("opposite lengths 0.00%");
  await setStepRangeInput(page, "Rear Swing", -5);
  await expect(feedback).toHaveAttribute("data-stage", "shape");
  await setStepRangeInput(page, "Rear Swing", -7.4);
  await expect(feedback).toHaveAttribute("data-stage", "aligned");

  await aperture.getByRole("radio", { name: "f/16" }).check();
  await expect(feedback).toHaveAttribute("data-stage", "aperture");
  await setStepRangeInput(page, "Front Tilt", 3.6);
  await expect(feedback).toHaveAttribute("data-sharp-count", "3");
  await expect(feedback).toHaveAttribute("data-wide-open-count", "0");
  await expect(feedback).toContainText("Reopen to f/5.6");

  await reset.click();
  for (const name of angles) {
    await expect(page.getByRole("slider", { name, exact: true })).toHaveValue("0");
  }
  await expect(focus).toHaveValue("500");
  await expect(aperture).toHaveAttribute("data-selected-aperture", "5.6");
  await expect(feedback).toHaveAttribute("data-stage", "shape");

  // Keep the same page and error listeners across both public entry points.
  test.setTimeout(info.timeout + 300_000);
  await test.step("Complete the seven-stage Compound Macro Guided Lesson", () =>
    exerciseCompoundGuidedLesson(page, info),
  );

  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});
