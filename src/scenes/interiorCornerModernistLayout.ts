// Modernist assemblies share these millimetre dimensions with the placement planner.
export const modernistLayoutMm = {
  credenza: { x: -700, z: 10610, width: 2520, depth: 510, height: 690, topCorner: 5 },
  rearArtwork: { x: -700, y: 920, z: 10884, width: 1900, height: 1700, depth: 52 },
  daybed: { x: -1530, z: 5790, width: 800, depth: 2280, seatHeight: 507,
    bolsterRadius: 107, bolsterEndOffset: 230,
    cushionWidthInset: 21, cushionDepthInset: 28, quiltRows: 6, quiltGap: 2.5,
    quiltOuterInset: 20, quiltCorner: 11,
  },
  lamp: { x: -2140, z: 8630, shadeWidth: 610, height: 1810 },
  rug: { x: 145, z: 5290, width: 2450, depth: 3810, thickness: 18 },
  table: { x: 280, z: 5190, width: 1130, depth: 1435, height: 358, flatTopInset: 14 },
} as const;
