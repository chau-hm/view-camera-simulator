export type A2Vector3Mm = Readonly<{ x: number; y: number; z: number }>;
export type A2UnitVector3 = Readonly<{ x: number; y: number; z: number }>;

export type A2ParallelResetWitnessInput = Readonly<{
  /** Normalized conventional WebGL depth decoded from the retained attachment. */
  depth01: number;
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
}>;

export function decodeRgb24Depth(rgb: ArrayLike<number>): {
  code: number;
  depthBits: 24;
  depth01: number;
};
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
  depthAccepted: boolean;
  cocAccepted: boolean;
  depthBits: number;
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
