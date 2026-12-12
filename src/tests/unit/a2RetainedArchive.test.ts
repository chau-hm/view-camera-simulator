import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error Node qualification CLI has no TypeScript declarations.
import { fetchRetainedArchive } from "../../../scripts/ground-glass-a2/retained-archive.mjs";

const bytes = Buffer.from("retained original test evidence");
const digest = (value: Buffer) => createHash("sha256").update(value).digest("hex");
const expected = { size: bytes.length, sha256: digest(bytes) };
const release = { id: 42, state: "uploaded", name: "a2-retained-evidence-v1.zip",
  size: bytes.length, digest: "sha256:" + expected.sha256 };
const cache = { id: 71, name: "a2-retained-evidence-v1", expired: true,
  expires_at: "2020-01-01T00:00:00Z", workflow_run: { repository_id: 1283640696, head_repository_id: 1283640696 } };
const options = { releaseId: "42", cacheId: "71", expected };
type Read = (path: string, binary?: boolean) => Buffer;

describe("immutable historical archive recovery", () => {
  it("restores exact enrolled bytes from the canonical durable asset after cache expiry", () => {
    const read: Read = (path, binary) => {
      if (path === "actions/artifacts/71" && !binary) return Buffer.from(JSON.stringify(cache));
      expect(path).toBe("releases/assets/42");
      return binary ? bytes : Buffer.from(JSON.stringify(release));
    };
    expect(fetchRetainedArchive({ ...options, read })).toEqual({ bytes, transport: "release-asset",
      transportId: "42", transportDigest: release.digest });
  });

  it("authenticates the cache transport and the independently pinned ZIP inside it", () => {
    const dir = mkdtempSync(join(tmpdir(), "a2-retention-test-"));
    try {
      const file = "a2-retained-evidence-v1.zip";
      const archive = (inner: Buffer, name = file) => {
        writeFileSync(join(dir, name), inner);
        execFileSync("python3", ["-c", "import sys, zipfile;\nwith zipfile.ZipFile('cache.zip','w') as z: z.write(sys.argv[1])", name], { cwd: dir });
        return readFileSync(join(dir, "cache.zip"));
      };
      const retrieve = (outer: Buffer, transportDigest = "sha256:" + digest(outer)) => fetchRetainedArchive({ ...options,
        read: (path: string, binary: boolean) => {
          expect(path).toBe(binary ? "actions/artifacts/71/zip" : "actions/artifacts/71");
          return binary ? outer : Buffer.from(JSON.stringify({ ...cache, expired: false, expires_at: "2099-01-01T00:00:00Z",
            size_in_bytes: outer.length, digest: transportDigest }));
        } });
      expect(retrieve(archive(bytes))).toMatchObject({ bytes, transport: "actions-cache" });
      expect(() => retrieve(archive(Buffer.from("wrong")))).toThrow("archive-digest-mismatch");
      expect(() => retrieve(archive(bytes), "sha256:" + "0".repeat(64))).toThrow("transport-digest");
      expect(() => retrieve(archive(bytes, "unexpected.zip"))).toThrow("cache-members");
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  it("rejects altered durable bytes even with matching asset metadata", () => {
    const read: Read = (_path, binary) => binary ? Buffer.alloc(bytes.length) : Buffer.from(JSON.stringify(release));
    expect(() => fetchRetainedArchive({ ...options, cacheId: undefined, read })).toThrow("archive-digest-mismatch");
  });

  it("rejects an absent durable enrollment, unavailable evidence, and wrong asset identity", () => {
    expect(() => fetchRetainedArchive({ ...options, releaseId: undefined })).toThrow("enrollment-required");
    expect(() => fetchRetainedArchive({ ...options, read: () => { throw Error("asset unavailable"); } })).toThrow("asset unavailable");
    expect(() => fetchRetainedArchive({ ...options, cacheId: undefined,
      read: () => Buffer.from(JSON.stringify({ ...release, id: 43 })) })).toThrow("durable-archive-metadata");
  });
});
