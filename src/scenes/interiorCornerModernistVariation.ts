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
type Slot = readonly [
  id: string, family: Family, x: number, z: number, width: number, height: number, depth: number,
  support?: SupportId,
];
type RegionalComposition = Readonly<{
  strategy: string;
  focal: string | null;
  slots: readonly Slot[];
}>;
type CollectionComposition = Readonly<{
  id: string;
  emphasis: "rear" | "table" | "balanced";
  rear: RegionalComposition;
  table: RegionalComposition;
  lounge: RegionalComposition;
}>;
type Profile = Readonly<{
  materials: MaterialRoles;
  // One emphasis draw selects a compatible recipe for all three regions.
  compositions: readonly [CollectionComposition, CollectionComposition];
}>;

const openLounge = { strategy: "open-seat", focal: null, slots: [] } as const;
const clearTable = { strategy: "clear-table", focal: null, slots: [] } as const;

const profiles = {
  modernist: {
    materials: {
      timber: "#986841", upholstery: "#a4704b", textile: "#9c8060", binding: "#795d43",
      vessel: "#a28464", accent: "#5b4939", book: "#6e4736", sculpture: "#654937",
    },
    compositions: [
      {
        id: "balanced-display", emphasis: "balanced",
        rear: { strategy: "evenly-spaced-mixed-display", focal: "urn", slots: [
          ["urn", "urn", -820, 26, 340, 335, 340],
          ["monographs", "books", -270, -55, 395, 99, 250],
          ["dish", "bowl", 550, -15, 285, 88, 285],
        ] },
        table: { strategy: "vessel-and-reading-pair", focal: "bottle", slots: [
          ["bottle", "bottle", 220, 120, 200, 240, 200],
          ["reading", "books", -190, -155, 310, 80, 212],
        ] },
        lounge: openLounge,
      },
      {
        id: "collected-credenza", emphasis: "rear",
        rear: { strategy: "one-tall-vessel-and-an-offset-reading-group", focal: "urn", slots: [
          ["monographs", "books", -828, -20, 372, 139, 234],
          ["dish", "bowl", -395, -52, 244, 92, 244],
          ["urn", "urn", 748, 0, 373, 486, 340],
        ] },
        table: clearTable,
        lounge: { strategy: "near-wool-accent", focal: "near-cushion", slots: [
          ["near-cushion", "cushion", 0, 0, 296, 105, 287],
        ] },
      },
    ],
  },
  ceramic: {
    materials: {
      timber: "#a47953", upholstery: "#987754", textile: "#a28b70", binding: "#83674e",
      vessel: "#cbbc97", accent: "#a76248", book: "#635749", sculpture: "#70503d",
    },
    compositions: [
      {
        id: "cluster-and-basin", emphasis: "balanced",
        rear: { strategy: "clustered-vessels", focal: "urn", slots: [
          ["urn", "urn", -895, 13, 360, 435, 360],
          ["bottle", "bottle", -490, -60, 190, 312, 190],
          ["bowl", "bowl", -170, 10, 310, 128, 310],
          ["small-bottle", "bottle", 150, 65, 155, 185, 155],
        ] },
        table: { strategy: "broad-basin", focal: "bowl", slots: [
          ["bowl", "bowl", 0, 90, 440, 159, 440],
        ] },
        lounge: openLounge,
      },
      {
        id: "vessel-gallery", emphasis: "rear",
        rear: { strategy: "isolated-feature-and-paired-counterweight", focal: "urn", slots: [
          ["small-bottle", "bottle", -874, -27, 213, 288, 201],
          ["bowl", "bowl", -509, 17, 324, 143, 292],
          ["urn", "urn", 794, 0, 393, 549, 347],
        ] },
        table: clearTable,
        lounge: openLounge,
      },
    ],
  },
  bibliophile: {
    materials: {
      timber: "#92643f", upholstery: "#715b40", textile: "#8c795f", binding: "#6b5141",
      vessel: "#baaa8c", accent: "#a17849", book: "#605c4d", sculpture: "#594b3c",
    },
    compositions: [
      {
        id: "reading-room", emphasis: "table",
        rear: { strategy: "one-rear-reference-stack", focal: "art-guides", slots: [
          ["art-guides", "books", 440, -22, 415, 129, 270],
        ] },
        table: { strategy: "paired-reading-stacks", focal: "reading", slots: [
          ["reading", "books", -134, -222, 464, 132, 298],
          ["catalogs", "books", 66, 242, 405, 79, 270],
        ] },
        lounge: { strategy: "reading-cushion", focal: "reading-cushion", slots: [
          ["reading-cushion", "cushion", 0, 0, 296, 103, 288],
        ] },
      },
      {
        id: "rear-library", emphasis: "rear",
        rear: { strategy: "four-stacks-in-a-height-rhythm", focal: "folios", slots: [
          ["collections", "books", -913, -24, 369, 157, 253],
          ["folios", "books", -375, -7, 441, 209, 295],
          ["art-guides", "books", 264, -13, 412, 108, 263],
          ["catalogs", "books", 821, -34, 359, 147, 246],
        ] },
        table: clearTable,
        lounge: openLounge,
      },
    ],
  },
  sculpture: {
    materials: {
      timber: "#73513d", upholstery: "#685245", textile: "#887960", binding: "#674a38",
      vessel: "#b5a080", accent: "#6c6755", book: "#685246", sculpture: "#4d4239",
    },
    compositions: [
      {
        id: "isolated-bronze", emphasis: "rear",
        rear: { strategy: "one-freestanding-form", focal: "figure", slots: [
          ["figure", "sculpture", 900, -18, 420, 638, 265],
        ] },
        table: { strategy: "small-counterweight", focal: "dish", slots: [
          ["dish", "bowl", 185, -126, 284, 79, 284],
        ] },
        lounge: openLounge,
      },
      {
        id: "paired-forms", emphasis: "rear",
        rear: { strategy: "unequal-bronzes-separated-by-open-space", focal: "figure", slots: [
          ["figure", "sculpture", -830, 3, 410, 637, 280],
          ["study", "sculpture", 689, -28, 259, 322, 198],
        ] },
        table: clearTable,
        lounge: openLounge,
      },
    ],
  },
  nordic: {
    materials: {
      timber: "#b08861", upholstery: "#969478", textile: "#ab9d80", binding: "#80745c",
      vessel: "#c5baa0", accent: "#878468", book: "#746f61", sculpture: "#777160",
    },
    compositions: [
      {
        id: "textile-and-space", emphasis: "balanced",
        rear: { strategy: "two-widely-spaced-ceramics", focal: "bottle", slots: [
          ["bottle", "bottle", -845, 22, 188, 329, 188],
          ["dish", "bowl", 690, -38, 330, 95, 330],
        ] },
        table: clearTable,
        lounge: { strategy: "two-soft-accents", focal: "near-cushion", slots: [
          ["near-cushion", "cushion", 0, 0, 296, 99, 282],
          ["middle-cushion", "cushion", 0, 0, 273, 94, 267, "lounge-middle"],
        ] },
      },
      {
        id: "quiet-table", emphasis: "table",
        rear: { strategy: "one-simple-rear-vessel", focal: "bottle", slots: [
          ["bottle", "bottle", 750, -12, 191, 302, 191],
        ] },
        table: { strategy: "single-low-stoneware-form", focal: "dish", slots: [
          ["dish", "bowl", -120, 59, 376, 124, 376],
        ] },
        lounge: { strategy: "middle-wool-accent", focal: "middle-cushion", slots: [
          ["middle-cushion", "cushion", 0, 0, 298, 101, 278, "lounge-middle"],
        ] },
      },
    ],
  },
  eclectic: {
    materials: {
      timber: "#925f44", upholstery: "#88634e", textile: "#9b7863", binding: "#734835",
      vessel: "#b8906b", accent: "#8c5142", book: "#6a5a43", sculpture: "#674a36",
    },
    compositions: [
      {
        id: "table-spray", emphasis: "table",
        rear: { strategy: "low-rear-counterweights", focal: "library", slots: [
          ["feature", "bowl", -895, -18, 337, 136, 337],
          ["library", "books", 423, -14, 449, 117, 275],
          ["bottle", "bottle", 866, 12, 147, 216, 147],
        ] },
        table: { strategy: "branches-with-two-low-companions", focal: "branches", slots: [
          ["branches", "branch-vessel", 162, 205, 446, 603, 246],
          ["books", "books", -153, -108, 310, 66, 198],
          ["dish", "bowl", 225, -300, 228, 65, 228],
        ] },
        lounge: { strategy: "single-textile-accent", focal: "middle-cushion", slots: [
          ["middle-cushion", "cushion", 0, 0, 296, 101, 283, "lounge-middle"],
        ] },
      },
      {
        id: "rear-salon", emphasis: "rear",
        rear: { strategy: "two-groups-mixing-bronze-books-and-ceramics", focal: "gallery-bronze", slots: [
          ["gallery-bronze", "sculpture", -869, -8, 356, 521, 263],
          ["library", "books", -368, -26, 382, 128, 242],
          ["feature", "bowl", 227, -32, 305, 111, 275],
          ["bottle", "bottle", 824, 11, 246, 373, 233],
        ] },
        table: { strategy: "single-small-counterweight", focal: "dish", slots: [
          ["dish", "bowl", -61, -77, 268, 86, 268],
        ] },
        lounge: openLounge,
      },
    ],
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

type PlacementIssues = Readonly<{
  unsupported: readonly string[];
  collisions: readonly (readonly [string, string])[];
}>;

type RegionPlan = Readonly<{
  id: RegionId;
  strategy: string;
  focal: string | null;
  objectIds: readonly string[];
  occupiedShare: number;
  fallback: PlacementIssues | null;
}>;

export type InteriorCornerModernistVariationPlan = Readonly<{
  schemaVersion: typeof SCENE_VARIATION_SCHEMA_V3;
  profileId: ModernistProfileId;
  compositionId: string;
  emphasis: CollectionComposition["emphasis"];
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

function inspectPlacements(props: readonly ModernistPropPlacement[]): PlacementIssues {
  return {
    unsupported: props.filter((prop) => !supportedPlacement(prop)).map((prop) => prop.id),
    collisions: findPairwiseIntersections(props, placementBounds).map(({ left, right }) => [left.id, right.id]),
  };
}

export function validateInteriorCornerModernistPlacements(props: readonly ModernistPropPlacement[]): string[] {
  const { unsupported, collisions } = inspectPlacements(props);
  return [...unsupported, ...collisions.map(([left, right]) => left + "/" + right)];
}

// Keep the original order as part of the profile substream contract.
const profileIds = [
  "modernist", "ceramic", "bibliophile", "sculpture", "nordic", "eclectic",
] as const satisfies readonly ModernistProfileId[];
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
  const emphasisStream = descriptor.createRandomStream("layout", "modernist-scene-emphasis");
  const collection = profile.compositions[emphasisStream.nextInt(0, 1)]!;
  const props: ModernistPropPlacement[] = [];
  const regions = regionKeys.map(({ key, id, support: defaultSupport }): RegionPlan => {
    const region = collection[key];
    const layoutStream = descriptor.createRandomStream("layout", "modernist-region-" + id);
    const reflection = key === "table" && layoutStream.nextInt(0, 1) ? -1 : 1;
    const candidates = region.slots.map(([slot, family, x, z, width, height, depth, supportId = defaultSupport]) => {
      const objectId = id + "-" + slot;
      const geometry = descriptor.createRandomStream("props", "modernist-" + objectId);
      const finish = descriptor.createRandomStream("materials", "modernist-" + objectId);
      const support = modernistSupports[supportId];
      const dimensionsMm = {
        width: width + geometry.nextInt(-10, 10),
        height: height + geometry.nextInt(-12, 12),
        depth: depth + geometry.nextInt(-10, 10),
      };
      const anchor = { x: support.x + reflection * x, y: support.topY, z: support.z + z };
      const positionMm = { ...anchor, x: anchor.x + geometry.nextInt(-17, 17), z: anchor.z + geometry.nextInt(-12, 12) };
      const yawDeg = geometry.nextInt(-9, 9);
      const volumes = family === "books" ? geometry.nextInt(2, height >= 125 ? 5 : 3) : null;
      const prop = { id: objectId, family, support: supportId, finish: finishFor(family, profile.materials, finish.nextInt(0, 1) === 1) };
      const sample: ModernistPropPlacement = {
        ...prop, positionMm, dimensionsMm, yawDeg, usedFallback: false,
        ...(volumes === null ? {} : { volumes: bookVolumes(dimensionsMm, volumes) }),
      };
      // Nominal geometry is checked as a complete arrangement in the placement suite.
      // A fallback retains the chosen strategy and volume counts at those anchors.
      const nominalDimensions = { width, height, depth };
      const nominal: ModernistPropPlacement = {
        ...prop, positionMm: anchor, dimensionsMm: nominalDimensions, yawDeg: 0, usedFallback: true,
        ...(volumes === null ? {} : { volumes: bookVolumes(nominalDimensions, volumes) }),
      };
      return { sample, nominal };
    });
    const sampled = candidates.map(({ sample }) => sample);
    const issues = inspectPlacements([...props, ...sampled]);
    const fallback = issues.unsupported.length || issues.collisions.length ? issues : null;
    const placed = fallback ? candidates.map(({ nominal }) => nominal) : sampled;
    props.push(...placed);
    const support = modernistSupports[defaultSupport];
    const area = key === "table" ? Math.PI : 4;
    const occupiedShare = placed.reduce((sum, { dimensionsMm: size }) => sum + size.width * size.depth, 0) /
      (area * support.halfWidth * support.halfDepth * (key === "lounge" ? 2 : 1));
    return {
      id, strategy: region.strategy, focal: region.focal && id + "-" + region.focal,
      objectIds: placed.map(({ id: objectId }) => objectId), occupiedShare, fallback,
    };
  });
  return {
    schemaVersion: SCENE_VARIATION_SCHEMA_V3, profileId, compositionId: collection.id,
    emphasis: collection.emphasis, materialRoles: profile.materials, regions, props,
  };
}

/** Structural choices only. Individual jitter, reflection, finish and fallback are excluded. */
export function modernistCompositionSignature(plan: InteriorCornerModernistVariationPlan): string {
  return JSON.stringify([
    plan.profileId, plan.compositionId, plan.emphasis,
    plan.regions.map(({ id, strategy, focal, objectIds }) => [id, strategy, focal, objectIds]),
    plan.props.map(({ id, family, support }) => [id, family, support]),
  ]);
}
