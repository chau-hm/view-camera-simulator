import { createRequire } from "node:module";
import { expect, type Locator } from "@playwright/test";

type DecodedPng = { width: number; height: number; data: Uint8Array };
const { PNG } = createRequire(import.meta.url)("playwright-core/lib/utilsBundle") as {
  PNG: { sync: { read: (buffer: Buffer) => DecodedPng } };
};

export async function captureContentfulCanvas(canvas: Locator) {
  const screenshot = await canvas.screenshot({
    style: 'body * { visibility: hidden !important; } canvas { visibility: visible !important; }',
  });
  const image = PNG.sync.read(screenshot);
  const colors = new Set<number>();
  for (let y = 0; y < image.height; y += 8) {
    for (let x = 0; x < image.width; x += 8) {
      const i = (y * image.width + x) * 4;
      colors.add(((image.data[i] ?? 0) >> 4) * 256 + ((image.data[i + 1] ?? 0) >> 4) * 16 + ((image.data[i + 2] ?? 0) >> 4));
    }
  }
  expect(colors.size, "rendered canvas must contain varied pixels").toBeGreaterThan(4);
  return screenshot;
}
