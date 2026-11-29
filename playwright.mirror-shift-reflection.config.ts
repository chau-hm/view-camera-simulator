import { defineConfig } from "@playwright/test";
import developmentConfig from "./playwright.config";

// This scene-specific qualification uses the same Chromium and Vite setup as
// ordinary E2E while leaving the pinned M7V discovery inventory intact.
export default defineConfig({
  ...developmentConfig,
  testDir: "./src/tests/mirror-shift-reflection",
});
