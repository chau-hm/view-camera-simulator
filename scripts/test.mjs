import { spawn, spawnSync } from "node:child_process";

// Ordinary hosted CI uses a shallow checkout. Prepare the immutable, byte-
// equivalent A1 source snapshot before its retained-evidence tests run. Local
// runs stay offline and fail closed with the documented preparation command.
const a1Source = "e41d675aff3da1317d1ccbf173df299e5c1d9fe2";
const a1Path = "src/render/GroundGlassRTT.tsx";
if (process.env.CI && process.env.CI !== "false") {
  const a2Preparation = spawnSync(process.execPath, ["scripts/ground-glass-a2/historical-profile.mjs", "--acquire"], { stdio: "inherit" });
  if (a2Preparation.status !== 0) process.exit(a2Preparation.status || 1);
  const hasObject = [ `${a1Source}^{commit}`, `${a1Source}:${a1Path}` ].every((object) =>
    spawnSync("git", ["cat-file", "-e", object], { stdio: "ignore" }).status === 0,
  );
  if (!hasObject) {
    const preparation = spawnSync(process.execPath, [
      "scripts/fetch-m7k-execution-source.mjs", `--sha=${a1Source}`, `--verify-path=${a1Path}`,
    ], { stdio: "inherit" });
    if (preparation.status !== 0) {
      console.error("A1 retained source preparation failed; refusing to run tests without its provenance.");
      process.exit(preparation.status || 1);
    }
  }
}

const filteredArgs = process.argv.slice(2).filter((arg) => arg !== "--runInBand" && arg !== "-i");

const child = spawn("vitest", ["run", ...filteredArgs], {
  stdio: "inherit",
});

child.on("error", (error) => {
  console.error(error);
  process.exit(1);
});

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
  }

  process.exit(code ?? 1);
});
