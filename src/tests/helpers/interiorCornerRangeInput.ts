import { expect as playwrightExpect, type Page } from "@playwright/test";

const expect = playwrightExpect.configure({ timeout: 50_000 });

/** Use the reachable public control grid and the browser's range keyboard behavior. */
export async function setRangeByPointerAndKeys(page: Page, label: string, next: number) {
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
