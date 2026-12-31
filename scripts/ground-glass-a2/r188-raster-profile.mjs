// The identity check uses this enrolled module object. Raw observation JSON
// supplies evidence only and never selects an evaluation profile.
export const R188_RASTER_PROFILE = Object.freeze({ id: "a2-architecture-foreground-r188-raster/v1" });
export const R188_RESET_PROFILE = "a2-swiftshader-reset-same-transaction/v1";
export const R188_GEOMETRY_SHA256 = "252c0ac8c63d13c8a59972cf649bc462dd29b250fc01da0b86a356501c9cec95";

const limestone = "courtyard-building-west-return-courtyard-limestone";
const witness = (row, col, pixelX, pixelY, faceIndex, name, depthM) =>
  Object.freeze({ row, col, pixelX, pixelY, faceIndex, name, analyticDepthM: depthM });
const commonNear = witness(41, 43, 356, 184, 46, "architecture-foreground-building", 9.487999916);
const recovered = witness(49, 8, 69, 118, 6, "courtyard-building-east-return-courtyard-limestone", 13.939999974);
export const R188_WITNESSES = Object.freeze({
  schema: R188_RASTER_PROFILE.id,
  survey: Object.freeze({ width: 80, height: 64 }),
  states: Object.freeze({
    calibrated: Object.freeze({ commonNear, commonFar: witness(41, 77, 634, 184, 78, limestone, 12.054999983), recovered }),
    stress: Object.freeze({ commonNear, commonFar: witness(39, 72, 593, 200, 63, limestone, 12.054999983), recovered }),
  }),
});
export const R188_OLD_FAR = Object.freeze({
  calibrated: witness(42, 76, 626, 176, 317, limestone, 12.147036010),
  stress: witness(45, 69, 569, 151, 906, limestone, 12.822299993),
});
export const R188_ANALYTIC_DEPTH_EPS_M = 0.000002;

const eastLimestone = "courtyard-building-east-return-courtyard-limestone";
const eastMoulded = "courtyard-building-east-return-courtyard-moulded-stone";
export const R188_STRESS_COPLANAR_PROOFS = Object.freeze([
  Object.freeze({ row: 43, col: 9, analyticDepthM: 13.941474807,
    nearSurface: Object.freeze({ meshIndex: 78, faceIndex: 492, name: eastMoulded }),
    peer: Object.freeze({ meshIndex: 76, faceIndex: 344, name: eastLimestone }) }),
  Object.freeze({ row: 45, col: 3, analyticDepthM: 13.946051533,
    nearSurface: Object.freeze({ meshIndex: 76, faceIndex: 392, name: eastLimestone }),
    peer: Object.freeze({ meshIndex: 78, faceIndex: 666, name: eastMoulded }) }),
]);
