import { appendFileSync } from "node:fs";
import { createRequire } from "node:module";
import { expect, test } from "@playwright/test";

// Diagnostic overlay on the historical spec only. The locked runner exposes its
// monotonic slot deadline, which includes fixture setup charged to this test.
const { iso: { monotonicTime } } = createRequire(import.meta.url)("playwright-core/lib/coreBundle");
test.describe.configure({ timeout: 150_000 });

test("Pages payload serves assets and its fallback supports a direct deep link", async ({ page, request }, info) => {
  const { deadline, timeout } = (info as typeof info & { _deadline(): { deadline: number, timeout: number } })._deadline();
  expect(timeout).toBe(150_000);
  const start = deadline - timeout;
  const now = () => monotonicTime() - start;
  let phase = "prechecks";
  let navigationStart: number | undefined;
  let readinessStart: number | undefined;
  function log(event: string, detail: Record<string, unknown> = {}) {
    const ms = now();
    appendFileSync(process.env.DIAGNOSTIC_TIMELINE!, JSON.stringify({
      event, phase, elapsedMs: ms, remainingOriginalBudgetMs: 30_000 - ms,
      ...(navigationStart !== undefined && { sinceNavigationMs: ms - navigationStart }),
      ...(readinessStart !== undefined && { sinceAssertionMs: ms - readinessStart }),
      ...detail,
    }) + "\n");
  }
  log("test-body-entered", { originalDeadlineElapsedMs: 30_000, chargedTestStartMonotonicMs: start, worker: info.workerIndex, retry: info.retry });
  const base = "/view-camera-simulator/";
  const route = base + "simulator/free/architecture-rise";
  const missing: string[] = [];
  page.on("console", msg => {
    if (msg.text().startsWith("PAGES_PROBE ")) {
      log("browser-observation", JSON.parse(msg.text().slice("PAGES_PROBE ".length)));
    } else if (msg.type() === "error" || msg.type() === "warning") {
      log("console-" + msg.type(), { message: msg.text(), location: msg.location() });
    }
  });
  page.on("pageerror", error => log("page-error", { message: error.message, stack: error.stack }));
  page.on("crash", () => log("page-crash"));
  page.on("requestfailed", req => log("request-failed", { method: req.method(), resource: req.resourceType(), url: req.url(), failure: req.failure() }));
  page.on("response", (response) => {
    if (response.status() >= 400 && /\/assets\//.test(response.url())) missing.push(response.url());
    const req = response.request();
    const document = req.isNavigationRequest() && req.frame() === page.mainFrame();
    if (document || response.status() >= 400) {
      log(document ? "document-response" : "http-error-response", {
        url: response.url(), resource: req.resourceType(), status: response.status(),
        expectedFallback: document && new URL(response.url()).pathname === route && response.status() === 404,
      });
    }
  });
  log("http-prechecks-start");
  const index = await request.get(base);
  const missingImage = await request.get(`${base}missing-public-image.png`);
  log("negative-http-probe", { url: missingImage.url(), status: missingImage.status() });
  expect(missingImage.status()).toBe(404);
  const missingJs = await request.get(`${base}assets/missing.js`);
  log("negative-http-probe", { url: missingJs.url(), status: missingJs.status() });
  expect(missingJs.status()).toBe(404);
  const fallback = await request.get(`${base}404.html`);
  expect(fallback.status()).toBe(200);
  expect(await fallback.body()).toEqual(await index.body());
  log("http-prechecks-finished", { indexStatus: index.status(), fallbackStatus: fallback.status() });

  // Observe only until the first active scene canvas in each real document.
  await page.addInitScript(() => {
    if (window.top !== window) return;
    const emit = (boundary: string, extra = {}) => console.debug("PAGES_PROBE " + JSON.stringify({
      boundary, documentMs: performance.now(), timeOrigin: performance.timeOrigin,
      url: location.href, navigationType: (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming)?.type, ...extra,
    }));
    emit("document-initialized");
    let sawLoading = false;
    let canvas: Element | null = null;
    let previousStatus: string | null | undefined;
    const observer = new MutationObserver(() => {
      if (!sawLoading && !canvas && Array.from(document.querySelectorAll("p")).some(p => p.textContent?.includes("Loading simulator workspace"))) {
        sawLoading = true;
        emit("workspace-loading");
      }
      if (!canvas || !canvas.isConnected) {
        canvas = document.querySelector('[data-testid="scene-canvas"]');
        if (canvas) emit("scene-canvas-mounted");
      }
      if (canvas) {
        const status = canvas.getAttribute("data-observer-renderer-status");
        if (status !== previousStatus) {
          previousStatus = status;
          emit("renderer-status", { status, backend: canvas.getAttribute("data-observer-execution-backend"), family: canvas.getAttribute("data-observer-renderer-family") });
        }
        if (status === "active") observer.disconnect();
      }
    });
    observer.observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-observer-renderer-status"] });
  });
  await page.setExtraHTTPHeaders({ "x-pages-fallback-test": "1" });
  phase = "initial";
  navigationStart = now();
  log("navigation-requested");
  const response = await page.goto(`${base}simulator/free/architecture-rise`);
  expect(response?.status()).toBe(404);
  log("navigation-completed", { status: response?.status(), url: page.url() });
  readinessStart = now();
  log("assertion-start");
  await expect(page.getByTestId("scene-canvas")).toHaveAttribute("data-observer-renderer-status", "active", { timeout: 60_000 });
  log("renderer-active-assertion-passed");
  phase = "reload";
  readinessStart = undefined;
  navigationStart = now();
  log("reload-requested");
  const reloaded = await page.reload();
  log("reload-completed", { status: reloaded?.status(), url: page.url() });
  readinessStart = now();
  log("assertion-start");
  await expect(page.getByTestId("scene-canvas")).toHaveAttribute("data-observer-renderer-status", "active", { timeout: 60_000 });
  log("renderer-active-assertion-passed");
  log("final-asset-assertion-start", { missing });
  expect(missing).toEqual([]);
  log("test-body-complete");
});
