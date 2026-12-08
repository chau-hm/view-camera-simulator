export type A2GpuPrecisionObserver = Readonly<{
  encoding: "float32-bits-rgba8-le";
  origin: "bottom-left";
  sampling: "texelFetch-pixel-center";
  width: number;
  height: number;
  worldX: string;
  worldY: string;
  worldZ: string;
  signedCoCMm: string;
  /** Missing in retained observers recorded before footprint-axis capture. */
  majorRadiusMm?: string;
  /** Missing in retained observers recorded before footprint-axis capture. */
  minorRadiusMm?: string;
}>;

export function decodeA2GpuPrecisionObserverCell(
  observer: A2GpuPrecisionObserver,
  row: number,
  column: number,
): Readonly<{
  rasterIndex: number;
  worldPositionM: Readonly<{ x: number; y: number; z: number }>;
  signedCoCDiameterMm: number;
  majorRadiusMm: number | undefined;
  minorRadiusMm: number | undefined;
}>;
