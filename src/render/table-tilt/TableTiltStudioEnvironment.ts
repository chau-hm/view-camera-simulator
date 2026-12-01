import * as THREE from "three";
import type { TableTiltStudioComposition } from "./TableTiltStudioComposition";
import type { TableTiltPresentation } from "../../scenes/presentation/tableTilt";
import { createProceduralSurfaceMaterial } from "../ProceduralSurfaceMaterials";
import { toWorld } from "../rttUtils";
import { addTableTiltPaperRack } from "./TableTiltStudioArchive";
import { batchStudioParts } from "./TableTiltStudioBatch";
import { easedBox } from "./TableTiltFinishes";
import { addTableTiltStudioCourtyard, addTableTiltStudioSillDressing } from "./TableTiltStudioExterior";
import { addTableTiltStudioFurnishings } from "./TableTiltStudioFurnishings";
import { studioBox, studioGroup, studioMesh } from "./TableTiltStudioParts";
import { addTableTiltStudioRunner, createTableTiltStudioPlaster } from "./TableTiltStudioSurfaces";

export { createTableTiltStudioFloorMaterial } from "./TableTiltStudioSurfaces";

type Floor = TableTiltPresentation["geometry"]["floor"];

const wallHeightMm = 5000;
const wallThicknessMm = 180;
const windowOpening = { zMm: 5350, yMm: 1010, widthMm: 1850, heightMm: 1740 };

function drawRectangle(path: THREE.Path, x: number, y: number, width: number, height: number) {
  path.moveTo(toWorld(x), toWorld(y));
  path.lineTo(toWorld(x + width), toWorld(y));
  path.lineTo(toWorld(x + width), toWorld(y + height));
  path.lineTo(toWorld(x), toWorld(y + height));
  path.closePath();
}

/** A solid panel with one continuous reveal when an opening is present. */
function panelGeometry(
  width: number,
  height: number,
  depth: number,
  opening?: { x: number; y: number; width: number; height: number },
) {
  const shape = new THREE.Shape();
  drawRectangle(shape, 0, 0, width, height);
  if (opening) {
    const hole = new THREE.Path();
    drawRectangle(hole, opening.x, opening.y, opening.width, opening.height);
    shape.holes.push(hole);
  }
  return new THREE.ExtrudeGeometry(shape, { depth: toWorld(depth), bevelEnabled: false });
}

function extrudeProfile(points: readonly (readonly [number, number])[], depth: number) {
  const [first, ...rest] = points;
  const profile = new THREE.Shape();
  profile.moveTo(toWorld(first[0]), toWorld(first[1]));
  for (const [x, y] of rest) profile.lineTo(toWorld(x), toWorld(y));
  profile.closePath();
  return new THREE.ExtrudeGeometry(profile, { depth: toWorld(depth), bevelEnabled: false });
}

export function createTableTiltStudioEnvironment(
  floor: Floor,
  editorial: THREE.MeshStandardMaterial,
  composition?: TableTiltStudioComposition,
): THREE.Group {
  const room = new THREE.Group();
  room.name = "table-tilt-studio-environment";

  const startX = floor.center.x - floor.width / 2;
  const sideFaceX = startX + wallThicknessMm;
  const rearFaceZ = floor.farZ - wallThicknessMm;
  const sideDepth = rearFaceZ - floor.nearZ;
  const floorY = floor.center.y;

  const plaster = createTableTiltStudioPlaster();
  const trim = new THREE.MeshStandardMaterial({ color: "#cec3af", roughness: 0.83 });
  const windowPaint = new THREE.MeshStandardMaterial({ color: "#5e5548", roughness: 0.68 });
  const windowEdge = new THREE.MeshStandardMaterial({ color: "#7e6d55", roughness: 0.58 });
  const hardware = new THREE.MeshStandardMaterial({ color: "#423c36", roughness: 0.71 });
  const timber = createProceduralSurfaceMaterial({
    pattern: "wood",
    color: "#ad8a67",
    repeat: [1.6, 1.15],
    roughness: 0.76,
    normalStrength: 0.18,
  });

  const rear = new THREE.Mesh(panelGeometry(floor.width, wallHeightMm, wallThicknessMm), plaster);
  rear.name = "table-tilt-studio-rear-wall";
  rear.position.set(toWorld(startX), toWorld(floorY), toWorld(rearFaceZ));
  room.add(rear);

  const side = new THREE.Mesh(panelGeometry(sideDepth, wallHeightMm, wallThicknessMm, {
    x: windowOpening.zMm,
    y: windowOpening.yMm,
    width: windowOpening.widthMm,
    height: windowOpening.heightMm,
  }), plaster);
  side.name = "table-tilt-studio-side-wall";
  side.position.set(toWorld(sideFaceX), toWorld(floorY), toWorld(floor.nearZ));
  side.rotation.y = -Math.PI / 2;
  room.add(side);

  const jambMm = 62;
  const frameInsetMm = 48;
  const frameEmbedMm = 2;
  const frame = new THREE.Mesh(panelGeometry(
    windowOpening.widthMm + frameEmbedMm * 2,
    windowOpening.heightMm + frameEmbedMm * 2,
    60,
    {
      x: jambMm + frameEmbedMm,
      y: jambMm + frameEmbedMm,
      width: windowOpening.widthMm - jambMm * 2,
      height: windowOpening.heightMm - jambMm * 2,
    },
  ), windowPaint);
  frame.name = "table-tilt-studio-window-frame";
  frame.rotation.y = side.rotation.y;
  frame.position.set(
    toWorld(sideFaceX - frameInsetMm),
    toWorld(floorY + windowOpening.yMm - frameEmbedMm),
    toWorld(floor.nearZ + windowOpening.zMm - frameEmbedMm),
  );
  room.add(frame);

  const openingStartZ = floor.nearZ + windowOpening.zMm;
  const windowCenterZ = openingStartZ + windowOpening.widthMm / 2;
  const openingBottomY = floorY + windowOpening.yMm;
  const dividerX = sideFaceX - frameInsetMm - 23;
  studioMesh(room, "window-mullion",
    easedBox(46, windowOpening.heightMm - jambMm * 2, 44, 3), windowPaint,
    [dividerX, openingBottomY + windowOpening.heightMm / 2, windowCenterZ],
  );
  studioMesh(room, "window-transom",
    easedBox(45, 40, windowOpening.widthMm - jambMm * 2, 3), windowPaint,
    [dividerX, openingBottomY + 1090, windowCenterZ],
  );

  // The reveals run all the way through the wall. The shallow perimeter bead
  // sits on the frame face outside the clear apertures.
  const beadWidthMm = 21;
  const stop = studioMesh(room, "window-frame-stop",
    panelGeometry(
      windowOpening.widthMm, windowOpening.heightMm, 8,
      {
        x: beadWidthMm, y: beadWidthMm,
        width: windowOpening.widthMm - beadWidthMm * 2, height: windowOpening.heightMm - beadWidthMm * 2,
      },
    ),
    windowEdge, [sideFaceX - frameInsetMm + 7, openingBottomY, openingStartZ],
  );
  stop.rotation.y = side.rotation.y;

  const casing = studioGroup(room, "window-interior-casing", [sideFaceX, openingBottomY, openingStartZ]);
  const casingWidthMm = 31;
  for (const z of [-casingWidthMm / 2, windowOpening.widthMm + casingWidthMm / 2]) {
    studioMesh(casing, "window-casing-jamb", studioBox(13, windowOpening.heightMm, casingWidthMm), trim,
      [6.5, windowOpening.heightMm / 2, z]);
  }
  studioMesh(casing, "window-casing-head", studioBox(13, casingWidthMm, windowOpening.widthMm + casingWidthMm * 2),
    trim, [6.5, windowOpening.heightMm + casingWidthMm / 2, windowOpening.widthMm / 2]);
  batchStudioParts(casing);

  const sill = extrudeProfile([
    [-159, -38], [50, -38], [63, -34], [71, -25], [71, -9],
    [67, -3], [60, 0], [-159, 0],
  ], windowOpening.widthMm + 72);
  studioMesh(room, "window-sill", sill, timber, [sideFaceX, openingBottomY, openingStartZ - 36]);
  studioMesh(room, "sill-apron", studioBox(22, 58, windowOpening.widthMm), trim,
    [sideFaceX + 11, openingBottomY - 38 - 29, windowCenterZ],
  );

  const baseboardProfile = [
    [0, 0], [20, 0], [20, 14], [17, 18], [17, 65],
    [23, 70], [23, 78], [18, 84], [8, 88], [0, 88],
  ] as const;
  const insideWidth = floor.width - wallThicknessMm;
  const makeBaseboard = (length: number, rear: boolean) => {
    const mesh = extrudeProfile(baseboardProfile, length);
    const vertices = mesh.getAttribute("position");
    for (let index = 0; index < vertices.count; index++) {
      const z = vertices.getZ(index);
      // The matching profiles meet on a 45° cut at their inside corner.
      if (rear && z === 0) vertices.setZ(index, vertices.getX(index));
      if (!rear && z > 0) vertices.setZ(index, z - vertices.getX(index));
    }
    mesh.computeVertexNormals();
    return mesh;
  };
  const rearBoard = studioMesh(room, "rear-baseboard", makeBaseboard(insideWidth, true),
    trim, [sideFaceX, floorY, rearFaceZ]);
  rearBoard.rotation.y = Math.PI / 2;
  studioMesh(room, "side-baseboard", makeBaseboard(sideDepth, false), trim, [sideFaceX, floorY, floor.nearZ]);

  addTableTiltStudioFurnishings(room, floorY, rearFaceZ, timber, hardware, editorial, composition);
  addTableTiltPaperRack(room, [sideFaceX + 310, floorY, openingStartZ - 665], timber, windowPaint);
  addTableTiltStudioRunner(room, floorY);
  addTableTiltStudioCourtyard(room, startX, floorY, windowCenterZ);
  addTableTiltStudioSillDressing(room, [sideFaceX + 6, openingBottomY, openingStartZ], editorial);
  return room;
}
