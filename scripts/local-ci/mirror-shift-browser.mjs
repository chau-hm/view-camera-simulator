import { spawnSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { matchesOwnerPath } from "./selection.mjs";

export const mirrorShiftReflectionConfig = "playwright.mirror-shift-reflection.config.ts";
export const mirrorShiftReflectionTestDir = "src/tests/mirror-shift-reflection";
export const isMirrorShiftReflectionSpec = (file) =>
  file.startsWith(`${mirrorShiftReflectionTestDir}/`) && file.endsWith(".spec.ts");

export function selectMirrorShiftBrowserQualification(changedPaths, owners) {
  const byId = (id) => {
    const owner = owners.find((candidate) => candidate.id === id);
    if (!owner) throw new Error(`Missing browser qualification owner: ${id}`);
    return changedPaths.some((file) => owner.paths.some((pattern) => matchesOwnerPath(file, pattern)));
  };
  const reflection = byId("mirror-shift-reflection");
  const sharedGather = byId("ground-glass-aperture-gather");
  return { reflection: reflection || sharedGather, sharedGather };
}

function runGit(args, cwd, allowFailure = false) {
  const result = spawnSync("git", args, { cwd, encoding: "utf8", maxBuffer: 8 * 1024 * 1024 });
  if (result.error) throw result.error;
  if (allowFailure) return result;
  if (result.status !== 0) throw new Error(`git ${args[0]} failed: ${result.stderr.trim()}`);
  return result.stdout;
}

async function run() {
  const { discoverPushPaths } = await import("../historical-evidence-routing.mjs");
  const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"));
  const eventName = process.env.GITHUB_EVENT_NAME;
  const repository = process.env.GITHUB_REPOSITORY;
  if (!repository || repository !== event.repository?.full_name) throw new Error("Workflow repository does not match event");

  let comparison = event;
  if (eventName === "pull_request") {
    const { base, head } = event.pull_request;
    if (base?.repo?.full_name !== repository || ![base?.sha, head?.sha].every((sha) => /^[a-f0-9]{40}$/.test(sha))) {
      throw new Error("Incomplete pull-request source identity");
    }
    // Compare the event's exact PR revisions, including both sides of renames.
    comparison = { before: runGit(["merge-base", base.sha, head.sha]).trim(), after: head.sha };
  } else if (eventName !== "push") {
    throw new Error(`Unsupported qualification event: ${eventName}`);
  }
  const { paths } = await discoverPushPaths(comparison, { runGit });
  const { owners } = JSON.parse(readFileSync(new URL("./owners.json", import.meta.url), "utf8"));
  const selected = selectMirrorShiftBrowserQualification(paths, owners);
  appendFileSync(process.env.GITHUB_OUTPUT, `reflection=${selected.reflection}\nshared_gather=${selected.sharedGather}\n`);
  process.stdout.write(`Inspected ${paths.length} changed paths. Mirror Shift reflection: ${selected.reflection}. Shared gather: ${selected.sharedGather}.\n`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  run().catch((error) => {
    process.stderr.write(`Mirror Shift browser selection failed: ${error.message}\n`);
    process.exitCode = 1;
  });
}
