import * as THREE from "three";
import type { ObliqueTabletopStudioPlan, StudioAssembly } from "../../scenes/obliqueTabletopStudioVariation";
import { toWorld } from "../rttUtils";
import { box, consolidateParts, matte, roundPart } from "./construction";

/** Material and geometry ownership stays within the mounted subject instance. */
export function addStudioVariationFurnishings(room: THREE.Group, plan: ObliqueTabletopStudioPlan): void {
  const group = new THREE.Group();
  group.name = "oblique-tabletop-variant-studio-furnishings";
  group.userData.studioPlan = plan;
  const alternate = plan.paletteId.endsWith("-1");
  const woodColor = plan.paletteId.startsWith("warm-walnut")
    ? (alternate ? "#957156" : "#896a50")
    : plan.paletteId.startsWith("workshop")
      ? (alternate ? "#c7af89" : "#bfa77d")
      : plan.paletteId.startsWith("school-neutral")
        ? (alternate ? "#a6a08d" : "#9b9786")
        : (alternate ? "#b69a7b" : "#aa9175");
  const wood = matte(woodColor);
  const frame = matte("#535d5a", 0.67, 0.16);
  const paper = matte("#e5dece", 0.95);
  const card = matte("#c9bba1", 0.9);
  const ink = matte("#65716b", 0.9);
  const mat = matte("#4f7064", 0.88);
  const colors = ["#76867d", "#a58771", "#96917b", "#60747a"].map(c => matte(c));

  const make = (item: StudioAssembly) => {
    const g = new THREE.Group();
    g.name = `oblique-tabletop-studio-${item.id}`;
    g.userData.studioAssembly = item;
    const {width:w, height:h, depth:d} = item.dimensionsMm;
    const bottom = -h / 2;
    const top = bottom + Math.min(920, h * 0.68);
    const put = (m: THREE.Material, size: [number,number,number], p: [number,number,number], name = "") => box(g,m,size,p,name);
    const bench = () => {
      put(wood,[w-60,60,d-60],[0,top,0]);
      for (const x of [-w/2+100,w/2-100]) for (const z of [-d/2+100,d/2-100])
        put(frame,[65,top-bottom-30,65],[x,(top+bottom-30)/2,z]);
      put(frame,[w-150,50,50],[0,bottom+220,-d/2+100]);
      put(frame,[w-150,50,50],[0,bottom+220,d/2-100]);
    };
    const shelving = (levels: number) => {
      put(wood,[w-60,45,d-60],[0,bottom+22.5,0]);
      put(wood,[w-60,45,d-60],[0,h/2-22.5,0]);
      for (const z of [-d/2+50,d/2-50]) put(wood,[w-60,h-90,45],[0,0,z]);
      put(wood,[40,h-90,d-120],[w/2-50,0,0]);
      for(let n=1;n<=levels;n++) put(wood,[w-100,35,d-120],[0,bottom+(h-45)*n/(levels+1),0], n === 2 ? "studio-reference-shelf" : "");
    };
    if (item.family === "archive-cabinet") {
      // The inset plinth bears the cabinet body and meets the floor.
      put(frame,[w-100,20,d-100],[0,bottom+10,0],"studio-archive-plinth");
      put(wood,[w-40,h-40,d-40],[0,0,0],"studio-archive-body");
      for(let n=0;n<4;n++) {
        const y=bottom+160+n*(h-240)/4;
        put(card,[14,(h-260)/4,d-110],[-w/2+12,y,0]);
        put(frame,[18,20,Math.min(260,d/3)],[-w/2+9,y+30,0]);
      }
    } else if (item.family === "bookcase" || item.family === "material-library") {
      shelving(3);
      const level=bottom+(h-45)*2/4+17.5;
      for(let n=0;n<7;n++) {
        const z=-d/2+170+n*(d-340)/7;
        const bh=Math.min(310,h/5);
        put(paper,[w*.38,bh-12,65],[-w*.22,level+(bh-12)/2,z], n === 0 ? "studio-reference-book-block" : "");
        put(colors[n%colors.length],[12,bh,72],[-w*.42,level+bh/2,z], n === 0 ? "studio-reference-book-spine" : "");
      }
      if(item.family === "material-library") for(let n=0;n<3;n++)
        put([card,ink,paper][n],[45,h*.2,d*.18],[-w*.28,bottom+(h-45)*3/4+17.5+h*.1,-d*.27+n*d*.26]);
    } else if (item.family === "drawing-rack") {
      put(wood,[w-70,65,d-70],[0,bottom+32.5,0],"studio-drawing-rack-base");
      for(const z of [-d/2+80,d/2-80]) put(frame,[70,h*.72,70],[0,bottom+h*.36,z]);
      put(frame,[70,70,d-100],[0,bottom+h*.7,0]);
      for(let n=0;n<5;n++) {
        const roll=roundPart(g,n%2?paper:card,70,70,h*.58,[-w*.12,bottom+65+h*.29,-d*.32+n*d*.16],16);
        if (n === 0) roll.name = "studio-drawing-rack-roll";
        roll.rotation.z=0;
      }
    } else if (item.family === "critique-display") {
      for(const z of [-d*.36,d*.36]) put(frame,[60,h-80,60],[0,0,z]);
      put(wood,[80,h*.55,d-100],[-45,bottom+h*.66,0]);
      for(const z of [-d*.24,0,d*.24]) {
        put(paper,[10,h*.38,d*.19],[-90,bottom+h*.67,z]);
        for(const y of [-.1,0,.1]) put(ink,[3,7,d*.14],[-97,bottom+h*(.67+y),z]);
      }
      put(frame,[w-100,45,d-100],[0,bottom+23,0]);
    } else {
      bench();
      if(item.family === "drafting-desk") {
        put(paper,[w*.6,12,d*.55],[-w*.08,top+36,0]);
        put(ink,[w*.42,5,8],[-w*.08,top+45,0]);
      } else {
        put(mat,[w*.6,12,d*.5],[-w*.08,top+36,-d*.18]);
        const modelH=Math.min(h/2-top-60,230);
        if(modelH>30) {
          put(card,[w*.48,24,d*.34],[-w*.08,top+42,d*.22]);
          put(paper,[w*.3,modelH,d*.20],[-w*.1,top+54+modelH/2,d*.22]);
          put(card,[w*.36,14,d*.24],[-w*.1,top+61+modelH,d*.22]);
        }
      }
    }
    consolidateParts(g);
    g.position.set(toWorld(item.positionMm.x),toWorld(item.positionMm.y),toWorld(item.positionMm.z));
    g.rotation.y=THREE.MathUtils.degToRad(item.rotationYDeg);
    group.add(g);
  };
  plan.objects.filter((item) => item.supportId === "studio-floor").forEach(make);
  room.add(group);
}
