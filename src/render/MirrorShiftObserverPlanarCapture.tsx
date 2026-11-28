import { useCallback, useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { DerivedOpticsState } from "../types/optics";
import {
  findMirrorShiftPhysicalSubject,
  getMirrorShiftAperture,
} from "./MirrorShiftSubjectFactory";
import {
  createMirrorShiftPlanarCapture,
  type MirrorShiftPlanarCapture,
} from "./mirrorShiftPlanarCapture";

const DIAGNOSTIC_ATTRIBUTES = [
  "data-mirror-shift-reflection-active",
  "data-mirror-shift-reflection-capture-count",
  "data-mirror-shift-reflection-target-id",
  "data-mirror-shift-reflection-width",
  "data-mirror-shift-reflection-height",
  "data-mirror-shift-reflection-source",
  "data-mirror-shift-reflection-destination",
  "data-mirror-shift-reflection-source-camera-id",
  "data-mirror-shift-reflection-source-camera-position",
  "data-mirror-shift-reflection-capture-camera-id",
  "data-mirror-shift-reflection-capture-camera-position",
  "data-mirror-shift-reflection-status",
] as const;

type CaptureSignature = Readonly<{
  opticsState: DerivedOpticsState;
  subject: THREE.Object3D;
  physicalCameraBody: THREE.Object3D | null;
  cameraWorld: string;
  cameraProjection: string;
  cameraLayerMask: number;
  width: number;
  height: number;
  environment: THREE.Texture | null;
  environmentVersion: number;
  environmentIntensity: number;
  environmentRotation: string;
  background: string;
  shadowMapEnabled: boolean;
  shadowMapType: number;
}>;

const matrixSignature = (matrix: THREE.Matrix4): string =>
  matrix.elements.map((value) => Math.round(value * 1e8) / 1e8).join(",");

const colorSignature = (color: THREE.Color): string =>
  [color.r, color.g, color.b].map((value) => Math.round(value * 1e8) / 1e8).join(",");

const backgroundSignature = (background: THREE.Scene["background"]): string => {
  if (background instanceof THREE.Color) return `color:${colorSignature(background)}`;
  if (background instanceof THREE.Texture) return `texture:${background.uuid}:${background.version}`;
  return "none";
};

const sameCaptureSignature = (
  previous: CaptureSignature | null,
  next: CaptureSignature,
): boolean => Boolean(
  previous &&
  previous.opticsState === next.opticsState &&
  previous.subject === next.subject &&
  previous.physicalCameraBody === next.physicalCameraBody &&
  previous.cameraWorld === next.cameraWorld &&
  previous.cameraProjection === next.cameraProjection &&
  previous.cameraLayerMask === next.cameraLayerMask &&
  previous.width === next.width &&
  previous.height === next.height &&
  previous.environment === next.environment &&
  previous.environmentVersion === next.environmentVersion &&
  previous.environmentIntensity === next.environmentIntensity &&
  previous.environmentRotation === next.environmentRotation &&
  previous.background === next.background &&
  previous.shadowMapEnabled === next.shadowMapEnabled &&
  previous.shadowMapType === next.shadowMapType
);

const isAttachedToScene = (object: THREE.Object3D, scene: THREE.Scene): boolean => {
  let root = object;
  while (root.parent) root = root.parent;
  return root === scene;
};

const findPhysicalCameraBody = (scene: THREE.Scene): THREE.Object3D | null => {
  let body: THREE.Object3D | null = null;
  scene.traverse((object) => {
    if (
      body === null &&
      object.userData.cameraAssemblyRoot === true &&
      object.userData.cameraVariant === "current"
    ) {
      body = object;
    }
  });
  return body;
};

const formatWorldPosition = (position: THREE.Vector3): string =>
  position.toArray().map((value) => value.toFixed(6)).join(",");

type MirrorShiftObserverPlanarCaptureProps = {
  opticsState: DerivedOpticsState;
};

/**
 * Mirror Shift's room, lights, and materials are static. Recapture when canonical optics,
 * registered roots, Observer projection/view, target size, or world environment changes.
 * Future animated room materials or lights must add an explicit capture input revision.
 */
export const MirrorShiftObserverPlanarCapture = ({
  opticsState,
}: MirrorShiftObserverPlanarCaptureProps) => {
  const { camera, gl, scene } = useThree();
  const captureRef = useRef<MirrorShiftPlanarCapture | null>(null);
  const subjectRef = useRef<THREE.Object3D | null>(null);
  const physicalCameraBodyRef = useRef<THREE.Object3D | null>(null);
  const apertureRef = useRef<THREE.Mesh | null>(null);
  const originalMaterialRef = useRef<THREE.Material | THREE.Material[] | null>(null);
  const lastCaptureSignatureRef = useRef<CaptureSignature | null>(null);
  const captureCountRef = useRef(0);
  const drawingBufferSizeRef = useRef(new THREE.Vector2());

  const restoreApertureMaterial = useCallback(() => {
    const aperture = apertureRef.current;
    const originalMaterial = originalMaterialRef.current;
    const captureMaterial = captureRef.current?.material;
    if (aperture && aperture.material === captureMaterial && originalMaterial) {
      aperture.material = originalMaterial;
    }
    apertureRef.current = null;
    originalMaterialRef.current = null;
  }, []);

  useEffect(() => {
    const capture = createMirrorShiftPlanarCapture();
    captureRef.current = capture;
    captureCountRef.current = 0;
    lastCaptureSignatureRef.current = null;
    let retiring = false;
    const reportTargetDisposed = () => {
      if (!retiring || !import.meta.env.DEV) return;
      document.dispatchEvent(new CustomEvent("mirror-shift-reflection-disposed", {
        detail: { surface: "observer", targetId: capture.target.texture.uuid },
      }));
    };
    if (import.meta.env.DEV) capture.target.addEventListener("dispose", reportTargetDisposed);
    return () => {
      restoreApertureMaterial();
      retiring = true;
      capture.dispose();
      if (captureRef.current === capture) captureRef.current = null;
      if (!import.meta.env.DEV) return;
      const canvas = gl.domElement as HTMLCanvasElement;
      capture.target.removeEventListener("dispose", reportTargetDisposed);
      for (const attribute of DIAGNOSTIC_ATTRIBUTES) canvas.removeAttribute(attribute);
    };
  }, [gl.domElement, restoreApertureMaterial]);

  useFrame(() => {
    const capture = captureRef.current;
    if (!capture) return;
    const canvas = gl.domElement as HTMLCanvasElement;
    const reportStatus = (status: string, active: boolean) => {
      if (!import.meta.env.DEV) return;
      canvas.setAttribute("data-mirror-shift-reflection-active", String(active));
      canvas.setAttribute("data-mirror-shift-reflection-status", status);
    };

    if (
      !(camera instanceof THREE.PerspectiveCamera) ||
      (gl as unknown as { isWebGLRenderer?: boolean }).isWebGLRenderer !== true
    ) {
      restoreApertureMaterial();
      lastCaptureSignatureRef.current = null;
      reportStatus("unsupported-renderer-or-camera", false);
      return;
    }

    const renderer = gl as unknown as THREE.WebGLRenderer;
    const subject = subjectRef.current && isAttachedToScene(subjectRef.current, scene)
      ? subjectRef.current
      : findMirrorShiftPhysicalSubject(scene);
    if (!subject) {
      subjectRef.current = null;
      restoreApertureMaterial();
      lastCaptureSignatureRef.current = null;
      reportStatus("physical-subject-unavailable", false);
      return;
    }
    subjectRef.current = subject;

    const aperture = getMirrorShiftAperture(subject);
    if (!aperture) {
      restoreApertureMaterial();
      lastCaptureSignatureRef.current = null;
      reportStatus("aperture-unavailable", false);
      return;
    }
    if (apertureRef.current && apertureRef.current !== aperture) restoreApertureMaterial();

    const physicalCameraBody =
      physicalCameraBodyRef.current && isAttachedToScene(physicalCameraBodyRef.current, scene)
        ? physicalCameraBodyRef.current
        : findPhysicalCameraBody(scene);
    physicalCameraBodyRef.current = physicalCameraBody;

    camera.updateWorldMatrix(true, false);
    const size = renderer.getDrawingBufferSize(drawingBufferSizeRef.current);
    const background = scene.background;
    const signature: CaptureSignature = {
      opticsState,
      subject,
      physicalCameraBody,
      cameraWorld: matrixSignature(camera.matrixWorld),
      cameraProjection: matrixSignature(camera.projectionMatrix),
      cameraLayerMask: camera.layers.mask,
      width: size.x,
      height: size.y,
      environment: scene.environment,
      environmentVersion: scene.environment?.version ?? 0,
      environmentIntensity: scene.environmentIntensity,
      environmentRotation: [
        scene.environmentRotation.x,
        scene.environmentRotation.y,
        scene.environmentRotation.z,
        scene.environmentRotation.order,
      ].join(","),
      background: backgroundSignature(background),
      shadowMapEnabled: renderer.shadowMap.enabled,
      shadowMapType: renderer.shadowMap.type,
    };
    if (sameCaptureSignature(lastCaptureSignatureRef.current, signature) && aperture.material === capture.material) {
      reportStatus("capturing", true);
      return;
    }

    const didCapture = capture.capture(
      renderer,
      scene,
      camera,
      subject,
      aperture,
      physicalCameraBody,
      size.x,
      size.y,
    );
    if (!didCapture) {
      restoreApertureMaterial();
      lastCaptureSignatureRef.current = null;
      reportStatus("outside-reflective-half-space", false);
      return;
    }

    if (aperture.material !== capture.material) {
      apertureRef.current = aperture;
      originalMaterialRef.current = aperture.material;
      aperture.material = capture.material;
    }
    lastCaptureSignatureRef.current = signature;
    captureCountRef.current += 1;

    if (import.meta.env.DEV) {
      const sourcePosition = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld);
      const capturePosition = new THREE.Vector3().setFromMatrixPosition(capture.camera.matrixWorld);
      canvas.setAttribute("data-mirror-shift-reflection-active", "true");
      canvas.setAttribute("data-mirror-shift-reflection-status", "capturing");
      canvas.setAttribute("data-mirror-shift-reflection-capture-count", String(captureCountRef.current));
      canvas.setAttribute("data-mirror-shift-reflection-target-id", capture.target.texture.uuid);
      canvas.setAttribute("data-mirror-shift-reflection-width", String(capture.target.width));
      canvas.setAttribute("data-mirror-shift-reflection-height", String(capture.target.height));
      canvas.setAttribute("data-mirror-shift-reflection-source", "observer-perspective-camera");
      canvas.setAttribute("data-mirror-shift-reflection-destination", "renderer-local-target");
      canvas.setAttribute("data-mirror-shift-reflection-source-camera-id", camera.uuid);
      canvas.setAttribute("data-mirror-shift-reflection-source-camera-position", formatWorldPosition(sourcePosition));
      canvas.setAttribute("data-mirror-shift-reflection-capture-camera-id", capture.camera.uuid);
      canvas.setAttribute("data-mirror-shift-reflection-capture-camera-position", formatWorldPosition(capturePosition));
    }
  });

  return null;
};
