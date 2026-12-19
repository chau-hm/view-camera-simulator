import * as geometry from "../macroCompoundMovementsGeometry";

/** Canonical renderer-neutral box transforms, display surfaces, and focus samples. */
export type MacroCompoundMovementsPresentation = Readonly<{
  sceneId: "macro-compound-movements";
  geometry: typeof geometry;
}>;

export const MACRO_COMPOUND_MOVEMENTS_PRESENTATION: MacroCompoundMovementsPresentation =
  Object.freeze({
    sceneId: "macro-compound-movements",
    geometry,
  });

// The shadow camera is measured in world metres and covers the tabletop.
export const TUCK_STUDIO_LIGHTING = {
  id: "macro-compound-card-studio",
  fill: { skyColor: "#fff9ef", groundColor: "#aa9f96", intensity: 1.45 },
  key: {
    color: "#fff9ee",
    intensity: 2.15,
    castsShadow: true,
    shadowMapSize: 2048,
    shadowBias: -0.00008,
    shadowNormalBias: 0.00009,
    shadowCamera: { left: -0.25, right: 0.25, top: 0.23, bottom: -0.23, near: 0.1, far: 1.25 },
  },
} as const;
