import * as THREE from "three";
import { unzlibSync } from "three/addons/libs/fflate.module.js";
import near from "./artwork/near.rgba.b64?raw";
import middle from "./artwork/middle.rgba.b64?raw";
import far from "./artwork/far.rgba.b64?raw";
import rear from "./artwork/rear.rgba.b64?raw";

const artworkImages = {
  near: { width: 558, height: 738, encoded: near },
  middle: { width: 532, height: 722, encoded: middle },
  far: { width: 500, height: 700, encoded: far },
  rear: { width: 916, height: 816, encoded: rear },
} as const;
type Artwork = keyof typeof artworkImages;
const decodedImages = new Map<Artwork, Uint8Array>();

function artworkPixels(art: Artwork): Uint8Array {
  const previous = decodedImages.get(art);
  if (previous) return previous;
  const { width, height, encoded } = artworkImages[art];

  // Indexed, bottom-up sRGB rows after a 256-entry RGBA palette.
  const packed = Uint8Array.from(atob(encoded), value => value.charCodeAt(0));
  const indexed = unzlibSync(packed);
  const paletteBytes = 256 * 4;
  const texelCount = width * height;
  if (indexed.length !== paletteBytes + texelCount) {
    throw new Error(`Invalid Interior Corner artwork data for ${art}`);
  }
  const pixels = new Uint8Array(texelCount * 4);
  for (let i = 0; i < texelCount; i++) {
    const entry = indexed[paletteBytes + i] * 4;
    pixels[i * 4] = indexed[entry];
    pixels[i * 4 + 1] = indexed[entry + 1];
    pixels[i * 4 + 2] = indexed[entry + 2];
    pixels[i * 4 + 3] = 255;
  }
  decodedImages.set(art, pixels);
  return pixels;
}

export function createModernistArtworkMaterial(art: Artwork): THREE.MeshStandardMaterial {
  const { width, height } = artworkImages[art];
  // Each consumer gets its own texture and material. Immutable source texels
  // are decoded synchronously so the first accepted frame has its print.
  const map = new THREE.DataTexture(artworkPixels(art), width, height);
  map.name = `interior-corner-print-${art}`;
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return new THREE.MeshStandardMaterial({ map, roughness: 0.96 });
}

/** Keep the retained solid and its UVs. Batch the visible print and paper edges. */
export function mountModernistPrint(
  panel: THREE.Mesh,
  print: THREE.MeshStandardMaterial,
  outwardFace: "negative-x" | "negative-z",
): void {
  const paper = panel.material as THREE.Material;
  const faceStart = outwardFace === "negative-x" ? 6 : 30;
  const geometry = panel.geometry;
  geometry.clearGroups();
  geometry.addGroup(0, faceStart, 0);
  geometry.addGroup(faceStart, 6, 1);
  if (faceStart < 30) geometry.addGroup(faceStart + 6, 30 - faceStart, 0);
  panel.material = [paper, print];
}
