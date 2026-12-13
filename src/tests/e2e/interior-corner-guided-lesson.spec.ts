import { isKnownFiberClockDeprecation } from "./helpers/threeCompatibility";
import { expect, test, type Page } from "@playwright/test";
import {
  expectLearningFeedbackCompleted,
  expectLearningFeedbackNotCompleted,
  getLearningDrawer,
  getLearningOverlay,
  openPinnedLearningDrawer,
  openLearningFeedback,
} from "./helpers/learningOverlay";
import { setRangeByPointerAndKeys } from "../helpers/interiorCornerRangeInput";
import { captureContentfulCanvas } from "../helpers/interiorCornerCanvas";
import { setStepRangeInput } from "./helpers/stepRangeInput";

const expectLessonStage = async (page: Page, step: string, label: string) => {
  await expect(getLearningOverlay(page)).toBeVisible({ timeout: 15_000 });
  const drawer = getLearningDrawer(page);
  await expect(drawer).toContainText(step);
  await openPinnedLearningDrawer(page);
  const progress = page.getByRole("region", { name: "Guided lesson progress" });
  await expect(progress).toBeVisible();
  await expect(progress).toContainText(step);
  await expect(page.locator('[aria-current="step"]')).toHaveText(new RegExp(label));
};

const inspectCompletedFeedbackAndReturnToTask = async (page: Page) => {
  await expectLearningFeedbackCompleted(page);
  const feedback = await openLearningFeedback(page);
  await expect(feedback.getByRole("heading", { name: "Task completed" })).toBeVisible();
  await getLearningOverlay(page).getByRole("button", { name: "Task", exact: true }).click();
};

const expectGroundGlassMounted = async (page: Page) => {
  const rtt = page.getByTestId("ground-glass-rtt");
  await expect(rtt).toHaveAttribute("data-rtt-scene-id", "interior-corner");
  await expect(rtt).toHaveAttribute("data-rtt-camera-ok", "true", { timeout: 60_000 });
  await expect(rtt.locator("canvas")).toBeVisible();
};

const expectGroundGlassReady = async (page: Page) => {
  const rtt = page.getByTestId("ground-glass-rtt");
  await expectGroundGlassMounted(page);
  if (test.info().project.name === "chromium-production-preview" || test.info().project.name === "chromium-scene-variation-production") {
    await expect.poll(async () => {
      const request = await rtt.getAttribute("data-frame-request-id");
      return Boolean(request && request === await rtt.getAttribute("data-last-completed-request-id"));
    }, { timeout: 60_000 }).toBe(true);
    await captureContentfulCanvas(rtt.locator("canvas").first());
  } else {
    await expect(rtt).toHaveAttribute("data-rtt-final-contentful", "true", { timeout: 60_000 });
  }
};

const isAllowedEnvironmentConsoleMessage = (message: string) =>
  /GL Driver Message .*GPU stall due to ReadPixels/.test(message);

test("Interior Corner completes the public Compose → Swing → Refine → Aperture lesson", async ({
  page,
}) => {
  test.setTimeout(360_000);
  const pageErrors: string[] = [];
  const consoleProblems: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("console", (message) => {
    if (isKnownFiberClockDeprecation(message)) return;
    if (
      (message.type() === "error" || message.type() === "warning") &&
      !isAllowedEnvironmentConsoleMessage(message.text())
    ) {
      consoleProblems.push(message.text());
    }
  });

  await page.goto("/scenes");
  const card = page
    .getByRole("article")
    .filter({ has: page.getByRole("heading", { name: "Interior Corner — Rise + Swing" }) });
  await expect(card.getByRole("link", { name: "Open Scene" })).toHaveAttribute(
    "href",
    "/simulator/free/interior-corner",
  );
  await expect(card.getByRole("link", { name: "Guided Lesson" })).toHaveAttribute(
    "href",
    "/simulator/free/interior-corner?lesson=1",
  );
  // Keep the catalog link contract above, then opt into the existing RTT
  // diagnostics marker for the public lesson route.
  await page.goto("/simulator/free/interior-corner?lesson=1&rttDiagnostics=1");

  await expect(page).toHaveURL(/\/simulator\/free\/interior-corner\?lesson=1&rttDiagnostics=1$/);
  const overlay = getLearningOverlay(page);
  const drawer = getLearningDrawer(page);
  await expect(overlay).toHaveAttribute("data-drawer-state", "pinned");
  await expect(overlay).toHaveAttribute("data-pinned", "true");
  await expect(drawer).toBeVisible();
  await expect(drawer).toHaveAttribute("aria-hidden", "false");
  await expect(drawer.getByRole("button", { name: "Task", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const observeProgress = drawer.getByRole("region", { name: "Guided lesson progress" });
  await expect(observeProgress).toBeVisible();
  await expect(observeProgress).toHaveAttribute("data-guided-lesson-stage", "observe");
  await expect(observeProgress.getByRole("link", { name: "Continue", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Observe the Problem" })).toBeVisible();
  await expect(page.getByRole("slider", { name: "Rise" })).toBeDisabled();
  await expect(page.getByRole("slider", { name: "Swing" })).toBeDisabled();
  await expect(page.getByLabel("Focus distance")).toBeDisabled();
  await expect(page.getByRole("radiogroup", { name: "Aperture" })).toBeDisabled();
  await expect(page.getByRole("slider", { name: "Rise" })).toHaveValue("0");
  await expect(page.getByRole("slider", { name: "Swing" })).toHaveValue("0");
  await expect(page.getByLabel("Focus distance")).toHaveValue("8000");
  await expect(page.getByRole("radiogroup", { name: "Aperture" })).toHaveAttribute("data-selected-aperture", "5.6");
  await expectGroundGlassReady(page);

  await observeProgress.getByRole("link", { name: "Continue", exact: true }).click();
  await expect(page).toHaveURL(
    /\/simulator\/guided\/interior-corner\/interior-corner-compose-01\?lesson=1$/,
  );
  await expect(overlay).toHaveAttribute("data-drawer-state", "pinned");
  await expect(drawer).toBeVisible();
  await expect(drawer).toHaveAttribute("aria-hidden", "false");
  await expect(drawer.getByRole("button", { name: "Task", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByRole("slider", { name: "Rise" })).toBeEnabled();
  await expect(page.getByRole("slider", { name: "Swing" })).toBeDisabled();
  await expect(page.getByLabel("Focus distance")).toBeDisabled();
  await expect(page.getByRole("radiogroup", { name: "Aperture" })).toBeDisabled();
  await expectLessonStage(page, "Step 2 of 5", "Compose");
  await expect(page.getByRole("heading", { name: "Compose the Interior Corner with Rise" })).toBeVisible();
  await expect(page.getByRole("slider", { name: "Rise" })).toBeEnabled();
  await expect(page.getByRole("slider", { name: "Swing" })).toBeDisabled();
  await expect(page.getByLabel("Focus distance")).toBeDisabled();
  await expect(page.getByRole("radiogroup", { name: "Aperture" })).toBeDisabled();
  await setStepRangeInput(page, "Rise", 33);
  await inspectCompletedFeedbackAndReturnToTask(page);

  await page.getByRole("link", { name: "Continue" }).click();
  await expect(page).toHaveURL(
    /\/simulator\/guided\/interior-corner\/interior-corner-swing-01\?lesson=1$/,
  );
  await expectLessonStage(page, "Step 3 of 5", "Front Swing");
  await expect(page.getByRole("heading", { name: "Turn the Focus Plane with Swing" })).toBeVisible();
  await expect(page.getByRole("slider", { name: "Rise" })).toBeDisabled();
  await expect(page.getByRole("slider", { name: "Swing" })).toHaveValue("0");
  await expect(page.getByRole("slider", { name: "Swing" })).toBeEnabled();
  await expect(page.getByLabel("Focus distance")).toHaveValue("8000");
  await expect(page.getByLabel("Focus distance")).toBeDisabled();
  await expect(page.getByRole("radiogroup", { name: "Aperture" })).toBeDisabled();
  await setStepRangeInput(page, "Swing", -3.6);
  await expectLearningFeedbackNotCompleted(page);
  const wrongDirection = await openLearningFeedback(page);
  await expect(wrongDirection).toContainText("Focus-plane orientation is not yet toward the receding wall");
  await getLearningOverlay(page).getByRole("button", { name: "Task", exact: true }).click();
  await setStepRangeInput(page, "Swing", 3.6);
  await inspectCompletedFeedbackAndReturnToTask(page);

  await page.getByRole("link", { name: "Continue" }).click();
  await expect(page).toHaveURL(
    /\/simulator\/guided\/interior-corner\/interior-corner-refine-01\?lesson=1$/,
  );
  await expectLessonStage(page, "Step 4 of 5", "Refine Focus");
  await expect(page.getByRole("heading", { name: "Place the Focus Plane on the Wall" })).toBeVisible();
  await expect(page.getByRole("slider", { name: "Rise" })).toBeDisabled();
  await expect(page.getByRole("slider", { name: "Swing" })).toHaveValue("3.6");
  await expect(page.getByLabel("Focus distance")).toHaveValue("8000");
  await expect(page.getByLabel("Focus distance")).toBeEnabled();
  await expect(page.getByRole("radiogroup", { name: "Aperture" })).toBeDisabled();
  await expectLearningFeedbackNotCompleted(page);
  // Use the rendered public range input and its reachable step grid.
  await setRangeByPointerAndKeys(page, "Focus distance", 38140);
  await inspectCompletedFeedbackAndReturnToTask(page);

  await page.getByRole("link", { name: "Continue" }).click();
  await expect(page).toHaveURL(
    /\/simulator\/guided\/interior-corner\/interior-corner-aperture-01\?lesson=1$/,
  );
  await expectLessonStage(page, "Step 5 of 5", "Aperture");
  await expect(page.getByRole("heading", { name: "Add Depth around the Aligned Plane" })).toBeVisible();
  await expect(page.getByRole("slider", { name: "Rise" })).toBeDisabled();
  await expect(page.getByRole("slider", { name: "Swing" })).toBeDisabled();
  await expect(page.getByLabel("Focus distance")).toBeDisabled();
  await expect(page.getByRole("radiogroup", { name: "Aperture" })).toHaveAttribute("data-selected-aperture", "5.6");
  await expect(page.getByText("Lesson complete", { exact: true })).not.toBeVisible();
  await expectGroundGlassMounted(page);

  await page.getByRole("radiogroup", { name: "Aperture" }).getByRole("radio", { name: "f/11" }).check();
  await expect(page.getByText("Lesson complete", { exact: true })).toBeVisible({
    timeout: 20_000,
  });
  await expectLearningFeedbackCompleted(page);
  const feedback = await openLearningFeedback(page);
  await expect(feedback.getByRole("heading", { name: "Task completed" })).toBeVisible();
  await getLearningOverlay(page).getByRole("button", { name: "Task", exact: true }).click();

  expect(pageErrors, `Uncaught page errors: ${pageErrors.join("\n")}`).toEqual([]);
  expect(consoleProblems, `Console errors/warnings: ${consoleProblems.join("\n")}`).toEqual([]);
});

test("Interior Corner keeps the solved focus state when returning to Swing", async ({ page }) => {
  test.setTimeout(360_000);

  await page.goto("/simulator/free/interior-corner?lesson=1&rttDiagnostics=1");
  await expectLessonStage(page, "Step 1 of 5", "Observe");

  await page.getByRole("link", { name: "Continue" }).click();
  await expectLessonStage(page, "Step 2 of 5", "Compose");
  await setStepRangeInput(page, "Rise", 33);
  await inspectCompletedFeedbackAndReturnToTask(page);

  await page.getByRole("link", { name: "Continue" }).click();
  await expectLessonStage(page, "Step 3 of 5", "Front Swing");
  // The accepted 3.6° value is on the public 0.1° grid.
  await setRangeByPointerAndKeys(page, "Swing", 3.6);
  await inspectCompletedFeedbackAndReturnToTask(page);

  await page.getByRole("link", { name: "Continue" }).click();
  await expectLessonStage(page, "Step 4 of 5", "Refine Focus");
  await setRangeByPointerAndKeys(page, "Focus distance", 38140);
  await inspectCompletedFeedbackAndReturnToTask(page);

  await page.getByRole("link", { name: "Continue" }).click();
  await expectLessonStage(page, "Step 5 of 5", "Aperture");
  await expect(page.getByRole("radiogroup", { name: "Aperture" })).toHaveAttribute("data-selected-aperture", "5.6");

  await page.getByRole("radiogroup", { name: "Aperture" }).getByRole("radio", { name: "f/11" }).check();
  await expect(page.getByText("Lesson complete", { exact: true })).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.getByRole("slider", { name: "Rise" })).toHaveValue("33");
  await expect(page.getByRole("slider", { name: "Swing" })).toHaveValue("3.6");
  await expect(page.getByLabel("Focus distance")).toHaveValue("38140");
  await expect(page.getByRole("radiogroup", { name: "Aperture" })).toHaveAttribute("data-selected-aperture", "11");

  await page.getByRole("link", { name: "Previous" }).click();
  await expectLessonStage(page, "Step 4 of 5", "Refine Focus");
  await expect(page.getByRole("slider", { name: "Rise" })).toHaveValue("33");
  await expect(page.getByRole("slider", { name: "Swing" })).toHaveValue("3.6");
  await expect(page.getByLabel("Focus distance")).toHaveValue("38140");
  await expect(page.getByRole("radiogroup", { name: "Aperture" })).toHaveAttribute("data-selected-aperture", "5.6");
  await inspectCompletedFeedbackAndReturnToTask(page);
  await expect(page.getByRole("link", { name: "Continue" })).toBeVisible();

  await page.getByRole("link", { name: "Previous" }).click();
  await expect(page).toHaveURL(
    /\/simulator\/guided\/interior-corner\/interior-corner-swing-01\?lesson=1$/,
  );
  await expectLessonStage(page, "Step 3 of 5", "Front Swing");
  await expect(page.getByRole("slider", { name: "Rise" })).toHaveValue("33");
  await expect(page.getByRole("slider", { name: "Swing" })).toHaveValue("3.6");
  await expect(page.getByLabel("Focus distance")).toHaveValue("38140");
  await expect(page.getByRole("radiogroup", { name: "Aperture" })).toHaveAttribute("data-selected-aperture", "5.6");
  await expect(page.getByRole("slider", { name: "Rise" })).toBeDisabled();
  await expect(page.getByRole("slider", { name: "Swing" })).toBeEnabled();
  await expect(page.getByLabel("Focus distance")).toBeDisabled();
  await expect(page.getByRole("radiogroup", { name: "Aperture" })).toBeDisabled();
  await inspectCompletedFeedbackAndReturnToTask(page);
  await expect(page.getByRole("link", { name: "Continue" })).toBeVisible();

  await page.getByRole("link", { name: "Continue" }).click();
  await expectLessonStage(page, "Step 4 of 5", "Refine Focus");
  await expect(page.getByLabel("Focus distance")).toHaveValue("38140");
  await inspectCompletedFeedbackAndReturnToTask(page);

  await page.getByRole("link", { name: "Continue" }).click();
  await expectLessonStage(page, "Step 5 of 5", "Aperture");
  await page.getByRole("radiogroup", { name: "Aperture" }).getByRole("radio", { name: "f/11" }).check();
  await expect(page.getByText("Lesson complete", { exact: true })).toBeVisible({
    timeout: 20_000,
  });
});
