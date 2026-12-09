import { CAMERA_CONSTANTS, DEFAULT_CAMERA_STATE } from "../../../utils/constants";
import { architectureRiseScene } from "../../../scenes/definitions/architecture-rise";
import type { ApertureValue } from "../../../types/camera";
import type { Contribution, Region } from "./measurement";

export type XYZ = readonly [number, number, number];
type Patch = { id: string; point: XYZ; purpose: string };
type Shape = {
  position: XYZ;
  size: XYZ;
  sphere?: boolean;
  rotationY?: number;
  color?: string;
  roughness?: number;
  metalness?: number;
  diffuse?: boolean;
};
type Light = { type: "directional" | "point"; position: XYZ; intensity: number; shadows: boolean };
type Fixture = {
  objective: string;
  camera: XYZ;
  target: XYZ;
  span: number;
  shapes: readonly Shape[];
  patches: readonly Patch[];
  light: Light;
  presets: readonly string[];
  limitations: string;
};

const box = (position: XYZ, size: XYZ, color?: string): Shape => ({ position, size, color });
const floor = box([0, -0.05, 0], [4, 0.1, 4]);
const room = [
  floor,
  box([0, 2.55, 0], [4, 0.1, 4]),
  box([0, 1.25, -2.05], [4.2, 2.5, 0.1]),
];
const directional = (position: XYZ): Light => ({ type: "directional", position, intensity: 2, shadows: true });

// All dimensions are metres in the existing Three.js world coordinate convention.
export const fixtures = {
  "direct-illumination-calibration": {
    objective: "Isolate intensity, point-source falloff and incidence on a neutral diffuse coupon.",
    camera: [0, 0, 5], target: [0, 0, 0], span: 2.2,
    shapes: [{ ...box([0, 0, 0], [1.4, 1.4, 0.02]), diffuse: true }],
    patches: [{ id: "coupon", point: [0, 0, 0.012], purpose: "Nearly constant distance and incidence near coupon centre" }],
    light: { type: "point", position: [0, 0, 1], intensity: 1.5, shadows: false },
    presets: ["baseline", "half-intensity", "double-intensity", "distance-2m", "distance-3m", "incidence-60deg"],
    limitations: "Finite coupon and display quantization. Point source uses decay 2 with no cutoff.",
  },
  "occlusion-contact-shadows": {
    objective: "Distinguish direct cast shadows and contact from geometric occlusion.",
    camera: [0, 3.8, 5], target: [0, 0, 0], span: 4.5,
    shapes: [floor, box([-0.8, 0.5, 0], [0.7, 1, 0.7]),
      { ...box([0.8, 0.51, -0.35], [0.45, 0.45, 0.45]), sphere: true }],
    patches: [
      { id: "lit", point: [-1.25, 0, 0.75], purpose: "Unobstructed ground" },
      { id: "shadow", point: [-0.7, 0, 0.62], purpose: "Direct shadow cast forward by the box" },
      { id: "contact", point: [-0.8, 0, 0.39], purpose: "Ground immediately in front of the contact edge" },
    ],
    light: directional([-1, 3, -3]),
    presets: ["baseline", "shadows-off"],
    limitations: "Sphere clearance is 0.06 m. Shadow-map bias and sampling affect contact detail.",
  },
  "cornell-box": {
    objective: "Provide an occluded direct-only baseline and paired near-wall samples for later interreflection.",
    camera: [0, 1.65, 5], target: [0, 1.1, 0], span: 3.1,
    shapes: [...room, box([-2.05, 1.25, 0], [0.1, 2.5, 4], "#a23c35"),
      box([2.05, 1.25, 0], [0.1, 2.5, 4], "#40914a"),
      box([-0.55, 0.55, -0.35], [0.8, 1.1, 0.8]), box([0.85, 0.3, 0.4], [0.7, 0.6, 0.7])],
    patches: [
      { id: "direct", point: [0, 0, 0.7], purpose: "Exposed neutral floor" },
      { id: "occluded", point: [-0.78, 0, 0.32], purpose: "Floor behind the tall block along the point-source ray" },
      { id: "contact", point: [-0.55, 0, 0.085], purpose: "Adjacent to the tall block" },
      { id: "near-red", point: [-1.7, 0, 1.22], purpose: "Neutral sample near red wall" },
      { id: "near-green", point: [1.7, 0, 1.22], purpose: "Neutral sample near green wall" },
    ],
    light: { type: "point", position: [0, 2.25, -0.75], intensity: 12, shadows: true },
    presets: ["baseline"],
    limitations: "Open camera-facing side, idealized point source, no area emitter, environment or bounce.",
  },
  "window-lit-interior": {
    objective: "Trace external light admitted through a 1.5 by 1 m rear window.",
    camera: [0, 1.65, 5], target: [0, 1.1, 0], span: 3.1,
    shapes: [floor, room[1],
      box([-1.375, 1.25, -2.05], [1.25, 2.5, 0.1]), box([1.375, 1.25, -2.05], [1.25, 2.5, 0.1]),
      box([0, 0.45, -2.05], [1.5, 0.9, 0.1]), box([0, 2.2, -2.05], [1.5, 0.6, 0.1]),
      box([-2.05, 1.25, 0], [0.1, 2.5, 4]), box([2.05, 1.25, 0], [0.1, 2.5, 4])],
    patches: [
      { id: "window-lit", point: [0, 0, 0.45], purpose: "Floor within the projected opening" },
      { id: "occluded", point: [1.25, 0, 0.45], purpose: "Floor beside window projection behind solid rear wall" },
      { id: "sill-shadow", point: [0, 0, -1.15], purpose: "Floor blocked by rear sill, candidate bounce sample" },
    ],
    light: directional([0, 3, -5]),
    presets: ["baseline"],
    limitations: "Camera-facing fourth wall is open for observation. No environment or hidden interior lighting.",
  },
  "material-response": {
    objective: "Compare base colour, roughness and metalness without changing light or view.",
    camera: [0, 0, 5], target: [0, 0, 0], span: 3.4,
    shapes: [
      { ...box([-1.05, 0, 0], [0.45, 0.45, 0.45]), sphere: true },
      { ...box([0, 0, 0], [0.45, 0.45, 0.45]), sphere: true },
      { ...box([1.05, 0, 0], [0.45, 0.45, 0.45]), sphere: true },
    ],
    patches: [
      { id: "left-reference", point: [-1.05, 0, 0.45], purpose: "Unchanged reference" },
      { id: "test-material", point: [0, 0, 0.45], purpose: "Matched location across material presets" },
      { id: "right-reference", point: [1.05, 0, 0.45], purpose: "Unchanged reference" },
    ],
    light: { ...directional([0, 0, 3]), intensity: 1.2, shadows: false },
    presets: ["baseline", "dark-base", "glossy", "metal"],
    limitations: "Direct specular response only. Reflection comparisons require a matched environment.",
  },
} as const satisfies Record<string, Fixture>;

export type RasterFixtureId = keyof typeof fixtures;
export const throughputFixture = {
  id: "photographic-throughput",
  objective: "Measure the real processed Ground Glass aperture response on a neutral in-focus target.",
  cameraReference: architectureRiseScene.id,
  targetDepthMm: architectureRiseScene.cameraPreset.focusDistanceMm!,
  sizeMm: 5000,
  color: "#808080",
  apertures: CAMERA_CONSTANTS.apertureOptions,
  surface: "ground-glass",
  limitations: "Uses Architecture Rise camera and inherited lighting with a development-only replacement subject.",
} as const;

export const throughputRegion: Region = {
  id: "target-centre", subjectId: throughputFixture.id, surface: throughputFixture.surface,
  orientation: "raw", coordinates: "normalized-top-left", bounds: [0.47, 0.47, 0.53, 0.53],
  purpose: "Neutral on-axis target away from edges", exclusions: "Processed Raw orientation, 5:4 canvas only.",
};

export const throughputCamera = (aperture: ApertureValue) => ({
  ...DEFAULT_CAMERA_STATE, ...architectureRiseScene.cameraPreset, activeSceneId: architectureRiseScene.id, aperture,
});

export const fixtureVersion = "1";
export const fixtureIds = [...Object.keys(fixtures), throughputFixture.id];
export const directContribution: Contribution = {
  categories: ["direct", "material-response", "display-transform"],
  separation: "composite",
  notes: "No environment, teaching fill, or scene-dependent bounce in the isolated WebGL fixtures.",
};

export function resolveFixture(id: string, preset: string) {
  if (!Object.hasOwn(fixtures, id)) throw new RangeError("Unknown raster fixture");
  const fixture: Fixture = fixtures[id as RasterFixtureId];
  if (!fixture.presets.includes(preset)) throw new RangeError("Unknown fixture preset");
  const light = { ...fixture.light };
  const shapes = fixture.shapes.map((shape) => ({ ...shape }));
  if (preset === "half-intensity") light.intensity /= 2;
  if (preset === "double-intensity") light.intensity *= 2;
  if (preset === "distance-2m") light.position = [0, 0, 2];
  if (preset === "distance-3m") light.position = [0, 0, 3];
  if (preset === "incidence-60deg") shapes[0].rotationY = Math.PI / 3;
  if (preset === "shadows-off") light.shadows = false;
  if (preset === "dark-base") shapes[1].color = "#444444";
  if (preset === "glossy") shapes[1].roughness = 0.2;
  if (preset === "metal") shapes[1].metalness = 1;
  return { ...fixture, id, preset, version: fixtureVersion, light, shapes };
}
