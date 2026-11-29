import * as THREE from "three";
import { describe, expect, it } from "vitest";
import {
  createFocusFriendlyMaterial,
  disposeTeachingSubjectResources,
} from "../../render/TeachingMaterials";
import { createTeachingTexture } from "../../render/TeachingTextures";
import {
  createArchitectureForegroundGroup,
  disposeArchitectureForegroundGroup,
} from "../../render/ArchitectureForegroundSubjectFactory";
import {
  createTableTiltGroup,
  disposeTableTiltGroup,
} from "../../render/TableTiltSubjectFactory";
import {
  createObliqueTabletopGroup,
  disposeObliqueTabletopGroup,
} from "../../render/ObliqueTabletopSubjectFactory";
import {
  createShelfSwingGroup,
  disposeShelfSwingGroup,
} from "../../render/ShelfSwingSubjectFactory";
import {
  createInteriorCornerGroup,
  disposeInteriorCornerGroup,
} from "../../render/InteriorCornerSubjectFactory";
import {
  createMirrorShiftGroup,
  disposeMirrorShiftGroup,
} from "../../render/MirrorShiftSubjectFactory";
import { TABLE_TILT_PRESENTATION } from "../../scenes/presentation/tableTilt";
import { SHELF_SWING_PRESENTATION } from "../../scenes/presentation/shelfSwing";
import { ARCHITECTURE_FOREGROUND_PRESENTATION } from "../../scenes/presentation/architectureForeground";
import { INTERIOR_CORNER_PRESENTATION } from "../../scenes/presentation/interiorCorner";
import { OBLIQUE_TABLETOP_PRESENTATION } from "../../scenes/presentation/obliqueTabletop";

const expectMappedStandardMaterial = (object: THREE.Object3D | undefined): void => {
  expect(object).toBeInstanceOf(THREE.Mesh);
  if (!(object instanceof THREE.Mesh)) return;
  expectSrgbMappedMaterial(object.material);
};

const expectSrgbMappedMaterial = (material: unknown): void => {
  expect(material).toBeInstanceOf(THREE.MeshStandardMaterial);
  if (!(material instanceof THREE.MeshStandardMaterial)) return;
  expect(material.map).toBeInstanceOf(THREE.DataTexture);
  expect(material.map?.colorSpace).toBe(THREE.SRGBColorSpace);
};

describe("focus-friendly teaching materials", () => {
  it("creates deterministic repeating color textures with mip-safe filtering", () => {
    const texture = createTeachingTexture({
      pattern: "fine-grid",
      primaryColor: "#d8e1e7",
      secondaryColor: "#a9bbca",
      repeat: [5, 4],
    });
    const sameTexture = createTeachingTexture({
      pattern: "fine-grid",
      primaryColor: "#d8e1e7",
      secondaryColor: "#a9bbca",
      repeat: [5, 4],
    });

    expect(texture.image).toMatchObject({ width: 64, height: 64 });
    expect(texture.image.data).toEqual(sameTexture.image.data);
    expect(texture.colorSpace).toBe(THREE.SRGBColorSpace);
    expect(texture.wrapS).toBe(THREE.RepeatWrapping);
    expect(texture.wrapT).toBe(THREE.RepeatWrapping);
    expect(texture.minFilter).toBe(THREE.LinearMipmapLinearFilter);
    expect(texture.magFilter).toBe(THREE.LinearFilter);
    expect(texture.repeat.x).toBe(5);
    expect(texture.repeat.y).toBe(4);
    texture.dispose();
    sameTexture.dispose();
  });

  it("uses lit mapped materials on representative photographic surfaces", () => {
    const architecture = createArchitectureForegroundGroup({
      presentation: ARCHITECTURE_FOREGROUND_PRESENTATION,
    });
    const tableTilt = createTableTiltGroup({ presentation: TABLE_TILT_PRESENTATION });
    const obliqueTabletop = createObliqueTabletopGroup({
      presentation: OBLIQUE_TABLETOP_PRESENTATION,
    });
    const shelf = createShelfSwingGroup({ presentation: SHELF_SWING_PRESENTATION });
    const interior = createInteriorCornerGroup({
      presentation: INTERIOR_CORNER_PRESENTATION,
    });
    const mirror = createMirrorShiftGroup();

    try {
      expectMappedStandardMaterial(
        architecture.getObjectByName("architecture-foreground-building"),
      );
      expectMappedStandardMaterial(architecture.getObjectByName("architecture-foreground-ground"));
      expectMappedStandardMaterial(tableTilt.getObjectByName("table-tilt-tabletop"));
      expectMappedStandardMaterial(
        obliqueTabletop.getObjectByName("oblique-tabletop-subject-board-plan-surface"),
      );
      expectMappedStandardMaterial(
        shelf.getObjectByName("shelf-swing-middle-station-chart-backing"),
      );
      expectMappedStandardMaterial(interior.getObjectByName("interior-corner-back-wall"));

      mirror.updateMatrixWorld(true);
      const marker = mirror.getObjectByName("mirror-shift-real-tall-marker");
      if (!(marker instanceof THREE.Mesh)) throw new Error("The physical Tall Marker is missing");
      const center = marker.getWorldPosition(new THREE.Vector3());
      for (const sign of [-1, 1]) {
        const origin = center.clone().add(new THREE.Vector3(0, 0, sign));
        const ray = new THREE.Raycaster(origin, new THREE.Vector3(0, 0, -sign));
        const face = ray.intersectObject(marker, false)[0]?.face;
        if (!face) throw new Error("The Tall Marker has no photographic face at its center");
        const materials = marker.material;
        expectSrgbMappedMaterial(Array.isArray(materials) ? materials[face.materialIndex] : materials);
      }
    } finally {
      disposeArchitectureForegroundGroup(architecture);
      disposeTableTiltGroup(tableTilt);
      disposeObliqueTabletopGroup(obliqueTabletop);
      disposeShelfSwingGroup(shelf);
      disposeInteriorCornerGroup(interior);
      disposeMirrorShiftGroup(mirror);
    }
  });

  it("disposes subject-owned texture maps with their materials", () => {
    const root = new THREE.Group();
    const material = createFocusFriendlyMaterial({
      pattern: "linear-grain",
      primaryColor: "#594c40",
      secondaryColor: "#765f4d",
    });
    const texture = material.map;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
    root.add(mesh);

    let textureDisposed = false;
    texture?.addEventListener("dispose", () => {
      textureDisposed = true;
    });

    disposeTeachingSubjectResources(root);

    expect(textureDisposed).toBe(true);
  });
});
