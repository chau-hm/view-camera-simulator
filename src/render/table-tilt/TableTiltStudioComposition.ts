import type { SceneVariationDescriptor } from "../../types/sceneVariation";
import type { StudioArtwork } from "./TableTiltEditorial";

export type TableTiltStudioProfile =
  | "editorial-still-life"
  | "photographers-archive"
  | "material-atelier"
  | "art-editorial";

const profiles: readonly TableTiltStudioProfile[] = [
  "editorial-still-life",
  "photographers-archive",
  "material-atelier",
  "art-editorial",
];

type ProfileDirection = {
  middle: "photography" | "materials" | "art" | "mixed";
  near: "proofs" | "materials";
  far: "books" | "objects";
  editions: readonly [StudioArtwork, StudioArtwork, StudioArtwork];
  archive: "photography" | "materials" | "editorial";
};

const directions: Record<TableTiltStudioProfile, ProfileDirection> = {
  "editorial-still-life": {
    near: "proofs", middle: "mixed", far: "objects",
    editions: ["light", "volumes", "method"], archive: "editorial",
  },
  "photographers-archive": {
    near: "proofs", middle: "photography", far: "books",
    editions: ["contact", "light", "field"], archive: "photography",
  },
  "material-atelier": {
    near: "materials", middle: "materials", far: "objects",
    editions: ["forms", "botany", "field"], archive: "materials",
  },
  "art-editorial": {
    near: "proofs", middle: "art", far: "books",
    editions: ["method", "shore", "volumes"], archive: "editorial",
  },
};

/** Separate named streams keep independent regional choices stable. */
export function resolveTableTiltComposition(descriptor?: SceneVariationDescriptor) {
  if (!descriptor) return undefined;
  const profile = descriptor.createRandomStream("layout", "table-tilt/curation/v1/profile").pick(profiles);
  const direction = directions[profile];
  const near = descriptor.createRandomStream("layout", "table-tilt/curation/v1/near");
  const middle = descriptor.createRandomStream("layout", "table-tilt/curation/v1/middle");
  const far = descriptor.createRandomStream("layout", "table-tilt/curation/v1/far");
  const archive = descriptor.createRandomStream("layout", "table-tilt/curation/v1/archive");
  return {
    profile,
    near: { kind: direction.near, proof: near.pick(["contact", "shore"] as const) },
    middle: {
      kind: direction.middle,
      editions: direction.editions,
      detail: middle.nextInt(0, 1),
    },
    far: { kind: direction.far, detail: far.nextInt(0, 1) },
    archive: { kind: direction.archive, edition: archive.nextInt(0, 1) },
  };
}

export type TableTiltStudioComposition = NonNullable<ReturnType<typeof resolveTableTiltComposition>>;
