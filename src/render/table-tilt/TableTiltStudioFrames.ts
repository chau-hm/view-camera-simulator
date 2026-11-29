import * as THREE from "three";
import { toWorld } from "../rttUtils";
import { createStudioPrintGeometry, type StudioArtwork } from "./TableTiltEditorial";
import { studioBox, studioGroup, studioMesh } from "./TableTiltStudioParts";

type FrameFinishes = Readonly<{
  moulding: THREE.Material;
  slip: THREE.Material;
  mount: THREE.Material;
  backing: THREE.Material;
  editorial: THREE.MeshStandardMaterial;
}>;

function rectangle(path: THREE.Path, width: number, height: number) {
  const x = toWorld(width / 2);
  const y = toWorld(height / 2);
  path.moveTo(-x, -y);
  path.lineTo(x, -y);
  path.lineTo(x, y);
  path.lineTo(-x, y);
  path.closePath();
}

function openFrame(
  width: number,
  height: number,
  openingWidth: number,
  openingHeight: number,
  depth: number,
  mountBevelMm = 0,
) {
  const outline = new THREE.Shape();
  const opening = new THREE.Path();
  rectangle(outline, width, height);
  rectangle(opening, openingWidth, openingHeight);
  outline.holes.push(opening);
  return new THREE.ExtrudeGeometry(outline, {
    depth: toWorld(depth),
    bevelEnabled: mountBevelMm > 0,
    bevelSize: toWorld(mountBevelMm),
    bevelThickness: toWorld(mountBevelMm),
    bevelSegments: 1,
  });
}

function mountFrame(
  frame: THREE.Group,
  width: number,
  height: number,
  mountInset: number,
  artwork: StudioArtwork,
  { moulding, slip, mount, backing, editorial }: FrameFinishes,
) {
  const railMm = 24;
  const openingWidth = width - mountInset * 2;
  const openingHeight = height - mountInset * 2;
  const frameOpeningWidth = width - railMm * 2;
  const frameOpeningHeight = height - railMm * 2;

  // The deep timber rail surrounds the backing and mount. The narrow front
  // slip steps into the opening and leaves the bevel-cut mount behind it.
  studioMesh(frame, "frame-rails",
    openFrame(width, height, frameOpeningWidth, frameOpeningHeight, 32), moulding, [0, 0, -32]);
  studioMesh(frame, "frame-slip",
    openFrame(frameOpeningWidth + 0.4, frameOpeningHeight + 0.4, frameOpeningWidth - 11, frameOpeningHeight - 11, 8),
    slip, [0, 0, -32]);
  studioMesh(frame, "frame-backing",
    studioBox(frameOpeningWidth + 6, frameOpeningHeight + 6, 17.5), backing, [0, 0, -8.75]);
  studioMesh(frame, "frame-bevel-cut-mount",
    openFrame(frameOpeningWidth + 2, frameOpeningHeight + 2, openingWidth, openingHeight, 3, 2.5),
    mount, [0, 0, -22]);
  // The mounted print is 2 mm thick. Its rear face seats on the backing at
  // −17.5 mm and its printed face remains recessed behind the mat opening.
  const print = studioMesh(frame, "frame-print",
    createStudioPrintGeometry(openingWidth + 10, openingHeight + 10, artwork, 2), editorial, [0, 0, -18.5]);
  print.rotation.y = Math.PI;
}

export function addTableTiltStudioFrames(
  room: THREE.Group,
  floorY: number,
  rearFaceZ: number,
  sideboardCenterX: number,
  finishes: FrameFinishes,
) {
  const landscape = studioGroup(room, "landscape-print", [sideboardCenterX + 160, floorY + 1660, rearFaceZ]);
  mountFrame(landscape, 1140, 760, 103, "shore", finishes);

  for (const { name, x, width, height, lean, inset, artwork } of [
    { name: "leaning-print", x: -641, width: 562, height: 915, lean: 0.16, inset: 70, artwork: "botany" },
    { name: "leaning-study", x: -141, width: 374, height: 583, lean: 0.22, inset: 53, artwork: "forms" },
  ] as const) {
    // The rear lower corner meets the floor and the rear upper corner meets
    // the wall. The moulding projects roomward from both contacts.
    const frame = studioGroup(room, name, [
      x, floorY + height / 2 * Math.cos(lean), rearFaceZ - height / 2 * Math.sin(lean),
    ]);
    frame.rotation.x = lean;
    mountFrame(frame, width, height, inset, artwork, finishes);
  }
}
