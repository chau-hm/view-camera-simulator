export type A2TiltedReferenceVector3 = Readonly<{ x: number; y: number; z: number }>;
export type A2NumericInterval = Readonly<{ min: number; max: number; width?: number; midpoint?: number }>;

export const A2_TILTED_WITNESS_SELECTION: Readonly<{
  schema: "a2-tilted-geometric-selection/v1";
  survey: Readonly<{ width: 80; height: 64 }>;
  states: Readonly<Record<"calibrated" | "stress", Readonly<Record<"commonNear" | "commonFar" | "recovered", Readonly<{
    row: number; col: number; pixelX: number; pixelY: number; name: string; faceIndex: number;
  }>>>>>;
}>;

export function reconstructTiltedWorldPositionFloat32Interval(input: Readonly<{
  depth01Range: A2NumericInterval;
  pixelX: number; pixelY: number; width: number; height: number;
  inverseProjectionMatrixElements: readonly number[];
  cameraWorldMatrixElements: readonly number[];
}>): Readonly<{
  x: A2NumericInterval; y: A2NumericInterval; z: A2NumericInterval;
  operationModel: string;
}>;

export function deriveTiltedOpticalReference(input: Readonly<{
  pointWorldMm: A2TiltedReferenceVector3;
  lensCenterWorldMm: A2TiltedReferenceVector3;
  lensNormalWorldUnit: A2TiltedReferenceVector3;
  apertureBasisXWorldUnit: A2TiltedReferenceVector3;
  apertureBasisYWorldUnit: A2TiltedReferenceVector3;
  filmPointWorldMm: A2TiltedReferenceVector3;
  filmNormalWorldUnit: A2TiltedReferenceVector3;
  filmBasisXWorldUnit: A2TiltedReferenceVector3;
  filmBasisYWorldUnit: A2TiltedReferenceVector3;
  focalLengthMm: number; apertureFNumber: number;
}>): Readonly<{
  objectDistanceMm: number; imageDistanceMm: number; imagePointMm: A2TiltedReferenceVector3;
  filmSideMm: number; signedCoCDiameterMm: number; majorRadiusMm: number; minorRadiusMm: number;
  orientationRad: number; apertureRadiusMm: number; maximumAffineBoundaryResidualMm: number;
  majorPixelVector: Readonly<{ x: number; y: number }>; minorPixelVector: Readonly<{ x: number; y: number }>;
  areaEquivalentDiameterMm: number; boundarySampleCount: number;
}>;

export type A2TiltedOpticalDecision = Readonly<{
  accepted: boolean;
  issues?: readonly string[];
  state?: "calibrated" | "stress";
  policy?: "legacy" | "extended";
  depth?: Readonly<{ bits: number; [key: string]: unknown }>;
  reconstruction?: Readonly<{ operationModel: string; [key: string]: unknown }>;
  acceptance?: Readonly<{ signedCoCDiameterErrorSourcePixels: number; radiusErrorSourcePixels: number; [key: string]: unknown }>;
  cameraForwardDepthMm?: number;
  lensNormalObjectDistanceMm?: number;
  witness?: Readonly<Record<string, unknown>>;
  [key: string]: unknown;
}>;

export function evaluateTiltedReferenceWitness(observation: unknown, cell: unknown): A2TiltedOpticalDecision;
export function evaluateTiltedReferencePair(input: Readonly<{
  legacy: Readonly<{ observation: unknown; cell: unknown }>;
  extended: Readonly<{ observation: unknown; cell: unknown }>;
  role: "commonNear" | "commonFar" | "recovered";
}>): A2TiltedOpticalDecision;
