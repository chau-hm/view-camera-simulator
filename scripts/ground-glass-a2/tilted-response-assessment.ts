import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { gunzipSync } from "node:zlib";
import { deriveTiltedOpticalReference } from "./tilted-reference.mjs";

export const A2_GROUND_GLASS_TILTED_RESPONSE_SCHEMA = "a2-ground-glass-tilted-local-response/v1" as const;
export const A2_GROUND_GLASS_TILTED_RESPONSE_SOURCE_PATHS = Object.freeze({
  html: "src/tests/e2e/fixtures/ground-glass-a2-tilted-response.html",
  harness: "src/tests/e2e/fixtures/ground-glass-a2-tilted-response-harness.ts",
  shaders: "src/render/groundGlassDofShaderSources.ts",
  sharedOptics: "src/render/groundGlassDofShaders.ts",
  bindings: "src/render/groundGlassShaderBindings.ts",
  cocTarget: "src/render/groundGlassCocTarget.ts",
  playwrightSpec: "src/tests/render-quality/e2e/ground-glass-a2-tilted-response.spec.ts",
  assessment: "scripts/ground-glass-a2/tilted-response-assessment.ts",
  opticalReference: "scripts/ground-glass-a2/tilted-reference.mjs",
  acceptanceSpec: "docs/architecture/environment-readiness/a2-tilted-response-spec.md",
  playwrightConfig: "playwright.config.ts",
  qualifiedTestConfig: "playwright.rq3a.config.ts",
  packageManifest: "package.json",
  dependencyLockfile: "package-lock.json",
});
const CURRENT_EQUIVALENCE_PATHS = [
  "src/tests/e2e/fixtures/ground-glass-a2-tilted-response.html",
  "src/tests/e2e/fixtures/ground-glass-a2-tilted-response-harness.ts",
  "src/render/groundGlassDofShaderSources.ts",
  "src/render/groundGlassDofShaders.ts",
  "src/render/groundGlassShaderBindings.ts",
  "src/render/groundGlassCocTarget.ts",
  "scripts/ground-glass-a2/tilted-reference.mjs",
  "playwright.config.ts",
  "playwright.rq3a.config.ts",
  "package.json",
  "package-lock.json",
] as const;
const TILT_PROFILE = {
  width: 512, height: 384, filmW: 127, filmH: 95.25, focal: 150,
  focus: 400, object: 450, aperture: 4, angle: 6.6 * Math.PI / 180,
  near: 0.01, sampleX: 256, sampleY: 192, roiX0: 224, roiX1: 288,
  maxRadiusPx: 16, samples: 32,
} as const;
type TiltVariant = "candidate" | "excessiveBlur" | "zeroBlur" | "restored";
type TiltPolicyRecord = {
  policyId: string; clip: { nearM: number; farM: number };
  camera: { nearM: number; farM: number; projectionMatrixElements: number[]; inverseProjectionMatrixElements: number[]; worldMatrixElements: number[] };
  shaderClipUniforms: { coc: { nearM: number; farM: number }; gather: { nearM: number; farM: number } };
  renderer: { backend: string; name: string };
  depthAttachment: {
    format: string; bits: number; witness: string; configuredType: string; objectType: string;
    sampledDepthProbe: { format: string; encoding: string; code24: number; bytes: number[]; numericalAllowanceCodes: number };
  };
  cocStorage: { format: string; textureType: string; componentType: string; channelBits: number[]; framebufferComplete: boolean; readbackEncoding: string; orientationEncoding: string };
  fixture: Record<string, unknown>;
  sourcePixels: string;
  finalPixels: Record<TiltVariant, string>;
  cocHalfBits: Record<TiltVariant, string>;
};
type TiltObservation = {
  schema: string;
  producer: { sourceCommit: string; transformVersion: string; sourceDigests: Record<string, string> };
  policyOrder: string[];
  policies: { legacy: TiltPolicyRecord; extended: TiltPolicyRecord };
};
export type A2GroundGlassTiltedResponseObservation = TiltObservation;
type GitTreeEntry = { mode: string; object: string };
const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);
const gitText = (args: string[]): string => execFileSync("git", args, { encoding: "utf8" }).trim();
const gitBytes = (commit: string, path: string): Buffer => execFileSync("git", ["show", `${commit}:${path}`]);
const gitTreeEntry = (commit: string, path: string): GitTreeEntry | null => {
  const row = gitText(["ls-tree", commit, "--", path]);
  const match = /^(\d{6}) blob ([a-f0-9]{40})\t/.exec(row);
  return match ? { mode: match[1]!, object: match[2]! } : null;
};
const digest = (bytes: Uint8Array): string => createHash("sha256").update(bytes).digest("hex");

/** Verify the immutable capture-time Git bytes and the rendering inputs against this checkout. */
export const verifyA2GroundGlassTiltedResponseProducer = (input: unknown) => {
  const issues: string[] = [];
  if (!isRecord(input) || typeof input.sourceCommit !== "string" || !/^[a-f0-9]{40}$/.test(input.sourceCommit) ||
      typeof input.transformVersion !== "string" || !isRecord(input.sourceDigests)) {
    return Object.freeze({ accepted: false, issues: Object.freeze(["invalid-producer-identity"]) });
  }
  const sourceCommit = input.sourceCommit;
  const expectedNames = Object.keys(A2_GROUND_GLASS_TILTED_RESPONSE_SOURCE_PATHS).sort();
  const observedNames = Object.keys(input.sourceDigests).sort();
  if (expectedNames.join("\n") !== observedNames.join("\n")) issues.push("producer-source-digest-inventory-mismatch");
  let currentHead = "";
  try {
    currentHead = gitText(["rev-parse", "--verify", "HEAD^{commit}"]);
    const canonical = gitText(["rev-parse", "--verify", `${sourceCommit}^{commit}`]);
    if (canonical !== sourceCommit) issues.push("capture-source-commit-is-not-canonical");
    execFileSync("git", ["merge-base", "--is-ancestor", sourceCommit, currentHead], { stdio: "ignore" });
  } catch {
    issues.push("capture-source-commit-missing-or-not-ancestor");
  }

  const digestByName = input.sourceDigests;
  for (const [name, path] of Object.entries(A2_GROUND_GLASS_TILTED_RESPONSE_SOURCE_PATHS)) {
    const claimed = digestByName[name];
    if (typeof claimed !== "string" || !/^[a-f0-9]{64}$/.test(claimed)) {
      issues.push(`invalid-source-digest:${name}`);
      continue;
    }
    try {
      if (digest(gitBytes(sourceCommit, path)) !== claimed) issues.push(`capture-source-digest-mismatch:${name}`);
      if (!gitTreeEntry(sourceCommit, path)) issues.push(`capture-source-path-missing:${name}`);
    } catch {
      issues.push(`capture-source-path-unavailable:${name}`);
    }
  }

  if (currentHead) {
    for (const path of CURRENT_EQUIVALENCE_PATHS) {
      try {
        const captured = gitTreeEntry(sourceCommit, path);
        const current = gitTreeEntry(currentHead, path);
        if (!captured || !current || captured.mode !== current.mode || captured.object !== current.object) {
          issues.push(`current-source-equivalence-mismatch:${path}`);
        }
      } catch {
        issues.push(`current-source-equivalence-unavailable:${path}`);
      }
    }
  }
  return Object.freeze({ accepted: issues.length === 0, issues: Object.freeze(issues), sourceCommit, currentHead });
};

export type A2TiltedOpticalSample = Readonly<{
  x: number;
  channels: readonly number[];
  expectedSignedCoCDiameterMm: number;
  expectedMajorRadiusMm: number;
  expectedMinorRadiusMm: number;
}>;

/** Validate decoded RGBA16F optical fields without sorting malformed major/minor axes. */
export const assessA2TiltedStoredOpticalSamples = (
  samples: readonly A2TiltedOpticalSample[], cocToleranceMm: number, radiusToleranceMm: number,
) => {
  const issues: string[] = [];
  const inputSamples: readonly unknown[] = Array.isArray(samples) ? samples : [];
  let maxCoc = 0, maxMajor = 0, maxMinor = 0;
  if (inputSamples.length !== TILT_PROFILE.roiX1 - TILT_PROFILE.roiX0) {
    issues.push("incomplete-optical-roi-samples");
  }
  if (![cocToleranceMm, radiusToleranceMm].every(Number.isFinite) || cocToleranceMm <= 0 || radiusToleranceMm <= 0) {
    issues.push("invalid-optical-tolerance");
  }
  for (const [sampleIndex, sample] of inputSamples.entries()) {
    if (!isRecord(sample)) {
      issues.push("incomplete-optical-channel-sample");
      continue;
    }
    const pixelX = Number.isInteger(sample.x) ? sample.x as number : Number.NaN;
    if (!Number.isInteger(pixelX) || !Array.isArray(sample.channels) || sample.channels.length !== 4) {
      issues.push(`incomplete-optical-channel-sample:${String(sample.x)}`);
      continue;
    }
    if (pixelX !== TILT_PROFILE.roiX0 + sampleIndex) issues.push(`unexpected-optical-roi-pixel:${pixelX}`);
    const channels = sample.channels as number[];
    const [signedCoc, majorRadius, minorRadius, encodedOrientation] = channels;
    const expectedSigned = sample.expectedSignedCoCDiameterMm as number;
    const expectedMajor = sample.expectedMajorRadiusMm as number;
    const expectedMinor = sample.expectedMinorRadiusMm as number;
    if (![signedCoc, majorRadius, minorRadius, encodedOrientation,
      expectedSigned, expectedMajor, expectedMinor].every(Number.isFinite)) {
      issues.push(`nonfinite-optical-field:${pixelX}`);
      continue;
    }
    if (majorRadius! < 0 || minorRadius! < 0) issues.push(`negative-footprint-radius:${pixelX}`);
    if (expectedMajor < 0 || expectedMinor < 0) issues.push(`invalid-independent-footprint-radius:${pixelX}`);
    if (majorRadius! < minorRadius!) issues.push(`stored-footprint-axis-order-invalid:${pixelX}`);
    const decodedOrientation = encodedOrientation! * Math.PI;
    if (encodedOrientation! < 0 || encodedOrientation! > 1 || !Number.isFinite(decodedOrientation) ||
        decodedOrientation < 0 || decodedOrientation > Math.PI) {
      issues.push(`stored-orientation-outside-encoding-domain:${pixelX}`);
    }

    maxCoc = Math.max(maxCoc, Math.abs(signedCoc! - expectedSigned));
    maxMajor = Math.max(maxMajor, Math.abs(majorRadius! - expectedMajor));
    maxMinor = Math.max(maxMinor, Math.abs(minorRadius! - expectedMinor));
  }
  if (![maxCoc, maxMajor, maxMinor].every(Number.isFinite)) issues.push("nonfinite-accumulated-optical-error");
  if (maxCoc > cocToleranceMm) issues.push("signed-coc-outside-independent-1-16-pixel-limit");
  if (maxMajor > radiusToleranceMm) issues.push("major-radius-outside-independent-1-32-pixel-limit");
  if (maxMinor > radiusToleranceMm) issues.push("minor-radius-outside-independent-1-32-pixel-limit");
  return Object.freeze({ accepted: issues.length === 0, issues: Object.freeze(issues), maxCoc, maxMajor, maxMinor });
};

export const assessA2TiltedStorageMetadata = (storage: unknown): readonly string[] => {
  const issues: string[] = [];
  if (!isRecord(storage)) return Object.freeze(["missing-coc-storage-metadata"]);
  if (storage.format !== "half-float-mm" || storage.textureType !== "THREE.HalfFloatType" ||
      storage.componentType !== "FLOAT" || storage.framebufferComplete !== true ||
      storage.readbackEncoding !== "native RGBA16F U16 half bits" ||
      storage.orientationEncoding !== "normalized-radians-modulo-pi-alpha") {
    issues.push("actual-coc-storage-contract-mismatch");
  }
  const channelBits = storage.channelBits;
  if (!Array.isArray(channelBits) || channelBits.length !== 4 ||
      ![0, 1, 2, 3].every((index) => channelBits[index] === 16)) {
    issues.push("incomplete-or-contradictory-rgba16f-channel-metadata");
  }
  return Object.freeze(issues);
};

export const assessA2TiltedFaultRejection = (
  fault: "excessiveBlur" | "zeroBlur", issues: readonly string[],
): readonly string[] => {
  const failures: string[] = [];
  if (fault === "excessiveBlur") {
    if (!issues.some((issue) => issue === "major-radius-outside-independent-1-32-pixel-limit" ||
        issue === "minor-radius-outside-independent-1-32-pixel-limit")) {
      failures.push("excessive-fault-missing-physical-footprint-rejection");
    }
    if (!issues.includes("local-response-outside-independent-source-row-contract")) failures.push("excessive-fault-missing-local-response-rejection");
  } else if (!issues.includes("local-response-outside-independent-source-row-contract")) {
    failures.push("zero-blur-fault-missing-local-response-rejection");
  }
  return Object.freeze(failures);
};

export const assessA2TiltedDepthProbe = (probe: unknown, expectedDepthCode: number) => {
  const issues: string[] = [];
  if (!Number.isInteger(expectedDepthCode) || expectedDepthCode < 0 || expectedDepthCode > 0xffffff) {
    issues.push("invalid-independent-depth-code");
  }
  if (!isRecord(probe) || probe.format !== "rgb24-encoded-normalized-depth" ||
      probe.encoding !== "rounded-depth24-to-rgb8-unorm" || probe.numericalAllowanceCodes !== 3 ||
      !Number.isInteger(probe.code24) || !Array.isArray(probe.bytes) || probe.bytes.length !== 4 ||
      probe.bytes.some((byte) => !Number.isInteger(byte) || byte < 0 || byte > 255)) {
    return Object.freeze({ accepted: false, issues: Object.freeze(["invalid-rgb24-sampled-depth-probe"]),
      expectedCode24: expectedDepthCode, sampledProbeCode24: Number.NaN, numericalAllowanceCodes: 3 });
  }
  const bytes = probe.bytes as number[];
  const packedCode = bytes[0]! * 65536 + bytes[1]! * 256 + bytes[2]!;
  if (bytes[3] !== 255 || probe.code24 !== packedCode) issues.push("sampled-depth-probe-byte-code-mismatch");
  if (Math.abs(packedCode - expectedDepthCode) > 3) issues.push("sampled-depth-probe-contradicts-independent-surface");
  return Object.freeze({ accepted: issues.length === 0, issues: Object.freeze(issues), expectedCode24: expectedDepthCode, sampledProbeCode24: packedCode, numericalAllowanceCodes: 3 });
};

export const isA2TiltedResponsePolicyRecord = (value: unknown): value is TiltPolicyRecord => {
  if (!isRecord(value) || !isRecord(value.clip) || !isRecord(value.camera) || !isRecord(value.shaderClipUniforms) ||
      !isRecord(value.shaderClipUniforms.coc) || !isRecord(value.shaderClipUniforms.gather) ||
      !isRecord(value.renderer) || !isRecord(value.depthAttachment) ||
      !isRecord(value.depthAttachment.sampledDepthProbe) ||
      !isRecord(value.cocStorage) || !isRecord(value.fixture) || !isRecord(value.finalPixels) || !isRecord(value.cocHalfBits)) return false;
  const finalPixels = value.finalPixels;
  const cocHalfBits = value.cocHalfBits;
  const sampledDepthProbe = value.depthAttachment.sampledDepthProbe;
  if (typeof value.sourcePixels !== "string" ||
      !["candidate", "excessiveBlur", "zeroBlur", "restored"].every((variant) =>
        typeof finalPixels[variant] === "string" && typeof cocHalfBits[variant] === "string")) return false;
  if (!Array.isArray(value.camera.projectionMatrixElements) || !Array.isArray(value.camera.inverseProjectionMatrixElements) ||
      !Array.isArray(value.camera.worldMatrixElements) || !Array.isArray(sampledDepthProbe.bytes) ||
      !Array.isArray(value.cocStorage.channelBits)) return false;
  return true;
};

const unpackTilt = (value: string, bytes: number): Uint8Array => {
  if (typeof value !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) throw new Error("invalid encoded buffer");
  const raw = gunzipSync(Buffer.from(value, "base64"));
  if (raw.byteLength !== bytes) throw new Error("unexpected buffer size");
  return new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
};
const tiltMatVec = (m: number[], v: number[]): number[] => Array.from({ length: 4 }, (_, r) =>
  m[r]! * v[0]! + m[4 + r]! * v[1]! + m[8 + r]! * v[2]! + m[12 + r]! * v[3]!);
const tiltRayHit = (policy: TiltPolicyRecord, px: number, py: number) => {
  const d = TILT_PROFILE, inv = policy.camera.inverseProjectionMatrixElements, world = policy.camera.worldMatrixElements;
  const clipX = 2 * (px + 0.5) / d.width - 1, clipY = 2 * (py + 0.5) / d.height - 1;
  const view = tiltMatVec(inv, [clipX, clipY, 0, 1]);
  if (!Number.isFinite(view[3]) || Math.abs(view[3]!) < 1e-10) throw new Error("invalid pixel-center ray");
  const direction0 = tiltMatVec(world, [view[0]! / view[3]!, view[1]! / view[3]!, view[2]! / view[3]!, 0]);
  const length = Math.hypot(direction0[0]!, direction0[1]!, direction0[2]!);
  const direction = { x: direction0[0]! / length, y: direction0[1]! / length, z: direction0[2]! / length };
  const sin = Math.sin(d.angle), cos = Math.cos(d.angle);
  const dot = direction.y * sin + direction.z * cos;
  if (!(dot > 1e-6)) throw new Error("pixel-center ray misses the fixed plane");
  const origin = { x: world[12]!, y: world[13]!, z: world[14]! };
  const distance = (d.object - origin.y * sin - origin.z * cos) / dot;
  return { x: origin.x + direction.x * distance, y: origin.y + direction.y * distance, z: origin.z + direction.z * distance };
};
const tiltRef = (p: { x: number; y: number; z: number }) => {
  const a = TILT_PROFILE.angle, sin = Math.sin(a), cos = Math.cos(a);
  return deriveTiltedOpticalReference({
    pointWorldMm: p, lensCenterWorldMm: { x: 0, y: 0, z: 0 },
    lensNormalWorldUnit: { x: 0, y: sin, z: cos },
    apertureBasisXWorldUnit: { x: 1, y: 0, z: 0 },
    apertureBasisYWorldUnit: { x: 0, y: cos, z: -sin },
    filmPointWorldMm: { x: 0, y: 0, z: -240 },
    filmNormalWorldUnit: { x: 0, y: 0, z: 1 },
    filmBasisXWorldUnit: { x: 1, y: 0, z: 0 },
    filmBasisYWorldUnit: { x: 0, y: 1, z: 0 },
    focalLengthMm: TILT_PROFILE.focal, apertureFNumber: TILT_PROFILE.aperture,
  });
};
const tiltHalf = (bytes: Uint8Array, x: number, y: number, channel: number): number => {
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const bits = data.getUint16((y * TILT_PROFILE.width + x) * 8 + channel * 2, true);
  const sign = bits & 0x8000 ? -1 : 1, exp = (bits >>> 10) & 31, mantissa = bits & 1023;
  if (exp === 0) return sign * Math.pow(2, -14) * mantissa / 1024;
  if (exp === 31) return mantissa ? Number.NaN : sign * Infinity;
  return sign * Math.pow(2, exp - 15) * (1 + mantissa / 1024);
};
const tiltLum = (bytes: Uint8Array, x: number, y: number): number => {
  const i = (y * TILT_PROFILE.width + x) * 4;
  return 0.2126 * bytes[i]! + 0.7152 * bytes[i + 1]! + 0.0722 * bytes[i + 2]!;
};
const tiltStd = (values: number[]): number => {
  if (values.length === 0 || values.some((value) => !Number.isFinite(value))) return Number.NaN;
  const mean = values.reduce((s, v) => s + v, 0) / values.length;
  const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length;
  return Number.isFinite(variance) && variance >= 0 ? Math.sqrt(variance) : Number.NaN;
};
const tiltModelRatio = (row: number[], ref: ReturnType<typeof tiltRef>, radiusFactor = 1): number => {
  const d = TILT_PROFILE, angle = ref.orientationRad;
  const majX = Math.cos(angle) * ref.majorRadiusMm * radiusFactor * d.width / d.filmW;
  const majY = -Math.sin(angle) * ref.majorRadiusMm * radiusFactor * d.height / d.filmH;
  const minX = -Math.sin(angle) * ref.minorRadiusMm * radiusFactor * d.width / d.filmW;
  const minY = -Math.cos(angle) * ref.minorRadiusMm * radiusFactor * d.height / d.filmH;
  const extent = Math.max(Math.hypot(majX, majY), Math.hypot(minX, minY));
  const scale = extent > d.maxRadiusPx ? d.maxRadiusPx / extent : 1;
  const source = row.slice(d.roiX0, d.roiX1);
  const gathered = source.map((_, i) => {
    const x = d.roiX0 + i;
    let sum = row[x]!;
    for (let j = 0; j < d.samples; j += 1) {
      const radial = Math.sqrt((j + 0.5) / d.samples), phi = (j + 0.5) * 2.39996323;
      const dx = radial * (Math.cos(phi) * majX + Math.sin(phi) * minX) * scale;
      const sx = Math.max(0, Math.min(d.width - 1, Math.floor(x + 0.5 + dx)));
      sum += row[sx]!;
    }
    return sum / (d.samples + 1);
  });
  return tiltStd(gathered) / tiltStd(source);
};
const tiltEqual = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((v, i) => v === b[i]);
const tiltIssue = (items: string[], value: string): void => { items.push(value); };

const evaluateTiltPolicy = (policy: TiltPolicyRecord, key: "legacy" | "extended") => {
  const d = TILT_PROFILE, issues: string[] = [];
  const expectedFar = key === "legacy" ? 13.53 : 18;
  const expectedId = key === "legacy" ? "legacy-0.01-13.53m" : "extended-0.01-18m";
  if (policy.policyId !== expectedId || policy.clip.nearM !== 0.01 || policy.clip.farM !== expectedFar ||
      policy.camera.nearM !== 0.01 || policy.camera.farM !== expectedFar) tiltIssue(issues, "clip-policy-metadata-mismatch");
  if (policy.shaderClipUniforms.coc.nearM !== 0.01 || policy.shaderClipUniforms.coc.farM !== expectedFar ||
      policy.shaderClipUniforms.gather.nearM !== 0.01 || policy.shaderClipUniforms.gather.farM !== expectedFar) tiltIssue(issues, "shader-clip-uniform-mismatch");
  if (policy.renderer.backend !== "webgl2") tiltIssue(issues, "actual-execution-api-is-not-webgl2");
  if (policy.depthAttachment.format !== "DEPTH_COMPONENT24" || policy.depthAttachment.bits !== 24 ||
      policy.depthAttachment.witness !== "FRAMEBUFFER_ATTACHMENT_DEPTH_SIZE" ||
      policy.depthAttachment.configuredType !== "THREE.UnsignedIntType" || policy.depthAttachment.objectType !== "TEXTURE") {
    tiltIssue(issues, "runtime-depth-attachment-is-not-verified-d24");
  }
  issues.push(...assessA2TiltedStorageMetadata(policy.cocStorage));
  const p = policy.camera.projectionMatrixElements, inv = policy.camera.inverseProjectionMatrixElements;
  const world = policy.camera.worldMatrixElements;
  const expectedWorld = [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1];
  if (world.length !== 16 || world.some((v, i) => !Number.isFinite(v) || Math.abs(v - expectedWorld[i]!) > 2e-8)) {
    tiltIssue(issues, "camera-pose-does-not-match-locked-forward-axis");
  }
  if (p.length !== 16 || inv.length !== 16 || !p.every(Number.isFinite) || !inv.every(Number.isFinite)) {
    tiltIssue(issues, "invalid-projection-inverse-pair");
  } else {
    const product = Array.from({ length: 16 }, (_, index) => {
      const col = Math.floor(index / 4), row = index % 4;
      return Array.from({ length: 4 }, (_, k) => p[k * 4 + row]! * inv[col * 4 + k]!).reduce((a, b) => a + b, 0);
    });
    if (product.some((v, i) => Math.abs(v - (i % 5 === 0 ? 1 : 0)) > 2e-6)) tiltIssue(issues, "projection-inverse-product-invalid");
    const fovY = 2 * Math.atan(d.filmH / (2 * 240)), tanY = Math.tan(fovY / 2);
    if (Math.abs(p[0]! - 1 / (tanY * d.width / d.height)) > 2e-7 ||
        Math.abs(p[5]! - 1 / tanY) > 2e-7 ||
        Math.abs(p[10]! + (expectedFar + 0.01) / (expectedFar - 0.01)) > 2e-7 ||
        Math.abs(p[14]! + (2 * expectedFar * 0.01) / (expectedFar - 0.01)) > 2e-7 ||
        Math.abs(p[11]! + 1) > 2e-7 || Math.abs(p[15]!) > 2e-7) tiltIssue(issues, "projection-does-not-match-locked-film-clip");
  }
  const f = policy.fixture;
  if (f.widthPx !== d.width || f.heightPx !== d.height || f.filmWidthMm !== d.filmW || f.filmHeightMm !== d.filmH ||
      f.focalLengthMm !== d.focal || f.fNumber !== d.aperture || f.focusDistanceMm !== d.focus ||
      f.objectDistanceMm !== d.object || f.pixelX !== d.sampleX || f.pixelY !== d.sampleY ||
      f.rasterOrigin !== "webgl-bottom-left" || f.patternCyclesAcrossPlane !== 24 ||
      f.sourcePitchXmm !== d.filmW / d.width || f.sourcePitchYmm !== d.filmH / d.height) {
    tiltIssue(issues, "fixture-profile-or-film-mapping-mismatch");
  }
  const source = unpackTilt(policy.sourcePixels, d.width * d.height * 4);
  const finals = {} as Record<TiltVariant, Uint8Array>;
  const cocs = {} as Record<TiltVariant, Uint8Array>;
  for (const name of ["candidate", "excessiveBlur", "zeroBlur", "restored"] as const) {
    finals[name] = unpackTilt(policy.finalPixels[name], d.width * d.height * 4);
    cocs[name] = unpackTilt(policy.cocHalfBits[name], d.width * d.height * 8);
  }
  const sourceRow = Array.from({ length: d.width }, (_, x) => tiltLum(source, x, d.sampleY));
  const sourceContrast = tiltStd(sourceRow.slice(d.roiX0, d.roiX1));
  if (!Number.isFinite(sourceContrast) || sourceContrast < 50) tiltIssue(issues, "source-texture-contrast-below-minimum");
  const point = tiltRayHit(policy, d.sampleX, d.sampleY);
  const ref = tiltRef(point);
  const pitch = Math.min(d.filmW / d.width, d.filmH / d.height);
  const cocTolerance = pitch / 16, radiusTolerance = pitch / 32;
  const candidateRatio = tiltModelRatio(sourceRow, ref);
  const excessiveRatio = tiltModelRatio(sourceRow, ref, 3);
  const responseAllowance = 0.51 / sourceContrast;
  if (![candidateRatio, excessiveRatio, responseAllowance].every(Number.isFinite) || responseAllowance <= 0) {
    tiltIssue(issues, "nonfinite-independent-local-response-metric");
  }
  if (candidateRatio - responseAllowance <= 1 && candidateRatio + responseAllowance >= 1) tiltIssue(issues, "zero-blur-not-separable-before-capture");
  if (Math.abs(candidateRatio - excessiveRatio) <= 2 * responseAllowance) tiltIssue(issues, "excessive-footprint-not-separable-before-capture");

  const rowRefs = Array.from({ length: d.roiX1 - d.roiX0 }, (_, i) => {
    const x = d.roiX0 + i;
    return { x, ref: tiltRef(tiltRayHit(policy, x, d.sampleY)) };
  });
  const radiusMajorDrift = Math.max(...rowRefs.map((v) => Math.abs(v.ref.majorRadiusMm - ref.majorRadiusMm)));
  const radiusMinorDrift = Math.max(...rowRefs.map((v) => Math.abs(v.ref.minorRadiusMm - ref.minorRadiusMm)));
  if (![radiusMajorDrift, radiusMinorDrift].every(Number.isFinite)) tiltIssue(issues, "nonfinite-optical-field-drift");
  if (radiusMajorDrift > radiusTolerance || radiusMinorDrift > radiusTolerance) tiltIssue(issues, "optical-field-drift-exceeds-roi-tolerance");

  const near = policy.clip.nearM * 1000, far = policy.clip.farM * 1000, z = point.z;
  const depth01 = far / (far - near) - far * near / ((far - near) * z);
  const expectedDepthCode = Math.round(depth01 * 0xffffff);
  const depthProbe = assessA2TiltedDepthProbe(policy.depthAttachment.sampledDepthProbe, expectedDepthCode);
  issues.push(...depthProbe.issues);

  const variantDecisions = {} as Record<TiltVariant, { accepted: boolean; issues: string[]; signedCoCDiameterMm: number; majorRadiusMm: number; minorRadiusMm: number; localContrastRatio: number }>;
  for (const name of ["candidate", "excessiveBlur", "zeroBlur", "restored"] as const) {
    const variantIssues: string[] = [];
    const opticalSamples = rowRefs.map((row) => ({
      x: row.x,
      channels: [0, 1, 2, 3].map((channel) => tiltHalf(cocs[name], row.x, d.sampleY, channel)),
      expectedSignedCoCDiameterMm: row.ref.signedCoCDiameterMm,
      expectedMajorRadiusMm: row.ref.majorRadiusMm,
      expectedMinorRadiusMm: row.ref.minorRadiusMm,
    }));
    const opticalAssessment = assessA2TiltedStoredOpticalSamples(opticalSamples, cocTolerance, radiusTolerance);
    variantIssues.push(...opticalAssessment.issues);
    const center = [0, 1, 2, 3].map((channel) => tiltHalf(cocs[name], d.sampleX, d.sampleY, channel));
    if (![center[0], center[1], center[2], center[3]].every(Number.isFinite) || center[1]! < 0 || center[2]! < 0 ||
        center[1]! < center[2]! || center[3]! < 0 || center[3]! > 1) variantIssues.push("half-float-stored-optical-fields-invalid");
    const localRatio = sourceContrast > 0
      ? tiltStd(Array.from({ length: d.roiX1 - d.roiX0 }, (_, i) => tiltLum(finals[name], d.roiX0 + i, d.sampleY))) / sourceContrast
      : Number.NaN;
    if (!Number.isFinite(localRatio) || Math.abs(localRatio - candidateRatio) > responseAllowance) {
      variantIssues.push("local-response-outside-independent-source-row-contract");
    }
    variantDecisions[name] = {
      accepted: variantIssues.length === 0, issues: variantIssues,
      signedCoCDiameterMm: center[0]!, majorRadiusMm: Math.max(center[1]!, center[2]!),
      minorRadiusMm: Math.min(center[1]!, center[2]!), localContrastRatio: localRatio,
    };
  }
  if (!variantDecisions.candidate.accepted) tiltIssue(issues, "production-candidate-not-qualified");
  issues.push(...assessA2TiltedFaultRejection("excessiveBlur", variantDecisions.excessiveBlur.issues));
  issues.push(...assessA2TiltedFaultRejection("zeroBlur", variantDecisions.zeroBlur.issues));
  if (!variantDecisions.restored.accepted) tiltIssue(issues, "restored-production-not-qualified");
  if (!tiltEqual(finals.candidate, finals.restored) || !tiltEqual(cocs.candidate, cocs.restored)) {
    tiltIssue(issues, "restored-buffers-differ-from-production-candidate");
  }
  return Object.freeze({
    accepted: issues.length === 0 && variantDecisions.candidate.accepted &&
      !variantDecisions.excessiveBlur.accepted && !variantDecisions.zeroBlur.accepted &&
      variantDecisions.restored.accepted,
    issues: Object.freeze(issues),
    reference: Object.freeze({
      witnessPointWorldMm: Object.freeze(point),
      signedCoCDiameterMm: ref.signedCoCDiameterMm,
      majorRadiusMm: ref.majorRadiusMm, minorRadiusMm: ref.minorRadiusMm,
      diameterToleranceMm: cocTolerance, radiusToleranceMm: radiusTolerance,
      localContrastRatio: candidateRatio, localContrastRatioAllowance: responseAllowance,
      excessiveFaultContrastRatio: excessiveRatio, sourceContrast,
      sampledDepthProbeCode24Expected: expectedDepthCode, sampledDepthProbeCode24Observed: depthProbe.sampledProbeCode24,
      maximumMajorRadiusDriftMm: radiusMajorDrift, maximumMinorRadiusDriftMm: radiusMinorDrift,
    }),
    variants: Object.freeze(variantDecisions),
  });
};

export const evaluateA2GroundGlassTiltedResponseObservation = (input: unknown) => {
  const issues: string[] = [];
  if (!isRecord(input)) return Object.freeze({ accepted: false, issues: Object.freeze(["missing-observation"]) });
  try {
    const observation = input as unknown as TiltObservation;
    if (observation.schema !== A2_GROUND_GLASS_TILTED_RESPONSE_SCHEMA) tiltIssue(issues, "unsupported-schema");
    if (!isRecord(observation.producer)) return Object.freeze({ accepted: false, issues: Object.freeze(["missing-producer-identity"]) });
    if (observation.producer.transformVersion !== "a2-tilted-local-response-fixed-profile-v1") tiltIssue(issues, "invalid-producer-identity");
    const producer = verifyA2GroundGlassTiltedResponseProducer(observation.producer);
    issues.push(...producer.issues);
    if (!Array.isArray(observation.policyOrder) || observation.policyOrder.join(",") !== "legacy,extended") {
      tiltIssue(issues, "unexpected-policy-order");
    }
    if (!isRecord(observation.policies) || !isA2TiltedResponsePolicyRecord(observation.policies.legacy) ||
        !isA2TiltedResponsePolicyRecord(observation.policies.extended)) {
      return Object.freeze({ accepted: false, issues: Object.freeze([...issues, "missing-or-malformed-policy-observation"]) });
    }
    const legacy = evaluateTiltPolicy(observation.policies.legacy, "legacy");
    const extended = evaluateTiltPolicy(observation.policies.extended, "extended");
    for (const decision of [legacy, extended]) for (const issue of decision.issues) tiltIssue(issues, issue);
    if (!tiltEqual(
      unpackTilt(observation.policies.legacy.sourcePixels, TILT_PROFILE.width * TILT_PROFILE.height * 4),
      unpackTilt(observation.policies.extended.sourcePixels, TILT_PROFILE.width * TILT_PROFILE.height * 4),
    )) tiltIssue(issues, "matched-policy-source-buffers-differ");
    return Object.freeze({
      accepted: issues.length === 0 && legacy.accepted && extended.accepted,
      issues: Object.freeze(issues),
      producer: Object.freeze(producer),
      policies: Object.freeze({ legacy, extended }),
    });
  } catch {
    return Object.freeze({ accepted: false, issues: Object.freeze([...issues, "malformed-or-incomplete-tilted-observation"]) });
  }
};
