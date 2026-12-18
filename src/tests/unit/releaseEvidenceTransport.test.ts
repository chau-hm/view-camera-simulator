import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
// @ts-expect-error JavaScript release helpers have no declarations.
import { githubReadStatus, readPagesLog, readReleaseEvidence } from "../../../scripts/retained-release.mjs";

const repo = "chau-hm/view-camera-simulator";
let dir: string;
let log: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "vcs-rest-transport-"));
  log = join(dir, "argv.jsonl");
  const executable = join(dir, "gh");
  // This is an external executable fixture. The production execFileSync call,
  // options and endpoint construction remain in use; no readApi is injected.
  writeFileSync(executable, `#!${process.execPath}
const fs = require("node:fs");
const args = process.argv.slice(2);
fs.appendFileSync(process.env.R2F4_ARGV_LOG, JSON.stringify(args) + "\\n");
const endpoint = args.at(-1);
if (endpoint === "repos/${repo}/" || process.env.R2F4_RESPONSE === "404") {
  process.stderr.write("gh: Not Found (HTTP 404)\\n");
  process.exit(1);
}
if (process.env.R2F4_RESPONSE === "timeout") {
  setTimeout(() => process.stdout.write("late"), 4000);
} else if (process.env.R2F4_RESPONSE === "check-auth") {
  process.stdout.write(process.env.GH_TOKEN === "r2f4-synthetic-test-token" ? "auth-present" : "auth-missing");
} else if (process.env.R2F4_RESPONSE === "binary") {
  process.stdout.write(Buffer.from("00ff0a7f", "hex"));
} else {
  process.stdout.write(process.env.R2F4_RESPONSE || "root-ok");
}
`);
  chmodSync(executable, 0o700);
  vi.stubEnv("PATH", dir + ":" + process.env.PATH);
  vi.stubEnv("R2F4_ARGV_LOG", log);
  vi.stubEnv("R2F4_RESPONSE", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true });
});

const calls = () => readFileSync(log, "utf8").trim().split("\n").map((line) => JSON.parse(line) as string[]);

describe("release evidence gh transport", () => {
  it("requests the repository root without a trailing slash", () => {
    expect(readReleaseEvidence("").toString("utf8")).toBe("root-ok");
    expect(calls()).toEqual([["api", "--method", "GET", `repos/${repo}`]]);
  });

  it("preserves relative paths and query strings as one endpoint argument", () => {
    readReleaseEvidence("deployments");
    readReleaseEvidence("deployments?environment=github-pages&per_page=100");
    expect(calls()).toEqual([
      ["api", "--method", "GET", `repos/${repo}/deployments`],
      ["api", "--method", "GET", `repos/${repo}/deployments?environment=github-pages&per_page=100`],
    ]);
  });

  it("preserves the inherited authentication context", () => {
    vi.stubEnv("GH_TOKEN", "r2f4-synthetic-test-token");
    vi.stubEnv("R2F4_RESPONSE", "check-auth");
    expect(readReleaseEvidence("deployments").toString("utf8")).toBe("auth-present");
    expect(calls()).toHaveLength(1);
  });

  it("preserves headers and binary response bytes for release assets", () => {
    vi.stubEnv("R2F4_RESPONSE", "binary");
    const data = readReleaseEvidence("releases/assets/123", 4321, ["-H", "Accept: application/octet-stream"]);
    expect(Buffer.isBuffer(data)).toBe(true);
    expect(data).toEqual(Buffer.from("00ff0a7f", "hex"));
    expect(calls()).toEqual([["api", "--method", "GET", "-H", "Accept: application/octet-stream", `repos/${repo}/releases/assets/123`]]);
  });

  it("preserves log-specific headers and decoded text", () => {
    vi.stubEnv("R2F4_RESPONSE", "actual log");
    expect(readPagesLog("151", 6)).toBe("actual log");
    expect(calls()).toEqual([["api", "--method", "GET", "--allow-escape-sequences", "-H",
      "X-GitHub-Api-Version: 2026-03-10", `repos/${repo}/actions/jobs/151/steps/6/logs`]]);
  });

  it("propagates a 404 unchanged without retry", () => {
    vi.stubEnv("R2F4_RESPONSE", "404");
    let error: unknown;
    try { readReleaseEvidence("deployments/missing"); } catch (cause) { error = cause; }
    expect(error).toBeTruthy();
    expect(githubReadStatus(error)).toBe(404);
    expect(calls()).toHaveLength(1);
  });

  it("keeps the caller-specified timeout", () => {
    vi.stubEnv("R2F4_RESPONSE", "timeout");
    let error: unknown;
    try { readReleaseEvidence("deployments/slow", 1000); } catch (cause) { error = cause; }
    expect(error).toMatchObject({ code: "ETIMEDOUT", signal: "SIGKILL" });
    expect(githubReadStatus(error)).toBeUndefined();
    expect(calls()).toHaveLength(1);
  });
});
