export const mirrorShiftReflectionConfig: string;
export const mirrorShiftReflectionTestDir: string;
export function isMirrorShiftReflectionSpec(file: string): boolean;
export function selectMirrorShiftBrowserQualification(
  changedPaths: string[],
  owners: { id: string; paths: string[] }[],
): { reflection: boolean; sharedGather: boolean };
