import * as THREE from "three";
import type { ObliqueTabletopStudioPlan } from "../../scenes/obliqueTabletopStudioVariation";
import { toWorld } from "../rttUtils";
import { box, consolidateParts, matte } from "./construction";

/** Project boards sit against the display wall, above the existing archive. */
export function addStudioWallDisplays(room: THREE.Group, plan: ObliqueTabletopStudioPlan): void {
  const root = new THREE.Group();
  root.name = "oblique-tabletop-project-display-groups";
  const timber = matte("#9b8062", 0.86);
  const paper = matte("#eee7d9", 0.96);
  const ink = matte("#576761", 0.93);
  const card = matte("#c7b9a2", 0.91);
  const charcoal = matte("#78847c", 0.92);
  const pale = matte("#d7d2c1", 0.94);
  const earth = matte("#a58b70", 0.9);
  const schoolBacking = matte("#597e7a", 0.9);
  const schoolAccent = matte("#ca9773", 0.9);
  for (const item of plan.objects.filter((entry) => entry.supportId === "studio-display-wall")) {
    const g = new THREE.Group();
    g.name = `oblique-tabletop-display-${item.id}`;
    g.userData.studioAssembly = item;
    const {width:w,height:h,depth:d} = item.dimensionsMm;
    const put = (material: THREE.Material, size: [number,number,number], p: [number,number,number]) => box(g, material, size, p);
    // Backing meets the wall; content and frame lie within the declared depth.
    put(timber,[w,h,34],[0,0,d/2-17]);
    put(plan.wallPanelStyle === "school-critique" ? schoolBacking : paper,[w-75,h-75,6],[0,0,-2]);
    if (plan.wallPanelStyle === "school-critique") {
      // A visible multi-project critique board: four separate pinned sheets
      // and colored project tabs on one continuous mounted backing.
      for(let row=0;row<2;row++) for(let col=0;col<2;col++) {
        const x=(col-.5)*w*.44, y=(row-.5)*h*.4;
        put(paper,[w*.36,h*.30,5],[x,y,-7.5]);
        put(ink,[w*.24,8,3],[x,y-h*.06,-11.5]);
        put(ink,[8,h*.14,3],[x-w*.09,y+4,-11.5]);
        put(schoolAccent,[w*.11,h*.045,3],[x-w*.1,y+h*.12,-11.5]);
      }
    } else if (item.family === "material-grid") {
      for(let row=0;row<2;row++) for(let col=0;col<3;col++) {
        const x=(col-1)*w*.27, y=(row-.5)*h*.34;
        put([card,charcoal,pale,earth][(col+row)%4],[w*.21,h*.23,8],[x,y,-10]);
        put(ink,[w*.12,8,4],[x,y-h*.15,-16]);
      }
    } else if (item.family === "archive-display") {
      for(let col=0;col<4;col++) {
        const x=(col-1.5)*w*.21;
        put(col%2?card:pale,[w*.17,h*.72,7],[x,0,-9]);
        for(let n=0;n<4;n++) put(ink,[w*.12,7,3],[x,h*.2-n*h*.12,-15]);
      }
    } else if (item.family === "study-wall") {
      for(let row=0;row<2;row++) for(let col=0;col<2;col++) {
        const x=(col-.5)*w*.43,y=(row-.5)*h*.38;
        put(pale,[w*.34,h*.29,5],[x,y,-8]);
        put(ink,[w*.23,7,3],[x,y-h*.05,-13]);
        put(ink,[7,h*.16,3],[x-w*.08,y+5,-13]);
        put(ink,[w*.12,7,3],[x+w*.02,y+h*.06,-13]);
      }
    } else {
      put(pale,[w*.53,h*.63,5],[-w*.17,0,-8]);
      for(let n=0;n<4;n++) put(ink,[w*.37,7,3],[-w*.17,h*.19-n*h*.11,-13]);
      for(let n=0;n<3;n++) {
        const y=h*.22-n*h*.22;
        put(card,[w*.22,h*.17,5],[w*.27,y,-8]);
        put(ink,[w*.14,7,3],[w*.27,y,-13]);
      }
    }
    consolidateParts(g);
    g.position.set(toWorld(item.positionMm.x),toWorld(item.positionMm.y),toWorld(item.positionMm.z));
    root.add(g);
  }
  room.add(root);
}
