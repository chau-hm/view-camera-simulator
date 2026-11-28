import * as THREE from "three";
import { createPlanarReflection } from "../core/math/planarReflection";
import { mirrorShiftGeometry } from "../scenes/mirrorShiftGeometry";
import {
  buildGroundGlassApertureGatherFragmentShader,
  buildGroundGlassPhysicalCocFragmentShader,
  mirrorShiftRasterUvGlsl,
} from "./groundGlassDofShaderSources";
import { vecToWorld } from "./rttUtils";

const { point, normal } = mirrorShiftGeometry.mirror.plane;
const reflection = createPlanarReflection({ pointMm: point, normal });
const vector = (value: { x: number; y: number; z: number }) => new THREE.Vector3().copy(value);

const reflectionWorldMatrix = new THREE.Matrix4()
  .makeBasis(
    vector(reflection.reflectDirection({ x: 1, y: 0, z: 0 })),
    vector(reflection.reflectDirection({ x: 0, y: 1, z: 0 })),
    vector(reflection.reflectDirection({ x: 0, y: 0, z: 1 })),
  )
  .setPosition(...vecToWorld(reflection.translationMm));

/**
 * The opaque scene color carries the exact aperture pixel tag in alpha. It
 * keeps its hardware depth for primary visibility. Reflected source depth is
 * used for reflected/reflected gather and to reconstruct apparent pose for CoC.
 */
export const mirrorShiftGroundGlassCocShader = buildGroundGlassPhysicalCocFragmentShader({
  uniforms: `
uniform float mirrorCaptureValid;
uniform sampler2D tMirrorTaggedColor;
uniform highp sampler2D tMirrorReflectedDepth;
uniform mat4 mirrorInverseProjection;
uniform mat4 mirrorCameraWorld;
uniform mat4 mirrorReflectionWorld;
${mirrorShiftRasterUvGlsl}
`,
  resolve: `
  if(mirrorCaptureValid > 0.5 && texture2D(tMirrorTaggedColor, vUv).a < 0.5){
    vec2 reflectedUv = mirrorShiftRasterUv(vUv);
    float reflectedDepth = texture2D(tMirrorReflectedDepth, reflectedUv).r;
    if(reflectedDepth >= 1.0){
      gl_FragColor = vec4(encodeSignedPhysicalCoCDiameterMm(0.0), 0.0, 0.0, 0.0);
      return;
    }
    vec3 sourceWorld = reconstructWorldPosition(
      reflectedUv, reflectedDepth, mirrorInverseProjection, mirrorCameraWorld
    );
    worldPos = (mirrorReflectionWorld * vec4(sourceWorld, 1.0)).xyz;
  }
`,
});

export const mirrorShiftGroundGlassGatherShader = buildGroundGlassApertureGatherFragmentShader(true);

export const createMirrorShiftGroundGlassDepthUniforms = () => ({
  mirrorCaptureValid: { value: 0 },
  tMirrorReflectedDepth: { value: null as THREE.DepthTexture | null },
});

export const createMirrorShiftGroundGlassFocusUniforms = () => ({
  ...createMirrorShiftGroundGlassDepthUniforms(),
  tMirrorTaggedColor: { value: null as THREE.Texture | null },
  mirrorInverseProjection: { value: new THREE.Matrix4() },
  mirrorCameraWorld: { value: new THREE.Matrix4() },
  mirrorReflectionWorld: { value: reflectionWorldMatrix },
});

export const bindMirrorShiftGroundGlassDepth = (
  material: THREE.ShaderMaterial,
  target: THREE.WebGLRenderTarget | null,
): void => {
  const depth = target?.depthTexture ?? null;
  material.uniforms.mirrorCaptureValid.value = depth ? 1 : 0;
  material.uniforms.tMirrorReflectedDepth.value = depth;
};

export const bindMirrorShiftGroundGlassFocus = (
  material: THREE.ShaderMaterial,
  sceneColor: THREE.Texture,
  capture: { target: THREE.WebGLRenderTarget; camera: THREE.PerspectiveCamera } | null,
): void => {
  const uniforms = material.uniforms;
  uniforms.tMirrorTaggedColor.value = sceneColor;
  bindMirrorShiftGroundGlassDepth(material, capture?.target ?? null);
  if (capture) {
    uniforms.mirrorInverseProjection.value = capture.camera.projectionMatrixInverse;
    uniforms.mirrorCameraWorld.value = capture.camera.matrixWorld;
  }
};
