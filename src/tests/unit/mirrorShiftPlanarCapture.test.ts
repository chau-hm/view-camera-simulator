import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { createMirrorShiftPlanarCapture } from "../../render/mirrorShiftPlanarCapture";
import {
  createMirrorShiftGroup,
  disposeMirrorShiftGroup,
  getMirrorShiftAperture,
} from "../../render/MirrorShiftSubjectFactory";

describe("Mirror Shift renderer-local capture", () => {
  it("keeps the physical aperture open and the rear wall visible from inside the room", () => {
    const subject = createMirrorShiftGroup();
    try {
      subject.updateMatrixWorld(true);
      const receiver = getMirrorShiftAperture(subject);
      const wall = subject.getObjectByName("mirror-shift-rear-wall");
      expect(receiver).toBeInstanceOf(THREE.Mesh);
      expect(wall).toBeInstanceOf(THREE.Mesh);

      for (const point of [
        new THREE.Vector3(0, 0, 4.2),
        new THREE.Vector3(-1.59, 1.48, 4.2),
        new THREE.Vector3(1.59, -1.08, 4.2),
      ]) {
        const ray = new THREE.Raycaster(new THREE.Vector3(), point.clone().normalize());
        expect(ray.intersectObject(subject, true)[0]?.object).toBe(receiver);
      }

      const inside = new THREE.Raycaster(new THREE.Vector3(2, 0.35, 2), new THREE.Vector3(0, 0, -1));
      expect(inside.intersectObject(subject, true)[0]?.object).toBe(wall);
      const outside = new THREE.Raycaster(new THREE.Vector3(2, 0.35, -5), new THREE.Vector3(0, 0, 1));
      expect(outside.intersectObject(wall!, false)).toHaveLength(0);
    } finally {
      disposeMirrorShiftGroup(subject);
    }
  });

  it("keeps the borrowed Observer material out of subject disposal", () => {
    const subject = createMirrorShiftGroup();
    const receiver = getMirrorShiftAperture(subject);
    if (!receiver || Array.isArray(receiver.material)) throw new Error("Missing factory aperture");
    const capture = createMirrorShiftPlanarCapture();
    const subjectMaterialDisposed = vi.fn();
    const captureMaterialDisposed = vi.fn();
    receiver.material.addEventListener("dispose", subjectMaterialDisposed);
    capture.material.addEventListener("dispose", captureMaterialDisposed);
    receiver.material = capture.material;

    try {
      disposeMirrorShiftGroup(subject);
      expect(subjectMaterialDisposed).toHaveBeenCalledTimes(1);
      expect(captureMaterialDisposed).not.toHaveBeenCalled();
    } finally {
      capture.dispose();
    }
    expect(captureMaterialDisposed).toHaveBeenCalledTimes(1);
  });

  it.each([false, true])("restores state after a capture with render failure = %s", (fails) => {
    const scene = new THREE.Scene();
    const physical = new THREE.Group();
    const body = new THREE.Group();
    const aperture = new THREE.Mesh();
    const source = new THREE.Mesh();
    const externalHelper = new THREE.Mesh();
    const bodyMesh = new THREE.Mesh();
    const teaching = new THREE.Group();
    const filmGuide = new THREE.Mesh();
    teaching.userData.teachingOverlay = true;
    teaching.add(filmGuide);
    physical.add(source, aperture);
    body.add(bodyMesh, teaching);
    body.visible = false;
    scene.add(physical, body, externalHelper);

    const direct = new THREE.PerspectiveCamera(45, 1.25, 0.02, 25);
    direct.position.z = 1;
    direct.lookAt(0, 0, 4.2);
    direct.setViewOffset(500, 400, 41, 17, 350, 270);
    const apparentPoint = new THREE.Vector3(0.23, 0.17, 6);
    const physicalPoint = new THREE.Vector3(0.23, 0.17, 2.4);
    const capture = createMirrorShiftPlanarCapture();
    const previousTarget = new THREE.WebGLRenderTarget(7, 8);
    const previousPlanes = [new THREE.Plane(new THREE.Vector3(0, 1, 0), 2)];
    let target = previousTarget;
    let clipFace = 2;
    let mip = 1;
    let clearAlpha = 0.25;
    const shadowMap = { needsUpdate: true };
    const clearColor = new THREE.Color("#684219");
    const renderFailure = new Error("test capture render failure");
    const renderer = {
      clippingPlanes: previousPlanes,
      autoClear: false,
      autoClearColor: false,
      autoClearDepth: true,
      autoClearStencil: false,
      shadowMap,
      getRenderTarget: () => target,
      getActiveCubeFace: () => clipFace,
      getActiveMipmapLevel: () => mip,
      getClearColor: (color: THREE.Color) => color.copy(clearColor),
      getClearAlpha: () => clearAlpha,
      setClearColor: (color: THREE.Color | number, alpha: number) => {
        clearColor.set(color);
        clearAlpha = alpha;
      },
      setRenderTarget: (next: THREE.WebGLRenderTarget, nextFace = 0, nextMip = 0) => {
        target = next;
        clipFace = nextFace;
        mip = nextMip;
      },
      clear: vi.fn(),
      render: vi.fn((mounted: THREE.Scene, view: THREE.PerspectiveCamera) => {
        shadowMap.needsUpdate = false;
        expect(mounted).toBe(scene);
        expect(view).toBe(capture.camera);
        expect(view.position.z).toBeCloseTo(7.4);
        const directNdc = apparentPoint.clone().project(direct);
        const reflectedNdc = physicalPoint.clone().project(view);
        expect(reflectedNdc.x).toBeCloseTo(-directNdc.x, 9);
        expect(reflectedNdc.y).toBeCloseTo(directNdc.y, 9);
        expect(reflectedNdc.z).toBeCloseTo(directNdc.z, 9);
        expect(target).toBe(capture.target);
        const [plane] = renderer.clippingPlanes;
        expect(plane.distanceToPoint(new THREE.Vector3(0, 0, 4))).toBeGreaterThan(0);
        expect(plane.distanceToPoint(new THREE.Vector3(0, 0, 4.4))).toBeLessThan(0);
        expect(source.visible && body.visible && bodyMesh.visible).toBe(true);
        expect(aperture.visible || externalHelper.visible || filmGuide.visible).toBe(false);
        if (fails) throw renderFailure;
      }),
    };
    const render = () => capture.capture(
      renderer as unknown as THREE.WebGLRenderer, scene, direct, physical, aperture, body, 40, 32,
    );

    try {
      if (fails) {
        expect(render).toThrow(expect.objectContaining({ errors: [renderFailure] }));
      } else {
        expect(render()).toBe(true);
      }
      expect(renderer.render).toHaveBeenCalledTimes(1);
      expect(renderer.clippingPlanes).toBe(previousPlanes);
      expect(renderer.autoClear).toBe(false);
      expect(renderer.autoClearColor).toBe(false);
      expect(renderer.autoClearDepth).toBe(true);
      expect(renderer.autoClearStencil).toBe(false);
      expect(shadowMap.needsUpdate).toBe(true);
      expect(target).toBe(previousTarget);
      expect([clipFace, mip]).toEqual([2, 1]);
      expect(clearColor.getHexString()).toBe("684219");
      expect(clearAlpha).toBe(0.25);
      expect(aperture.visible && externalHelper.visible && filmGuide.visible).toBe(true);
      expect(body.visible).toBe(false);

      direct.position.z = 5;
      expect(render()).toBe(false);
      expect(renderer.render).toHaveBeenCalledTimes(1);
    } finally {
      capture.dispose();
      previousTarget.dispose();
    }
  });
});
