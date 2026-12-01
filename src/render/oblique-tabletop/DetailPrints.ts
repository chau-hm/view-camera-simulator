import * as THREE from "three";
import type { ObliqueTabletopBoardMarker } from "../../scenes/obliqueTabletopGeometry";

function makePrint(width: number, height: number, ink: string, hasInk: (x: number, y: number) => boolean) {
  const hex = new THREE.Color(ink).getHex();
  const pixels = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dark = hasInk(x, y);
      pixels.set(dark ? [hex >> 16, (hex >> 8) & 255, hex & 255, 255] : [244, 237, 215, 255],
        (y * width + x) * 4);
    }
  }
  const map = new THREE.DataTexture(pixels, width, height);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

export function createDraftingDetailMaterial() {
  const map = makePrint(128, 88, "#4f615d", (x, y) => {
    // A header, glazing grid and hatch make both orientations of edge
    // available to the learner while preserving the raised physical face.
    if (x < 7 || x >= 121 || y < 8 || y >= 80) return false;
    if (y < 11 || y >= 77 || x < 10 || x >= 118) return true;
    if (y >= 62) return x < 63 || (x >= 74 && (y < 64 || y >= 72));
    if (y < 23) return (x + y) % 11 < 2;
    return (x - 10) % 18 < 2 || (y - 23) % 13 < 2;
  });
  return new THREE.MeshStandardMaterial({
    map,
    roughness: 0.9,
    emissive: "#ffffff",
    emissiveMap: map,
    emissiveIntensity: 0.14,
  });
}

export function createReferenceTabMaterial(marker: ObliqueTabletopBoardMarker, stripeCount: number) {
  const ink = new THREE.Color(marker.color).multiplyScalar(marker.id === "near-left" ? 0.61 : 0.86);
  const map = makePrint(160, 96, `#${ink.getHexString()}`, (x, y) => {
    if (x < 5 || x >= 155 || y < 7 || y >= 89) return true;
    if (y < 24) return x < 69 || (y < 13 && x < 128);
    if (y > 75) return x > 29 || x < 17;
    const interval = 160 / stripeCount;
    return x % interval > interval * 0.31 && x % interval < interval * 0.69;
  });
  return new THREE.MeshBasicMaterial({ map });
}
