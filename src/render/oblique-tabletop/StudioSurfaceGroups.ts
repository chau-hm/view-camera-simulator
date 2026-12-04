import * as THREE from "three";
import type { ObliqueTabletopStudioPlan, StudioAssembly } from "../../scenes/obliqueTabletopStudioVariation";
import { toWorld } from "../rttUtils";
import { box, consolidateParts, matte, roundPart } from "./construction";

/** Small, supported work groups on the existing window bench. */
export function addStudioSurfaceGroups(room: THREE.Group, plan: ObliqueTabletopStudioPlan): void {
  const root = new THREE.Group();
  root.name = "oblique-tabletop-window-work-groups";
  const wood = matte("#a58a68", 0.85);
  const paper = matte("#e9e2d2", 0.96);
  const card = matte("#cbbba0", 0.9);
  const steel = matte("#58635f", 0.68, 0.12);
  const green = matte("#56766a", 0.9);
  const ink = matte("#526366", 0.91);
  const colors = [matte("#7c8d82"), matte("#ac8875"), matte("#9b9b7b"), matte("#677c81")];
  const add = (item: StudioAssembly) => {
    const g = new THREE.Group();
    g.name = `oblique-tabletop-window-${item.id}`;
    g.userData.studioAssembly = item;
    const {width:w,height:h,depth:d}=item.dimensionsMm;
    const bottom=-h/2;
    const part=(material:THREE.Material,size:[number,number,number],position:[number,number,number]) => box(g,material,size,position);
    switch(item.family as string) {
      case "plan-rolls":
        part(wood,[w*.9,24,d*.9],[0,bottom+12,0]);
        for(let n=0;n<4;n++) {
          const r=Math.min(44,h*.14);
          const roll=roundPart(g,n%2?paper:card,r,r,d*.7,[-w*.3+n*w*.2,bottom+24+r,0],16);
          roll.rotation.x=Math.PI/2;
        }
        break;
      case "publication-stack":
        for(let n=0;n<4;n++) {
          const y=bottom+12+n*29;
          part(paper,[w*.76,24,d*.72],[0,y,0]);
          part(colors[n],[w*.8,5,d*.76],[0,y+14,0]);
        }
        break;
      case "portfolio-stack":
        for(let n=0;n<3;n++) {
          const y=bottom+14+n*31.5;
          part(colors[(n+1)%colors.length],[w*.86,28,d*.76],[0,y,0]);
          part(paper,[w*.6,3,d*.45],[0,y+15,0]);
        }
        break;
      case "sample-tray":
        part(wood,[w*.88,22,d*.88],[0,bottom+11,0]);
        for(let n=0;n<3;n++) part([card,ink,paper][n],[w*.22,32,d*.64],[-w*.25+n*w*.25,bottom+38,0]);
        break;
      case "work-model":
        part(card,[w*.88,24,d*.88],[0,bottom+12,0]);
        part(paper,[w*.54,h*.52,d*.45],[-w*.1,bottom+24+h*.26,0]);
        part(card,[w*.62,12,d*.52],[-w*.1,bottom+30+h*.52,0]);
        part(paper,[w*.22,h*.25,d*.2],[w*.23,bottom+24+h*.125,-d*.18]);
        break;
      case "tool-caddy":
        part(green,[w*.85,12,d*.8],[0,bottom+6,0]);
        part(wood,[w*.34,h*.48,d*.32],[w*.16,bottom+h*.24+12,0]);
        for(let n=0;n<4;n++) roundPart(g,n%2?ink:steel,6,6,h*.62,[w*.06+n*w*.07,bottom+h*.35+12,0],8);
        part(paper,[w*.28,10,d*.48],[-w*.23,bottom+18,0]);
        break;
    }
    consolidateParts(g);
    g.position.set(toWorld(item.positionMm.x),toWorld(item.positionMm.y),toWorld(item.positionMm.z));
    g.rotation.y=THREE.MathUtils.degToRad(item.rotationYDeg);
    root.add(g);
  };
  plan.objects.filter((item) => item.supportId === "studio-window-bench").forEach(add);

  // Two clear intervals between the planned groups provide shared working
  // surfaces for profile-specific activities. Bases sit on the bench and the
  // tallest piece remains below the window sill and the light path.
  const activities = new THREE.Group();
  activities.name = "oblique-tabletop-window-bench-activities";
  for (const [index, z] of [7300, 8500].entries()) {
    const g = new THREE.Group();
    g.name = `oblique-tabletop-window-activity-${index}`;
    const put = (material: THREE.Material, size: [number,number,number], position: [number,number,number]) => box(g, material, size, position);
    put(plan.profileId === "model-making-workshop" ? green : wood, [760, 20, 400], [0, 10, 0]);
    if (plan.profileId === "traditional-drafting") {
      // Rolled drawings rest on a shallow tray, with a portfolio beside it.
      for (const dz of [-120, 0, 120]) {
        const roll = roundPart(g, paper, 43, 43, 560, [0, 63, dz], 16);
        roll.rotation.z = Math.PI / 2;
      }
    } else if (plan.profileId === "model-making-workshop") {
      // Layered sheet stock and an upright tool rack with working tools.
      for (let layer = 0; layer < 3; layer++) put(layer % 2 ? paper : card, [400, 28, 330], [-120, 34 + layer * 28, 0]);
      put(wood, [150, 190, 290], [250, 115, 0]);
      for (const dz of [-95, -32, 32, 95]) put(steel, [16, 155, 16], [250, 287.5, dz]);
    } else if (plan.profileId === "architecture-school") {
      // Two distinct supported study models read as shared student work.
      for (const [n, x] of [-180, 180].entries()) {
        put(card, [300, 16, 300], [x, 28, 0]);
        put(n ? colors[0] : paper, [190, n ? 235 : 145, 190], [x, 36 + (n ? 117.5 : 72.5), 0]);
        put(paper, [230, 12, 230], [x, 36 + (n ? 241 : 151), 0]);
      }
    } else {
      // Ordered presentation boards and a finished architectural massing model.
      put(paper, [420, 18, 300], [-140, 29, 0]);
      put(card, [420, 14, 300], [-140, 45, 0]);
      put(paper, [200, 165, 200], [190, 102.5, 0]);
      put(card, [235, 12, 235], [190, 191, 0]);
    }
    consolidateParts(g);
    g.position.set(toWorld(-8165), toWorld(-1050), toWorld(z));
    activities.add(g);
  }
  root.add(activities);
  room.add(root);
}
