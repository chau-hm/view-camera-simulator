import { DataUtils, PerspectiveCamera, Vector3, Vector4 } from "three";
import { describe, expect, it } from "vitest";
import {
  A2_TILTED_WITNESS_SELECTION,
  deriveTiltedOpticalReference,
  evaluateTiltedReferencePair,
  evaluateTiltedReferenceWitness,
} from "../../../scripts/ground-glass-a2/tilted-reference.mjs";
import { depth01FromViewDepthMm } from "../../../scripts/ground-glass-a2/optical-reference.mjs";

const FOCAL_MM = 150;
const F_NUMBER = 11;
const NEAR_M = 0.01;
const FAR_M = 13.53;
const WIDTH = 655;
const HEIGHT = 524;
const SELECTED = A2_TILTED_WITNESS_SELECTION.states.stress.commonNear;
const tilt = 6.6 * Math.PI / 180;
const lensNormal = { x: 0, y: -Math.sin(tilt), z: Math.cos(tilt) };
const lensBasisX = { x: 1, y: 0, z: 0 };
const lensBasisY = { x: 0, y: Math.cos(tilt), z: Math.sin(tilt) };
const focus = 7750;
const imageDistance = FOCAL_MM * focus / (focus - FOCAL_MM);
const filmPointZ = -imageDistance * Math.cos(tilt);
const axialLensFilmDistance = Math.abs(-20 * lensNormal.y + filmPointZ * lensNormal.z);

const float32Bits = (value: number) => {
  const view = new DataView(new ArrayBuffer(4));
  view.setFloat32(0, value, true);
  return view.getUint32(0, true);
};

const toMm = (point: Vector3) => ({ x: point.x * 1000, y: point.y * 1000, z: point.z * 1000 });
const toArray = (point: Vector3) => point.toArray();

const physicalAt = (pointWorldMm: { x: number; y: number; z: number }) => deriveTiltedOpticalReference({
  pointWorldMm,
  lensCenterWorldMm: { x: 0, y: 0.02, z: 0 },
  lensNormalWorldUnit: lensNormal,
  apertureBasisXWorldUnit: lensBasisX,
  apertureBasisYWorldUnit: lensBasisY,
  filmPointWorldMm: { x: 0, y: 0, z: filmPointZ },
  filmNormalWorldUnit: { x: 0, y: 0, z: 1 },
  filmBasisXWorldUnit: { x: 1, y: 0, z: 0 },
  filmBasisYWorldUnit: { x: 0, y: 1, z: 0 },
  focalLengthMm: FOCAL_MM,
  apertureFNumber: F_NUMBER,
});

const makeCandidate = () => {
  const camera = new PerspectiveCamera(48, WIDTH / HEIGHT, NEAR_M, FAR_M);
  camera.position.set(0, 0.02, 0);
  camera.rotation.y = Math.PI;
  camera.updateMatrixWorld(true);
  const ndcX = 2 * (SELECTED.pixelX + 0.5) / WIDTH - 1;
  const ndcY = 2 * (SELECTED.pixelY + 0.5) / HEIGHT - 1;
  const viewRay4 = new Vector4(ndcX, ndcY, 0, 1).applyMatrix4(camera.projectionMatrixInverse);
  const viewRay = new Vector3(viewRay4.x / viewRay4.w, viewRay4.y / viewRay4.w, viewRay4.z / viewRay4.w);
  const worldRay = viewRay.transformDirection(camera.matrixWorld).normalize();
  const origin = camera.getWorldPosition(new Vector3());
  const hitDepthMm = 9500;
  const hit = origin.clone().addScaledVector(worldRay, hitDepthMm / 1000 / worldRay.z);
  const hitM = hit.toArray();
  const triangle = [
    [hit.x - 2, hit.y - 2, hit.z],
    [hit.x + 2, hit.y - 2, hit.z],
    [hit.x, hit.y + 4, hit.z],
  ];
  const depth = Math.fround(depth01FromViewDepthMm(hitDepthMm, NEAR_M * 1000, FAR_M * 1000));
  const depthBits = float32Bits(depth);
  const depthClip = depth * 2 - 1;
  const reconstructedView4 = new Vector4(ndcX, ndcY, depthClip, 1).applyMatrix4(camera.projectionMatrixInverse);
  const observerPosition = new Vector3(reconstructedView4.x / reconstructedView4.w,
    reconstructedView4.y / reconstructedView4.w, reconstructedView4.z / reconstructedView4.w).applyMatrix4(camera.matrixWorld);
  const observerOptics = physicalAt(toMm(observerPosition));
  const index = (63 - SELECTED.row) * 80 + SELECTED.col;
  const encodeChannel = (value: number) => {
    const data = new Float32Array(80 * 64);
    data[index] = value;
    return Buffer.from(data.buffer).toString("base64");
  };
  const cameraWorld = [...camera.matrixWorld.elements];
  const projection = [...camera.projectionMatrix.elements];
  const projectionInverse = [...camera.projectionMatrixInverse.elements];
  const request = { requestId: "request-tilted-test", channelId: "default", sceneId: "architecture-foreground" };
  const observation = {
    tag: "tilted-stress-legacy",
    attachmentDepthBits: 24,
    depthEncoding: "float32-bits-rgba8-le",
    depthSampling: "texelFetch-pixel-center",
    depthOrigin: "bottom-left",
    depthMinFilter: 1003,
    depthMagFilter: 1003,
    depthTextureWidth: WIDTH,
    depthTextureHeight: HEIGHT,
    fragmentHighFloat: { precision: 23 },
    cocPixelType: "Uint16Array",
    cocWidth: WIDTH,
    cocHeight: HEIGHT,
    cocStorageMaxMm: 18.61374045801527,
    footprintStorageMaxMm: 9.306870229007634,
    renderQuality: "standard",
    focalLengthMm: FOCAL_MM,
    width: WIDTH,
    height: HEIGHT,
    finalWidth: WIDTH,
    finalHeight: HEIGHT,
    a2CaptureEntrypoint: "capture-tilted.mjs",
    a2CaptureVariant: "matched-tilted-v1",
    a2Policy: "legacy",
    nearM: NEAR_M,
    farM: FAR_M,
    adapter: "test WebGL2",
    profile: { cocStorageFormat: "half-float-mm", footprintRepresentation: "local-affine-ellipse" },
    seed: "284719",
    url: "http://localhost/simulator/free/architecture-foreground?seed=284719&sv=1",
    preparationFinite: true,
    preparation: {
      lens: { centerWorldM: { x: 0, y: 0.02, z: 0 }, planeNormal: lensNormal, planeBasisX: lensBasisX, planeBasisY: lensBasisY },
      film: { planePointWorldM: { x: 0, y: 0, z: filmPointZ / 1000 }, planeNormal: { x: 0, y: 0, z: 1 },
        planeBasisX: { x: 1, y: 0, z: 0 }, planeBasisY: { x: 0, y: 1, z: 0 }, sampledWidthMm: 127, sampledHeightMm: 101.6 },
      optics: { focalLengthMm: FOCAL_MM, apertureFNumber: F_NUMBER, imageDistanceMm: axialLensFilmDistance },
    },
    pose: { positionWorld: [0, 0.02, 0], forwardWorld: [0, 0, 1], upWorld: [0, 1, 0] },
    cameraState: { activeSceneId: "architecture-foreground", frontRiseMm: 20, frontTiltDeg: 6.6,
      frontShiftMm: 0, frontSwingDeg: 0, rearRiseMm: 0, rearShiftMm: 0, rearTiltDeg: 0, rearSwingDeg: 0,
      cameraBodyPitchDeg: 0, focalLengthMm: FOCAL_MM, aperture: F_NUMBER, focusDistanceMm: focus, focusMode: "finite" },
    projection,
    projectionInverse,
    cameraWorld,
    request,
    frameId: "renderer-1:frame:1",
    completion: { status: "completed", frameId: "renderer-1:frame:1", request, generation: { generationId: "renderer-1", channelId: "default" }, requiredOperations: "all-completed" },
    subjectGeneration: 12,
    expectedSubjectGeneration: 12,
    passes: ["sceneRender", "cocFootprint", "farGather", "nearGather", "composite", "display"],
    acceptedUi: {
      "data-rtt-render-extent-policy": "legacy",
      "data-actual-execution-api": "webgl2",
      "data-rtt-scene-id": "architecture-foreground",
      "data-rtt-channel": "default",
      "data-rtt-preview-mode": "upright",
      "data-rtt-raw-debug": "false",
      "data-frame-request-id": request.requestId,
      "data-last-completed-request-id": request.requestId,
      "data-renderer-generation": "renderer-1",
    },
    a2GpuObserver: {
      encoding: "float32-bits-rgba8-le", origin: "bottom-left", sampling: "texelFetch-pixel-center", width: 80, height: 64,
      worldX: encodeChannel(observerPosition.x), worldY: encodeChannel(observerPosition.y), worldZ: encodeChannel(observerPosition.z),
      signedCoCMm: encodeChannel(observerOptics.signedCoCDiameterMm),
      majorRadiusMm: encodeChannel(observerOptics.majorRadiusMm), minorRadiusMm: encodeChannel(observerOptics.minorRadiusMm),
    },
  };
  const stored = [observerOptics.signedCoCDiameterMm, observerOptics.majorRadiusMm, observerOptics.minorRadiusMm, observerOptics.orientationRad / Math.PI]
    .map((value) => DataUtils.fromHalfFloat(DataUtils.toHalfFloat(value)));
  const cell = {
    row: SELECTED.row, col: SELECTED.col, pixelX: SELECTED.pixelX, pixelY: SELECTED.pixelY,
    kind: "hero", name: SELECTED.name, faceIndex: SELECTED.faceIndex,
    rayOriginWorldM: toArray(origin), rayDirectionWorld: worldRay.toArray(), hitWorldM: hitM,
    triangleWorldM: triangle, sampledDepthBits: depthBits, normalizedDepth: depth, cocRgbaHalfFloat: stored,
  };
  return { observation, cell, depth, projection, projectionInverse, cameraWorld, hitDepthMm };
};

describe("independent A2 tilted optical reference", () => {
  it("pins geometric witnesses before candidate optical channels are read", () => {
    expect(A2_TILTED_WITNESS_SELECTION.states.stress.commonNear).toMatchObject({ row: 41, col: 43, pixelX: 356, pixelY: 184 });
    expect(A2_TILTED_WITNESS_SELECTION.states.stress.commonFar).toMatchObject({ row: 45, col: 69, pixelX: 569, pixelY: 151 });
    expect(A2_TILTED_WITNESS_SELECTION.states.stress.recovered).toMatchObject({ row: 49, col: 8, pixelX: 69, pixelY: 118 });
    expect(A2_TILTED_WITNESS_SELECTION.states.calibrated.commonFar).toMatchObject({ row: 42, col: 76, pixelX: 626, pixelY: 176, faceIndex: 501 });
  });

  it("derives lens-normal image position, foreground/background sign, and finite aperture axes independently", () => {
    const parallel = {
      lensCenterWorldMm: { x: 0, y: 0, z: 0 },
      lensNormalWorldUnit: { x: 0, y: 0, z: 1 },
      apertureBasisXWorldUnit: { x: 1, y: 0, z: 0 },
      apertureBasisYWorldUnit: { x: 0, y: 1, z: 0 },
      filmPointWorldMm: { x: 0, y: 0, z: -FOCAL_MM * 9000 / (9000 - FOCAL_MM) },
      filmNormalWorldUnit: { x: 0, y: 0, z: 1 },
      filmBasisXWorldUnit: { x: 1, y: 0, z: 0 },
      filmBasisYWorldUnit: { x: 0, y: 1, z: 0 },
      focalLengthMm: FOCAL_MM,
      apertureFNumber: F_NUMBER,
    };
    const foreground = deriveTiltedOpticalReference({ ...parallel, pointWorldMm: { x: 0, y: 0, z: 5000 } });
    const background = deriveTiltedOpticalReference({ ...parallel, pointWorldMm: { x: 0, y: 0, z: 20000 } });
    expect(foreground.objectDistanceMm).toBe(5000);
    expect(foreground.imagePointMm.z).toBeCloseTo(-154.639175, 5);
    expect(foreground.signedCoCDiameterMm).toBeLessThan(0);
    expect(background.signedCoCDiameterMm).toBeGreaterThan(0);
    expect(foreground.majorRadiusMm).toBeGreaterThan(0);
    expect(foreground.majorRadiusMm).toBeCloseTo(foreground.minorRadiusMm, 9);
    expect(foreground.boundarySampleCount).toBeGreaterThanOrEqual(32);
    expect(foreground.maximumAffineBoundaryResidualMm).toBeLessThan(0.0061);
  });

  it("rejects a collapsed aperture basis rather than fabricating a finite footprint", () => {
    expect(() => deriveTiltedOpticalReference({
      pointWorldMm: { x: 0, y: 0, z: 10000 },
      lensCenterWorldMm: { x: 0, y: 0, z: 0 },
      lensNormalWorldUnit: { x: 0, y: 0, z: 1 },
      apertureBasisXWorldUnit: { x: 1, y: 0, z: 0 },
      apertureBasisYWorldUnit: { x: 2, y: 0, z: 0 },
      filmPointWorldMm: { x: 0, y: 0, z: -152 },
      filmNormalWorldUnit: { x: 0, y: 0, z: 1 },
      filmBasisXWorldUnit: { x: 1, y: 0, z: 0 },
      filmBasisYWorldUnit: { x: 0, y: 1, z: 0 },
      focalLengthMm: FOCAL_MM,
      apertureFNumber: F_NUMBER,
    })).toThrow(/basisY.*nonzero/);
  });

  it("accepts a fully current, matching tilted witness with D24 and half-float evidence", () => {
    const { observation, cell } = makeCandidate();
    const result = evaluateTiltedReferenceWitness(observation, cell);
    expect(result.accepted, JSON.stringify(result.issues ?? result, null, 2)).toBe(true);
    expect(result).toMatchObject({ state: "stress", policy: "legacy" });
    expect(result.depth?.bits).toBe(24);
    expect(result.lensNormalObjectDistanceMm).toBeGreaterThan((result.cameraForwardDepthMm ?? 0) * 0.99);
    expect(result.reconstruction?.operationModel).toContain("all-sum-orders");
    expect(result.acceptance?.signedCoCDiameterErrorSourcePixels).toBe(1 / 16);
    expect(result.acceptance?.radiusErrorSourcePixels).toBe(1 / 32);
  });

  it("rejects wrong CoC sign, zero blur, and collapsed stored axes under the same contract", () => {
    const { observation, cell } = makeCandidate();
    const wrongSign = { ...cell, cocRgbaHalfFloat: [...cell.cocRgbaHalfFloat] };
    wrongSign.cocRgbaHalfFloat[0] *= -1;
    expect(evaluateTiltedReferenceWitness(observation, wrongSign).accepted).toBe(false);

    const zeroBlur = { ...cell, cocRgbaHalfFloat: [0, 0, 0, 0] };
    expect(evaluateTiltedReferenceWitness(observation, zeroBlur).accepted).toBe(false);

    const collapsed = { ...cell, cocRgbaHalfFloat: [...cell.cocRgbaHalfFloat] };
    collapsed.cocRgbaHalfFloat[2] = 0;
    expect(evaluateTiltedReferenceWitness(observation, collapsed).accepted).toBe(false);
  });

  it("rejects malformed projection/inverse pairs and depth contradictory to the first hit", () => {
    const candidate = makeCandidate();
    const malformed = { ...candidate.observation, projectionInverse: [...candidate.projectionInverse] };
    malformed.projectionInverse[0]! *= 1.01;
    expect(evaluateTiltedReferenceWitness(malformed, candidate.cell).accepted).toBe(false);

    const wrongDepth = Math.fround(depth01FromViewDepthMm(10_500, NEAR_M * 1000, FAR_M * 1000));
    const wrongDepthCell = { ...candidate.cell, sampledDepthBits: float32Bits(wrongDepth), normalizedDepth: wrongDepth };
    expect(evaluateTiltedReferenceWitness(candidate.observation, wrongDepthCell).accepted).toBe(false);
  });

  it("rejects inconsistent completed-request semantics, canonical rise, or rear-film conjugacy", () => {
    const candidate = makeCandidate();
    const mismatchedCompletion = structuredClone(candidate.observation);
    mismatchedCompletion.completion.request.channelId = "other";
    expect(evaluateTiltedReferenceWitness(mismatchedCompletion, candidate.cell).accepted).toBe(false);

    const wrongRise = structuredClone(candidate.observation);
    wrongRise.preparation.lens.centerWorldM.y += 0.001;
    expect(evaluateTiltedReferenceWitness(wrongRise, candidate.cell).issues?.[0]).toMatch(/canonical front rise/);

    const wrongConjugacy = structuredClone(candidate.observation);
    wrongConjugacy.preparation.film.planePointWorldM.z -= 0.001;
    expect(evaluateTiltedReferenceWitness(wrongConjugacy, candidate.cell).issues?.[0]).toMatch(/zero-movement conjugate/);
  });

  it("rejects contradictory stored or replay area-equivalent CoC and footprint axes", () => {
    const candidate = makeCandidate();
    const wrongStoredArea = { ...candidate.cell, cocRgbaHalfFloat: [...candidate.cell.cocRgbaHalfFloat] };
    wrongStoredArea.cocRgbaHalfFloat[0] *= 3;
    expect(evaluateTiltedReferenceWitness(candidate.observation, wrongStoredArea).issues?.[0]).toMatch(/stored CoC is inconsistent/);

    const wrongReplayArea = structuredClone(candidate.observation);
    const index = (63 - candidate.cell.row) * 80 + candidate.cell.col;
    const bytes = Buffer.from(wrongReplayArea.a2GpuObserver.majorRadiusMm, "base64");
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    view.setFloat32(index * 4, view.getFloat32(index * 4, true) + 0.003, true);
    wrongReplayArea.a2GpuObserver.majorRadiusMm = bytes.toString("base64");
    expect(evaluateTiltedReferenceWitness(wrongReplayArea, candidate.cell).issues?.[0]).toMatch(/replay CoC is inconsistent/);
  });

  it("rejects wrong legacy/extended pair semantics and invalid hidden recovered-surface evidence", () => {
    const candidate = makeCandidate();
    const hiddenCell = {
      ...candidate.cell,
      row: 49,
      col: 8,
      pixelX: 69,
      pixelY: 118,
      kind: "clipped",
      name: "courtyard-building-east-return-courtyard-limestone",
      faceIndex: 6,
    };
    const wrongPolicyPair = evaluateTiltedReferencePair({
      legacy: { observation: candidate.observation, cell: hiddenCell },
      extended: { observation: candidate.observation, cell: candidate.cell },
      role: "recovered",
    });
    expect((wrongPolicyPair.issues ?? []).join(" ")).toMatch(/distinct-legacy-and-extended/);
    const wrongPolicyLegacyIssues = (wrongPolicyPair.legacy as { issues?: readonly string[] } | undefined)?.issues;
    expect(wrongPolicyLegacyIssues?.join(" ")).toMatch(/triangle|transform|first-hit|ray/);

    const wrongHiddenCoordinate = { ...hiddenCell, col: 9 };
    const invalidHiddenPair = evaluateTiltedReferencePair({
      legacy: { observation: candidate.observation, cell: wrongHiddenCoordinate },
      extended: { observation: candidate.observation, cell: candidate.cell },
      role: "recovered",
    });
    const invalidHiddenLegacyIssues = (invalidHiddenPair.legacy as { issues?: readonly string[] } | undefined)?.issues;
    expect(invalidHiddenLegacyIssues?.[0]).toMatch(/predeclared coordinate\/ray\/triangle identity/);
  });
});
