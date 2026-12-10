import os from "node:os";
import path from "node:path";
import fs from "node:fs";
import { gzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { runGL } from "./gl.mjs";
const dir = path.resolve(process.argv[2] ?? ".");
const outputDir =
  dir + "/" + (process.env.RUN_NAME ?? process.platform + "-" + process.arch);
fs.mkdirSync(outputDir, { recursive: true });
const pw = createRequire(
  path.resolve(process.env.DEPENDENCY_ROOT ?? process.cwd(), "package.json"),
)("playwright");
const input = JSON.parse(fs.readFileSync(dir + "/input.json"));
const args = input.provenance.launchArgs;
const browser = await pw.chromium.launch({ headless: true, args });
const metadata = {
  kernel: os.release(),
  platform: os.platform(),
  arch: os.arch(),
  browser: browser.version(),
  launchArgs: args,
  source: input.provenance,
  notice:
    "diagnostic only; synthetic scene and affine camera; does not qualify app or establish cause for its witnesses",
};
try {
  const page = await browser.newPage();
  const summary = [];
  const findings = [];
  for (const [W, H] of [
    [655, 524],
    [656, 525],
    [640, 512],
    [653, 523],
    [80, 64],
    [159, 127],
    [37, 31],
  ]) {
    const r = await page.evaluate(runGL, { input, W, H });
    const { reference, outputs, ...info } = r;
    const save = (name, bytes) =>
      fs.writeFileSync(outputDir + "/" + name, bytes);
    save(W + "x" + H + "-gpu.json.gz", gzipSync(JSON.stringify(r)));
    let lines = [
      "variant,rowTop,col,rasterIndex,expectedX,expectedY,depthX,depthY,replayWorldXPixel,replayWorldYPixel,replayDepthX,replayDepthY,worldXMismatch,worldYMismatch,worldZMismatch,signedCoCMismatch,majorMismatch,minorMismatch",
    ];
    for (const [variant, cs] of Object.entries(outputs)) {
      const cref = Object.fromEntries(
          Object.entries(reference).map(([k, s]) => [
            k,
            Buffer.from(s, "base64"),
          ]),
        ),
        ch = Object.fromEntries(
          Object.entries(cs).map(([k, s]) => [k, Buffer.from(s, "base64")]),
        );
      let mismatch = 0,
        pMismatch = 0,
        coordMismatch = 0;
      const channelErrors = Object.fromEntries(
        Object.keys(ch).map((k) => [k, 0]),
      );
      const witnesses = [];
      for (let row = 0; row < 64; row++)
        for (let col = 0; col < 80; col++) {
          const x = Number(((BigInt(col) * 2n + 1n) * BigInt(W)) / 160n),
            y = Number(((127n - BigInt(row) * 2n) * BigInt(H)) / 128n);
          const ix = (63 - row) * 80 + col,
            off = ix * 4;
          const f = (c) => ch[c].readFloatLE(off);
          const id = Math.round(f("depth") * r.divisor) - 1;
          const px = Math.round(((f("worldX") + 1) * W) / 2 - 0.5),
            py = Math.round(((f("worldY") + 1) * H) / 2 - 0.5),
            zid = Math.round(((f("worldZ") - 2) * r.divisor) / 8) - 1;
          let pBad = false,
            m = [];
          for (const k of Object.keys(ch)) {
            const bad = ch[k].readUInt32LE(off) !== cref[k].readUInt32LE(off);
            if (bad) {
              channelErrors[k]++;
              if (k !== "depth") pBad = true;
            }
            if (k !== "depth") m.push(+bad);
          }
          const dBad = id !== y * W + x;
          const cBad = px !== x || py !== y || zid !== y * W + x;
          if (dBad) mismatch++;
          if (pBad) pMismatch++;
          if (cBad) coordMismatch++;
          const a = [
            variant,
            row,
            col,
            ix,
            x,
            y,
            id % W,
            Math.floor(id / W),
            px,
            py,
            zid % W,
            Math.floor(zid / W),
            ...m,
          ];
          lines.push(a.join(","));
          if (
            W === 655 &&
            H === 524 &&
            (col === 18 ||
              ([43, 69, 76, 8].includes(col) && [41, 42, 45, 49].includes(row)))
          )
            witnesses.push(a.slice(1, 12));
        }
      summary.push({
        W,
        H,
        variant,
        depthCoordinateMismatches: mismatch,
        physicalCoordinateMismatches: coordMismatch,
        anyPhysicalChannelMismatches: pMismatch,
        channelErrors,
        witnesses,
      });
    }
    for (const s of summary.filter((s) => s.W === W && s.H === H)) {
      if (
        s.variant === "integer" &&
        (s.depthCoordinateMismatches ||
          s.physicalCoordinateMismatches ||
          s.anyPhysicalChannelMismatches)
      )
        findings.push({
          reason: "integer-coordinate control mismatch",
          W,
          H,
          s,
        });
      if (
        s.variant.startsWith("fault-") &&
        !(s.variant === "fault-half-cell" && W === 80 && H === 64) &&
        (!s.depthCoordinateMismatches ||
          !s.physicalCoordinateMismatches ||
          !s.anyPhysicalChannelMismatches)
      )
        findings.push({ reason: "negative control insensitive", W, H, s });
    }
    Object.assign(metadata, {
      browserAdapter: info.adapter,
      glVersion: info.version,
      subpixelBits: info.subpixelBits,
    });
    save(W + "x" + H + "-cells.csv.gz", gzipSync(lines.join("\n") + "\n"));
    console.log(
      W,
      H,
      info.adapter,
      "reviewed",
      summary.find((s) => s.W === W && s.variant === "reviewed")
        ?.depthCoordinateMismatches,
      "integer",
      summary.find((s) => s.W === W && s.variant === "integer")
        ?.depthCoordinateMismatches,
    );
    fs.writeFileSync(
      outputDir + "/summary.json",
      JSON.stringify({ metadata, findings, results: summary }, null, 2),
    );
  }
  if (findings.length) throw Error(JSON.stringify(findings));
} finally {
  await browser.close();
}
