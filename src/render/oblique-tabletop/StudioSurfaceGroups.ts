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
  room.add(root);
}
