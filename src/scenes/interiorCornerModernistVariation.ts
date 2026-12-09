import type { Vec3 } from "../types/optics";
import type { SceneVariationDescriptor } from "../types/sceneVariation";
import { room } from "./interiorCornerGeometry";
import { modernistLayoutMm as layout } from "./interiorCornerModernistLayout";
import { SCENE_VARIATION_SCHEMA_V3 } from "./sceneVariation";
import {
  areBounds3Finite,
  findPairwiseIntersections,
  hasPositiveFiniteBoxDimensionsMm,
  isSupportedAtHeightMm,
  isWithinBounds3,
  isWithinBoundsXZ,
} from "./variation/placementConstraints";
import { getBoundsXZMm, getYawRotatedBoxBoundsMm, type BoxDimensionsMm } from "./variation/placementGeometry";

type MaterialRoles = Readonly<{
  timber: string;
  upholstery: string;
  textile: string;
  binding: string;
  vessel: string;
  accent: string;
  book: string;
  sculpture: string;
}>;
type Family = "urn" | "branch-vessel" | "bottle" | "bowl" | "books" | "sculpture" | "cushion";
type SupportId = "credenza" | "table" | "lounge-front" | "lounge-middle";
type RegionId = "rear-display" | "coffee-table" | "daybed";
type Slot = readonly [id: string, family: Family, x: number, z: number, width: number, height: number, depth: number];
type Composition = Readonly<{ strategy: string; focal: string | null; slots: readonly Slot[] }>;
type Profile = Readonly<{
  materials: MaterialRoles;
  rear: Composition;
  table: Composition;
  lounge: Composition;
}>;

const openLounge = { strategy: "open seat", focal: null, slots: [] } as const;
const profiles = {
  modernist: {
    materials: {
      timber: "#986841", upholstery: "#a4704b", textile: "#9c8060", binding: "#795d43",
      vessel: "#a28464", accent: "#5b4939", book: "#6e4736", sculpture: "#654937",
    },
    rear: { strategy: "balanced display", focal: "urn", slots: [
      ["urn", "urn", -820, 26, 340, 335, 340],
      ["monographs", "books", -270, -55, 395, 99, 250],
      ["dish", "bowl", 550, -15, 285, 88, 285],
    ] },
    table: { strategy: "asymmetric pair", focal: "bottle", slots: [
      ["bottle", "bottle", 220, 120, 200, 240, 200],
      ["reading", "books", -190, -155, 310, 80, 212],
    ] },
    lounge: openLounge,
  },
  ceramic: {
    materials: {
      timber: "#a47953", upholstery: "#987754", textile: "#a28b70", binding: "#83674e",
      vessel: "#cbbc97", accent: "#a76248", book: "#635749", sculpture: "#70503d",
    },
    rear: { strategy: "clustered vessel silhouettes", focal: "urn", slots: [
      ["urn", "urn", -895, 13, 360, 435, 360],
      ["bottle", "bottle", -490, -60, 190, 312, 190],
      ["bowl", "bowl", -170, 10, 310, 128, 310],
      ["small-bottle", "bottle", 150, 65, 155, 185, 155],
    ] },
    table: { strategy: "single broad centerpiece", focal: "bowl", slots: [
      ["bowl", "bowl", 0, 90, 440, 159, 440],
    ] },
    lounge: openLounge,
  },
  bibliophile: {
    materials: {
      timber: "#92643f", upholstery: "#715b40", textile: "#8c795f", binding: "#6b5141",
      vessel: "#baaa8c", accent: "#a17849", book: "#605c4d", sculpture: "#594b3c",
    },
    rear: { strategy: "rhythm of horizontal stacks", focal: "folios", slots: [
      ["collections", "books", -900, -20, 440, 145, 268],
      ["folios", "books", -280, -5, 535, 214, 306],
      ["art-guides", "books", 440, -22, 415, 129, 270],
    ] },
    table: { strategy: "occupied reading surface", focal: "reading", slots: [
      ["reading", "books", -134, -222, 464, 132, 298],
      ["catalogs", "books", 66, 242, 405, 79, 270],
    ] },
    lounge: { strategy: "reading cushion", focal: "reading-cushion", slots: [
      ["reading-cushion", "cushion", 0, 0, 296, 103, 288],
    ] },
  },
  sculpture: {
    materials: {
      timber: "#73513d", upholstery: "#685245", textile: "#887960", binding: "#674a38",
      vessel: "#b5a080", accent: "#6c6755", book: "#685246", sculpture: "#4d4239",
    },
    rear: { strategy: "isolated freestanding form", focal: "figure", slots: [
      ["figure", "sculpture", 900, -18, 420, 638, 265],
    ] },
    table: { strategy: "one quiet vessel", focal: "dish", slots: [
      ["dish", "bowl", 185, -126, 284, 79, 284],
    ] },
    lounge: openLounge,
  },
  nordic: {
    materials: {
      timber: "#b08861", upholstery: "#969478", textile: "#ab9d80", binding: "#80745c",
      vessel: "#c5baa0", accent: "#878468", book: "#746f61", sculpture: "#777160",
    },
    rear: { strategy: "two small widely spaced forms", focal: "bottle", slots: [
      ["bottle", "bottle", -845, 22, 188, 329, 188],
      ["dish", "bowl", 690, -38, 330, 95, 330],
    ] },
    table: { strategy: "clear surface", focal: null, slots: [] },
    lounge: { strategy: "two soft accents", focal: "near-cushion", slots: [
      ["near-cushion", "cushion", 0, 0, 296, 99, 282],
      ["middle-cushion", "cushion", 0, 0, 273, 94, 267],
    ] },
  },
  eclectic: {
    materials: {
      timber: "#925f44", upholstery: "#88634e", textile: "#9b7863", binding: "#734835",
      vessel: "#b8906b", accent: "#8c5142", book: "#6a5a43", sculpture: "#674a36",
    },
    rear: { strategy: "low counterweights at opposite ends", focal: "library", slots: [
      ["feature", "bowl", -895, -18, 337, 136, 337],
      ["library", "books", 423, -14, 449, 117, 275],
      ["bottle", "bottle", 866, 12, 147, 216, 147],
    ] },
    table: { strategy: "airy arrangement and two low counterweights", focal: "branches", slots: [
      ["branches", "branch-vessel", 162, 205, 446, 603, 246],
      ["books", "books", -153, -108, 310, 66, 198],
      ["dish", "bowl", 225, -300, 228, 65, 228],
    ] },
    lounge: { strategy: "single textile accent", focal: "middle-cushion", slots: [
      ["middle-cushion", "cushion", 0, 0, 296, 101, 283],
    ] },
  },
} as const satisfies Record<string, Profile>;

export type ModernistProfileId = keyof typeof profiles;
export type ModernistPropPlacement = Readonly<{
  id: string;
  family: Family;
  support: SupportId;
  /** World-space floor-facing center of the object, in millimetres. */
  positionMm: Vec3;
  dimensionsMm: BoxDimensionsMm;
  yawDeg: number;
  finish: string;
  /** Each layer shrinks concentrically and contacts the layer immediately below. */
  volumes?: readonly BoxDimensionsMm[];
  usedFallback: boolean;
}>;

type RegionPlan = Readonly<{
  id: RegionId;
  strategy: string;
  focal: string | null;
  objectIds: readonly string[];
  occupiedShare: number;
}>;

export type InteriorCornerModernistVariationPlan = Readonly<{
  schemaVersion: typeof SCENE_VARIATION_SCHEMA_V3;
  profileId: ModernistProfileId;
  materialRoles: MaterialRoles;
  regions: readonly RegionPlan[];
  props: readonly ModernistPropPlacement[];
}>;

type Support = Readonly<{ x: number; z: number; topY: number; halfWidth: number; halfDepth: number; oval?: boolean }>;

function seatSupport(row: number, column: -1 | 1): Support {
  const bed = layout.daybed;
  const rowPitch = (bed.depth - bed.cushionDepthInset - bed.quiltOuterInset) / bed.quiltRows;
  const columnPitch = (bed.width - bed.cushionWidthInset - bed.quiltOuterInset) / 2;
  return {
    x: bed.x + column * columnPitch / 2,
    z: bed.z + (row - (bed.quiltRows - 1) / 2) * rowPitch,
    topY: room.floorY + bed.seatHeight,
    halfWidth: (columnPitch - bed.quiltGap) / 2 - bed.quiltCorner,
    halfDepth: (rowPitch - bed.quiltGap) / 2 - bed.quiltCorner,
  };
}

export const modernistSupports = {
  credenza: {
    x: layout.credenza.x, z: layout.credenza.z, topY: room.floorY + layout.credenza.height,
    halfWidth: layout.credenza.width / 2 - layout.credenza.topCorner,
    halfDepth: layout.credenza.depth / 2 - layout.credenza.topCorner,
  },
  table: {
    x: layout.table.x, z: layout.table.z, topY: room.floorY + layout.rug.thickness + layout.table.height,
    // The lathe has 72 sides. The inscribed ellipse stays inside the flat face.
    halfWidth: (layout.table.width / 2 - layout.table.flatTopInset) * Math.cos(Math.PI / 72),
    halfDepth: (layout.table.width / 2 - layout.table.flatTopInset) * layout.table.depth / layout.table.width * Math.cos(Math.PI / 72),
    oval: true,
  },
  "lounge-front": seatSupport(1, 1),
  "lounge-middle": seatSupport(3, -1),
} as const satisfies Record<SupportId, Support>;

const roomBounds = {
  min: { x: -room.width / 2, y: room.floorY, z: room.nearZ },
  max: { x: room.interiorSideSurfaceX, y: room.ceilingY, z: room.interiorBackSurfaceZ },
};
const bolsterFrontZ = layout.daybed.z + layout.daybed.depth / 2 -
  layout.daybed.bolsterEndOffset - layout.daybed.bolsterRadius;

function placementBounds(prop: ModernistPropPlacement) {
  return getYawRotatedBoxBoundsMm(
    { ...prop.positionMm, y: prop.positionMm.y + prop.dimensionsMm.height / 2 },
    prop.dimensionsMm,
    prop.yawDeg,
  );
}

function supportedPlacement(prop: ModernistPropPlacement): boolean {
  const support: Support = modernistSupports[prop.support];
  const bounds = placementBounds(prop);
  if (!hasPositiveFiniteBoxDimensionsMm(prop.dimensionsMm) || !areBounds3Finite(bounds) ||
    !isSupportedAtHeightMm(bounds.min.y, support.topY, 0.001) ||
    !isWithinBounds3(bounds, roomBounds) || bounds.max.y >= 0) return false;

  const horizontal = getBoundsXZMm(bounds);
  if (!isWithinBoundsXZ(horizontal, {
    minX: support.x - support.halfWidth, maxX: support.x + support.halfWidth,
    minZ: support.z - support.halfDepth, maxZ: support.z + support.halfDepth,
  })) return false;

  if (prop.support.startsWith("lounge") && bounds.max.z >= bolsterFrontZ) return false;
  if (!support.oval) return true;
  const farX = Math.max(Math.abs(horizontal.minX - support.x), Math.abs(horizontal.maxX - support.x));
  const farZ = Math.max(Math.abs(horizontal.minZ - support.z), Math.abs(horizontal.maxZ - support.z));
  return (farX / support.halfWidth) ** 2 + (farZ / support.halfDepth) ** 2 <= 1;
}

export function validateInteriorCornerModernistPlacements(props: readonly ModernistPropPlacement[]): string[] {
  return [
    ...props.filter((prop) => !supportedPlacement(prop)).map((prop) => prop.id),
    ...findPairwiseIntersections(props, placementBounds).map(({ left, right }) => left.id + "/" + right.id),
  ];
}

const profileIds = Object.keys(profiles) as ModernistProfileId[];
const regionKeys = [
  { key: "rear", id: "rear-display", support: "credenza" },
  { key: "table", id: "coffee-table", support: "table" },
  { key: "lounge", id: "daybed", support: "lounge-front" },
] as const;

function finishFor(family: Family, profile: MaterialRoles, accent: boolean): string {
  switch (family) {
    case "urn":
    case "branch-vessel": return profile.vessel;
    case "bottle": return accent ? profile.accent : profile.vessel;
    case "bowl": return profile.accent;
    case "books": return profile.book;
    case "sculpture": return profile.sculpture;
    case "cushion": return accent ? profile.binding : profile.textile;
  }
}

function bookVolumes(dimensions: BoxDimensionsMm, count: number) {
  const unitHeight = Math.floor(dimensions.height / count);
  return Array.from({ length: count }, (_, index) => ({
    width: dimensions.width - 14 * index,
    depth: dimensions.depth - 12 * index,
    height: index === count - 1 ? dimensions.height - unitHeight * index : unitHeight,
  }));
}

export function resolveInteriorCornerModernistVariation(
  descriptor: SceneVariationDescriptor,
): InteriorCornerModernistVariationPlan {
  if (descriptor.identity.sceneId !== "interior-corner" ||
    descriptor.identity.schemaVersion !== SCENE_VARIATION_SCHEMA_V3) {
    throw new RangeError("Modernist planning requires an Interior Corner V3 descriptor");
  }
  const profileId = descriptor.createRandomStream("layout", "modernist-profile").pick(profileIds);
  const profile: Profile = profiles[profileId];
  const props: ModernistPropPlacement[] = [];
  const regions = regionKeys.map(({ key, id, support: defaultSupport }): RegionPlan => {
    const composition = profile[key];
    const layoutStream = descriptor.createRandomStream("layout", "modernist-region-" + id);
    const reflection = key === "table" && layoutStream.nextInt(0, 1) ? -1 : 1;
    const placed = composition.slots.map(([slot, family, x, z, width, height, depth]) => {
      const objectId = id + "-" + slot;
      const geometry = descriptor.createRandomStream("props", "modernist-" + objectId);
      const finish = descriptor.createRandomStream("materials", "modernist-" + objectId);
      const supportId = slot === "middle-cushion" ? "lounge-middle" : defaultSupport;
      const support = modernistSupports[supportId];
      const dimensionsMm = {
        width: width + geometry.nextInt(-10, 10),
        height: height + geometry.nextInt(-12, 12),
        depth: depth + geometry.nextInt(-10, 10),
      };
      const anchor = { x: support.x + reflection * x, y: support.topY, z: support.z + z };
      const prop: ModernistPropPlacement = {
        id: objectId, family, support: supportId,
        positionMm: { ...anchor, x: anchor.x + geometry.nextInt(-17, 17), z: anchor.z + geometry.nextInt(-12, 12) },
        dimensionsMm,
        yawDeg: geometry.nextInt(-9, 9),
        finish: finishFor(family, profile.materials, finish.nextInt(0, 1) === 1),
        ...(family === "books" ? { volumes: bookVolumes(dimensionsMm, geometry.nextInt(2, height >= 125 ? 5 : 3)) } : {}),
        usedFallback: false,
      };
      const valid = validateInteriorCornerModernistPlacements([...props, prop]).length === 0;
      const selected = valid ? prop : { ...prop, positionMm: anchor, yawDeg: 0, usedFallback: true };
      if (!valid && validateInteriorCornerModernistPlacements([...props, selected]).length > 0) {
        throw new Error("Unsafe Modernist composition anchor: " + objectId);
      }
      props.push(selected);
      return selected;
    });
    const support = modernistSupports[defaultSupport];
    const area = key === "table" ? Math.PI : 4;
    const occupiedShare = placed.reduce((sum, { dimensionsMm: size }) => sum + size.width * size.depth, 0) /
      (area * support.halfWidth * support.halfDepth * (key === "lounge" ? 2 : 1));
    return { id, strategy: composition.strategy, focal: composition.focal && id + "-" + composition.focal,
      objectIds: placed.map(({ id: objectId }) => objectId), occupiedShare };
  });
  return { schemaVersion: SCENE_VARIATION_SCHEMA_V3, profileId, materialRoles: profile.materials, regions, props };
}
