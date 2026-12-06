const GRID_WIDTH = 80;
const GRID_HEIGHT = 64;
const FLOAT32_BITS_ENCODING = "float32-bits-rgba8-le";

const requireIndex = (name, value, size) => {
  if (!Number.isInteger(value) || value < 0 || value >= size) throw new RangeError(`${name} must be in [0, ${size - 1}]`);
};

const decodeFloat32Array = (encoded, expectedLength, name) => {
  if (typeof encoded !== "string") throw new TypeError(`${name} must be base64 text`);
  const bytes = Buffer.from(encoded, "base64");
  if (bytes.byteLength !== expectedLength * 4) throw new RangeError(`${name} must contain ${expectedLength} little-endian float32 values`);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const values = new Float32Array(expectedLength);
  for (let index = 0; index < expectedLength; index += 1) {
    values[index] = view.getFloat32(index * 4, true);
    if (!Number.isFinite(values[index])) throw new RangeError(`${name}[${index}] must be finite`);
  }
  return values;
};

/** Decode the test-only RGBA8 floatBitsToUint observer; survey rows are top-left. */
export const decodeA2GpuPrecisionObserverCell = (observer, row, column) => {
  if (!observer || observer.encoding !== FLOAT32_BITS_ENCODING) throw new TypeError("Unsupported A2 GPU precision observer encoding");
  if (observer.width !== GRID_WIDTH || observer.height !== GRID_HEIGHT) throw new RangeError("A2 observer must be 80 × 64");
  if (observer.origin !== "bottom-left" || observer.sampling !== "texelFetch-pixel-center") throw new RangeError("A2 observer origin or sampling metadata is unsupported");
  requireIndex("row", row, GRID_HEIGHT);
  requireIndex("column", column, GRID_WIDTH);
  const count = GRID_WIDTH * GRID_HEIGHT;
  const x = decodeFloat32Array(observer.worldX, count, "worldX");
  const y = decodeFloat32Array(observer.worldY, count, "worldY");
  const z = decodeFloat32Array(observer.worldZ, count, "worldZ");
  const coc = decodeFloat32Array(observer.signedCoCMm, count, "signedCoCMm");
  const major = observer.majorRadiusMm === undefined
    ? null
    : decodeFloat32Array(observer.majorRadiusMm, count, "majorRadiusMm");
  const minor = observer.minorRadiusMm === undefined
    ? null
    : decodeFloat32Array(observer.minorRadiusMm, count, "minorRadiusMm");
  const rasterIndex = (GRID_HEIGHT - 1 - row) * GRID_WIDTH + column;
  return {
    rasterIndex,
    worldPositionM: { x: x[rasterIndex], y: y[rasterIndex], z: z[rasterIndex] },
    signedCoCDiameterMm: coc[rasterIndex],
    majorRadiusMm: major?.[rasterIndex],
    minorRadiusMm: minor?.[rasterIndex],
  };
};
