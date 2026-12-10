import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { pathToFileURL, fileURLToPath } from "node:url";
import { createRequire } from "node:module";
const repo = path.resolve(process.argv[2] ?? "."),
  out = path.resolve(process.argv[3] ?? ".");
fs.mkdirSync(out, { recursive: true });
const fixture = JSON.parse(
  fs.readFileSync(new URL("./fixture-state.json", import.meta.url)),
);
const read = (p) => fs.readFileSync(path.join(repo, p), "utf8");
const hash = (x) => createHash("sha256").update(x).digest("hex");
const instr = "scripts/ground-glass-a2/instrumentation.mjs";
const { instrumentA2Renderer } = await import(
  pathToFileURL(path.resolve(repo, instr))
);
const src = read("src/render/GroundGlassRTT.tsx"),
  tap = read("scripts/ground-glass-a1/rtt-tap.txt");
const all = instrumentA2Renderer(src, hash(src), tap);
const extract = (re) => {
  const matches = [...all.matchAll(re)];
  if (matches.length !== 1) throw Error("ambiguous source " + re);
  return matches[0];
};
const d = extract(
  /fragmentShader: `(precision highp float; precision highp int; uniform sampler2D tDepth;[\s\S]*?)`,/g,
)[1];
const p = extract(/const fragment = `([\s\S]*?)` \+ prefix \+ `([\s\S]*?)`;/g);
const esbuild = createRequire(
  path.resolve(process.env.DEPENDENCY_ROOT ?? repo, "package.json"),
)("esbuild");
const built = await esbuild.build({
  entryPoints: [
    path.resolve(repo, "src/render/groundGlassDofShaderSources.ts"),
  ],
  write: false,
  bundle: true,
  format: "esm",
  platform: "node",
});
const module = await import(
  "data:application/javascript;base64," +
    Buffer.from(built.outputFiles[0].contents).toString("base64")
);
const srcPhys = module.groundGlassPhysicalCocFragmentShader;
const marker = "void main(){\n  float depth = texture2D(tDepth, vUv).x;";
if (srcPhys.split(marker).length !== 2)
  throw Error("ambiguous physical shader main");
const physical = p[1] + srcPhys.slice(0, srcPhys.indexOf(marker)) + p[2];
const { prep, ...reference } = fixture;
const provenance = {
  ...reference,
  referenceSourceCommit: reference.sourceCommit,
  sourceCommit: execFileSync("git", ["-C", repo, "rev-parse", "HEAD"], {
    encoding: "utf8",
  }).trim(),
  rendererSha: hash(src),
  instrumentationSha: hash(read(instr)),
  tapSha: hash(tap),
  productionPhysicalSourceSha: hash(srcPhys),
  fragmentSha: { depth: hash(d), physical: hash(physical) },
};
for (const k of [
  "rendererSha",
  "instrumentationSha",
  "tapSha",
  "productionPhysicalSourceSha",
])
  if (provenance[k] !== reference[k])
    throw Error("reviewed source SHA mismatch " + k);
fs.writeFileSync(
  path.join(out, "input.json"),
  JSON.stringify({ depth: d, physical, provenance, prep }, null, 2),
);
