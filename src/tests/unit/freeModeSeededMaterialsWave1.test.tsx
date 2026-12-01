import { createHash } from "node:crypto";
import { cleanup, render } from "@testing-library/react";
import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createArchitectureForegroundGroup,
  disposeArchitectureForegroundGroup,
} from "../../render/ArchitectureForegroundSubjectFactory";
import {
  createTableTiltGroup,
  disposeTableTiltGroup,
} from "../../render/TableTiltSubjectFactory";
import {
  ArchitectureForegroundSubject,
  TableTiltSubject,
} from "../../render/SceneAssetSubjects";
import {
  createRegisteredRttSubject,
  disposeRegisteredRttSubject,
} from "../../render/sceneSubjectRegistry";
import * as architectureForegroundAsset from "../../render/ArchitectureForegroundSubjectFactory";
import * as tableTiltAsset from "../../render/TableTiltSubjectFactory";
import architectureGeometry from "../../scenes/architectureForegroundGeometry";
import tableTiltGeometry from "../../scenes/tableTiltGeometry";
import { architectureForegroundScene } from "../../scenes/definitions/architecture-foreground";
import { tableTiltScene } from "../../scenes/definitions/table-tilt";
import { ARCHITECTURE_FOREGROUND_PRESENTATION } from "../../scenes/presentation/architectureForeground";
import { TABLE_TILT_PRESENTATION } from "../../scenes/presentation/tableTilt";
import {
  ARCHITECTURE_FOREGROUND_MATERIAL_ROLE_IDS,
  ARCHITECTURE_FOREGROUND_STYLE_IDS,
  resolveArchitectureForegroundMaterialVariations,
} from "../../scenes/architectureForegroundMaterialVariation";
import {
  TABLE_TILT_MATERIAL_ROLE_IDS,
  TABLE_TILT_STYLE_IDS,
  resolveTableTiltMaterialVariations,
} from "../../scenes/tableTiltMaterialVariation";
import {
  createSceneVariantIdentity,
  resolveSceneVariationDescriptor,
} from "../../scenes/sceneVariation";
import type { SceneVariationDescriptor } from "../../types/sceneVariation";
import {
  canonicalGeometrySignature as geometrySignature,
  completeSubjectSignature as renderSubjectSignature,
  namedMaterialSignature as namedRoleSignature,
} from "./helpers/canonicalSubjectSignatures";

const SEEDS = [0, 1, 284719, 0xffff_ffff] as const;
const FROZEN_FAMILY_COVERAGE_SEEDS = [
  ...SEEDS,
  17,
  2024,
  8675309,
  123456789,
  987654321,
  2718281828,
  3141592653,
  4000000000,
] as const;

const descriptorFor = (
  scene: typeof architectureForegroundScene | typeof tableTiltScene,
  seed: number,
): SceneVariationDescriptor => {
  const descriptor = resolveSceneVariationDescriptor(
    scene,
    createSceneVariantIdentity(scene.id, seed, 1),
  );
  if (!descriptor) throw new Error(`Expected schema-v1 descriptor for ${scene.id}`);
  return descriptor;
};

const hashBytes = (bytes: Uint8Array): string =>
  createHash("sha256").update(bytes).digest("hex");

const hash = (value: string): string => createHash("sha256").update(value).digest("hex");

const ARCHITECTURE_SEEDED_MATERIAL_BATCHES = [
  {
    label: "seeds 0–3",
    seeds: FROZEN_FAMILY_COVERAGE_SEEDS.slice(0, 4),
    architectureDigest: "e4dfaf9d0c479bd1d14a49d5bff470f60d89a97fbe0fefa539537e73f0ce96d3",
  },
  {
    label: "seeds 4–7",
    seeds: FROZEN_FAMILY_COVERAGE_SEEDS.slice(4, 8),
    architectureDigest: "4c2a0fee1262af30407315361a8d2225e2d46ae035603a7466cf1073d7cf4533",
  },
  {
    label: "seeds 8–11",
    seeds: FROZEN_FAMILY_COVERAGE_SEEDS.slice(8, 12),
    architectureDigest: "a0fe38f918ffbf5c37f89596d19524e03665e1f25d4d872b668c52c6d4fc2c8b",
  },
] as const;

// Each seed mounts two independent subjects. Keep the Table Tilt replay cases
// to two seeds each, using the frozen signatures from the reviewed batches.
const TABLE_TILT_SEEDED_MATERIAL_PAIRS = [
  ["seeds 0–1", "d9a1b9a272c0bc67cf9553f949a4b634c8144312f0536353814665953466d8ba"],
  ["seeds 2–3", "3a30f88a9a241952a40ef5f5f8260c4ffcf58643d7678f1ee0ddf65cf845662e"],
  ["seeds 4–5", "c3132f3f270ab51d91d68e4c539dcc9d7cc7c2a2c1baa67d94929f521d091ab5"],
  ["seeds 6–7", "7062c69b7f7cf49f9e2955d189fe74bee12decbabad251a167b427d3ea328cce"],
  ["seeds 8–9", "ef4d2623ef6079fddb316ccf9355bc6516e165d976d40d68de71df3bcfe3872a"],
  ["seeds 10–11", "1dd9e2460db4d681b475ca176dd22183a2f85caf31f6238b54a9f240e7c43322"],
] as const;

const materialFor = (root: THREE.Group, name: string): THREE.Material => {
  const object = root.getObjectByName(name);
  if (!(object instanceof THREE.Mesh)) throw new Error(`Missing mesh ${name}`);
  return Array.isArray(object.material) ? object.material[0]! : object.material;
};

const surfaceMapSignature = (root: THREE.Group, names: readonly string[]): string =>
  JSON.stringify(namedRoleSignature(root, names));

const mapBytesSignature = (root: THREE.Group, names: readonly string[]): string =>
  JSON.stringify(names.map((name) => {
    const material = materialFor(root, name) as THREE.MeshStandardMaterial;
    return [name, [material.map, material.roughnessMap, material.normalMap].map((texture) => {
      if (!(texture instanceof THREE.DataTexture)) return null;
      return hashBytes((texture.image as { data: Uint8Array }).data);
    })];
  }));

type SubjectResource = THREE.BufferGeometry | THREE.Material | THREE.Texture;

const resourcesFor = (root: THREE.Group) => {
  const resources = new Set<SubjectResource>();
  const textureSlots = [
    "alphaMap",
    "aoMap",
    "bumpMap",
    "displacementMap",
    "emissiveMap",
    "lightMap",
    "map",
    "metalnessMap",
    "normalMap",
    "roughnessMap",
  ] as const;

  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    resources.add(object.geometry);
    const meshMaterials = Array.isArray(object.material) ? object.material : [object.material];
    meshMaterials.forEach((material) => {
      resources.add(material);
      const withTextures = material as THREE.Material &
        Partial<Record<(typeof textureSlots)[number], THREE.Texture | null>>;
      textureSlots.forEach((slot) => {
        const texture = withTextures[slot];
        if (texture instanceof THREE.Texture) resources.add(texture);
      });
    });
  });

  return resources;
};

const disposalSpiesFor = (root: THREE.Group) =>
  [...resourcesFor(root)].map((resource) => vi.spyOn(resource, "dispose"));

const watchDisposals = (resources: Set<SubjectResource>) => [...resources].map((resource) => {
  const observation = { resource, count: 0 };
  resource.addEventListener("dispose", () => observation.count++);
  return observation;
});

const expectDisposalCounts = (observations: ReturnType<typeof watchDisposals>, count: number) => {
  for (const { resource, count: actual } of observations) {
    expect(actual, `${resource.type} ${resource.name || resource.uuid}`).toBe(count);
  }
};

const architectureRoleNames = [
  "architecture-foreground-building",
  "architecture-foreground-front-base",
  "architecture-foreground-front-window-stone",
  "architecture-foreground-front-window-edges",
  "architecture-foreground-front-mullions",
  "architecture-foreground-front-joinery",
  "architecture-foreground-front-glazing",
  "architecture-foreground-front-transom",
  "architecture-foreground-roof",
  "architecture-foreground-ground",
  "architecture-foreground-forecourt-near-curb",
  "architecture-foreground-forecourt-return-left",
] as const;

const tableRoleNames = [
  "table-tilt-tabletop",
  "table-tilt-apron-near",
  "table-tilt-context-near-tray",
  "table-tilt-context-middle-canister",
] as const;

const expectSeededTimberPixelReuse = (
  observer: THREE.Group,
  rtt: THREE.Group,
  descriptor: SceneVariationDescriptor,
) => {
  const replay = createTableTiltGroup({
    presentation: TABLE_TILT_PRESENTATION,
    variationDescriptor: descriptorFor(tableTiltScene, descriptor.identity.seed),
  });
  try {
    expect(surfaceMapSignature(replay, tableRoleNames)).toBe(surfaceMapSignature(observer, tableRoleNames));
    for (const name of ["table-tilt-tabletop", "table-tilt-context-near-tray"]) {
      const [observerMaterial, rttMaterial, replayMaterial] = [observer, rtt, replay]
        .map(group => materialFor(group, name));
      if (
        !(observerMaterial instanceof THREE.MeshStandardMaterial) ||
        !(rttMaterial instanceof THREE.MeshStandardMaterial) ||
        !(replayMaterial instanceof THREE.MeshStandardMaterial)
      ) throw new Error(`Expected seeded timber materials on ${name}`);

      for (const slot of ["map", "roughnessMap", "normalMap"] as const) {
        const [observerMap, rttMap, replayMap] = [
          observerMaterial[slot], rttMaterial[slot], replayMaterial[slot],
        ];
        const label = `${name} ${slot}`;
        if (
          !(observerMap instanceof THREE.DataTexture) ||
          !(rttMap instanceof THREE.DataTexture) ||
          !(replayMap instanceof THREE.DataTexture)
        ) throw new Error(`Expected a seeded pixel map on ${label}`);
        expect(observerMap.source === rttMap.source, label).toBe(false);
        expect(replayMap.source === observerMap.source, label).toBe(false);
        expect(replayMap.source === rttMap.source, label).toBe(false);
        expect(observerMap.image.data === rttMap.image.data, label).toBe(true);
        expect(replayMap.image.data === observerMap.image.data, label).toBe(false);
      }
    }
  } finally {
    disposeTableTiltGroup(replay);
  }
};

const SEEDED_MATERIAL_CASES = [
  ...ARCHITECTURE_SEEDED_MATERIAL_BATCHES.map(({ label, seeds, architectureDigest }) => ({
    label: `Architecture + Foreground ${label}`,
    sceneId: architectureForegroundScene.id,
    seeds,
    digest: architectureDigest,
    make: (seed: number) => createArchitectureForegroundGroup({
      presentation: ARCHITECTURE_FOREGROUND_PRESENTATION,
      variationDescriptor: descriptorFor(architectureForegroundScene, seed),
    }),
    dispose: disposeArchitectureForegroundGroup,
    names: architectureRoleNames,
    mapNames: architectureRoleNames,
  })),
  ...TABLE_TILT_SEEDED_MATERIAL_PAIRS.map(([label, digest], index) => ({
    label: `Table Tilt ${label}`,
    sceneId: tableTiltScene.id,
    seeds: FROZEN_FAMILY_COVERAGE_SEEDS.slice(index * 2, index * 2 + 2),
    digest,
    make: (seed: number) => createTableTiltGroup({
      presentation: TABLE_TILT_PRESENTATION,
      variationDescriptor: descriptorFor(tableTiltScene, seed),
    }),
    dispose: disposeTableTiltGroup,
    names: tableRoleNames,
    mapNames: ["table-tilt-tabletop", "table-tilt-context-near-tray"],
  })),
];

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Free Mode seeded material role resolvers", () => {
  it("resolves stable, bounded Architecture + Foreground material roles for every uint32 sample", () => {
    const signatures: string[] = [];
    const families = new Set<string>();
    for (const seed of FROZEN_FAMILY_COVERAGE_SEEDS) {
      const descriptor = descriptorFor(architectureForegroundScene, seed);
      const variations = resolveArchitectureForegroundMaterialVariations(descriptor);
      const replay = resolveArchitectureForegroundMaterialVariations(descriptorFor(architectureForegroundScene, seed));
      expect(variations).toEqual(replay);
      expect(variations).toBeDefined();
      expect(ARCHITECTURE_FOREGROUND_STYLE_IDS).toContain(variations!.appearanceFamily);
      expect(variations!.appearanceFamily).toBe(
        descriptor.createRandomStream("materials", "scene-style")
          .pick(ARCHITECTURE_FOREGROUND_STYLE_IDS),
      );
      families.add(variations!.appearanceFamily);
      Object.entries(ARCHITECTURE_FOREGROUND_MATERIAL_ROLE_IDS).forEach(([role, roleId]) => {
        expect(variations![role as keyof typeof ARCHITECTURE_FOREGROUND_MATERIAL_ROLE_IDS].variationSeed).toBe(
          descriptor.createRandomStream("materials", roleId).nextUint32(),
        );
      });
      [variations!.plaster, variations!.rusticatedLimestone].forEach((role) => {
        expect(role.color).toMatch(/^#[0-9a-f]{6}$/i);
        expect(role.repeat.every((value) => value > 0 && value <= 3)).toBe(true);
        expect(role.roughness).toBeGreaterThanOrEqual(0.89);
        expect(role.roughness).toBeLessThanOrEqual(0.93);
        expect(role.normalStrength).toBeGreaterThan(0);
        expect(role.normalStrength).toBeLessThanOrEqual(0.28);
      });
      [
        variations!.trim,
        variations!.cap,
        variations!.mullion,
        variations!.roof,
        variations!.paving,
        variations!.curb,
        variations!.returns,
      ].forEach((role) => {
        expect(role.color).toMatch(/^#[0-9a-f]{6}$/i);
        expect(role.roughness).toBeGreaterThanOrEqual(0.76);
        expect(role.roughness).toBeLessThanOrEqual(0.995);
      });
      signatures.push(JSON.stringify(variations));
    }
    expect(new Set(signatures).size).toBe(FROZEN_FAMILY_COVERAGE_SEEDS.length);
    expect(families.size).toBeGreaterThanOrEqual(3);
    expect(resolveArchitectureForegroundMaterialVariations(undefined)).toBeUndefined();
  });

  it("resolves stable, bounded Table Tilt material roles for every uint32 sample", () => {
    const signatures: string[] = [];
    const families = new Set<string>();
    for (const seed of SEEDS) {
      const descriptor = descriptorFor(tableTiltScene, seed);
      const variations = resolveTableTiltMaterialVariations(descriptor);
      const replay = resolveTableTiltMaterialVariations(descriptorFor(tableTiltScene, seed));
      expect(variations).toEqual(replay);
      expect(variations).toBeDefined();
      expect(TABLE_TILT_STYLE_IDS).toContain(variations!.appearanceFamily);
      expect(variations!.appearanceFamily).toBe(
        descriptor.createRandomStream("materials", "scene-style").pick(TABLE_TILT_STYLE_IDS),
      );
      families.add(variations!.appearanceFamily);
      Object.entries(TABLE_TILT_MATERIAL_ROLE_IDS).forEach(([role, roleId]) => {
        const roleParameters = variations![role as keyof typeof TABLE_TILT_MATERIAL_ROLE_IDS];
        expect(roleParameters?.variationSeed).toBe(
          descriptor.createRandomStream("materials", roleId).nextUint32(),
        );
      });
      [variations!.tabletopWood, variations!.contextWood].forEach((role) => {
        expect(role.color).toMatch(/^#[0-9a-f]{6}$/i);
        expect(role.repeat.every((value) => value > 0 && value <= 6)).toBe(true);
        expect(role.roughness).toBeGreaterThanOrEqual(0.78);
        expect(role.roughness).toBeLessThanOrEqual(0.9);
        expect(role.normalStrength).toBeGreaterThan(0);
        expect(role.normalStrength).toBeLessThanOrEqual(0.05);
      });
      [variations!.tableFrame, variations!.contextAccent].forEach((role) => {
        expect(role.color).toMatch(/^#[0-9a-f]{6}$/i);
        expect(role.roughness).toBeGreaterThanOrEqual(0.72);
        expect(role.roughness).toBeLessThanOrEqual(0.94);
      });
      signatures.push(JSON.stringify(variations));
    }
    expect(new Set(signatures).size).toBe(SEEDS.length);
    expect(families.size).toBeGreaterThanOrEqual(2);
    expect(resolveTableTiltMaterialVariations(undefined)).toBeUndefined();
  });

  it("covers multiple curated families over the frozen twelve-seed visual sample", () => {
    const architectureFamilies = new Set(FROZEN_FAMILY_COVERAGE_SEEDS.map((seed) =>
      resolveArchitectureForegroundMaterialVariations(
        descriptorFor(architectureForegroundScene, seed),
      )!.appearanceFamily,
    ));
    const tableFamilies = new Set(FROZEN_FAMILY_COVERAGE_SEEDS.map((seed) =>
      resolveTableTiltMaterialVariations(descriptorFor(tableTiltScene, seed))!.appearanceFamily,
    ));
    expect(architectureFamilies.size).toBeGreaterThanOrEqual(3);
    expect(tableFamilies.size).toBe(TABLE_TILT_STYLE_IDS.length);
  });
});

describe("Free Mode seeded material subject factories", () => {
  it("preserves exact no-descriptor Architecture + Foreground and Table Tilt subjects", () => {
    const architecture = createArchitectureForegroundGroup({
      presentation: ARCHITECTURE_FOREGROUND_PRESENTATION,
    });
    const table = createTableTiltGroup({ presentation: TABLE_TILT_PRESENTATION });
    try {
      // Historical pre-courtyard source cec404a8 had signature 57f9feb2... and 66 nodes.
      // Accepted #369 head 0ca1707e and merge 9e5a71be have 212 nodes; #350 keeps this
      // accepted no-descriptor subject signature while adding seeded material options.
      expect(renderSubjectSignature(architecture)).toBe(
        "df9302abdd2e9f92c764a823803499ceae9be136fdb120901baae366d5bc7fe2",
      );
      expect(geometrySignature(architecture, {
        skipSubtreeNames: ["architecture-foreground-courtyard-environment"],
      })).toBe("5eab841a88899a2e6a69fca2ba7c1bac689a23d963560860a0cc2369cf9445c5");
      expect(renderSubjectSignature(table)).toBe(
        "ca27d8927c352b619910cf92751e12374e871f92f1a0889134fad9d600747e6d",
      );
      expect(geometrySignature(table)).toBe(
        "c6ab3846d36692b7d421d522d15530e195433a9cf7bddddfa281cd7ce8c096c7",
      );
      // Compare against the reviewed Phase B subject. Only UVs and materials
      // on the two named surfaces are appearance-only. Structural geometry,
      // transforms, and all teaching assembly render properties remain signed.
      const protectedScope = {
        skipSubtreeNames: [
          "table-tilt-studio-environment", "table-tilt-context-structure", "table-tilt-tabletop-seams",
        ],
        ignoreFinishOnMeshes: ["table-tilt-floor", "table-tilt-tabletop"],
      };
      expect(geometrySignature(table, protectedScope)).toBe(
        "d9d2f2c0185ff2cd81b1234247a05953d3b2daf7a0d721d9d047ff79d428cc86",
      );
      expect(renderSubjectSignature(table, protectedScope)).toBe(
        "bfc50f768c4174401d6825c43501cf0ca1da6e61e816063f62d39b7a2cf8659b",
      );
      expect(architectureForegroundScene.sceneVariation).toEqual({ enabled: true, schemaVersion: 1 });
      expect(tableTiltScene.sceneVariation).toEqual({ enabled: true, schemaVersion: 1 });
    } finally {
      disposeArchitectureForegroundGroup(architecture);
      disposeTableTiltGroup(table);
    }
  });

  it("keeps PR #357 finish sharing in Guided Mode and applies independent seeded Table Tilt roles", () => {
    const canonical = createTableTiltGroup({ presentation: TABLE_TILT_PRESENTATION });
    const seeded = createTableTiltGroup({
      presentation: TABLE_TILT_PRESENTATION,
      variationDescriptor: descriptorFor(tableTiltScene, 0),
    });
    const frameNames = [
      "table-tilt-apron-near",
      "table-tilt-side-rail-left",
      "table-tilt-underframe-crossbar",
      `table-tilt-support-${tableTiltGeometry.tableSupports[0]?.id}`,
    ];

    try {
      const canonicalWood = materialFor(canonical, "table-tilt-tabletop");
      expect(materialFor(canonical, "table-tilt-context-near-tray")).toBe(canonicalWood);
      expect(materialFor(canonical, "table-tilt-context-far-block")).toBe(canonicalWood);
      const canonicalFrame = materialFor(canonical, frameNames[0]!);
      frameNames.forEach((name) => expect(materialFor(canonical, name)).toBe(canonicalFrame));
      expect(materialFor(canonical, "table-tilt-context-middle-canister")).toBe(canonicalFrame);

      const seededWood = materialFor(seeded, "table-tilt-tabletop");
      const seededContextWood = materialFor(seeded, "table-tilt-context-near-tray");
      expect(seededContextWood).not.toBe(seededWood);
      expect(materialFor(seeded, "table-tilt-context-far-block")).toBe(seededContextWood);
      const seededFrame = materialFor(seeded, frameNames[0]!);
      frameNames.forEach((name) => expect(materialFor(seeded, name)).toBe(seededFrame));
      expect(materialFor(seeded, "table-tilt-context-middle-canister")).not.toBe(seededFrame);
    } finally {
      disposeTableTiltGroup(canonical);
      disposeTableTiltGroup(seeded);
    }
  });

  it.each(SEEDED_MATERIAL_CASES)("replays seed maps and varies valid material realizations for $label", ({
    seeds,
    sceneId,
    digest,
    make,
    dispose,
    names,
    mapNames,
  }) => {
    const signatures: string[] = [];
    const mapSignatures: string[] = [];
    for (const seed of seeds) {
      const group = make(seed);
      try {
        const signature = surfaceMapSignature(group, names);
        signatures.push(signature);
        mapSignatures.push(mapBytesSignature(group, mapNames));
        const replay = make(seed);
        try {
          expect(surfaceMapSignature(replay, names)).toBe(signature);
        } finally {
          dispose(replay);
        }
        for (const name of names) {
          const material = materialFor(group, name);
          expect(material).toBeInstanceOf(THREE.MeshStandardMaterial);
          if (!(material instanceof THREE.MeshStandardMaterial)) continue;
          const textures = [material.map, material.roughnessMap, material.normalMap];
          if (sceneId === "table-tilt") {
            if (name === "table-tilt-apron-near" || name === "table-tilt-context-middle-canister") {
              expect(textures.every((texture) => texture === null)).toBe(true);
            } else {
              textures.forEach((texture, index) => {
                const size = index === 0 ? 512 : 256;
                expect(texture).toBeInstanceOf(THREE.DataTexture);
                expect(texture?.image).toMatchObject({ width: size, height: size });
                expect(texture?.generateMipmaps).toBe(true);
              });
            }
          } else if (name === "architecture-foreground-ground") {
            expect(textures[0]).toBeInstanceOf(THREE.DataTexture);
            expect(textures[0]?.image).toMatchObject({ width: 256, height: 256 });
            expect(textures.slice(1).every((texture) => texture === null)).toBe(true);
          } else if (
            name === "architecture-foreground-building" ||
            name === "architecture-foreground-front-base"
          ) {
            textures.forEach((texture) => {
              expect(texture).toBeInstanceOf(THREE.DataTexture);
              expect(texture?.image).toMatchObject({ width: 128, height: 128 });
            });
          } else {
            expect(textures.every((texture) => texture === null)).toBe(true);
          }
        }
      } finally {
        dispose(group);
      }
    }
    expect(new Set(signatures).size).toBe(seeds.length);
    expect(new Set(mapSignatures).size).toBe(seeds.length);
    expect(hash(JSON.stringify({ signatures, mapSignatures }))).toBe(digest);
  });

  it("records reviewed schema-v1 material-family map signatures for the four reference seeds", () => {
    const signatures: Record<string, Record<string, string>> = {
      "architecture-foreground": {},
      "table-tilt": {},
    };
    for (const seed of SEEDS) {
      const architecture = createArchitectureForegroundGroup({
        presentation: ARCHITECTURE_FOREGROUND_PRESENTATION,
        variationDescriptor: descriptorFor(architectureForegroundScene, seed),
      });
      const table = createTableTiltGroup({
        presentation: TABLE_TILT_PRESENTATION,
        variationDescriptor: descriptorFor(tableTiltScene, seed),
      });
      try {
        const architectureFamily = resolveArchitectureForegroundMaterialVariations(
          descriptorFor(architectureForegroundScene, seed),
        )!.appearanceFamily;
        const tableFamily = resolveTableTiltMaterialVariations(
          descriptorFor(tableTiltScene, seed),
        )!.appearanceFamily;
        const architectureMapHash = hashBytes(new TextEncoder().encode(
          mapBytesSignature(architecture, architectureRoleNames),
        ));
        const tableMapHash = hashBytes(new TextEncoder().encode(
          mapBytesSignature(table, ["table-tilt-tabletop", "table-tilt-context-near-tray"]),
        ));
        signatures["architecture-foreground"]![String(seed)] =
          `${architectureFamily}:${architectureMapHash}`;
        signatures["table-tilt"]![String(seed)] = `${tableFamily}:${tableMapHash}`;
      } finally {
        disposeArchitectureForegroundGroup(architecture);
        disposeTableTiltGroup(table);
      }
    }
    expect(signatures).toMatchInlineSnapshot(`
      {
        "architecture-foreground": {
          "0": "warm-stone:ef25db0b656897e27ad5895a60bb40b0a83b99787f58a63a7aa73e46b5545a5c",
          "1": "light-mineral:867459ad05bff7cb84780eb640723baf3f50be0dd18b636b3f5eb23c6386deeb",
          "284719": "dark-contemporary:96297aced6689cfc1bd4e29f728d987ddaaeba796af5faa3c274eabd411cfde6",
          "4294967295": "light-mineral:ce734dd2a7c856678a7e6783bfc0fb84ee084973569b4c6f73a83f651c7793b1",
        },
        "table-tilt": {
          "0": "medium-teak-like:ac429e4f8542975d2108ca788f31700bd86e0b34da8eeaf46b6b50cf57e3bf10",
          "1": "dark-walnut-like:3ec419225a15177000cbba63ab513447c02005da6aae580d76739eae8c1c513d",
          "284719": "light-oak-like:ea37da23d3cb1380cdefb137679c457c1d0fb0e0a6ba5c0fac2c51872af7c30c",
          "4294967295": "light-oak-like:5a82c87a58aac1bc8d0dda5bfe1d5929e7c560a8df95754543d4d45c84c7187d",
        },
      }
    `);
  });

  it("routes the Architecture + Foreground descriptor to independent Observer and RTT resources", () => {
    const descriptor = descriptorFor(architectureForegroundScene, 284719);
    const factory = vi.spyOn(architectureForegroundAsset, "createArchitectureForegroundGroup");
    const view = render(<ArchitectureForegroundSubject variationDescriptor={descriptor} />);
    const observer = factory.mock.results[0]?.value as THREE.Group;
    const rtt = createRegisteredRttSubject("architecture-foreground", {
      variationDescriptor: descriptor,
    });
    if (!observer || !rtt) throw new Error("Expected both Architecture + Foreground subjects");
    const observerSpies = disposalSpiesFor(observer);
    const rttSpies = disposalSpiesFor(rtt);

    try {
      expect(factory).toHaveBeenCalledTimes(2);
      expect(factory.mock.calls.map(([request]) => request.variationDescriptor?.identity)).toEqual([
        descriptor.identity,
        descriptor.identity,
      ]);
      expect(surfaceMapSignature(observer, architectureRoleNames)).toBe(
        surfaceMapSignature(rtt, architectureRoleNames),
      );
      for (const name of architectureRoleNames) {
        const observerMesh = observer.getObjectByName(name) as THREE.Mesh;
        const rttMesh = rtt.getObjectByName(name) as THREE.Mesh;
        expect(observerMesh.geometry).not.toBe(rttMesh.geometry);
        expect(observerMesh.material).not.toBe(rttMesh.material);
        const observerMaterial = observerMesh.material as THREE.MeshStandardMaterial;
        const rttMaterial = rttMesh.material as THREE.MeshStandardMaterial;
        [observerMaterial.map, observerMaterial.roughnessMap, observerMaterial.normalMap]
          .forEach((texture, index) => {
            if (texture) {
              expect(texture).not.toBe([
                rttMaterial.map,
                rttMaterial.roughnessMap,
                rttMaterial.normalMap,
              ][index]);
            }
          });
      }
    } finally {
      view.unmount();
      disposeRegisteredRttSubject("architecture-foreground", rtt);
      observerSpies.forEach((spy) => expect(spy).toHaveBeenCalledTimes(1));
      rttSpies.forEach((spy) => expect(spy).toHaveBeenCalledTimes(1));
    }
  }, 30_000);

  it("routes the Table Tilt descriptor to independent Observer and RTT resources", () => {
    const descriptor = descriptorFor(tableTiltScene, 284719);
    const factory = vi.spyOn(tableTiltAsset, "createTableTiltGroup");
    const view = render(<TableTiltSubject variationDescriptor={descriptor} />);
    const observer = factory.mock.results[0]?.value as THREE.Group;
    const rtt = createRegisteredRttSubject("table-tilt", {
      variationDescriptor: descriptor,
    });
    if (!observer || !rtt) throw new Error("Expected both Table Tilt subjects");
    const observerResources = resourcesFor(observer);
    const rttResources = resourcesFor(rtt);
    const observerDisposals = watchDisposals(observerResources);
    const rttDisposals = watchDisposals(rttResources);

    try {
      try {
        expect(factory).toHaveBeenCalledTimes(2);
        expect(factory.mock.calls.map(([request]) => request.variationDescriptor?.identity)).toEqual([
          descriptor.identity,
          descriptor.identity,
        ]);
        expect(surfaceMapSignature(observer, tableRoleNames)).toBe(
          surfaceMapSignature(rtt, tableRoleNames),
        );
        // Set membership compares resource identity without deep comparisons of map pixels.
        const sharedResources = [...observerResources]
          .filter((resource) => rttResources.has(resource))
          .map((resource) => resource.name || resource.uuid);
        expect(sharedResources).toEqual([]);
        const observerFrame = materialFor(observer, "table-tilt-apron-near");
        const observerSupport = materialFor(observer, "table-tilt-support-near-left");
        expect(observerFrame).toBe(observerSupport);
        expectSeededTimberPixelReuse(observer, rtt, descriptor);
        expectDisposalCounts(observerDisposals, 0);
        expectDisposalCounts(rttDisposals, 0);
      } finally {
        view.unmount();
      }
      expectDisposalCounts(observerDisposals, 1);
      expectDisposalCounts(rttDisposals, 0);
    } finally {
      disposeRegisteredRttSubject("table-tilt", rtt);
    }
    expectDisposalCounts(observerDisposals, 1);
    expectDisposalCounts(rttDisposals, 1);
  }, 15_000);

  it.each([
    {
      scene: architectureForegroundScene,
      make: (seed: number) => createArchitectureForegroundGroup({ presentation: ARCHITECTURE_FOREGROUND_PRESENTATION, variationDescriptor: descriptorFor(architectureForegroundScene, seed) }),
      dispose: disposeArchitectureForegroundGroup,
      protectedNames: [
        "architecture-foreground-front-joinery",
        "architecture-foreground-front-glazing",
        "architecture-foreground-front-transom",
      ],
    },
    {
      scene: tableTiltScene,
      make: (seed: number) => createTableTiltGroup({ presentation: TABLE_TILT_PRESENTATION, variationDescriptor: descriptorFor(tableTiltScene, seed) }),
      dispose: disposeTableTiltGroup,
      protectedNames: ["table-tilt-tabletop-seams", "table-tilt-near-cup-focus-card-surface", "table-tilt-near-cup-focus-card-band-1", "table-tilt-mid-notebook-pages", "table-tilt-mid-notebook-line-pattern-surface", "table-tilt-mid-notebook-line-1", "table-tilt-far-book-focus-chart-surface", "table-tilt-far-book-chart-1-1", "table-tilt-far-book-fine-grid-1-1"],
    },
  ])("leaves $scene.id canonical geometry and focus-critical materials unchanged", ({ scene, make, dispose, protectedNames }) => {
    const canonical = scene.id === "architecture-foreground"
      ? createArchitectureForegroundGroup({ presentation: ARCHITECTURE_FOREGROUND_PRESENTATION })
      : createTableTiltGroup({ presentation: TABLE_TILT_PRESENTATION });
    const protectedGeometryNames = scene.id === "table-tilt"
      ? [
        "table-tilt-tabletop",
        ...tableTiltGeometry.tableSupports.map(support => `table-tilt-support-${support.id}`),
        ...tableTiltGeometry.subjects.map(subject => `${subject.semanticName}-anchor`),
      ]
      : [];
    const protectedGeometry = (root: THREE.Group) => protectedGeometryNames.map(name => {
      const object = root.getObjectByName(name);
      if (!object) throw new Error(`Missing protected geometry ${name}`);
      return geometrySignature(object);
    });
    const expectedGeometry = scene.id === "table-tilt"
      ? protectedGeometry(canonical)
      : geometrySignature(canonical);
    const expectedProtectedMaterials = namedRoleSignature(canonical, protectedNames);

    try {
      for (const seed of SEEDS) {
        const seeded = make(seed);
        try {
          if (scene.id === "table-tilt") {
            expect(protectedGeometry(seeded)).toEqual(expectedGeometry);
          } else {
            expect(geometrySignature(seeded)).toBe(expectedGeometry);
          }
          expect(namedRoleSignature(seeded, protectedNames)).toEqual(expectedProtectedMaterials);
        } finally {
          dispose(seeded);
        }
      }
      if (scene.id === "architecture-foreground") {
        expect(architectureForegroundScene.focusTargets).toEqual(architectureGeometry.focusTargets);
        expect(architectureForegroundScene.compositionTargets.map(({ worldBounds }) => worldBounds))
          .toEqual([
            architectureGeometry.compositionTargets.buildingTop,
            architectureGeometry.compositionTargets.buildingBase,
            architectureGeometry.compositionTargets.buildingMain,
          ]);
      } else {
        expect(tableTiltScene.focusTargets).toEqual(tableTiltGeometry.focusTargets);
        expect(tableTiltScene.compositionTargets[0]?.worldBounds).toEqual(tableTiltGeometry.compositionTargetBounds);
      }
    } finally {
      if (scene.id === "architecture-foreground") {
        disposeArchitectureForegroundGroup(canonical);
      } else {
        disposeTableTiltGroup(canonical);
      }
    }
  });

  it("varies v2 paving finish while preserving canonical joint bytes and world alignment", () => {
    const canonical = createArchitectureForegroundGroup({
      presentation: ARCHITECTURE_FOREGROUND_PRESENTATION,
    });
    const canonicalPaving = materialFor(
      canonical,
      "architecture-foreground-ground",
    ) as THREE.MeshStandardMaterial;
    const canonicalTexture = canonicalPaving.map as THREE.DataTexture;
    const canonicalBytes = hashBytes(
      (canonicalTexture.image as { data: Uint8Array }).data,
    );
    const canonicalRepeat = canonicalTexture.repeat.toArray();
    const canonicalOffset = canonicalTexture.offset.toArray();
    const seededColors = new Set<string>();

    try {
      for (const seed of SEEDS) {
        const seeded = createArchitectureForegroundGroup({
          presentation: ARCHITECTURE_FOREGROUND_PRESENTATION,
          variationDescriptor: descriptorFor(architectureForegroundScene, seed),
        });
        try {
          const paving = materialFor(
            seeded,
            "architecture-foreground-ground",
          ) as THREE.MeshStandardMaterial;
          const texture = paving.map as THREE.DataTexture;
          expect(hashBytes((texture.image as { data: Uint8Array }).data)).toBe(canonicalBytes);
          expect(texture.repeat.toArray()).toEqual(canonicalRepeat);
          expect(texture.offset.toArray()).toEqual(canonicalOffset);
          seededColors.add(paving.color.getHexString());
        } finally {
          disposeArchitectureForegroundGroup(seeded);
        }
      }
      expect(seededColors.size).toBeGreaterThan(1);
    } finally {
      disposeArchitectureForegroundGroup(canonical);
    }
  });
});
