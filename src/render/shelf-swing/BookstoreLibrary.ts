import * as THREE from "three";
import type { ShelfSwingPresentation } from "../../scenes/presentation/shelfSwing";
import type { SceneVariationDescriptor } from "../../types/sceneVariation";
import { createProceduralSurfaceMaterial } from "../ProceduralSurfaceMaterials";
import { toWorld } from "../rttUtils";
import { easedBoard, showroomFinish } from "../shelfSwingShowroom";
import { addBookstoreContents } from "./BookstoreBooks";
import {
  createBookstoreFrame,
  getBookstoreLibrary,
  libraryBayCount,
  libraryBoardMm,
  libraryDepthMm,
  librarySteelMm,
} from "./BookstoreLayout";

type LocationMm = readonly [x: number, y: number, z: number];

function addRepeatedPart(
  parent: THREE.Group,
  name: string,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  locations: readonly LocationMm[],
): void {
  const part = new THREE.InstancedMesh(geometry, material, locations.length);
  part.name = name;
  const transform = new THREE.Matrix4();
  locations.forEach(([x, y, z], index) => {
    part.setMatrixAt(index, transform.makeTranslation(toWorld(x), toWorld(y), toWorld(z)));
  });
  part.instanceMatrix.needsUpdate = true;
  parent.add(part);
}

export function createBookstoreLibrary(
  presentation: ShelfSwingPresentation,
  variationDescriptor?: SceneVariationDescriptor,
  editorial?: THREE.MeshStandardMaterial,
): THREE.Group {
  const library = createBookstoreFrame(presentation);
  library.name = "shelf-swing-bookstore-library";
  const { bayWidth, halfWidth, shelfTops, zones } = getBookstoreLibrary(presentation);
  const cap = shelfTops[shelfTops.length - 1];
  const postLocations: LocationMm[] = [];
  const footLocations: LocationMm[] = [];
  const railLocations: LocationMm[] = [];
  const boltLocations: LocationMm[] = [];
  const depths = [librarySteelMm / 2 + 4, libraryDepthMm - librarySteelMm / 2];
  const steel = showroomFinish("#292a28", 0.73);
  const bronze = showroomFinish("#625e53", 0.72);
  const ply = createProceduralSurfaceMaterial({
    pattern: "wood",
    color: "#e7dbc4",
    repeat: [1.7, 0.95],
    roughness: 0.76,
    normalStrength: 0.085,
  });

  for (let edge = 0; edge <= libraryBayCount; edge += 1) {
    const x = edge * bayWidth - halfWidth;
    for (const depth of depths) {
      postLocations.push([x, cap / 2 + 4, depth]);
      footLocations.push([x, 4, depth]);
    }
    for (const top of shelfTops) {
      boltLocations.push([x, top - libraryBoardMm - 8, 3.5]);
    }
  }

  const plank = easedBoard(bayWidth - librarySteelMm, libraryBoardMm, libraryDepthMm - 4, 1.1);
  for (let bay = 0; bay < libraryBayCount; bay += 1) {
    const x = (bay + 0.5) * bayWidth - halfWidth;
    shelfTops.forEach((top, row) => {
      const board = new THREE.Mesh(plank, ply);
      const teachingZone = zones.get(bay);
      board.name = row === 0 && teachingZone
        ? `${teachingZone.semanticName}-shelf-lower`
        : `bookstore-shelf-board-${bay}-${row}`;
      board.position.set(toWorld(x), toWorld(top - libraryBoardMm / 2), toWorld(libraryDepthMm / 2 + 2));
      library.add(board);
      // The horizontal steel runners are seated under the board and meet the
      // uprights one bay at a time. The bottom runners clear the floor feet.
      for (const depth of depths) railLocations.push([x, top - libraryBoardMm - 8, depth]);
    });
  }

  addRepeatedPart(library, "bookstore-powder-coated-posts",
    easedBoard(librarySteelMm, cap - 8, librarySteelMm, 1.2), steel, postLocations);
  addRepeatedPart(library, "bookstore-leveling-feet",
    easedBoard(39, 8, 36, 1.2), steel, footLocations);
  addRepeatedPart(library, "bookstore-shelf-runners",
    easedBoard(bayWidth - librarySteelMm, 16, librarySteelMm, 0.85), steel, railLocations);
  const bolt = new THREE.CylinderGeometry(toWorld(3.1), toWorld(3.1), toWorld(1.2), 8);
  bolt.rotateX(Math.PI / 2);
  addRepeatedPart(library, "bookstore-recessed-fasteners", bolt, bronze, boltLocations);

  addBookstoreContents(library, presentation, variationDescriptor, undefined, editorial);
  return library;
}
