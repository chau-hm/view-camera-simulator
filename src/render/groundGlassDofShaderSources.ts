import { groundGlassSharedGlsl, groundGlassUniformDecls } from "./groundGlassDofShaders";

export const groundGlassVertexShader = `
varying vec2 vUv;
void main(){
  vUv = uv;
  gl_Position = vec4(position, 1.0);
}
`;

const sharedIntro = `${groundGlassUniformDecls} ${groundGlassSharedGlsl}`;
const zeroCoCThresholdPx = 0.125;
const maximumApertureSamples = 64;

export const mirrorShiftRasterUvGlsl = `
vec2 mirrorShiftRasterUv(vec2 primaryUv){
  return vec2(1.0 - primaryUv.x, primaryUv.y);
}
`;

/** Full-resolution signed physical CoC + local affine footprint intermediate.
 * R stores signed CoC; G/B store major/minor semi-axes; A stores orientation
 * modulo pi. Half-float uses physical mm for R/G/B, while byte fallback uses
 * the explicit normalized storage contract. */
export const buildGroundGlassPhysicalCocFragmentShader = (
  apparentPosition?: Readonly<{ uniforms: string; resolve: string }>,
) => `
precision highp float;
varying vec2 vUv;
uniform sampler2D tDepth;
${apparentPosition?.uniforms ?? ""}
${sharedIntro}

void main(){
  float depth = texture2D(tDepth, vUv).x;
  vec3 worldPos = reconstructWorldPosition(vUv, depth, inverseProjectionMatrix, cameraMatrixWorld);
  ${apparentPosition?.resolve ?? ""}
  GroundGlassPhysicalBlurFootprint footprint =
    calculatePhysicalBlurFootprintFromWorldPosition(worldPos);
  if(footprint.valid < 0.5){
    gl_FragColor = vec4(encodeSignedPhysicalCoCDiameterMm(0.0), 0.0, 0.0, 0.0);
    return;
  }
  vec2 encodedFootprintAxes = encodeGroundGlassFootprintAxesMm(
    footprint.majorRadiusMm,
    footprint.minorRadiusMm
  );
  gl_FragColor = vec4(
    encodeSignedPhysicalCoCDiameterMm(footprint.signedCocMm),
    encodedFootprintAxes.x,
    encodedFootprintAxes.y,
    encodeGroundGlassFootprintOrientation(footprint.orientationRad)
  );
}
`;

export const groundGlassPhysicalCocFragmentShader = buildGroundGlassPhysicalCocFragmentShader();

/**
 * Contribution-local physical CoC from an explicit apparent-world-position
 * field. This reuses the same physical footprint kernel as the opaque depth
 * path; it does not ask a contribution producer to encode an arbitrary CoC or
 * to rasterize a depth texture. RGBA position values use renderer-world metres
 * and alpha below 0.5 marks an invalid sample. Contribution producers must
 * also zero their preweighted RGB radiance at invalid position samples.
 */
export const groundGlassApparentWorldPositionCocFragmentShader = `
precision highp float;
varying vec2 vUv;
uniform sampler2D tApparentWorldPosition;
${sharedIntro}

void main(){
  vec4 apparentPosition = texture2D(tApparentWorldPosition, vUv);
  if(apparentPosition.a < 0.5 || !isFiniteVec3(apparentPosition.xyz)){
    gl_FragColor = vec4(encodeSignedPhysicalCoCDiameterMm(0.0), 0.0, 0.0, 0.0);
    return;
  }
  GroundGlassPhysicalBlurFootprint footprint =
    calculatePhysicalBlurFootprintFromWorldPosition(apparentPosition.xyz);
  if(footprint.valid < 0.5){
    gl_FragColor = vec4(encodeSignedPhysicalCoCDiameterMm(0.0), 0.0, 0.0, 0.0);
    return;
  }
  vec2 encodedFootprintAxes = encodeGroundGlassFootprintAxesMm(
    footprint.majorRadiusMm,
    footprint.minorRadiusMm
  );
  gl_FragColor = vec4(
    encodeSignedPhysicalCoCDiameterMm(footprint.signedCocMm),
    encodedFootprintAxes.x,
    encodedFootprintAxes.y,
    encodeGroundGlassFootprintOrientation(footprint.orientationRad)
  );
}
`;

/**
 * Local-affine oriented aperture gather. CoC and footprint data are generated
 * independently at full resolution; this pass may render to a scaled target
 * for quality tiers. This is intentionally a single-view color/depth
 * approximation: a background surface fully hidden by a foreground surface
 * cannot be reconstructed here.
 */
export const buildGroundGlassApertureGatherFragmentShader = (useMirrorShiftDepth = false) => `
precision highp float;
varying vec2 vUv;
uniform sampler2D tColor;
uniform ${useMirrorShiftDepth ? "highp " : ""}sampler2D tDepth;
uniform sampler2D tCoC;${useMirrorShiftDepth ? `
uniform float mirrorCaptureValid;
uniform highp sampler2D tMirrorReflectedDepth;
` : ""}
${sharedIntro}${useMirrorShiftDepth ? `
${mirrorShiftRasterUvGlsl}
vec2 mirrorShiftGatherSourceUv(vec2 uv){
  vec2 size = vec2(renderWidth, renderHeight);
  vec2 pixel = clamp(floor(uv * size), vec2(0.0), size - 1.0);
  return (pixel + 0.5) / size;
}

float mirrorShiftApparentDepth(vec2 uv){
  // PR A's raster projection preserves the window depth of the virtual point.
  // Clear capture depth orders as background. Its CoC is neutral.
  return texture2D(tMirrorReflectedDepth, mirrorShiftRasterUv(uv)).r;
}
` : ""}

void main(){
  vec2 uv = ${useMirrorShiftDepth ? "mirrorShiftGatherSourceUv(vUv)" : "vUv"};
  vec4 sharpColor = texture2D(tColor, uv);
  if(useRaw > 0.5){
    gl_FragColor = sharpColor;
    return;
  }

  float centerDepth = texture2D(tDepth, uv).x;
  vec4 centerFootprint = texture2D(tCoC, uv);
  float centerSignedCocMm = decodeStoredSignedCoCDiameterMm(centerFootprint.r);
  vec2 centerFootprintAxesMm = decodeStoredGroundGlassFootprintAxesMm(centerFootprint.gb);
  float centerMajorRadiusMm = centerFootprintAxesMm.x;
  float centerMinorRadiusMm = centerFootprintAxesMm.y;
  float centerOrientation = centerFootprint.a;
  vec2 centerMajorAxisPx = footprintMajorAxisPx(centerMajorRadiusMm, centerOrientation);
  vec2 centerMinorAxisPx = footprintMinorAxisPx(centerMinorRadiusMm, centerOrientation);
  float centerClampScale = footprintClampScale(centerMajorAxisPx, centerMinorAxisPx);
  float centerExtentPx = max(length(centerMajorAxisPx), length(centerMinorAxisPx)) * centerClampScale;
  float centerScalarRadiusPx = cocDiameterMmToGatherRadiusPx(centerSignedCocMm);
  if(centerExtentPx <= 0.125 && centerScalarRadiusPx > 0.125){
    // A tiny byte-quantized ellipse can retain signed CoC classification but
    // lose its axis channels. Keep a conservative circular fallback only for
    // that storage edge case; valid physical ellipses use their own axes.
    centerMajorAxisPx = vec2(centerScalarRadiusPx, 0.0);
    centerMinorAxisPx = vec2(0.0, centerScalarRadiusPx);
    centerClampScale = 1.0;
    centerExtentPx = centerScalarRadiusPx;
  }
  bool nearLayer = gatherLayer > 0.5;
  float centerFarDepthToleranceMm = nearLayer
    ? 0.0
    : farDepthToleranceMm(depthDistanceMm(centerDepth));${useMirrorShiftDepth ? `
  bool centerIsMirror = mirrorCaptureValid > 0.5 && sharpColor.a < 0.5;
  float centerApparentDepth = centerIsMirror ? mirrorShiftApparentDepth(uv) : centerDepth;
  // Use the existing two-code tolerance at the capture's 24-bit depth precision.
  float reflectedFarDepthToleranceMm = !nearLayer && centerIsMirror
    ? farDepthToleranceMm(depthDistanceMm(centerApparentDepth)) * (65535.0 / 16777215.0)
    : 0.0;` : ""}

  // A near center surface is already represented by the near layer. Do not
  // let a far gather pull background through its opaque silhouette.
  if(!nearLayer && centerSignedCocMm < -0.00001){
    gl_FragColor = sharpColor;
    return;
  }

  // Far gathering follows the center surface's local ellipse. Near gathering
  // deliberately searches a conservative disk so a foreground sample can
  // scatter beyond its geometric center pixel; membership is then tested
  // against that sampled foreground object's own ellipse.
  float gatherRadiusPx = nearLayer ? maximumCoCRadiusPx : centerExtentPx;
  if(!nearLayer && !(centerExtentPx > ${zeroCoCThresholdPx.toString()})){
    gl_FragColor = sharpColor;
    return;
  }
  if(!(gatherRadiusPx > ${zeroCoCThresholdPx.toString()})){
    gl_FragColor = nearLayer ? vec4(0.0) : sharpColor;
    return;
  }

  float activeSamples = clamp(floor(sampleCount + 0.5), 1.0, float(${maximumApertureSamples}));
  const float goldenAngle = 2.39996323;
  vec3 accum = vec3(0.0);
  float total = 0.0;
  float coverageMass = 0.0;
  bool centerForeground = false;

  float centerWeight = nearLayer
    ? calculateNearSampleWeight(centerDepth, centerDepth, centerSignedCocMm, centerSignedCocMm)
    : calculateFarSampleWeight(centerDepth, centerDepth, centerSignedCocMm, centerFarDepthToleranceMm);
  if(centerWeight > 1e-6){
    accum += sharpColor.rgb * centerWeight;
    total += centerWeight;
    if(nearLayer) centerForeground = true;
  }

  // Uniform-disk samples are proposal points. Far samples are transformed by
  // the center ellipse; near samples retain the circular proposal disk and
  // apply each sampled foreground ellipse as a visibility footprint.
  for(int i = 0; i < 64; ++i){
    if(float(i) >= activeSamples) break;
    float sampleIndex = float(i);
    float radial = sqrt((sampleIndex + 0.5) / activeSamples);
    float angle = (sampleIndex + 0.5) * goldenAngle;
    vec2 diskOffset = radial * vec2(cos(angle), sin(angle));
    vec2 offsetPx = nearLayer
      ? diskOffset * gatherRadiusPx
      : orientedFootprintOffsetPx(
          diskOffset,
          centerMajorAxisPx,
          centerMinorAxisPx,
          centerClampScale
        );
    vec2 offsetUv = offsetPx / vec2(renderWidth, renderHeight);
    vec2 sampleUv = ${useMirrorShiftDepth
      ? "mirrorShiftGatherSourceUv(uv + offsetUv)"
      : "clamp(uv + offsetUv, vec2(0.0), vec2(1.0))"};
${useMirrorShiftDepth ? `    // One source texel supplies the tag, radiance, CoC and primary depth.
    vec4 sampleColor = texture2D(tColor, sampleUv);
    bool sampleIsMirror = mirrorCaptureValid > 0.5 && sampleColor.a < 0.5;
    bool reflectedPair = centerIsMirror && sampleIsMirror;
    float sampleDepth = reflectedPair
      ? mirrorShiftApparentDepth(sampleUv)
      : texture2D(tDepth, sampleUv).x;
    // A farther primary surface cannot overwrite a nearer center across the
    // aperture boundary. Closer surfaces may still scatter across it.
    if(centerIsMirror != sampleIsMirror && sampleDepth > centerDepth) continue;
    float pairCenterDepth = reflectedPair ? centerApparentDepth : centerDepth;
    float pairFarToleranceMm = reflectedPair ? reflectedFarDepthToleranceMm : centerFarDepthToleranceMm;`
    : "    float sampleDepth = texture2D(tDepth, sampleUv).x;"}
    vec4 sampleFootprint = texture2D(tCoC, sampleUv);
    float sampleSignedCocMm = decodeStoredSignedCoCDiameterMm(sampleFootprint.r);
    float depthWeight = nearLayer
      ? calculateNearSampleWeight(${useMirrorShiftDepth ? "pairCenterDepth" : "centerDepth"}, sampleDepth, centerSignedCocMm, sampleSignedCocMm)
      : calculateFarSampleWeight(${useMirrorShiftDepth ? "pairCenterDepth" : "centerDepth"}, sampleDepth, sampleSignedCocMm, ${useMirrorShiftDepth ? "pairFarToleranceMm" : "centerFarDepthToleranceMm"});
    float footprintWeight = 1.0;
    vec2 sampleMajorAxisPx = vec2(0.0);
    vec2 sampleMinorAxisPx = vec2(0.0);
    float sampleClampScale = 0.0;
    if(nearLayer){
      vec2 sampleFootprintAxesMm = decodeStoredGroundGlassFootprintAxesMm(sampleFootprint.gb);
      float sampleMajorRadiusMm = sampleFootprintAxesMm.x;
      float sampleMinorRadiusMm = sampleFootprintAxesMm.y;
      float sampleOrientation = sampleFootprint.a;
      sampleMajorAxisPx = footprintMajorAxisPx(sampleMajorRadiusMm, sampleOrientation);
      sampleMinorAxisPx = footprintMinorAxisPx(sampleMinorRadiusMm, sampleOrientation);
      sampleClampScale = footprintClampScale(sampleMajorAxisPx, sampleMinorAxisPx);
      footprintWeight = ellipseFootprintWeight(
        offsetPx,
        sampleMajorAxisPx,
        sampleMinorAxisPx,
        sampleClampScale
      );
    }
    float weight = depthWeight * footprintWeight;
    if(!(weight > 1e-6)) continue;
    accum += ${useMirrorShiftDepth ? "sampleColor" : "texture2D(tColor, sampleUv)"}.rgb * weight;
    total += weight;
    if(nearLayer){
      // Samples are proposed over the maximum search disk, so coverage is
      // compensated by each foreground ellipse's area ratio. The
      // sample-count-derived floor/cap limits sparse-proposal noise without a
      // visual fudge multiplier.
      vec2 acceptedMajorAxisPx = sampleMajorAxisPx * sampleClampScale;
      vec2 acceptedMinorAxisPx = sampleMinorAxisPx * sampleClampScale;
      float footprintAreaPx = abs(
        acceptedMajorAxisPx.x * acceptedMinorAxisPx.y -
        acceptedMajorAxisPx.y * acceptedMinorAxisPx.x
      );
      float footprintAreaRatio = clamp(
        footprintAreaPx / max(gatherRadiusPx * gatherRadiusPx, 1e-6),
        0.0,
        1.0
      );
      float minimumResolvableAreaRatio = 1.0 / activeSamples;
      float proposalCompensation = min(
        activeSamples,
        1.0 / max(footprintAreaRatio, minimumResolvableAreaRatio)
      );
      coverageMass += weight * proposalCompensation;
    }
  }

  if(!(total > 1e-6)){
    gl_FragColor = nearLayer ? vec4(0.0) : sharpColor;
    return;
  }
  float coverage = nearLayer
    ? (centerForeground
      ? 1.0
      : clamp(1.0 - exp(-coverageMass / activeSamples), 0.0, 1.0))
    : 1.0;
  gl_FragColor = vec4(accum / total, nearLayer ? coverage : sharpColor.a);
}
`;

export const groundGlassApertureGatherFragmentShader = buildGroundGlassApertureGatherFragmentShader();

/** Final full-resolution display composite with the RTT camera's per-axis orientation policy. */
export const groundGlassCompositeFragmentShader = `
precision highp float;
varying vec2 vUv;
uniform sampler2D tGather;
uniform sampler2D tNearGather;
uniform float useNearGather;
uniform float flipDisplayX;
uniform float flipDisplayY;
uniform float groundGlassIlluminanceGain;
uniform float groundGlassNaturalIlluminationEnabled;
uniform float groundGlassNaturalIlluminationModel;
uniform float groundGlassNaturalIlluminationImageDistanceMm;
uniform float groundGlassNaturalIlluminationOffsetXMm;
uniform float groundGlassNaturalIlluminationOffsetYMm;
uniform vec3 groundGlassNaturalIlluminationLensToFilmCenterLocalMm;
uniform vec3 groundGlassNaturalIlluminationImageSideAxisLocal;
uniform float groundGlassNaturalIlluminationReferenceFilmIncidenceCosine;
uniform float groundGlassNaturalIlluminationFilmNormalTowardLensSign;
uniform float groundGlassCoverageEnabled;
uniform float groundGlassCoverageMode;
uniform float groundGlassCoverageRadiusMm;
uniform float groundGlassCoverageOffsetXMm;
uniform float groundGlassCoverageOffsetYMm;
uniform vec3 groundGlassCoverageConicQuadratic;
uniform vec3 groundGlassCoverageConicLinear;
uniform vec3 groundGlassCoverageConicAxial;
uniform float groundGlassCoverageEdgeFeatherMm;
uniform float groundGlassFilmWindowCenterXMm;
uniform float groundGlassFilmWindowCenterYMm;
uniform float groundGlassFilmWindowWidthMm;
uniform float groundGlassFilmWindowHeightMm;
uniform float renderWidth;
uniform float renderHeight;

float resolveGroundGlassNaturalIllumination(vec2 filmPointMm) {
  if (groundGlassNaturalIlluminationEnabled < 0.5) return 1.0;

  float imageDistanceMm = groundGlassNaturalIlluminationImageDistanceMm;
  if (groundGlassNaturalIlluminationModel > 1.5) {
    float referenceIncidence = groundGlassNaturalIlluminationReferenceFilmIncidenceCosine;
    float normalSign = groundGlassNaturalIlluminationFilmNormalTowardLensSign;
    vec3 lensToFilmPointLocalMm = groundGlassNaturalIlluminationLensToFilmCenterLocalMm +
      vec3(filmPointMm, 0.0);
    float distanceSquared = dot(lensToFilmPointLocalMm, lensToFilmPointLocalMm);
    float projectedPupil = dot(groundGlassNaturalIlluminationImageSideAxisLocal, lensToFilmPointLocalMm);
    float filmIncidence = -normalSign * lensToFilmPointLocalMm.z;
    if (imageDistanceMm <= 0.0 || referenceIncidence <= 0.0 || distanceSquared <= 1e-18) return 1.0;
    if (projectedPupil <= 0.0 || filmIncidence <= 0.0) return 0.0;
    float gain = imageDistanceMm * imageDistanceMm * projectedPupil * filmIncidence /
      (distanceSquared * distanceSquared * referenceIncidence);
    if (!(gain >= 0.0) || gain > 1e20) return 1.0;
    return gain;
  }

  float imageDistanceSquared = imageDistanceMm * imageDistanceMm;
  vec2 offsetMm = vec2(
    groundGlassNaturalIlluminationOffsetXMm,
    groundGlassNaturalIlluminationOffsetYMm
  );
  vec2 deltaMm = filmPointMm - offsetMm;
  float denominator = imageDistanceSquared + dot(deltaMm, deltaMm);
  if (imageDistanceMm <= 0.0 || denominator <= 0.0) return 1.0;

  float cosineSquared = imageDistanceSquared / denominator;
  return cosineSquared * cosineSquared;
}

float resolveGroundGlassCoverage(vec2 filmPointMm) {
  if (groundGlassCoverageEnabled < 0.5) return 1.0;

  if (groundGlassCoverageMode < 1.5) {
    float radiusMm = groundGlassCoverageRadiusMm;
    if (radiusMm <= 0.0) return 1.0;

    vec2 offsetMm = vec2(
      groundGlassCoverageOffsetXMm,
      groundGlassCoverageOffsetYMm
    );
    vec2 deltaMm = filmPointMm - offsetMm;
    float distanceSquared = dot(deltaMm, deltaMm);
    float radiusSquared = radiusMm * radiusMm;
    if (distanceSquared < 0.0 || radiusSquared <= 0.0) return 1.0;

    float edgeFeatherMm = groundGlassCoverageEdgeFeatherMm;
    if (edgeFeatherMm <= 0.0) {
      return distanceSquared <= radiusSquared ? 1.0 : 0.0;
    }

    float distanceMm = sqrt(distanceSquared);
    float halfFeatherMm = edgeFeatherMm * 0.5;
    return 1.0 - smoothstep(
      max(0.0, radiusMm - halfFeatherMm),
      radiusMm + halfFeatherMm,
      distanceMm
    );
  }

  float imageSideDistanceMm = dot(
    groundGlassCoverageConicAxial,
    vec3(filmPointMm, 1.0)
  );
  if (imageSideDistanceMm <= 0.0) return 0.0;

  vec3 quadratic = groundGlassCoverageConicQuadratic;
  vec3 linear = groundGlassCoverageConicLinear;
  float x = filmPointMm.x;
  float y = filmPointMm.y;
  float conicValue = quadratic.x * x * x +
    quadratic.y * x * y +
    quadratic.z * y * y +
    linear.x * x +
    linear.y * y +
    linear.z;
  vec2 conicGradient = vec2(
    2.0 * quadratic.x * x + quadratic.y * y + linear.x,
    quadratic.y * x + 2.0 * quadratic.z * y + linear.y
  );
  float signedDistanceMm = conicValue / max(length(conicGradient), 1e-6);
  float edgeFeatherMm = groundGlassCoverageEdgeFeatherMm;
  if (edgeFeatherMm <= 0.0) return conicValue <= 0.0 ? 1.0 : 0.0;
  float halfFeatherMm = edgeFeatherMm * 0.5;
  return 1.0 - smoothstep(
    -halfFeatherMm,
    halfFeatherMm,
    signedDistanceMm
  );
}

vec2 mapGroundGlassRttTextureUvToCanonicalFilmUv(vec2 textureUv) {
  // The off-axis camera's reflected film corners make each sampled source
  // texel correspond directly to this physical film-local coordinate.
  return textureUv;
}

vec2 resolveGroundGlassFilmPointMm(vec2 textureUv) {
  vec2 canonicalFilmLocalUv =
    mapGroundGlassRttTextureUvToCanonicalFilmUv(textureUv) - vec2(0.5);
  return vec2(
    groundGlassFilmWindowCenterXMm +
      canonicalFilmLocalUv.x * groundGlassFilmWindowWidthMm,
    groundGlassFilmWindowCenterYMm -
      canonicalFilmLocalUv.y * groundGlassFilmWindowHeightMm
  );
}

void main(){
  vec2 screenUv = vUv;
  vec2 sampleUv = vec2(
    (flipDisplayX > 0.5) ? 1.0 - screenUv.x : screenUv.x,
    (flipDisplayY > 0.5) ? 1.0 - screenUv.y : screenUv.y
  );
  vec4 gathered = texture2D(tGather, sampleUv);
  if(useNearGather > 0.5){
    vec4 nearLayer = texture2D(tNearGather, sampleUv);
    gathered.rgb = mix(gathered.rgb, nearLayer.rgb, clamp(nearLayer.a, 0.0, 1.0));
  }

  // Keep the source sample in its configured off-axis camera coordinates.
  // Raw/Upright only select the source texel; they do not redefine its
  // physical film-local position.
  vec2 filmPointMm = resolveGroundGlassFilmPointMm(sampleUv);
  float groundGlassNaturalIlluminationGain =
    resolveGroundGlassNaturalIllumination(filmPointMm);
  float groundGlassCoverageGain = resolveGroundGlassCoverage(filmPointMm);

  // The post-process render targets carry linear-light scene values. Apply
  // global aperture/bellows throughput and the separate spatial natural
  // illumination factor so scene lighting and Ground Glass optics remain
  // independent from one another.
  gathered.rgb *= groundGlassIlluminanceGain;
  gathered.rgb *= groundGlassNaturalIlluminationGain;
  gathered.rgb *= groundGlassCoverageGain;
  gl_FragColor = gathered;
}
`;
