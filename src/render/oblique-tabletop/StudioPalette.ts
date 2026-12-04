import type { ObliqueTabletopStudioPlan } from "../../scenes/obliqueTabletopStudioVariation";

// The drawing and its calibrated details deliberately do not use this palette.
// The two finishes in each profile are selected by the existing material stream.
export function studioPalette(plan?: ObliqueTabletopStudioPlan) {
  const variant = plan?.paletteId.endsWith("-1") ? 1 : 0;
  const palettes = {
    guided: { table: ["#ffffff", "#ffffff"], floor: ["#afa99d", "#afa99d"], wall: ["#e7e1d4", "#e7e1d4"], timber: ["#b59772", "#b59772"], cabinet: ["#818880", "#818880"], mat: ["#ffffff", "#ffffff"] },
    "contemporary-studio": { table: ["#fff8e8", "#f5ebd8"], floor: ["#c4beb1", "#bfb9ad"], wall: ["#eeeae0", "#eae7de"], timber: ["#d5bd98", "#cbb18b"], cabinet: ["#c9c9bd", "#bdc2b9"], mat: ["#c3d6d0", "#b5ccc5"] },
    "traditional-drafting": { table: ["#946b4d", "#a17655"], floor: ["#a99a88", "#a49585"], wall: ["#d9c8ad", "#d4c0a5"], timber: ["#805c41", "#8b6549"], cabinet: ["#655849", "#705d4a"], mat: ["#c0b49c", "#b6ad98"] },
    "model-making-workshop": { table: ["#f4dcaa", "#e7ce9e"], floor: ["#a4a69d", "#a8aaa0"], wall: ["#d9d8c9", "#d4d5c7"], timber: ["#c7a77b", "#bd9e74"], cabinet: ["#687875", "#74817b"], mat: ["#b2cfbc", "#a7c5b4"] },
    "architecture-school": { table: ["#bfc9c2", "#b2c0b8"], floor: ["#abb4af", "#a5b0aa"], wall: ["#d8e1dc", "#d4deda"], timber: ["#aea991", "#a49f8a"], cabinet: ["#8b9b98", "#83948f"], mat: ["#a4c7d6", "#9bbbcf"] },
  } as const;
  // Temporary build-only diagnostic: common material palette for spatial blockouts.
  const p = palettes[import.meta.env.VITE_D6_NEUTRAL_BLOCKOUT === "1" ? "guided" : plan?.profileId ?? "guided"];
  return { table: p.table[variant], floor: p.floor[variant], wall: p.wall[variant], timber: p.timber[variant], cabinet: p.cabinet[variant], mat: p.mat[variant] };
}
