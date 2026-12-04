import geometry from "../obliqueTabletopGeometry";

/** Represented room dimensions in millimetres, independent of teaching bounds. */
export const obliqueTabletopStudio = {
  width: 17600,
  depth: 18500,
  centerZ: 4550,
  ceilingY: 6600,
  wallThickness: 230,
  courtWidth: 4100,
} as const;

/** Conservative extent of the room, court and canonical teaching subject. */
export const obliqueTabletopRenderBounds = {
  min: {
    x: Math.min(geometry.sceneBounds.min.x,
      -obliqueTabletopStudio.width / 2 - obliqueTabletopStudio.courtWidth - obliqueTabletopStudio.wallThickness / 2 - 20),
    y: Math.min(geometry.sceneBounds.min.y, geometry.floor.center.y - 180),
    z: Math.min(geometry.sceneBounds.min.z,
      obliqueTabletopStudio.centerZ - obliqueTabletopStudio.depth / 2 - obliqueTabletopStudio.wallThickness / 2 - 20),
  },
  max: {
    x: Math.max(geometry.sceneBounds.max.x,
      obliqueTabletopStudio.width / 2 + obliqueTabletopStudio.wallThickness / 2 + 20),
    y: Math.max(geometry.sceneBounds.max.y, obliqueTabletopStudio.ceilingY + obliqueTabletopStudio.wallThickness + 20),
    z: Math.max(geometry.sceneBounds.max.z,
      obliqueTabletopStudio.centerZ + obliqueTabletopStudio.depth / 2 + obliqueTabletopStudio.wallThickness / 2 + 20),
  },
} as const;
