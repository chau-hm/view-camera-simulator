import * as THREE from "three";
import type { ObliqueTabletopBoardMarker } from "../../scenes/obliqueTabletopGeometry";

function makePrint(width: number, height: number, ink: string, hasInk: (x: number, y: number) => boolean,
  paper = [244, 237, 215, 255]) {
  const hex = new THREE.Color(ink).getHex();
  const pixels = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dark = hasInk(x, y);
      pixels.set(dark ? [hex >> 16, (hex >> 8) & 255, hex & 255, 255] : paper,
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
  const width = 128;
  const height = 88;
  const map = makePrint(width, height, "#203f49", (u, v) => {
    // On the mounted face, U increases to the left and V toward the near edge.
    // Draw in rightward/upward coordinates with the header at the far edge.
    const x = width - 1 - u;
    const y = height - 1 - v;
    // A narrow paper margin isolates the plate from the underlying plan lines.
    if (x < 3 || x >= 125 || y < 3 || y >= 85) return false;
    if (x < 9 || x >= 119 || y < 9) return true;

    // Reverse a D and a section rule out of a solid drawing-title band.
    if (y >= 60) {
      const dStem = x >= 14 && x < 18 && y >= 66 && y < 79;
      const dBars = x >= 18 && x < 25 && (y >= 66 && y < 69 || y >= 76 && y < 79);
      const dCurve = x >= 24 && x < 28 && y >= 69 && y < 76;
      const titleRule = x >= 37 && x < 108 && y >= 71 && y < 74;
      return !(dStem || dBars || dCurve || titleRule);
    }

    // Glazing mullions and a cut masonry sill give edges at three scales.
    if (y < 23) return (x + y) % 9 < 2;
    if (y < 28 || y >= 55) return true;
    if (x >= 61 && x < 67) return true;
    return (x - 9) % 27 < 3 || (y >= 40 && y < 43);
  }, [234, 244, 239, 255]);
  return new THREE.MeshStandardMaterial({
    map,
    roughness: 0.9,
    emissive: "#ffffff",
    emissiveMap: map,
    emissiveIntensity: 0.14,
  });
}

export function createReferenceTabMaterial(marker: ObliqueTabletopBoardMarker, stripeCount: number) {
  const ink = new THREE.Color(marker.color).multiplyScalar(marker.id === "near-left" ? 0.4 : 0.86);
  const map = makePrint(160, 96, `#${ink.getHexString()}`, (x, y) => {
    if (x < 5 || x >= 155 || y < 7 || y >= 89) return true;
    if (y < 24) return x < 69 || (y < 13 && x < 128);
    if (y > 75) return x > 29 || x < 17;
    const interval = 160 / stripeCount;
    return x % interval > interval * 0.31 && x % interval < interval * 0.69;
  });
  return new THREE.MeshBasicMaterial({ map });
}
