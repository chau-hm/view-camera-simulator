import { createSeededRandomStream } from "../../scenes/sceneVariation";
import type { SceneVariationDescriptor } from "../../types/sceneVariation";

const compartments = {
  L: { mode: "library", density: "dense" },
  U: { mode: "library", density: "medium" },
  S: { mode: "library", density: "sparse" },
  H: { mode: "editions", density: "dense" },
  E: { mode: "editions", density: "medium" },
  F: { mode: "face-out", density: "medium" },
  G: { mode: "face-out", density: "sparse" },
  P: { mode: "periodicals", density: "dense" },
  J: { mode: "periodicals", density: "medium" },
  A: { mode: "archive", density: "medium" },
  O: { mode: "objects", density: "medium" },
} as const;

export type PublicationFamily = "art" | "design" | "photography" | "journal" | "catalogue";
type CompartmentCode = keyof typeof compartments;
type Profile = {
  rows: readonly [string, string, string, string, string, string];
  families: readonly [PublicationFamily, PublicationFamily, PublicationFamily];
};

// From the base to the cap. Runs of neighboring cells form reference shelves,
// display niches and storage bands. These patterns leave room for the teaching
// lanes and keep the profiles legible from the aisle.
const guided: Profile = {
  rows: ["ALHLULA", "LLHLHLL", "LLEOHHL", "LFFLHHE", "LLHUGOO", "UOULLFH"],
  families: ["art", "design", "photography"],
};

const profiles = {
  "art-monographs": {
    rows: ["AHHLLLA", "HLHLLLL", "LLLHLOL", "LLHHLLE", "OLHLFLL", "LLUOLHF"],
    families: ["art", "art", "design"],
  },
  "contemporary-design": {
    rows: ["EALAHLE", "HLLLOLL", "LLOFOLL", "FFUGHHO", "OOLLFGO", "UGGFEOL"],
    families: ["design", "design", "art"],
  },
  "photography-collection": {
    rows: ["EHHLALE", "HLLLHLL", "LLFGFFL", "FGFLLHG", "FFFHLLL", "LGFHLGF"],
    families: ["photography", "photography", "art"],
  },
  periodicals: {
    rows: ["PJPPHHA", "PLLPLLP", "PPJJLPP", "HPPPLLF", "LJHPPJJ", "JESGFHH"],
    families: ["journal", "journal", "design"],
  },
  "gallery-archive": {
    rows: ["AAAHAAA", "HLLLHLL", "LAALHAH", "LLEHLAA", "HLLLLEF", "SOEFLLH"],
    families: ["catalogue", "catalogue", "art"],
  },
  "mixed-collection": {
    rows: ["HAJLAAH", "PLLHLLL", "LHGLLLP", "FFOHJJL", "FGLLEHH", "HELGOOH"],
    families: ["art", "journal", "photography"],
  },
} as const satisfies Record<string, Profile>;

type FreeProfileId = keyof typeof profiles;
export type BookstoreProfileId = FreeProfileId | "guided";
const profileIds = Object.keys(profiles) as FreeProfileId[];

export function getBookstoreProfileId(descriptor?: SceneVariationDescriptor): BookstoreProfileId {
  return descriptor?.createRandomStream("layout", "bookstore/curation/profile").pick(profileIds) ?? "guided";
}

export function createBookstoreComposition(descriptor?: SceneVariationDescriptor) {
  const id = getBookstoreProfileId(descriptor);
  const profile = id === "guided" ? guided : profiles[id];
  const mirrored = (descriptor?.createRandomStream("layout", "bookstore/curation/orientation").nextFloat() ?? 0) > 0.5;
  const stream = (key: string, guidedSeed: number) => descriptor?.createRandomStream("layout", `bookstore/curation/${key}`)
    ?? createSeededRandomStream(guidedSeed);

  return {
    id,
    rows: profile.rows.map((pattern, row) => {
      const rowRng = stream(`row/${row}`, 0x102030 + row * 859);
      const defaultFeatureFirst = rowRng.nextFloat() < 0.5;
      const familyShift = descriptor ? rowRng.nextInt(0, 2) : row % 2;
      const ordered = mirrored ? [...pattern].reverse() : [...pattern];
      return ordered.map((cell, bay) => ({
        ...compartments[cell as CompartmentCode],
        family: profile.families[(Math.floor(bay / 2) + familyShift) % 3],
        mainFamily: profile.families[0],
        featureFirst: bay < 2 || bay > 4 ? defaultFeatureFirst : !defaultFeatureFirst,
      }));
    }),
    localStream: (row: number, bay: number, lane: string) => stream(
      `objects/${row}/${bay}${lane}`,
      0x203040 + bay * 2137 + row * 859 + lane.length * 29,
    ),
  };
}

export type BookstoreCompartmentStyle = ReturnType<typeof createBookstoreComposition>["rows"][number][number];
