import * as THREE from "three";
import { createPlanarReflection } from "../core/math/planarReflection";
import { mirrorShiftGeometry } from "../scenes/mirrorShiftGeometry";
import { derivePlanarReflectionCamera } from "./planarReflectionCamera";
import { WORLD_SCALE } from "./rttUtils";

const mirrorNormalTowardRoom = {
  x: -mirrorShiftGeometry.mirror.plane.normal.x,
  y: -mirrorShiftGeometry.mirror.plane.normal.y,
  z: -mirrorShiftGeometry.mirror.plane.normal.z,
};

const mirrorReflection = createPlanarReflection({
  pointMm: mirrorShiftGeometry.mirror.plane.point,
  normal: mirrorNormalTowardRoom,
});

const isRenderable = (object: THREE.Object3D): boolean => {
  const candidate = object as THREE.Object3D & {
    isMesh?: boolean;
    isLine?: boolean;
    isPoints?: boolean;
    isSprite?: boolean;
  };
  return Boolean(candidate.isMesh || candidate.isLine || candidate.isPoints || candidate.isSprite);
};

const isWithin = (object: THREE.Object3D, root: THREE.Object3D): boolean => {
  for (let current: THREE.Object3D | null = object; current; current = current.parent) {
    if (current === root) return true;
  }
  return false;
};

const hasTeachingOverlayAncestor = (object: THREE.Object3D): boolean => {
  for (let current: THREE.Object3D | null = object; current; current = current.parent) {
    if (current.userData.teachingOverlay === true) return true;
  }
  return false;
};

const materialVertexShader = /* glsl */ `
  varying vec3 vWorldPosition;

  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPosition = worldPosition.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const materialFragmentShader = /* glsl */ `
  uniform sampler2D uReflectionMap;
  uniform mat4 uReflectedViewProjection;
  uniform float uCaptureActive;
  uniform float uSurfaceAlpha;
  uniform vec3 uFallbackColor;
  varying vec3 vWorldPosition;

  void main() {
    vec3 reflectedColor = uFallbackColor;
    if (uCaptureActive > 0.5) {
      vec4 projected = uReflectedViewProjection * vec4(vWorldPosition, 1.0);
      if (projected.w > 0.0) {
        vec2 uv = projected.xy / projected.w * 0.5 + 0.5;
        if (all(greaterThanEqual(uv, vec2(0.0))) && all(lessThanEqual(uv, vec2(1.0)))) {
          reflectedColor = texture2D(uReflectionMap, uv).rgb;
        }
      }
    }

    gl_FragColor = vec4(reflectedColor, uSurfaceAlpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export type MirrorShiftPlanarCaptureOptions = Readonly<{
  markApertureInAlpha?: boolean;
  colorType?: THREE.TextureDataType;
}>;

export type MirrorShiftPlanarCapture = Readonly<{
  camera: THREE.PerspectiveCamera;
  target: THREE.WebGLRenderTarget;
  material: THREE.ShaderMaterial;
  capture: (
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    sourceCamera: THREE.PerspectiveCamera,
    physicalSubject: THREE.Object3D,
    aperture: THREE.Mesh,
    physicalCameraBody: THREE.Object3D | null,
    width: number,
    height: number,
  ) => boolean;
  dispose: () => void;
}>;

/** A renderer-local, non-recursive reflection capture for the Mirror Shift aperture. */
export const createMirrorShiftPlanarCapture = (
  {
    markApertureInAlpha = false,
    colorType = THREE.UnsignedByteType,
  }: MirrorShiftPlanarCaptureOptions = {},
): MirrorShiftPlanarCapture => {
  const depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
  depthTexture.format = THREE.DepthFormat;
  depthTexture.minFilter = THREE.NearestFilter;
  depthTexture.magFilter = THREE.NearestFilter;

  const target = new THREE.WebGLRenderTarget(1, 1, {
    format: THREE.RGBAFormat,
    type: colorType,
    depthBuffer: true,
    stencilBuffer: false,
  });
  target.texture.name = "mirror-shift-planar-reflection-color";
  target.texture.colorSpace = THREE.NoColorSpace;
  target.texture.minFilter = THREE.LinearFilter;
  target.texture.magFilter = THREE.LinearFilter;
  target.texture.generateMipmaps = false;
  target.depthTexture = depthTexture;

  const camera = new THREE.PerspectiveCamera(45, 1, 0.01, 200);
  camera.name = "mirror-shift-planar-reflection-camera";

  const material = new THREE.ShaderMaterial({
    name: "mirror-shift-planar-reflection-aperture",
    uniforms: {
      uReflectionMap: { value: target.texture },
      uReflectedViewProjection: { value: new THREE.Matrix4() },
      uCaptureActive: { value: 0 },
      uSurfaceAlpha: { value: markApertureInAlpha ? 0 : 1 },
      uFallbackColor: { value: new THREE.Color("#35566f") },
    },
    vertexShader: materialVertexShader,
    fragmentShader: materialFragmentShader,
    side: THREE.DoubleSide,
    depthTest: true,
    depthWrite: true,
    transparent: false,
    toneMapped: true,
  });

  const clipNormal = new THREE.Vector3(
    mirrorReflection.plane.normal.x,
    mirrorReflection.plane.normal.y,
    mirrorReflection.plane.normal.z,
  );
  const clipPlane = new THREE.Plane(
    clipNormal,
    -mirrorReflection.plane.distance * WORLD_SCALE,
  );
  const minReflectiveDistance = 1e-9;

  let disposed = false;

  const capture: MirrorShiftPlanarCapture["capture"] = (
    renderer,
    scene,
    sourceCamera,
    physicalSubject,
    aperture,
    physicalCameraBody,
    width,
    height,
  ) => {
    if (disposed) return false;
    material.uniforms.uCaptureActive.value = 0;

    const captureWidth = Math.floor(width);
    const captureHeight = Math.floor(height);
    if (captureWidth < 1 || captureHeight < 1) return false;

    const origin = new THREE.Vector3();
    sourceCamera.updateWorldMatrix(true, false);
    origin.setFromMatrixPosition(sourceCamera.matrixWorld);
    const signedReflectiveDistance = clipNormal.dot(origin) + clipPlane.constant;
    if (signedReflectiveDistance <= minReflectiveDistance) return false;

    if (target.width !== captureWidth || target.height !== captureHeight) {
      target.setSize(captureWidth, captureHeight);
    }

    derivePlanarReflectionCamera(sourceCamera, mirrorReflection, camera);
    camera.updateWorldMatrix(true, false);
    material.uniforms.uReflectedViewProjection.value
      .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);

    const previousTarget = renderer.getRenderTarget();
    const previousCubeFace = renderer.getActiveCubeFace();
    const previousMipmapLevel = renderer.getActiveMipmapLevel();
    const previousClearColor = renderer.getClearColor(new THREE.Color());
    const previousClearAlpha = renderer.getClearAlpha();
    const previousClippingPlanes = renderer.clippingPlanes;
    const previousAutoClear = renderer.autoClear;
    const previousAutoClearColor = renderer.autoClearColor;
    const previousAutoClearDepth = renderer.autoClearDepth;
    const previousAutoClearStencil = renderer.autoClearStencil;
    const previousShadowMapNeedsUpdate = renderer.shadowMap.needsUpdate;
    const visibility: Array<readonly [THREE.Object3D, boolean]> = [];
    const restoreFailures: unknown[] = [];
    let captureError: unknown;
    let didCapture = false;

    const restore = (action: () => void): void => {
      try {
        action();
      } catch (error) {
        restoreFailures.push(error);
      }
    };

    const apertureWasVisible = aperture.visible;
    const physicalCameraBodyWasVisible = physicalCameraBody?.visible ?? null;
    try {
      const allowedRoots = physicalCameraBody
        ? [physicalSubject, physicalCameraBody]
        : [physicalSubject];
      scene.traverse((object) => {
        if (!isRenderable(object)) return;
        const isAllowed = allowedRoots.some((root) => isWithin(object, root));
        const mustHide = object === aperture || !isAllowed || hasTeachingOverlayAncestor(object);
        if (!mustHide) return;
        visibility.push([object, object.visible]);
        object.visible = false;
      });
      aperture.visible = false;
      if (physicalCameraBody) physicalCameraBody.visible = true;

      renderer.clippingPlanes = [clipPlane];
      renderer.setRenderTarget(target);
      renderer.setClearColor(0x000000, 0);
      renderer.autoClear = true;
      renderer.autoClearColor = true;
      renderer.autoClearDepth = true;
      renderer.autoClearStencil = true;
      // The target owns a full-frame viewport/scissor; restoring the prior target reapplies its stored state.
      renderer.render(scene, camera);
      material.uniforms.uCaptureActive.value = 1;
      didCapture = true;
    } catch (error) {
      captureError = error;
    } finally {
      for (let index = visibility.length - 1; index >= 0; index -= 1) {
        const [object, wasVisible] = visibility[index];
        restore(() => {
          object.visible = wasVisible;
        });
      }
      restore(() => {
        aperture.visible = apertureWasVisible;
      });
      if (physicalCameraBody && physicalCameraBodyWasVisible !== null) {
        restore(() => {
          physicalCameraBody.visible = physicalCameraBodyWasVisible;
        });
      }
      restore(() => {
        renderer.setRenderTarget(previousTarget, previousCubeFace, previousMipmapLevel);
      });
      restore(() => {
        renderer.setClearColor(previousClearColor, previousClearAlpha);
      });
      restore(() => {
        renderer.clippingPlanes = previousClippingPlanes;
      });
      restore(() => {
        renderer.autoClear = previousAutoClear;
        renderer.autoClearColor = previousAutoClearColor;
        renderer.autoClearDepth = previousAutoClearDepth;
        renderer.autoClearStencil = previousAutoClearStencil;
      });
      restore(() => {
        renderer.shadowMap.needsUpdate = previousShadowMapNeedsUpdate;
      });
    }

    if (captureError !== undefined || restoreFailures.length > 0) {
      const errors = captureError === undefined ? restoreFailures : [captureError, ...restoreFailures];
      throw new AggregateError(errors, "Mirror Shift planar reflection capture failed");
    }
    return didCapture;
  };

  return {
    camera,
    target,
    material,
    capture,
    dispose: () => {
      if (disposed) return;
      disposed = true;
      target.dispose();
      material.dispose();
    },
  };
};
