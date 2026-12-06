export function instrumentA2Renderer(source: string, expectedSha256: string, historicalTap: string): string;
export function decodeRgb24(r: number, g: number, b: number): number;
export function decodeFloat32Depth(bytes: Uint8Array, offset?: number): { bits: number; depth: number };
