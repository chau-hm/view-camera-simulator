import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import {
  A2_GROUND_GLASS_TILTED_RESPONSE_SOURCE_PATHS,
  assessA2TiltedDepthProbe,
  assessA2TiltedFaultRejection,
  assessA2TiltedStorageMetadata,
  assessA2TiltedStoredOpticalSamples,
  evaluateA2GroundGlassTiltedResponseObservation,
  isA2TiltedResponsePolicyRecord,
  verifyA2GroundGlassTiltedResponseProducer,
  type A2TiltedOpticalSample,
} from "../../../scripts/ground-glass-a2/tilted-response-assessment.ts";

const gitText = (args: string[]) => execFileSync("git", args, { encoding: "utf8" }).trim();
const gitBytes = (commit: string, path: string) => execFileSync("git", ["show", `${commit}:${path}`]);
const digest = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const validOpticalSamples = (): A2TiltedOpticalSample[] => Array.from({ length: 64 }, (_, index) => ({
  x: 224 + index,
  channels: [2.229927269, 1.118643371, 1.111296002, 3.137085988 / Math.PI],
  expectedSignedCoCDiameterMm: 2.229927269,
  expectedMajorRadiusMm: 1.118643371,
  expectedMinorRadiusMm: 1.111296002,
}));

const validStorage = {
  format: "half-float-mm",
  textureType: "THREE.HalfFloatType",
  componentType: "FLOAT",
  channelBits: [16, 16, 16, 16],
  framebufferComplete: true,
  readbackEncoding: "native RGBA16F U16 half bits",
  orientationEncoding: "normalized-radians-modulo-pi-alpha",
};

const currentProducer = () => {
  const sourceCommit = gitText(["rev-parse", "HEAD^{commit}"]);
  const sourceDigests = Object.fromEntries(Object.keys(A2_GROUND_GLASS_TILTED_RESPONSE_SOURCE_PATHS)
    .map((key) => [key, digest(gitBytes(sourceCommit, A2_GROUND_GLASS_TILTED_RESPONSE_SOURCE_PATHS[key as keyof typeof A2_GROUND_GLASS_TILTED_RESPONSE_SOURCE_PATHS]))]));
  return { sourceCommit, transformVersion: "a2-tilted-local-response-fixed-profile-v1", sourceDigests };
};

describe("A2 tilted response evidence integrity", () => {
  it("rejects NaN at a noncentral ROI pixel instead of allowing max accumulation to pass", () => {
    const samples = validOpticalSamples();
    samples[37] = { ...samples[37]!, channels: [Number.NaN, 1.118643371, 1.111296002, 0.9986] };
    const result = assessA2TiltedStoredOpticalSamples(samples, 127 / 512 / 16, 127 / 512 / 32);
    expect(result.accepted).toBe(false);
    expect(result.issues).toContain("nonfinite-optical-field:261");
    expect(result.issues).not.toContain("nonfinite-accumulated-optical-error");
    const infinite = validOpticalSamples();
    infinite[52] = { ...infinite[52]!, channels: [2.2299, 1.1186, 1.1113, Number.POSITIVE_INFINITY] };
    expect(assessA2TiltedStoredOpticalSamples(infinite, 0.015503, 0.007751).issues)
      .toContain("nonfinite-optical-field:276");
  });

  it("rejects negative, reversed, and nonfinite orientation channels in every ROI sample", () => {
    const reversed = validOpticalSamples();
    reversed[9] = { ...reversed[9]!, channels: [2.2299, 1.1, 1.12, 0.4] };
    expect(assessA2TiltedStoredOpticalSamples(reversed, 0.015503, 0.007751).issues)
      .toContain("stored-footprint-axis-order-invalid:233");

    const negative = validOpticalSamples();
    negative[12] = { ...negative[12]!, channels: [2.2299, -0.1, 0.05, 0.4] };
    expect(assessA2TiltedStoredOpticalSamples(negative, 0.015503, 0.007751).issues)
      .toContain("negative-footprint-radius:236");

    const badOrientation = validOpticalSamples();
    badOrientation[41] = { ...badOrientation[41]!, channels: [2.2299, 1.1186, 1.1113, 1.01] };
    expect(assessA2TiltedStoredOpticalSamples(badOrientation, 0.015503, 0.007751).issues)
      .toContain("stored-orientation-outside-encoding-domain:265");
  });

  it("rejects missing ROI samples and prevents nonfinite fields from bypassing maxima", () => {
    const incomplete = validOpticalSamples().slice(0, 63);
    expect(assessA2TiltedStoredOpticalSamples(incomplete, 0.015503, 0.007751).issues)
      .toContain("incomplete-optical-roi-samples");
    const malformed = validOpticalSamples();
    malformed[0] = { ...malformed[0]!, expectedMajorRadiusMm: Number.NaN };
    const malformedResult = assessA2TiltedStoredOpticalSamples(malformed, 0.015503, 0.007751);
    expect(malformedResult.accepted).toBe(false);
    expect(malformedResult.issues).toContain("nonfinite-optical-field:224");
    expect(Number.isFinite(malformedResult.maxMajor)).toBe(true);
  });

  it("requires all four RGBA16F framebuffer channels and the orientation decode contract", () => {
    expect(assessA2TiltedStorageMetadata(validStorage)).toEqual([]);
    expect(assessA2TiltedStorageMetadata({ ...validStorage, channelBits: [16, 16, 16] }))
      .toContain("incomplete-or-contradictory-rgba16f-channel-metadata");
    expect(assessA2TiltedStorageMetadata({ ...validStorage, channelBits: [16, 16, 16, 8] }))
      .toContain("incomplete-or-contradictory-rgba16f-channel-metadata");
    expect(assessA2TiltedStorageMetadata({ ...validStorage, orientationEncoding: "unknown" }))
      .toContain("actual-coc-storage-contract-mismatch");
    expect(assessA2TiltedStorageMetadata(undefined)).toContain("missing-coc-storage-metadata");
  });

  it("verifies producer digests against Git objects and rejects a plausible but wrong SHA-256", () => {
    const producer = currentProducer();
    expect(verifyA2GroundGlassTiltedResponseProducer(producer).accepted).toBe(true);
    const pathName = "shaders";
    const altered = { ...producer, sourceDigests: { ...producer.sourceDigests, [pathName]: "0".repeat(64) } };
    const result = verifyA2GroundGlassTiltedResponseProducer(altered);
    expect(result.accepted).toBe(false);
    expect(result.issues).toContain(`capture-source-digest-mismatch:${pathName}`);
    const extra = { ...producer, sourceDigests: { ...producer.sourceDigests, unexpected: "a".repeat(64) } };
    expect(verifyA2GroundGlassTiltedResponseProducer(extra).issues).toContain("producer-source-digest-inventory-mismatch");
  });

  it("keeps the verified D24 attachment distinct from the RGB24 sampled-depth probe", () => {
    const code24 = 0x8a41fe;
    const valid = {
      format: "rgb24-encoded-normalized-depth",
      encoding: "rounded-depth24-to-rgb8-unorm",
      code24,
      bytes: [0x8a, 0x41, 0xfe, 0xff],
      numericalAllowanceCodes: 3,
    };
    expect(assessA2TiltedDepthProbe(valid, code24).accepted).toBe(true);
    expect(assessA2TiltedDepthProbe({ ...valid, encoding: "raw-d24-attachment-readback" }, code24).accepted).toBe(false);
    const contradictoryCode = code24 - 4;
    const contradictory = { ...valid, code24: contradictoryCode, bytes: [contradictoryCode >>> 16, (contradictoryCode >>> 8) & 255, contradictoryCode & 255, 255] };
    expect(assessA2TiltedDepthProbe(contradictory, code24).issues)
      .toContain("sampled-depth-probe-contradicts-independent-surface");
  });

  it("accepts the captured nested RGB24 probe under depth-attachment metadata", () => {
    const capturedShape = {
      clip: {}, camera: { projectionMatrixElements: [], inverseProjectionMatrixElements: [], worldMatrixElements: [] },
      shaderClipUniforms: { coc: {}, gather: {} }, renderer: {},
      depthAttachment: { sampledDepthProbe: { bytes: [1, 2, 3, 255] } },
      cocStorage: { channelBits: [16, 16, 16, 16] }, fixture: {}, sourcePixels: "",
      finalPixels: { candidate: "", excessiveBlur: "", zeroBlur: "", restored: "" },
      cocHalfBits: { candidate: "", excessiveBlur: "", zeroBlur: "", restored: "" },
    };
    expect(isA2TiltedResponsePolicyRecord(capturedShape)).toBe(true);
    const { depthAttachment, ...withoutNestedProbe } = capturedShape;
    expect(isA2TiltedResponsePolicyRecord({
      ...withoutNestedProbe,
      depthAttachment: {},
      sampledDepthProbe: depthAttachment.sampledDepthProbe,
    })).toBe(false);
  });

  it("requires excessive-footprint faults to fail both physical and local-response checks", () => {
    const physical = ["major-radius-outside-independent-1-32-pixel-limit"];
    expect(assessA2TiltedFaultRejection("excessiveBlur", physical))
      .toContain("excessive-fault-missing-local-response-rejection");
    const both = [...physical, "local-response-outside-independent-source-row-contract"];
    expect(assessA2TiltedFaultRejection("excessiveBlur", both)).toEqual([]);
    expect(assessA2TiltedFaultRejection("zeroBlur", both)).toEqual([]);
    expect(evaluateA2GroundGlassTiltedResponseObservation(null).accepted).toBe(false);
    expect(evaluateA2GroundGlassTiltedResponseObservation({ schema: "partial" }).accepted).toBe(false);
  });
});
