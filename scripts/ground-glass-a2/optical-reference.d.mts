export type A2Vector3Mm = Readonly<{ x: number; y: number; z: number }>;
export type A2UnitVector3 = Readonly<{ x: number; y: number; z: number }>;

export type A2ParallelResetWitnessInput = Readonly<{
  /** Normalized depth value sampled from the retained attachment. */
  depth01?: number;
  sampledDepthBits?: number;
  depthEncoding?: "rgb24-normalized" | "float32-bits-rgba8-le";
  depthBits?: number;
  nearMm: number;
  farMm: number;
  cameraOriginWorldMm: A2Vector3Mm;
  cameraForwardWorldUnit: A2UnitVector3;
  pixelRayDirectionWorldUnit: A2UnitVector3;
  hitWorldMm: A2Vector3Mm;
  lensCenterWorldMm: A2Vector3Mm;
  lensNormalWorldUnit: A2UnitVector3;
  focalLengthMm: number;
  apertureFNumber: number;
  focusDistanceMm: number;
  actualSignedCoCDiameterMm: number;
  cocStorageFormat: "half-float-mm" | "encoded-byte";
  cocStorageMaxMm?: number;
  worldPositionUncertaintyMm?: number;
  triangleWorldMm?: readonly [A2Vector3Mm, A2Vector3Mm, A2Vector3Mm];
  inverseProjectionMatrixElements?: readonly number[];
  projectionMatrixElements?: readonly number[];
  cameraWorldMatrixElements?: readonly number[];
  pixelX?: number;
  pixelY?: number;
  renderWidthPx?: number;
  renderHeightPx?: number;
  gpuObserver?: Readonly<{
    worldPositionM: Readonly<{ x: number; y: number; z: number }>;
    signedCoCDiameterMm: number;
  }>;
  fullCodeAllowance?: number;
}>;

export function decodeRgb24Depth(rgb: ArrayLike<number>): {
  code: number;
  depthBits: 24;
  depth01: number;
};
export function decodeFloat32DepthBits(bits: number): number;
export function inferD24CodeCandidatesFromSampledFloat32(depth01: number): number[];
export function float32MultiplyAddCandidates(a: number, b: number, c: number): {
  separate: number;
  contracted: number;
};
export function reconstructResetPositionFloat32Candidates(input: {
  depth01: number;
  pixelX: number;
  pixelY: number;
  width: number;
  height: number;
  inverseProjectionMatrixElements: readonly number[];
  cameraWorldMatrixElements: readonly number[];
}): { intervalsMm: Array<{ min: number; max: number }> };
export function depth01FromViewDepthMm(viewDepthMm: number, nearMm: number, farMm: number): number;
export function viewDepthMmFromDepth01(depth01: number, nearMm: number, farMm: number): number;
export function conservativeDepthCodeIntervalMm(input: {
  depth01: number;
  nearMm: number;
  farMm: number;
  depthBits?: number;
  fullCodeAllowance?: number;
}): {
  depth01Low: number;
  depth01High: number;
  viewDepthLowMm: number;
  viewDepthHighMm: number;
  fullCodeAllowance: number;
  depthBits: number;
};
export function binary16UlpMm(valueMm: number): number;
export function parallelThinLensSignedCoCDiameterMm(input: {
  focalLengthMm: number;
  apertureFNumber: number;
  objectDistanceMm: number;
  focusDistanceMm: number;
}): number;
export function evaluateA2ParallelResetWitness(input: A2ParallelResetWitnessInput): {
  accepted: boolean;
  qualificationBlockedStages: string[];
  depthAccepted: boolean;
  cocAccepted: boolean;
  depthBits: number;
  depthEncoding: "rgb24-normalized" | "float32-bits-rgba8-le";
  sampledDepthBits: number | null;
  attachmentIntegerCodeDirectlyObserved: false;
  inferredD24SourceCodeCandidates: number[] | null;
  stage1Accepted: boolean;
  projectionInversePairResidual: number | null;
  stage2CandidateCompatible: boolean | null;
  stage3MeasuredResidualMm: number | null;
  stage3Accepted: null;
  stage4StorageAccepted: boolean | null;
  preStage3ChecksAccepted: boolean | null;
  completeGpuChainAccepted: false | null;
  sampleDepth01: number;
  sampleViewDepthMm: number;
  hitViewDepthMm: number;
  depthErrorMm: number;
  depthIntervalMm: { min: number; max: number };
  depthCodeAllowance: 1;
  rayHitResidualMm: number;
  hitObjectDistanceMm: number;
  expectedCocAtHitMm: number;
  expectedCocRangeMm: { min: number; max: number };
  actualSignedCoCDiameterMm: number;
  cocStorageUlpMm: number;
  allowedCocRangeMm: { min: number; max: number };
};
