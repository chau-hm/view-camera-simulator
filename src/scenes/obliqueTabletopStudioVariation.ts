import type { Bounds3, Vec3 } from "../types/optics";
import type { SceneVariationDescriptor } from "../types/sceneVariation";
import { createSeededRandomStream } from "./sceneVariation";
import { getYawRotatedBoxBoundsMm, getBoundsXZMm } from "./variation/placementGeometry";
import {
  areBounds3Finite,
  hasPositiveFiniteBoxDimensionsMm,
  intersectsBounds3,
  intersectsProtectedRegionXZ,
  isSupportedAtHeightMm,
  isWithinBounds3,
  isWithinBoundsXZ,
} from "./variation/placementConstraints";

/** A profile is a scene-level curation decision, not a material-only palette. */
export const OBLIQUE_STUDIO_PROFILES = [
  "contemporary-studio", "traditional-drafting", "model-making-workshop", "architecture-school",
] as const;
export type ObliqueStudioFreeProfile = typeof OBLIQUE_STUDIO_PROFILES[number];
export type ObliqueStudioProfile = ObliqueStudioFreeProfile | "guided";
export type StudioFamily = "archive-cabinet" | "drawing-rack" | "bookcase" | "drafting-desk" |
  "model-bench" | "material-library" | "critique-display" | "study-model" |
  "plan-rolls" | "publication-stack" | "sample-tray" | "work-model" | "portfolio-stack" | "tool-caddy" |
  "presentation-board" | "material-grid" | "study-wall" | "archive-display";
export type StudioRegionId = "central-workstation" | "window-workspace" | "drawing-archive" | "secondary-workspaces" | "model-making" |
  "project-display" | "material-library";
export type StudioDimensionsMm = Readonly<{ width: number; height: number; depth: number }>;
export type StudioAssembly = Readonly<{
  id: string;
  regionId: StudioRegionId;
  groupId: string;
  family: StudioFamily;
  dimensionsMm: StudioDimensionsMm;
  positionMm: Vec3;
  /** Floor assemblies face -X; display-wall assemblies face the room interior (-Z). */
  rotationYDeg: number;
  supportId: "studio-floor" | "studio-window-bench" | "studio-display-wall";
  materialRole: string;
}>;
export type StudioRegionPlan = Readonly<{
  id: StudioRegionId;
  role: string;
  density: "sparse" | "moderate" | "dense";
  grouping: string;
  objectIds: readonly string[];
  emptySlots: number;
}>;
export type ObliqueTabletopStudioPlan = Readonly<{
  profileId: ObliqueStudioProfile;
  paletteId: string;
  regions: readonly StudioRegionPlan[];
  objects: readonly StudioAssembly[];
  fallbacks: readonly Readonly<{ objectId: string; reason: string; action: "authored-slot" | "omitted" }>[];
}>;

type Slot = Readonly<{ id: string; regionId: StudioRegionId; z: number }>;
type WindowFamily = "plan-rolls" | "publication-stack" | "sample-tray" | "work-model" | "portfolio-stack" | "tool-caddy";
type WallFamily = "presentation-board" | "material-grid" | "study-wall" | "archive-display";
type ProfilePolicy = Readonly<{ families: readonly (StudioFamily | null)[]; palette: string; roles: readonly string[] }>;
const slots: readonly Slot[] = [
  { id: "archive-front", regionId: "drawing-archive", z: -2700 },
  { id: "archive-references", regionId: "drawing-archive", z: -200 },
  { id: "workstation-near", regionId: "secondary-workspaces", z: 2300 },
  { id: "fabrication-near", regionId: "model-making", z: 4800 },
  { id: "fabrication-far", regionId: "model-making", z: 7300 },
  { id: "critique", regionId: "project-display", z: 9800 },
  { id: "samples", regionId: "material-library", z: 12300 },
];
const regionIds: readonly StudioRegionId[] = ["drawing-archive", "secondary-workspaces", "model-making", "project-display", "material-library"];
const profiles: Record<ObliqueStudioProfile, ProfilePolicy> = {
  guided: { families: ["archive-cabinet", "bookcase", "drafting-desk", "model-bench", null, "critique-display", "material-library"], palette: "studio-oak", roles: ["plans and reference", "individual drawing", "massing and fabrication", "project critique", "material references"] },
  "contemporary-studio": { families: ["archive-cabinet", "bookcase", null, "model-bench", "study-model", "critique-display", "material-library"], palette: "studio-oak", roles: ["curated archive", "clear circulation", "finished study models", "project presentation", "curated samples"] },
  "traditional-drafting": { families: ["archive-cabinet", "drawing-rack", "drafting-desk", "bookcase", null, "critique-display", "archive-cabinet"], palette: "warm-walnut", roles: ["dense plan archive", "analog drafting", "reference manuals", "drawing review", "paper storage"] },
  "model-making-workshop": { families: ["drawing-rack", "archive-cabinet", null, "model-bench", "model-bench", "study-model", "material-library"], palette: "workshop-plywood", roles: ["organized stock", "clear work access", "fabrication benches", "work in progress", "material stock"] },
  "architecture-school": { families: ["bookcase", "drawing-rack", "drafting-desk", "drafting-desk", "study-model", "critique-display", "critique-display"], palette: "school-neutral", roles: ["shared references", "student workstations", "group study", "collaborative critique", "student projects"] },
};
const windowSlots = [
  { id: "window-near", z: 6700 },
  { id: "window-middle", z: 7900 },
  { id: "window-far", z: 9100 },
] as const;
const windowFamilies: Record<ObliqueStudioProfile, readonly [WindowFamily, WindowFamily, WindowFamily]> = {
  guided: ["plan-rolls", "sample-tray", "work-model"],
  "contemporary-studio": ["publication-stack", "sample-tray", "work-model"],
  "traditional-drafting": ["plan-rolls", "portfolio-stack", "tool-caddy"],
  "model-making-workshop": ["tool-caddy", "sample-tray", "work-model"],
  "architecture-school": ["portfolio-stack", "work-model", "publication-stack"],
};
// Two independent wall panels leave the central drawing and the window clear.
// Their back faces meet the inside of the rear wall; their faces point toward -Z.
const wallSlots = [
  { id: "display-left", x: -6500 },
  { id: "display-right", x: -4500 },
] as const;
const wallFamilies: Record<ObliqueStudioProfile, readonly [WallFamily, WallFamily]> = {
  guided: ["presentation-board", "material-grid"],
  "contemporary-studio": ["material-grid", "presentation-board"],
  "traditional-drafting": ["archive-display", "archive-display"],
  "model-making-workshop": ["study-wall", "material-grid"],
  "architecture-school": ["presentation-board", "study-wall"],
};
const familyDimensions: Record<StudioFamily, StudioDimensionsMm> = {
  "archive-cabinet": { width: 850, height: 1250, depth: 1400 },
  "drawing-rack": { width: 850, height: 1750, depth: 1200 },
  bookcase: { width: 850, height: 1900, depth: 1350 },
  "drafting-desk": { width: 1050, height: 1000, depth: 1500 },
  "model-bench": { width: 1050, height: 1250, depth: 1550 },
  "material-library": { width: 900, height: 1850, depth: 1350 },
  "critique-display": { width: 750, height: 2100, depth: 1500 },
  "study-model": { width: 900, height: 1450, depth: 1200 },
  "plan-rolls": { width: 440, height: 170, depth: 500 },
  "publication-stack": { width: 550, height: 160, depth: 480 },
  "sample-tray": { width: 620, height: 120, depth: 600 },
  "work-model": { width: 560, height: 380, depth: 600 },
  "portfolio-stack": { width: 620, height: 110, depth: 600 },
  "tool-caddy": { width: 350, height: 280, depth: 350 },
  "presentation-board": { width: 1500, height: 1000, depth: 70 },
  "material-grid": { width: 1500, height: 1000, depth: 70 },
  "study-wall": { width: 1500, height: 1000, depth: 70 },
  "archive-display": { width: 1500, height: 1000, depth: 70 },
};
const floorY = -2050;
/** Existing window-side bench is centered at x −8165, z 7950, top 1000 mm above floor. */
const windowBench = { minX: -8625, maxX: -7705, minZ: 6110, maxZ: 9790, topY: floorY + 1000 } as const;
/** Inside wall faces and soffit, in canonical millimetres. */
const room: Bounds3 = { min: { x: -8685, y: floorY, z: -4585 }, max: { x: 8685, y: 6485, z: 13685 } };
// Station, physical camera approach, window-side daylight and public central circulation.
const centralKeepout = { minX: -6500, maxX: 6000, minZ: -4300, maxZ: 12100 };
const doorKeepout = { minX: 2700, maxX: 5400, minZ: -4585, maxZ: -3000 };

export const getStudioAssemblyBoundsMm = (assembly: StudioAssembly): Bounds3 =>
  getYawRotatedBoxBoundsMm(assembly.positionMm, assembly.dimensionsMm, assembly.rotationYDeg);

/** Validates the complete assembly envelope, not just its nominal anchor. */
export function validateStudioAssembly(assembly: StudioAssembly, accepted: readonly StudioAssembly[] = []): string[] {
  const issues: string[] = [];
  const bounds = getStudioAssemblyBoundsMm(assembly);
  if (!hasPositiveFiniteBoxDimensionsMm(assembly.dimensionsMm) || !areBounds3Finite(bounds) || !Number.isFinite(assembly.rotationYDeg)) issues.push("non-finite-or-invalid-size");
  if (!isWithinBounds3(bounds, room)) issues.push("outside-room");
  const slot = slots.find((candidate) => `studio/${candidate.id}` === assembly.id);
  const windowSlot = windowSlots.find((candidate) => `studio/${candidate.id}` === assembly.id);
  const wallSlot = wallSlots.find((candidate) => `studio/${candidate.id}` === assembly.id);
  if (wallSlot) {
    if (assembly.regionId !== "project-display" ||
      bounds.min.x < wallSlot.x - 800 || bounds.max.x > wallSlot.x + 800 ||
      bounds.min.y < 575 || bounds.max.y > 1575 ||
      bounds.min.z < 13595 || bounds.max.z > 13685 ||
      !["presentation-board", "material-grid", "study-wall", "archive-display"].includes(assembly.family)) {
      issues.push("outside-wall-slot");
    }
    if (assembly.supportId !== "studio-display-wall" ||
      !Number.isFinite(bounds.max.z) || Math.abs(bounds.max.z - 13685) > 0.01) issues.push("display-wall-support");
  } else if (windowSlot) {
    if (assembly.regionId !== "window-workspace" || !isWithinBoundsXZ(getBoundsXZMm(bounds), windowBench) ||
      !isWithinBoundsXZ(getBoundsXZMm(bounds), { minX: windowBench.minX, maxX: windowBench.maxX, minZ: windowSlot.z - 550, maxZ: windowSlot.z + 550 })) issues.push("outside-region-slot");
    if (assembly.supportId !== "studio-window-bench" || !isSupportedAtHeightMm(bounds.min.y, windowBench.topY, 0.01)) issues.push("window-bench-support");
    // Keep the grouped props below the existing sill to protect west-window light.
    if (assembly.dimensionsMm.width > 700 || assembly.dimensionsMm.depth > 700 ||
      assembly.dimensionsMm.height > 400 || bounds.max.y > floorY + 1400) issues.push("window-light-clearance");
  } else {
    if (!slot || slot.regionId !== assembly.regionId || !isWithinBoundsXZ(getBoundsXZMm(bounds), {
      minX: 6500, maxX: 8350, minZ: slot.z - 1000, maxZ: slot.z + 1000,
    })) issues.push("outside-region-slot");
    if (assembly.supportId !== "studio-floor" || !isSupportedAtHeightMm(bounds.min.y, floorY, 0.01)) issues.push("floor-support");
  }
  if (intersectsProtectedRegionXZ(getBoundsXZMm(bounds), centralKeepout)) issues.push("central-and-window-clearance");
  if (intersectsProtectedRegionXZ(getBoundsXZMm(bounds), doorKeepout)) issues.push("door-clearance");
  for (const other of accepted) if (intersectsBounds3(bounds, getStudioAssemblyBoundsMm(other))) issues.push(`overlap:${other.id}`);
  return issues;
}

/** Bounded region-local fallback; an invalid fallback is omitted and reported. */
export function resolveStudioAssembly(candidate: StudioAssembly, fallback: StudioAssembly, accepted: readonly StudioAssembly[] = []): {
  assembly: StudioAssembly | null; fallback?: { objectId: string; reason: string; action: "authored-slot" | "omitted" };
} {
  const issues = validateStudioAssembly(candidate, accepted);
  if (!issues.length) return { assembly: candidate };
  const fallbackIssues = validateStudioAssembly(fallback, accepted);
  return fallbackIssues.length
    ? { assembly: null, fallback: { objectId: candidate.id, reason: `${issues.join(",")};fallback:${fallbackIssues.join(",")}`, action: "omitted" } }
    : { assembly: fallback, fallback: { objectId: candidate.id, reason: issues.join(","), action: "authored-slot" } };
}

/** Serializable, renderer-neutral curation. Guided is authored, not a seeded identity. */
export function createObliqueTabletopStudioPlan(descriptor?: SceneVariationDescriptor): ObliqueTabletopStudioPlan {
  if (descriptor && (descriptor.identity.sceneId !== "oblique-tabletop" || descriptor.identity.schemaVersion !== 1)) {
    throw new RangeError("Oblique Tabletop studio expects its own schema-v1 descriptor");
  }
  const profileId = descriptor?.createRandomStream("layout", "studio/profile").pick(OBLIQUE_STUDIO_PROFILES) ?? "guided";
  const policy = profiles[profileId];
  const materialVariant = descriptor?.createRandomStream("materials", "studio/palette").nextInt(0, 1) ?? 0;
  const paletteId = `${policy.palette}-${materialVariant}`;
  const objects: StudioAssembly[] = [];
  const fallbacks: { objectId: string; reason: string; action: "authored-slot" | "omitted" }[] = [];
  for (const [index, slot] of slots.entries()) {
    const family = policy.families[index];
    if (!family) continue;
    const id = `studio/${slot.id}`;
    const dimensions = familyDimensions[family];
    const layout = descriptor?.createRandomStream("layout", `studio/object/${slot.id}/placement`) ?? createSeededRandomStream(1);
    const props = descriptor?.createRandomStream("props", `studio/object/${slot.id}/dimensions`) ?? createSeededRandomStream(2);
    const candidateDimensions = descriptor ? { ...dimensions, depth: dimensions.depth + props.nextInt(-4, 4) * 10 } : dimensions;
    const authored: StudioAssembly = {
      id, regionId: slot.regionId, groupId: `studio/group/${slot.id}`, family,
      dimensionsMm: dimensions, positionMm: { x: 7350, y: floorY + dimensions.height / 2, z: slot.z },
      rotationYDeg: 0, supportId: "studio-floor", materialRole: paletteId,
    };
    const candidate: StudioAssembly = {
      ...authored, dimensionsMm: candidateDimensions,
      positionMm: { ...authored.positionMm, z: slot.z + (descriptor ? layout.nextInt(-9, 9) * 10 : 0) },
    };
    const result = resolveStudioAssembly(candidate, authored, objects);
    if (result.assembly) objects.push(result.assembly);
    if (result.fallback) fallbacks.push(result.fallback);
  }
  for (const [index, slot] of windowSlots.entries()) {
    const family = windowFamilies[profileId][index]!;
    const id = `studio/${slot.id}`;
    const dimensions = familyDimensions[family];
    const layout = descriptor?.createRandomStream("layout", `studio/object/${slot.id}/placement`);
    const props = descriptor?.createRandomStream("props", `studio/object/${slot.id}/dimensions`);
    const authored: StudioAssembly = {
      id, regionId: "window-workspace", groupId: `studio/group/${slot.id}`, family,
      dimensionsMm: dimensions, positionMm: { x: -8165, y: windowBench.topY + dimensions.height / 2, z: slot.z },
      rotationYDeg: 0, supportId: "studio-window-bench", materialRole: paletteId,
    };
    const candidate: StudioAssembly = {
      ...authored,
      dimensionsMm: descriptor ? { ...dimensions, depth: dimensions.depth + props!.nextInt(-4, 4) * 10 } : dimensions,
      positionMm: { ...authored.positionMm, x: -8165 + (layout ? layout.nextInt(-4, 4) * 10 : 0), z: slot.z + (layout ? layout.nextInt(-7, 7) * 10 : 0) },
    };
    const result = resolveStudioAssembly(candidate, authored, objects);
    if (result.assembly) objects.push(result.assembly);
    if (result.fallback) fallbacks.push(result.fallback);
  }
  const swapWallPanels = descriptor?.createRandomStream("layout", "studio/region/project-display/wall-order").nextInt(0, 1) === 1;
  for (const [index, slot] of wallSlots.entries()) {
    const family = wallFamilies[profileId][swapWallPanels ? 1 - index : index]!;
    const id = `studio/${slot.id}`;
    const authored: StudioAssembly = {
      id, regionId: "project-display", groupId: `studio/group/${slot.id}`, family,
      dimensionsMm: familyDimensions[family], positionMm: { x: slot.x, y: 1075, z: 13650 },
      rotationYDeg: 0, supportId: "studio-display-wall", materialRole: paletteId,
    };
    const result = resolveStudioAssembly(authored, authored, objects);
    if (result.assembly) objects.push(result.assembly);
    if (result.fallback) fallbacks.push(result.fallback);
  }
  const peripheralRegions = regionIds.map((id, index): StudioRegionPlan => {
    const members = objects.filter((object) => object.regionId === id);
    const count = slots.filter((slot) => slot.regionId === id).length + (id === "project-display" ? wallSlots.length : 0);
    return { id, role: policy.roles[index]!, density: members.length === 0 ? "sparse" : members.length === count && count > 1 ? "dense" : "moderate", grouping: id === "project-display" ? "wall-mounted project studies and floor display" : "floor-supported work group", objectIds: members.map((member) => member.id), emptySlots: count - members.length };
  });
  const regions: StudioRegionPlan[] = [
    { id: "central-workstation", role: "protected drafting and photographic teaching station", density: "moderate", grouping: "authored canonical station", objectIds: [], emptySlots: 0 },
    { id: "window-workspace", role: "daylit window-side working bench", density: "dense", grouping: "curated work groups on authored bench", objectIds: objects.filter((object) => object.regionId === "window-workspace").map((object) => object.id), emptySlots: windowSlots.length - objects.filter((object) => object.regionId === "window-workspace").length },
    ...peripheralRegions,
  ];
  return { profileId, paletteId, regions, objects, fallbacks };
}
