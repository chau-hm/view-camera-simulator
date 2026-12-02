import * as THREE from "three";

// One map spans the entire worktop. Sparse longitudinal pores break up the
// quiet veneer tone without a periodic ring pattern across the four-metre face.
export function createWorktopOak(): THREE.MeshStandardMaterial {
  const width = 512;
  const height = 512;
  const pixels = new Uint8Array(width * height * 4);
  const relief = new Float32Array(width * height);

  for (let pore = 1; pore <= 19000; pore++) {
    const bits = Math.imul(pore ^ (pore >>> 7), 0x85ebca6b) >>> 0;
    const mixed = Math.imul(bits ^ (bits >>> 16), 0xc2b2ae35) >>> 0;
    const x = mixed & 511;
    const y = (mixed >>> 9) & 511;
    const length = 2 + ((mixed >>> 18) & 15);
    const tone = ((mixed >>> 24) / 255 - 0.66) * 12;
    for (let step = 0; step < length && x + step < width; step++) {
      relief[y * width + x + step] += tone * Math.sin(Math.PI * (step + 0.5) / length);
    }
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = y * width + x;
      const drift = Math.sin(x * 0.012 + y * 0.024) * 1.4;
      const shade = relief[index] + Math.sin(y * 0.061 + drift) * 1.35;
      pixels[index * 4] = 197 + shade;
      pixels[index * 4 + 1] = 161 + shade * 0.92;
      pixels[index * 4 + 2] = 122 + shade * 0.76;
      pixels[index * 4 + 3] = 255;
    }
  }

  const map = new THREE.DataTexture(pixels, width, height);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return new THREE.MeshStandardMaterial({ map, roughness: 0.72 });
}
