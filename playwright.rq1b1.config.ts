import { defineConfig } from "@playwright/test";
import base from "./playwright.rq3a.config.js";

const port = Number(process.env.E08_PORT ?? 4293);
const baseURL = `http://127.0.0.1:${port}`;
export default defineConfig({
  ...base,
  testMatch: "rq1b1-lighting.spec.ts",
  workers: 1,
  retries: 0,
  use: { ...base.use, baseURL },
  projects: [{ name: "chromium", use: { browserName: "chromium", viewport: { width: 1100, height: 850 }, deviceScaleFactor: 1 } }],
  webServer: {
    command: "node src/tests/render-quality/lighting/e08Server.mjs",
    url: baseURL,
    timeout: 120_000,
    reuseExistingServer: false,
  },
});
