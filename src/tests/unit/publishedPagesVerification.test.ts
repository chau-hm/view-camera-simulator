import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
// @ts-expect-error JavaScript module has no declaration
import { verifyPublishedPages } from "../../../scripts/verify-published-pages.mjs";
const entry = (path: string, body: string) => ({ path, size: Buffer.byteLength(body), sha256: createHash("sha256").update(body).digest("hex") });
describe("published Pages content verification", () => {
  it("checks the index and a hashed asset and rejects persistent mismatch", async () => {
    const manifest = { basePath: "/view-camera-simulator/", files: [entry("index.html", "index"), entry("assets/index-abcdef.js", "bundle")] };
    const request = async (url: URL) => new Response(url.pathname.endsWith(".js") ? "bundle" : "index");
    expect(await verifyPublishedPages(manifest, { request })).toEqual({ status: "PUBLICATION_VERIFIED", files: 2 });
    await expect(verifyPublishedPages(manifest, { request: async () => new Response("wrong"), attempts: 2, wait: async () => {} })).rejects.toThrow("public-content-mismatch");
    await expect(verifyPublishedPages(manifest, { request: async (url: URL) => new Response(url.pathname.endsWith(".js") ? "wrong" : "index"), attempts: 1 })).rejects.toThrow("assets/index-abcdef.js");
    await expect(verifyPublishedPages({ ...manifest, basePath: "/" }, { request })).rejects.toThrow("public-manifest-invalid");
  });
});
