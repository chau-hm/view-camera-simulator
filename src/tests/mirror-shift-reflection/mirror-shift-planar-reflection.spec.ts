import { mkdir, writeFile } from "node:fs/promises";
import { BoxGeometry, Mesh, MeshBasicMaterial, PerspectiveCamera, Raycaster, Vector2, Vector3 } from "three";
import {
  nearestOpaqueReflectedSource,
  projectRawMeshBounds,
  type MirrorShiftPublicProbeEvidence,
  type MirrorShiftPublicProbeIntent,
} from "./mirror-shift-public-frame-probe";
import { expect, test, type Locator, type Page, type TestInfo } from "@playwright/test";
import { resolveMirrorShiftStudioPhysicalBounds } from "../../render/MirrorShiftStudioRoom";
import { mirrorShiftGeometry } from "../../scenes/mirrorShiftGeometry";
import {
  MIRROR_SHIFT_FRONT_SHIFT_RANGE_MM,
  MIRROR_SHIFT_RIG_LATERAL_RANGE_MM,
} from "../../scenes/mirrorShiftLessonState";
import {
  expectLearningFeedbackCompleted,
  getLearningOverlay,
  openLearningDrawer,
  openLearningFeedback,
} from "../e2e/helpers/learningOverlay";

const expectRenderer = expect.configure({ timeout: 30_000 });

type GroundGlassFrameState = Readonly<{
  requestId: string;
  completedRequestId: string;
  lifecycle: string;
  status: string;
}>;

type MirrorShiftPublicProbeWindow = Window & {
  __mirrorShiftPublicProbeIntent?: MirrorShiftPublicProbeIntent | null;
  __mirrorShiftPublicProbeEvidence?: Record<string, MirrorShiftPublicProbeEvidence>;
  __mirrorShiftPublicProbeError?: string | null;
  __mirrorShiftPublicProbeReady?: boolean;
  __mirrorShiftPublicProbeDispose?: () => void;
};

const readGroundGlassFrame = async (rtt: Locator): Promise<GroundGlassFrameState> => rtt.evaluate((element) => ({
  requestId: element.getAttribute("data-frame-request-id") ?? "",
  completedRequestId: element.getAttribute("data-last-completed-request-id") ?? "",
  lifecycle: element.getAttribute("data-render-host-lifecycle") ?? "",
  status: element.getAttribute("data-frame-result-status") ?? "",
}));

const waitForAcceptedGroundGlassFrame = async (
  rtt: Locator,
  previousRequestId?: string,
): Promise<GroundGlassFrameState> => {
  await expectRenderer.poll(async () => {
    const frame = await readGroundGlassFrame(rtt);
    return frame.lifecycle === "ready" && frame.status === "completed" &&
      frame.requestId.length > 0 && frame.requestId === frame.completedRequestId &&
      (previousRequestId === undefined || frame.requestId !== previousRequestId);
  }, { timeout: 120_000 }).toBe(true);
  return readGroundGlassFrame(rtt);
};

const installMirrorShiftPublicProbe = async (page: Page) => {
  await page.addInitScript(() => {
    const probeWindow = window as MirrorShiftPublicProbeWindow;
    probeWindow.__mirrorShiftPublicProbeIntent = null;
    probeWindow.__mirrorShiftPublicProbeEvidence = {};
    probeWindow.__mirrorShiftPublicProbeError = null;
    probeWindow.__mirrorShiftPublicProbeReady = false;
    const moduleUrl = new URL(
      "/src/tests/mirror-shift-reflection/mirror-shift-public-frame-probe.ts",
      window.location.origin,
    ).href;
    void import(/* @vite-ignore */ moduleUrl)
      .then((module) => module.installMirrorShiftPublicFrameProbeCollector())
      .catch((error: unknown) => {
        probeWindow.__mirrorShiftPublicProbeError = error instanceof Error ? error.message : String(error);
      });
  });
};

const setMirrorShiftPublicProbeIntent = async (page: Page, intent: MirrorShiftPublicProbeIntent) => {
  await page.evaluate((nextIntent) => {
    (window as MirrorShiftPublicProbeWindow).__mirrorShiftPublicProbeIntent = nextIntent;
  }, intent);
};

const captureStudioComparisons = process.env.MIRROR_SHIFT_STUDIO_CAPTURE === "1";

const captureMirrorShiftPublicFrameEvidence = async (
  page: Page,
  rtt: Locator,
  testInfo: TestInfo,
  intent: MirrorShiftPublicProbeIntent,
): Promise<MirrorShiftPublicProbeEvidence> => {
  const accepted = await waitForAcceptedGroundGlassFrame(rtt);
  await setMirrorShiftPublicProbeIntent(page, intent);
  await expectRenderer.poll(async () => page.evaluate((input) => {
    const probeWindow = window as MirrorShiftPublicProbeWindow;
    const frame = probeWindow.__mirrorShiftPublicProbeEvidence?.[input.id];
    const currentRequestId = document.querySelector<HTMLElement>('[data-testid="ground-glass-rtt"]')
      ?.getAttribute("data-last-completed-request-id");
    return frame?.requestId === currentRequestId || probeWindow.__mirrorShiftPublicProbeError !== null;
  }, intent), { timeout: 60_000 }).toBe(true);

  const evidence = await page.evaluate((id) => {
    const probeWindow = window as MirrorShiftPublicProbeWindow;
    if (probeWindow.__mirrorShiftPublicProbeError) throw new Error(probeWindow.__mirrorShiftPublicProbeError);
    const frame = probeWindow.__mirrorShiftPublicProbeEvidence?.[id];
    if (!frame) throw new Error(`Public production-frame evidence ${id} is missing`);
    return frame;
  }, intent.id);
  expect(evidence.requestId, "probe output must match a completed accepted public frame")
    .toBe(accepted.completedRequestId);
  await saveJsonEvidence(testInfo, `public-ground-glass-${intent.id}`, evidence);
  if (captureStudioComparisons) {
    const stage = page.getByLabel("GroundGlassViewport").locator("[data-zoomed]");
    await screenshotCanvas(stage, testInfo, `ground-glass-${intent.id}`);
    await saveJsonEvidence(testInfo, `ground-glass-${intent.id}-capture`, await readGroundGlassReflection(rtt));
  }
  return evidence;
};

type ReflectionDisposal = {
  surface: "observer" | "ground-glass";
  targetId: string;
};

type WindowWithReflectionDisposals = Window & {
  __mirrorShiftReflectionDisposals?: ReflectionDisposal[];
};

const parseWorldPosition = (value: string | null): number[] => {
  const parsed = value?.split(",").map(Number) ?? [];
  if (parsed.length !== 3 || parsed.some((coordinate) => !Number.isFinite(coordinate))) {
    throw new Error(`Invalid reflected camera world position: ${value}`);
  }
  return parsed;
};

const readObserverReflection = async (canvas: Locator, sceneRoot: Locator = canvas) => {
  const [reflection, orbitTarget] = await Promise.all([
    canvas.evaluate((element) => ({
      active: element.getAttribute("data-mirror-shift-reflection-active"),
      status: element.getAttribute("data-mirror-shift-reflection-status"),
      targetId: element.getAttribute("data-mirror-shift-reflection-target-id"),
      width: Number(element.getAttribute("data-mirror-shift-reflection-width")),
      height: Number(element.getAttribute("data-mirror-shift-reflection-height")),
      captureCount: Number(element.getAttribute("data-mirror-shift-reflection-capture-count")),
      source: element.getAttribute("data-mirror-shift-reflection-source"),
      destination: element.getAttribute("data-mirror-shift-reflection-destination"),
      sourceCameraId: element.getAttribute("data-mirror-shift-reflection-source-camera-id"),
      sourcePosition: element.getAttribute("data-mirror-shift-reflection-source-camera-position"),
      captureCameraId: element.getAttribute("data-mirror-shift-reflection-capture-camera-id"),
      capturePosition: element.getAttribute("data-mirror-shift-reflection-capture-camera-position"),
    })),
    sceneRoot.getAttribute("data-orbit-target"),
  ]);
  return {
    ...reflection,
    sourcePosition: parseWorldPosition(reflection.sourcePosition),
    orbitTarget: parseWorldPosition(orbitTarget),
    capturePosition: parseWorldPosition(reflection.capturePosition),
  };
};

const readGroundGlassReflection = async (rtt: Locator) => {
  const resourceChannel = rtt.locator("[data-rtt-resource-channel]").first();
  return {
    targetId: await resourceChannel.getAttribute("data-mirror-shift-rtt-capture-target"),
    size: await resourceChannel.getAttribute("data-mirror-shift-rtt-capture-size"),
    captureCount: Number(await resourceChannel.getAttribute("data-mirror-shift-rtt-capture-count")),
    submitMs: Number(await resourceChannel.getAttribute("data-mirror-shift-rtt-capture-submit-ms")),
    cameraPosition: parseWorldPosition(await rtt.getAttribute("data-rtt-camera-position")),
  };
};

const screenshotCanvas = async (locator: Locator, testInfo: TestInfo, name: string) => {
  const buffer = await locator.screenshot();
  await mkdir(testInfo.outputDir, { recursive: true });
  const path = testInfo.outputPath(`${name}.png`);
  await writeFile(path, buffer);
  await testInfo.attach(name, { path, contentType: "image/png" });
  return buffer;
};

const saveJsonEvidence = async (testInfo: TestInfo, name: string, value: unknown) => {
  await mkdir(testInfo.outputDir, { recursive: true });
  const path = testInfo.outputPath(`${name}.json`);
  await writeFile(path, JSON.stringify(value, null, 2));
  await testInfo.attach(name, { path, contentType: "application/json" });
};

const expectReflectedObserverPosition = (reflection: Awaited<ReturnType<typeof readObserverReflection>>) => {
  expect(reflection.capturePosition[0]).toBeCloseTo(reflection.sourcePosition[0], 6);
  expect(reflection.capturePosition[1]).toBeCloseTo(reflection.sourcePosition[1], 6);
  expect(reflection.capturePosition[2]).toBeCloseTo(8.4 - reflection.sourcePosition[2], 6);
};

const readMirrorApertureColorSample = async (
  canvas: Locator,
  screenshot: Buffer,
  pose: Awaited<ReturnType<typeof readObserverReflection>>,
) => {
  const camera = new PerspectiveCamera(45, pose.width / pose.height, 0.01, 200);
  camera.position.fromArray(pose.sourcePosition);
  camera.lookAt(new Vector3().fromArray(pose.orbitTarget));
  camera.updateMatrixWorld(true);
  const screen = (x: number, y: number, z: number) => {
    const projected = new Vector3(x, y, z).project(camera);
    return { u: (1 + projected.x) / 2, v: (1 - projected.y) / 2 };
  };
  // Aim at the apparent seat and the apparent cabinet, separated from their
  // foreground counterparts. The inset radii keep the brass outside the test.
  const locations = {
    stool: screen(0.85, -0.516, 5.30),
    foregroundStool: screen(0.85, -0.516, 3.10),
    marker: screen(-0.90, -0.40, 6.00),
  };
  return canvas.evaluate(async (_element, { screenshotBase64, locations }) => {
    const image = new Image();
    image.src = `data:image/png;base64,${screenshotBase64}`;
    await image.decode();
    const sampleCanvas = document.createElement("canvas");
    sampleCanvas.width = image.width;
    sampleCanvas.height = image.height;
    const context = sampleCanvas.getContext("2d");
    if (!context) throw new Error("Could not sample the captured Observer frame");
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, image.width, image.height).data;
    let amber = 0;
    let blue = 0;
    for (let y = 0; y < image.height; y++) {
      for (let x = 0; x < image.width; x++) {
        const index = (y * image.width + x) * 4;
        const [r, g, b] = [pixels[index]!, pixels[index + 1]!, pixels[index + 2]!];
        const u = (x + 0.5) / image.width;
        const v = (y + 0.5) / image.height;
        const near = (center: { u: number; v: number }, radius: number) =>
          Math.hypot(u - center.u, v - center.v) < radius;
        if (near(locations.stool, 0.055) && !near(locations.foregroundStool, 0.039) &&
          r > 100 && r > 1.18 * g && g > 1.45 * b) amber++;
        if (near(locations.marker, 0.055) && b > 64 && b > 1.30 * r && b > 1.16 * g) blue++;
      }
    }
    return { locations, amber, blue };
  }, { screenshotBase64: screenshot.toString("base64"), locations });
};

const orbitObserver = async (page: Page, scene: Locator) => {
  const canvas = scene.locator("canvas");
  const bounds = await canvas.boundingBox();
  if (!bounds) throw new Error("Observer canvas bounds are unavailable");
  const overlayBounds = await page.getByTestId("learning-overlay-drawer").boundingBox();
  const candidates = [
    { x: bounds.x + bounds.width * 0.58, y: bounds.y + bounds.height * 0.2 },
    { x: bounds.x + bounds.width * 0.8, y: bounds.y + bounds.height * 0.2 },
    { x: bounds.x + bounds.width * 0.2, y: bounds.y + bounds.height * 0.2 },
    { x: bounds.x + bounds.width * 0.58, y: bounds.y + bounds.height * 0.8 },
  ];
  const point = candidates.find(({ x, y }) =>
    !overlayBounds ||
    x < overlayBounds.x ||
    x > overlayBounds.x + overlayBounds.width ||
    y < overlayBounds.y ||
    y > overlayBounds.y + overlayBounds.height,
  );
  if (!point) throw new Error("No Scene orbit point available outside the learning overlay");
  const { x, y } = point;
  await page.mouse.move(x, y);
  await page.mouse.down();
  // Cross to the open interior approach while keeping the aperture in view.
  await page.mouse.move(x - 24, y - 8, { steps: 8 });
  await page.mouse.up();
};

const installReflectionDisposalObserver = async (page: Page) => {
  await page.addInitScript(() => {
    const target = window as WindowWithReflectionDisposals;
    target.__mirrorShiftReflectionDisposals = [];
    document.addEventListener("mirror-shift-reflection-disposed", (event) => {
      const detail = (event as CustomEvent<ReflectionDisposal>).detail;
      target.__mirrorShiftReflectionDisposals?.push(detail);
    });
  });
};

const readReflectionDisposals = async (page: Page) =>
  page.evaluate(
    () => (window as WindowWithReflectionDisposals).__mirrorShiftReflectionDisposals ?? [],
  );

test("nearest reflected source rejects an identically amber occluder over the stool", () => {
  const geometry = new BoxGeometry(0.25, 0.25, 0.10);
  const amber = new MeshBasicMaterial({ color: "#f0a227" });
  const stool = new Mesh(geometry, amber);
  const occluder = new Mesh(geometry, amber);
  stool.position.z = 3.1;
  const ray = new Raycaster(new Vector3(0, 0, 8.4), new Vector3(0, 0, -1));
  stool.updateMatrixWorld(true);
  try {
    expect(nearestOpaqueReflectedSource(ray, [stool], 4.2)).toBe(stool);
    occluder.position.z = 3.5;
    occluder.updateMatrixWorld(true);
    expect(ray.intersectObject(stool, false)).not.toHaveLength(0);
    expect(nearestOpaqueReflectedSource(ray, [stool, occluder], 4.2)).toBe(occluder);
    occluder.position.z = 4.8;
    occluder.updateMatrixWorld(true);
    expect(nearestOpaqueReflectedSource(ray, [stool, occluder], 4.2)).toBe(stool);
  } finally {
    geometry.dispose();
    amber.dispose();
  }
});

test("camera clearance bounds enclose off-axis geometry and reject a near-plane crossing", () => {
  const camera = new PerspectiveCamera(45, 1.2, 0.1, 20);
  camera.setViewOffset(1000, 800, 80, 40, 750, 660);
  camera.updateMatrixWorld();
  const mesh = new Mesh(new BoxGeometry(0.4, 0.5, 0.3), new MeshBasicMaterial());
  try {
    mesh.position.set(0.4, -0.2, -2);
    mesh.rotation.y = 0.35;
    mesh.updateMatrixWorld();
    const bounds = projectRawMeshBounds(mesh, camera, 1);
    const mirrored = projectRawMeshBounds(mesh, camera, -1);
    expect(mirrored.min.x).toBeCloseTo(1 - bounds.max.x, 12);
    expect(mirrored.max.y).toBeCloseTo(bounds.max.y, 12);
    const center = mesh.position.clone().project(camera);
    expect(bounds.min.x).toBeLessThan((1 + center.x) / 2);
    expect(bounds.max.x).toBeGreaterThan((1 + center.x) / 2);
    const point = new Vector3(0.16, -0.20, 0.1).applyMatrix4(mesh.matrixWorld).project(camera);
    expect(bounds.containsPoint(new Vector2((1 + point.x) / 2, (1 + point.y) / 2))).toBe(true);
    mesh.position.z = -0.25;
    mesh.updateMatrixWorld();
    expect(() => projectRawMeshBounds(mesh, camera, 1)).toThrow(/near clip boundary/);
  } finally {
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
});

test("Mirror Shift Observer captures the active public viewpoint into its own reflected target", async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  const comparisonQuery = captureStudioComparisons ? "?rttDiagnostics=1&sceneCapacityProfiling=1&dofProfiling=1" : "";
  await page.goto(`/simulator/free/mirror-shift${comparisonQuery}`);
  await page.getByRole("combobox", { name: "Render quality", exact: true })
    .selectOption({ label: "Low" });

  const scene = page.getByTestId("scene-canvas");
  const canvas = scene.locator("canvas");
  await expect(scene).toHaveAttribute("data-observer-renderer-status", "active", {
    timeout: 60_000,
  });
  await expect(canvas).toHaveAttribute("data-mirror-shift-reflection-active", "true");
  await expect(canvas).toHaveAttribute("data-mirror-shift-reflection-status", "capturing");
  await expect(canvas).toHaveAttribute(
    "data-mirror-shift-reflection-source",
    "observer-perspective-camera",
  );
  await expect(canvas).toHaveAttribute(
    "data-mirror-shift-reflection-destination",
    "renderer-local-target",
  );

  const initial = await readObserverReflection(canvas, scene);
  expect(initial.targetId).toBeTruthy();
  expect(initial.width).toBeGreaterThan(0);
  expect(initial.height).toBeGreaterThan(0);
  expect(initial.captureCount).toBeGreaterThan(0);
  expect(initial.sourceCameraId).toBeTruthy();
  expect(initial.captureCameraId).toBeTruthy();
  expect(initial.captureCameraId).not.toBe(initial.sourceCameraId);
  expect(initial.capturePosition).not.toEqual(initial.sourcePosition);
  expectReflectedObserverPosition(initial);
  // Presentation geometry has its own amber ray lines. Read the reflected
  // scene from a real Observer frame after switching those overlays off.
  const overlayMenu = page.getByRole("button", { name: "View overlays", exact: true });
  for (const label of ["Focus plane", "DOF region", "Optical geometry"]) {
    if (await overlayMenu.getAttribute("aria-expanded") !== "true") await overlayMenu.click();
    const hide = page.getByRole("button", { name: `Hide ${label}`, exact: true });
    if (await hide.isVisible()) await hide.click();
  }
  if (await overlayMenu.getAttribute("aria-expanded") === "true") await overlayMenu.click();
  await expect(scene).toHaveAttribute("data-optical-geometry-visible", "false");
  await expect(scene).toHaveAttribute("data-focus-overlay-visible", "false");
  await expect(scene).toHaveAttribute("data-dof-overlay-visible", "false");
  const cleanFrame = await screenshotCanvas(canvas, testInfo, "observer-clean-frame");
  if (captureStudioComparisons) {
    await saveJsonEvidence(testInfo, "observer-clean-capture", initial);
    const capacity = await page.getByTestId("scene-capacity-snapshot").textContent();
    if (capacity) await saveJsonEvidence(testInfo, "observer-studio-capacity", JSON.parse(capacity));
    const draws = await canvas.evaluate(async (element: HTMLCanvasElement) => {
      const gl = element.getContext("webgl2");
      if (!gl) throw new Error("Observer comparison requires the mounted WebGL2 context");
      const methods = ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced"] as const;
      const originals = methods.map((method) => ({
        method, draw: gl[method], descriptor: Object.getOwnPropertyDescriptor(gl, method),
      }));
      const nextFrame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));
      const samples: { calls: number; elapsedMs: number }[] = [];
      let calls = 0;
      try {
        for (const { method, draw } of originals) {
          Object.defineProperty(gl, method, {
            configurable: true,
            value: (...args: unknown[]) => {
              calls++;
              Reflect.apply(draw, gl, args);
            },
          });
        }
        let time = await nextFrame();
        for (let frame = 0; frame < 12; frame++) {
          calls = 0;
          const next = await nextFrame();
          samples.push({ calls, elapsedMs: next - time });
          time = next;
        }
      } finally {
        for (const { method, descriptor } of originals) {
          if (descriptor) Object.defineProperty(gl, method, descriptor);
          else Reflect.deleteProperty(gl, method);
        }
      }
      return samples;
    });
    await saveJsonEvidence(testInfo, "observer-draw-cadence", draws);
  }
  const mirrorSample = await readMirrorApertureColorSample(canvas, cleanFrame, initial);
  await saveJsonEvidence(testInfo, "observer-mirror-aperture-color-sample", mirrorSample);
  expect(mirrorSample.amber, "the apparent stool is visible separately from the physical stool").toBeGreaterThan(8);
  expect(mirrorSample.blue, "the apparent cabinet is visible in the mirror").toBeGreaterThan(8);

  const initialObserverCameraPosition = await scene.getAttribute("data-observer-camera-position");
  await orbitObserver(page, scene);
  await expectRenderer.poll(() => scene.getAttribute("data-observer-camera-position")).not.toBe(
    initialObserverCameraPosition,
  );
  await expectRenderer.poll(async () => (await readObserverReflection(canvas, scene)).sourcePosition).not.toEqual(
    initial.sourcePosition,
  );
  await expectRenderer.poll(async () => (await readObserverReflection(canvas, scene)).capturePosition).not.toEqual(
    initial.capturePosition,
  );
  await expectRenderer.poll(async () => (await readObserverReflection(canvas, scene)).captureCount).toBeGreaterThan(
    initial.captureCount,
  );

  await expect(canvas).toHaveAttribute("data-mirror-shift-reflection-active", "true");
  await expect(canvas).toHaveAttribute("data-mirror-shift-reflection-status", "capturing");
  const oblique = await readObserverReflection(canvas, scene);
  expect(oblique.targetId).toBe(initial.targetId);
  expect(oblique.sourceCameraId).toBe(initial.sourceCameraId);
  expect(oblique.captureCameraId).toBe(initial.captureCameraId);
  expectReflectedObserverPosition(oblique);
  const viewingDirection = oblique.orbitTarget.map(
    (coordinate, index) => coordinate - oblique.sourcePosition[index],
  );
  const viewingLength = Math.hypot(...viewingDirection);
  expect(viewingLength).toBeGreaterThan(0);
  // The Mirror Shift plane normal is world +Z. This public orbit creates an
  // Observer incidence that is distinct from both normal-incidence directions.
  expect(Math.abs(viewingDirection[2] / viewingLength)).toBeLessThan(0.96);
  expect(new Vector3().fromArray(oblique.sourcePosition).distanceTo(
    new Vector3().fromArray(initial.sourcePosition),
  )).toBeGreaterThan(1.4);
  expect(oblique.sourcePosition).toEqual(parseWorldPosition(await scene.getAttribute("data-observer-camera-position")));
  await saveJsonEvidence(testInfo, "observer-oblique-capture", oblique);
  const obliqueFrame = await screenshotCanvas(canvas, testInfo, "observer-oblique-orbit-frame");
  expect(obliqueFrame.equals(cleanFrame)).toBe(false);
  const obliqueSample = await readMirrorApertureColorSample(canvas, obliqueFrame, oblique);
  await saveJsonEvidence(testInfo, "observer-oblique-aperture-color-sample", obliqueSample);
  expect(obliqueSample.amber, "the alternate pose still depicts the reflected stool").toBeGreaterThan(8);
  expect(obliqueSample.blue, "the alternate pose still depicts the reflected cabinet").toBeGreaterThan(8);
  if (captureStudioComparisons) {
    await page.getByRole("button", { name: "Expand 3D Scene", exact: true }).click();
    const detailCanvas = page.getByTestId("scene-canvas").filter({ visible: true }).locator("canvas");
    await expect(detailCanvas).toBeVisible();
    const bounds = await detailCanvas.boundingBox();
    if (!bounds) throw new Error("Expanded Observer comparison has no viewport bounds");
    await page.mouse.move(bounds.x + bounds.width * 0.63, bounds.y + bounds.height * 0.53);
    await page.mouse.wheel(0, -360);
    await expect(detailCanvas).toHaveAttribute("data-mirror-shift-reflection-active", "true");
    await screenshotCanvas(detailCanvas, testInfo, "observer-studio-detail");
  }
});

const expectDistantBackground = (evidence: MirrorShiftPublicProbeEvidence) => {
  const background = evidence.distantBackground;
  if (!background) throw new Error("Expected public distant reflected-source evidence");
  expect(background.webgl2).toBe(true);
  expect(background.depthSource).toBe("scene-depth-texture");
  expect(background.direct.near).toBeCloseTo(background.reflected.near, 10);
  expect(background.direct.far).toBeCloseTo(background.reflected.far, 8);
  expect(background.samples.map(({ category }) => category)).toEqual(["rear-furnishing", "rear-wall"]);
  for (const sample of background.samples) {
    expect(sample.apertureTagAlpha, sample.meshName).toBeLessThan(0.5);
    expect(sample.depth01, `${sample.meshName} at ${sample.directDepthM.toFixed(3)} m, far ${background.direct.far.toFixed(3)} m, must write non-clear reflected depth`)
      .toBeLessThan(1);
    expect(sample.depth01).toBeGreaterThan(0);
    expect(sample.reflectedDepthM).toBeLessThan(background.reflected.far);
    expect(sample.directDepthM).toBeCloseTo(sample.reflectedDepthM, 9);
    expect(sample.directNdc[0]).toBeCloseTo(-sample.reflectedNdc[0]!, 9);
    expect(sample.directNdc[1]).toBeCloseTo(sample.reflectedNdc[1]!, 9);
    expect(sample.directNdc[2]).toBeCloseTo(sample.reflectedNdc[2]!, 9);
    expect(Math.abs(sample.depth01 - sample.projectedDepth01)).toBeLessThan(2 / (2 ** 24 - 1));
    expect(sample.sourceErrorM ?? Infinity).toBeLessThan(sample.depthToleranceM);
    expect(sample.apparentErrorM ?? Infinity).toBeLessThan(sample.depthToleranceM);
    expect(sample.directDepthErrorM ?? Infinity).toBeLessThan(sample.depthToleranceM);
    expect(sample.radianceDifference).toBeLessThan(0.01);
    expect(sample.cpuCocMm).toBeGreaterThan(background.cocToleranceMm * 4);
    expect(Math.abs(sample.gpuCocMm - sample.cpuCocMm)).toBeLessThan(background.cocToleranceMm);
    expect(Math.abs(sample.gpuCocMm - sample.mirrorSurfaceCocMm)).toBeGreaterThan(background.cocToleranceMm * 4);
  }
};

test("Mirror Shift lesson renders the public A/B/C composition and disposes over SPA scene replacement", async ({ page }, testInfo) => {
  test.setTimeout(360_000);
  await installReflectionDisposalObserver(page);
  await installMirrorShiftPublicProbe(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/simulator/guided/mirror-shift/mirror-shift-01?rttDiagnostics=1&mirrorShiftReflectionProbe=1");

  const observerScene = page.getByTestId("scene-canvas");
  const observerCanvas = observerScene.locator("canvas");
  const rtt = page.getByTestId("ground-glass-rtt").first();
  const position = page.getByRole("slider", { name: "Camera Position" });
  const frontShift = page.getByRole("slider", { name: "Front Shift" });
  const stage = page.getByLabel("GroundGlassViewport").locator("[data-zoomed]");
  const rttResourceChannel = rtt.locator("[data-rtt-resource-channel]").first();
  const renderQuality = page.getByRole("combobox", { name: "Render quality", exact: true });
  await expect(observerScene).toHaveAttribute("data-observer-renderer-status", "active", {
    timeout: 60_000,
  });
  await expect(observerCanvas).toHaveAttribute("data-mirror-shift-reflection-active", "true", {
    timeout: 30_000,
  });
  const beforeLowQualityFrame = await readGroundGlassFrame(rtt);
  await renderQuality.selectOption({ label: "Low" });
  await expect(renderQuality).toHaveValue("low");
  await waitForAcceptedGroundGlassFrame(rtt, beforeLowQualityFrame.requestId);
  await expect(rtt).toHaveAttribute("data-rtt-final-contentful", "true", { timeout: 60_000 });
  await expect(rttResourceChannel).toHaveAttribute("data-mirror-shift-rtt-capture-target", /.+/);
  await expect(rttResourceChannel).toHaveAttribute("data-mirror-shift-rtt-capture-size", /\d+x\d+/);
  await expectRenderer.poll(async () => (await readGroundGlassReflection(rtt)).captureCount).toBeGreaterThan(0);

  await expect(position).toHaveValue("0");
  await expect(frontShift).toHaveValue("0");
  await expect.poll(() => page.evaluate(() => (window as MirrorShiftPublicProbeWindow).__mirrorShiftPublicProbeReady), {
    timeout: 30_000,
  }).toBe(true);
  const publicStateA = await captureMirrorShiftPublicFrameEvidence(page, rtt, testInfo, {
    id: "state-a",
    cameraSamples: true,
    distantSources: true,
  });
  expect(publicStateA.controls).toMatchObject({ cameraPositionMm: 0, frontShiftMm: 0, previewMode: "raw" });
  expect(publicStateA.output.amberPixelCount, "State A must render the identifiable amber Round Stool")
    .toBeGreaterThan(100);
  const stateACamera = publicStateA.reflectedCapture;
  expect(stateACamera).not.toBeNull();
  expect(stateACamera!.candidatePixelCount).toBeGreaterThan(0);
  expect(stateACamera!.clearance?.overlappingMeshCount).toBeGreaterThan(0);
  expect(stateACamera!.aperturePixelCount, "State A must project camera source samples through the physical mirror aperture")
    .toBeGreaterThan(0);
  expect(stateACamera!.cameraSourceSamples.length, "State A is the positive control for actual camera self-reflection")
    .toBeGreaterThan(0);
  expect(stateACamera!.cameraSourceSamples.some((sample) =>
    sample.reflectedRadiance.slice(0, 3).some((channel) => channel > 0.005)))
    .toBe(true);
  for (const sample of stateACamera!.cameraSourceSamples) {
    expect(sample.sourcePointErrorM, "captured depth must land on mounted physical camera geometry")
      .toBeLessThan(0.01);
    expect(sample.apertureTagAlpha, "the direct sample must be a visible mirror-aperture pixel")
      .toBeLessThan(0.5);
    expect(sample.radianceDifferenceMax, "the camera mesh source color must reach its same reflected Ground Glass pixel")
      .toBeLessThan(0.04);
  }

  if (captureStudioComparisons) {
    await screenshotCanvas(observerScene, testInfo, "observer-teaching");
    const performance = await page.evaluate(async () => {
      const frames: number[] = [];
      const nextFrame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));
      let previous = await nextFrame();
      for (let index = 0; index < 60; index++) {
        const next = await nextFrame();
        frames.push(next - previous);
        previous = next;
      }
      return frames;
    });
    await saveJsonEvidence(testInfo, "ground-glass-state-a-cadence", performance);
  }
  const originalObserver = await readObserverReflection(observerCanvas, observerScene);
  const originalRtt = await readGroundGlassReflection(rtt);
  expect(originalObserver.targetId).toBeTruthy();
  expect(originalObserver.captureCount).toBeGreaterThan(0);
  expect(originalRtt.targetId).toBeTruthy();
  expect(originalRtt.targetId).not.toBe(originalObserver.targetId);
  expect(originalRtt.captureCount).toBeGreaterThan(0);
  expect(Number.isFinite(originalRtt.submitMs)).toBe(true);
  expect(originalRtt.submitMs).toBeGreaterThanOrEqual(0);
  const taskDrawer = await openLearningDrawer(page);
  await expect(
    taskDrawer.getByRole("heading", { name: "Restore mirror framing after changing viewpoint" }),
  ).toBeVisible();
  const frameBeforeStateB = await readGroundGlassFrame(rtt);
  await position.fill("2000");
  await expect(position).toHaveValue("2000");
  await waitForAcceptedGroundGlassFrame(rtt, frameBeforeStateB.requestId);
  const publicStateB = await captureMirrorShiftPublicFrameEvidence(page, rtt, testInfo, {
    id: "state-b",
    cameraSamples: false,
    aperture: true,
  });
  expect(publicStateB.controls).toMatchObject({
    cameraPositionMm: 2000,
    frontShiftMm: 0,
    previewMode: "raw",
  });
  expect(publicStateB.output.amberPixelCount, "State B must retain visible reflected scene content")
    .toBeGreaterThan(100);
  await expectRenderer.poll(async () => (await readObserverReflection(observerCanvas, observerScene)).captureCount).toBeGreaterThan(
    originalObserver.captureCount,
  );
  await expectRenderer.poll(async () => (await readGroundGlassReflection(rtt)).captureCount).toBeGreaterThan(
    originalRtt.captureCount,
  );
  const observerStateBInfo = await readObserverReflection(observerCanvas, observerScene);
  const stateBReflection = await readGroundGlassReflection(rtt);
  expect(stateBReflection.targetId).toBe(originalRtt.targetId);
  expect(stateBReflection.cameraPosition).not.toEqual(originalRtt.cameraPosition);
  const feedback = await openLearningFeedback(page);
  await expect(feedback).toContainText("Keep it in place and apply opposite Front Shift");
  await getLearningOverlay(page).getByRole("button", { name: "Task", exact: true }).click();
  const frameBeforeStateC = await readGroundGlassFrame(rtt);
  await frontShift.fill("-55");
  await expect(frontShift).toHaveValue("-55");
  await expectLearningFeedbackCompleted(page);
  await waitForAcceptedGroundGlassFrame(rtt, frameBeforeStateC.requestId);
  const publicStateC = await captureMirrorShiftPublicFrameEvidence(page, rtt, testInfo, {
    id: "state-c",
    cameraSamples: true,
  });
  expect(publicStateC.controls).toMatchObject({
    cameraPositionMm: 2000,
    frontShiftMm: -55,
    previewMode: "raw",
  });
  expect(publicStateC.output.amberPixelCount, "State C must retain identifiable reflected scene content")
    .toBeGreaterThan(100);
  const stoolA = publicStateA.output.amberCentroid;
  const stoolB = publicStateB.output.amberCentroid;
  const stoolC = publicStateC.output.amberCentroid;
  expect(stoolA).not.toBeNull();
  expect(stoolB).not.toBeNull();
  expect(stoolC).not.toBeNull();
  const landmarkDistance = (
    left: NonNullable<typeof stoolA>,
    right: NonNullable<typeof stoolB>,
  ) => Math.hypot(left.u - right.u, left.v - right.v);
  expect(landmarkDistance(stoolA!, stoolB!), "State B must visibly change the reflected framing")
    .toBeGreaterThan(0.2);
  expect(landmarkDistance(stoolC!, stoolB!), "State C must retain the changed viewpoint's rendered composition")
    .toBeGreaterThan(0.05);
  expect(landmarkDistance(stoolC!, stoolA!), "State C must restore the teaching framing toward State A")
    .toBeLessThan(landmarkDistance(stoolC!, stoolB!) * 0.75);
  const studio = resolveMirrorShiftStudioPhysicalBounds(mirrorShiftGeometry);
  const neutralBody = stateACamera!.clearance?.bodyBoundsMm;
  if (!neutralBody) throw new Error("State A must measure the complete mounted physical camera");
  // The public rig moves only along X. Allow the maximum Front Shift on the
  // entire neutral body, which conservatively covers the moving front parts.
  expect(neutralBody.min[0]! + MIRROR_SHIFT_RIG_LATERAL_RANGE_MM.min + MIRROR_SHIFT_FRONT_SHIFT_RANGE_MM.min)
    .toBeGreaterThanOrEqual(studio.min.x);
  expect(neutralBody.max[0]! + MIRROR_SHIFT_RIG_LATERAL_RANGE_MM.max + MIRROR_SHIFT_FRONT_SHIFT_RANGE_MM.max)
    .toBeLessThanOrEqual(studio.max.x);
  expect(neutralBody.min[1]).toBeGreaterThanOrEqual(studio.min.y);
  expect(neutralBody.max[1]).toBeLessThanOrEqual(studio.max.y);
  expect(neutralBody.min[2]).toBeGreaterThanOrEqual(studio.min.z);
  expect(neutralBody.max[2]).toBeLessThanOrEqual(studio.max.z);
  const stateCCamera = publicStateC.reflectedCapture;
  expect(stateCCamera).not.toBeNull();
  expect(stateCCamera!.targetId).toBe(publicStateA.reflectedCapture?.targetId);
  expect(stateCCamera!.candidatePixelCount, "State C must still account for the mounted physical camera")
    .toBeGreaterThan(0);
  expect(stateCCamera!.clearance?.meshCount).toBe(stateACamera!.clearance?.meshCount);
  expect(stateCCamera!.clearance?.translucentMeshCount).toBeGreaterThan(0);
  expect(stateCCamera!.clearance?.translucentMeshCount).toBe(stateACamera!.clearance?.translucentMeshCount);
  expect(stateCCamera!.clearance?.overlappingMeshCount, "every physical mesh bound must clear the projected aperture")
    .toBe(0);
  expect(stateCCamera!.clearance?.clearancePx, "camera clearance must exceed one source texel")
    .toBeGreaterThan(1);
  expect(stateCCamera!.aperturePixelCount, "the projected camera must miss the mirror in State C")
    .toBe(0);
  expect(stateCCamera!.cameraSourceSamples,
    "State C must not show the physical camera in the final photographic mirror composition")
    .toHaveLength(0);
  const [apertureA, apertureB, apertureC] = [publicStateA.aperture, publicStateB.aperture, publicStateC.aperture];
  if (!apertureA || !apertureB || !apertureC) throw new Error("A/B/C aperture landmarks are missing");
  // Two texels bound the comparison allowance for discretizing both masks.
  const framingToleranceU = 2 / Math.min(apertureA.width, apertureB.width, apertureC.width);
  const mirrorDisplacement = Math.abs(apertureB.centroidU - apertureA.centroidU);
  expect(mirrorDisplacement, "rig translation must displace the visible reflective aperture")
    .toBeGreaterThan(framingToleranceU);
  expect(Math.abs(apertureC.centroidU - apertureA.centroidU),
    "Front Shift must restore the actual reflective aperture toward its initial framing")
    .toBeLessThan(mirrorDisplacement - framingToleranceU);
  expect(Math.abs(apertureC.maxU - apertureA.maxU), "the visible mirror edge must also recover")
    .toBeLessThan(Math.abs(apertureB.maxU - apertureA.maxU) - framingToleranceU);
  expect(publicStateA.rigOriginM).not.toBeNull();
  expect(publicStateB.rigOriginM).not.toBeNull();
  expect(publicStateC.rigOriginM).toEqual(publicStateB.rigOriginM);
  expect(publicStateC.rigOriginM![0]! - publicStateA.rigOriginM![0]!).toBeCloseTo(2, 5);
  await page.evaluate(() => {
    const probeWindow = window as MirrorShiftPublicProbeWindow;
    probeWindow.__mirrorShiftPublicProbeIntent = null;
    probeWindow.__mirrorShiftPublicProbeDispose?.();
  });
  await expectRenderer.poll(async () => (await readObserverReflection(observerCanvas, observerScene)).captureCount).toBeGreaterThan(
    observerStateBInfo.captureCount,
  );
  const stateCReflection = await readGroundGlassReflection(rtt);
  expect(stateCReflection.targetId).toBe(originalRtt.targetId);
  expect(stateCReflection.captureCount).toBeGreaterThan(stateBReflection.captureCount);
  expect(stateCReflection.cameraPosition).not.toEqual(stateBReflection.cameraPosition);
  const beforeUprightFrame = await readGroundGlassFrame(rtt);
  const uprightRadio = page.getByRole("radio", { name: "Upright Assist", exact: true });
  await uprightRadio.check();
  await expect(uprightRadio).toBeChecked();
  await waitForAcceptedGroundGlassFrame(rtt, beforeUprightFrame.requestId);
  const publicUpright = await captureMirrorShiftPublicFrameEvidence(page, rtt, testInfo, {
    id: "upright",
    cameraSamples: false,
    distantSources: true,
  });
  expect(publicUpright.controls.previewMode).toBe("upright");
  expect(publicUpright.output.amberPixelCount).toBeGreaterThan(100);
  const uprightReflection = await readGroundGlassReflection(rtt);
  const beforeRawFrame = await readGroundGlassFrame(rtt);
  const rawRadio = page.getByRole("radio", { name: "Raw Ground Glass", exact: true });
  await rawRadio.check();
  await expect(rawRadio).toBeChecked();
  await waitForAcceptedGroundGlassFrame(rtt, beforeRawFrame.requestId);
  const publicRaw = await captureMirrorShiftPublicFrameEvidence(page, rtt, testInfo, {
    id: "raw",
    cameraSamples: false,
    distantSources: true,
    retainAmberPixels: true,
  });
  expect(publicRaw.controls.previewMode).toBe("raw");
  expect(publicRaw.output.amberPixelCount).toBeGreaterThan(100);
  const rawAmber = publicRaw.output.amberCentroid;
  const uprightAmber = publicUpright.output.amberCentroid;
  expect(rawAmber).not.toBeNull();
  expect(uprightAmber).not.toBeNull();
  expect(Math.abs(rawAmber!.u + uprightAmber!.u - 1), "Raw/Upright amber content must reverse horizontally exactly once")
    .toBeLessThan(0.04);
  expect(Math.abs(rawAmber!.v + uprightAmber!.v - 1), "Raw/Upright amber content must reverse vertically exactly once")
    .toBeLessThan(0.04);
  const orientationPixelRatio = publicRaw.output.amberPixelCount / publicUpright.output.amberPixelCount;
  expect(orientationPixelRatio).toBeGreaterThan(0.65);
  expect(orientationPixelRatio).toBeLessThan(1.35);
  expect(publicRaw.reflectedCapture?.targetId).toBe(publicUpright.reflectedCapture?.targetId);
  expect(publicRaw.reflectedCapture?.cameraProjection).toEqual(publicUpright.reflectedCapture?.cameraProjection);
  expect(publicRaw.reflectedCapture?.cameraWorld).toEqual(publicUpright.reflectedCapture?.cameraWorld);
  await expectRenderer.poll(async () => (await readGroundGlassReflection(rtt)).captureCount).toBeGreaterThan(
    uprightReflection.captureCount,
  );
  const rawReflection = await readGroundGlassReflection(rtt);

  const stageBounds = await stage.boundingBox();
  if (!stageBounds) throw new Error("Ground Glass stage bounds are unavailable");
  const beforeInspectionFrame = await readGroundGlassFrame(rtt);
  expect(rawAmber).not.toBeNull();
  await stage.click({
    position: {
      x: stageBounds.width * rawAmber!.u,
      y: stageBounds.height * rawAmber!.v,
    },
  });
  await expect(stage).toHaveAttribute("data-focus-loupe-active", "true");
  await expect(rtt).toHaveAttribute("data-rtt-inspection-window-active", "true");
  await waitForAcceptedGroundGlassFrame(rtt, beforeInspectionFrame.requestId);
  const publicInspection = await captureMirrorShiftPublicFrameEvidence(page, rtt, testInfo, {
    id: "inspection",
    cameraSamples: false,
    compareToIntentId: "raw",
  });
  expect(publicInspection.controls).toMatchObject({ cameraPositionMm: 2000, frontShiftMm: -55, previewMode: "raw" });
  expect(publicInspection.inspectionWindow.active).toBe(true);
  expect(publicInspection.inspectionWindow.widthFraction).toBeCloseTo(0.25, 6);
  expect(publicInspection.inspectionWindow.heightFraction).toBeCloseTo(0.25, 6);
  const cropCorrespondence = publicInspection.cropCorrespondence;
  expect(cropCorrespondence?.sourceIntentId).toBe("raw");
  expect(cropCorrespondence?.sourceAmberPixelCount,
    "the selected Raw crop must contain actual stool pixels from the prior public frame")
    .toBeGreaterThan(100);
  expect(cropCorrespondence?.expectedAmberCentroid).not.toBeNull();
  const inspectedStool = publicInspection.output.amberCentroid;
  expect(inspectedStool).not.toBeNull();
  expect(Math.abs(inspectedStool!.u - cropCorrespondence!.expectedAmberCentroid!.u),
    "the loupe image must correspond to the selected ROI in the prior public Raw frame")
    .toBeLessThan(0.08);
  expect(Math.abs(inspectedStool!.v - cropCorrespondence!.expectedAmberCentroid!.v))
    .toBeLessThan(0.08);
  expect(publicInspection.output.amberPixelCount,
    "inspection must magnify the selected reflected image region instead of reusing the full frame")
    .toBeGreaterThan(cropCorrespondence!.sourceAmberPixelCount * 3);
  expect(publicInspection.requestId).not.toBe(publicRaw.requestId);
  await expectRenderer.poll(async () => (await readGroundGlassReflection(rtt)).captureCount).toBeGreaterThan(
    rawReflection.captureCount,
  );

  expectDistantBackground(publicStateA);
  const openCeiling = publicStateA.distantBackground?.openCeiling;
  if (!openCeiling) throw new Error("The aperture should retain a clear ray through the open roof");
  expect(openCeiling.crossingM[1]).toBeGreaterThan(openCeiling.wallTopM);
  expect(openCeiling.depth01).toBe(1);
  expectDistantBackground(publicRaw);
  expectDistantBackground(publicUpright);
  const distantRaw = publicRaw.distantBackground!;
  const distantUpright = publicUpright.distantBackground!;
  for (const [index, raw] of distantRaw.samples.entries()) {
    const upright = distantUpright.samples[index]!;
    expect(upright.meshName).toBe(raw.meshName);
    expect(upright.capturePixel).toEqual(raw.capturePixel);
    expect(upright.depth01).toBe(raw.depth01);
    expect(upright.displayPixel).toEqual([distantRaw.width - 1 - raw.displayPixel[0], distantRaw.height - 1 - raw.displayPixel[1]]);
    expect(Math.max(...raw.display.slice(0, 3).map((channel, i) => Math.abs(channel - upright.display[i]!)))).toBeLessThan(0.02);
  }
  const inspectionCapture = publicInspection.reflectedCapture;
  if (!inspectionCapture) throw new Error("The inspected Ground Glass has no reflected capture");
  expect(publicInspection.directCamera.far).toBeCloseTo(distantRaw.direct.far, 8);
  expect(inspectionCapture.cameraNear).toBeCloseTo(publicInspection.directCamera.near, 10);
  expect(inspectionCapture.cameraFar).toBeCloseTo(publicInspection.directCamera.far, 8);
  expect(inspectionCapture.cameraProjection).not.toEqual(distantRaw.reflected.projectionMatrix);
  for (const index of [2, 6, 10, 14, 3, 7, 11, 15]) {
    expect(inspectionCapture.cameraProjection[index]).toBeCloseTo(publicInspection.directCamera.projectionMatrix[index]!, 10);
    expect(inspectionCapture.cameraProjection[index]).toBeCloseTo(distantRaw.reflected.projectionMatrix[index]!, 10);
  }

  const sizeBeforeResize = [originalObserver.width, originalObserver.height];
  await page.setViewportSize({ width: 1170, height: 740 });
  await expectRenderer.poll(async () => {
    const reflection = await readObserverReflection(observerCanvas, observerScene);
    return [reflection.width, reflection.height];
  }).not.toEqual(sizeBeforeResize);
  const resizedObserver = await readObserverReflection(observerCanvas, observerScene);
  expect(resizedObserver.targetId).toBe(originalObserver.targetId);
  expect(resizedObserver.width).toBeGreaterThan(0);
  expect(resizedObserver.height).toBeGreaterThan(0);
  const beforeNavigationObserverTarget = (await readObserverReflection(observerCanvas, observerScene)).targetId;
  const beforeNavigationRttTarget = (await readGroundGlassReflection(rtt)).targetId;

  await page.getByRole("link", { name: "All Scenes" }).click();
  const architectureCard = page
    .getByRole("article")
    .filter({ has: page.getByRole("heading", { name: "Architecture Rise" }) });
  await architectureCard.getByRole("link", { name: "Open Scene" }).click();
  await expect(page).toHaveURL(/\/simulator\/free\/architecture-rise$/);
  await renderQuality.selectOption("low");
  const architectureCanvas = page.getByTestId("scene-canvas").locator("canvas");
  await expect(architectureCanvas).toBeVisible();
  await expect(architectureCanvas).not.toHaveAttribute("data-mirror-shift-reflection-active");
  await expect(page.getByTestId("ground-glass-rtt").first().locator("[data-rtt-resource-channel]").first()).not.toHaveAttribute(
    "data-mirror-shift-rtt-capture-target",
  );
  await expectRenderer.poll(async () => readReflectionDisposals(page)).toContainEqual({
    surface: "observer",
    targetId: beforeNavigationObserverTarget,
  });
  await expectRenderer.poll(async () => readReflectionDisposals(page)).toContainEqual({
    surface: "ground-glass",
    targetId: beforeNavigationRttTarget!,
  });

  await page.getByRole("link", { name: "All Scenes" }).click();
  const mirrorShiftCard = page
    .getByRole("article")
    .filter({ has: page.getByRole("heading", { name: "Mirror Shift" }) });
  await mirrorShiftCard.getByRole("link", { name: "Open Scene" }).click();
  await expect(page).toHaveURL(/\/simulator\/free\/mirror-shift$/);
  await renderQuality.selectOption("low");
  const returnedObserverScene = page.getByTestId("scene-canvas");
  const returnedObserverCanvas = returnedObserverScene.locator("canvas");
  const returnedRtt = page.getByTestId("ground-glass-rtt").first();
  await expect(returnedObserverScene).toHaveAttribute("data-observer-renderer-status", "active", {
    timeout: 60_000,
  });
  await expect(returnedObserverCanvas).toHaveAttribute("data-mirror-shift-reflection-active", "true", {
    timeout: 30_000,
  });
  await expect(returnedRtt).toHaveAttribute("data-rtt-camera-ok", "true", { timeout: 60_000 });
  await expect(returnedRtt).toHaveAttribute("data-frame-result-status", "completed", {
    timeout: 60_000,
  });
  await expect(returnedRtt).toHaveAttribute("data-last-completed-request-id", /.+/);
  await expectRenderer.poll(async () => (await readObserverReflection(returnedObserverCanvas, returnedObserverScene)).captureCount).toBeGreaterThan(0);
  await expectRenderer.poll(async () => (await readGroundGlassReflection(returnedRtt)).captureCount).toBeGreaterThan(0);
  const returnedObserver = await readObserverReflection(returnedObserverCanvas, returnedObserverScene);
  const returnedGroundGlass = await readGroundGlassReflection(returnedRtt);
  expect(returnedObserver.targetId).not.toBe(beforeNavigationObserverTarget);
  expect(returnedGroundGlass.targetId).not.toBe(beforeNavigationRttTarget);
  expectReflectedObserverPosition(returnedObserver);

  const returnedPosition = page.getByRole("slider", { name: "Camera Position" });
  await returnedPosition.fill("2000");
  await expect(returnedPosition).toHaveValue("2000");
  await expectRenderer.poll(async () => (await readObserverReflection(returnedObserverCanvas, returnedObserverScene)).captureCount).toBeGreaterThan(
    returnedObserver.captureCount,
  );
  const afterReturnMovement = await readObserverReflection(returnedObserverCanvas, returnedObserverScene);
  const resetMovements = page.getByRole("button", { name: "Reset movements" });
  await resetMovements.click();
  await expect(returnedPosition).toHaveValue("0");
  await expect(page.getByRole("slider", { name: "Front Shift" })).toHaveValue("0");
  await expectRenderer.poll(async () => (await readObserverReflection(returnedObserverCanvas, returnedObserverScene)).captureCount).toBeGreaterThan(
    afterReturnMovement.captureCount,
  );
});
