import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {evaluateA2ParallelResetWitness} from './optical-reference.mjs';
import {decodeA2GpuPrecisionObserverCell} from './precision-observer.mjs';

const vec=(a,k=1)=>({x:a[0]*k,y:a[1]*k,z:a[2]*k});
/** Evaluate one explicitly selected pixel; callers must establish surface interior separately. */
export function evaluateCapturedResetCell(observation, cell) {
 const s=observation.cameraState,p=observation.preparation;
 if(!s||!p?.lens||!p?.optics||[s.frontTiltDeg,s.frontSwingDeg,s.rearTiltDeg,s.rearSwingDeg,s.cameraBodyPitchDeg].some(x=>x!==0)||s.focusMode!=='finite')throw Error('Parallel reset reference required');
 if(observation.attachmentDepthBits!==24||!['rgb24-normalized','float32-bits-rgba8-le'].includes(observation.depthEncoding)||!cell?.hitWorldM||cell.kind==='clipped'||cell.kind==='open'||cell.normalizedDepth>=1||(observation.depthEncoding==='float32-bits-rgba8-le'&&(!Array.isArray(cell.triangleWorldM)||cell.triangleWorldM.length!==3)))throw Error('Invalid interior depth witness');
 const n=p.lens.planeNormal,l=p.lens.centerWorldM;
 // New sampled-float qualification requires the actual conjugate film geometry.
 // Historical RGB24 comparisons retain their original, narrower evidence contract.
 if(observation.depthEncoding==='float32-bits-rgba8-le'){
  const f=p.film, fn=f?.planeNormal, point=f?.planePointWorldM;
  const finite3=v=>v&&[v.x,v.y,v.z].every(Number.isFinite);
  if(!finite3(n)||!finite3(l)||!finite3(fn)||!finite3(point))throw Error('Missing finite lens and film geometry');
  const nl=Math.hypot(n.x,n.y,n.z),fl=Math.hypot(fn.x,fn.y,fn.z);
  if(!(nl>0&&fl>0))throw Error('Invalid film or lens normal');
  const normalDot=(n.x*fn.x+n.y*fn.y+n.z*fn.z)/(nl*fl);
  if(normalDot<1-1e-8)throw Error('Film normal contradicts parallel lens reference');
  if(!Number.isFinite(s.focalLengthMm)||!Number.isFinite(s.focusDistanceMm)||s.focalLengthMm<=0||s.focusDistanceMm<=s.focalLengthMm)throw Error('Invalid parallel lens conjugate');
  const expectedImageMm=s.focalLengthMm*s.focusDistanceMm/(s.focusDistanceMm-s.focalLengthMm);
  const actualImageMm=1000*((l.x-point.x)*n.x+(l.y-point.y)*n.y+(l.z-point.z)*n.z)/nl;
  if(!Number.isFinite(p.optics.imageDistanceMm)||Math.abs(p.optics.imageDistanceMm-expectedImageMm)>1e-5||Math.abs(actualImageMm-expectedImageMm)>1e-5)throw Error('Film position contradicts focused thin-lens conjugate');
 }
 const gpuObserver=observation.a2GpuObserver?decodeA2GpuPrecisionObserverCell(observation.a2GpuObserver,cell.row,cell.col):null;
 return evaluateA2ParallelResetWitness({
  depth01:cell.normalizedDepth,sampledDepthBits:cell.sampledDepthBits,depthEncoding:observation.depthEncoding,depthBits:24,nearMm:observation.nearM*1000,farMm:observation.farM*1000,
  cameraOriginWorldMm:vec(cell.rayOriginWorldM,1000),cameraForwardWorldUnit:vec(observation.pose.forwardWorld),
  pixelRayDirectionWorldUnit:vec(cell.rayDirectionWorld),hitWorldMm:vec(cell.hitWorldM,1000),
  triangleWorldMm:cell.triangleWorldM?.map(v=>vec(v,1000)),
  lensCenterWorldMm:{x:l.x*1000,y:l.y*1000,z:l.z*1000},lensNormalWorldUnit:n,
  focalLengthMm:s.focalLengthMm,apertureFNumber:s.aperture,focusDistanceMm:s.focusDistanceMm,
  actualSignedCoCDiameterMm:cell.cocRgbaHalfFloat[0],actualMajorRadiusMm:cell.cocRgbaHalfFloat[1],actualMinorRadiusMm:cell.cocRgbaHalfFloat[2],cocStorageFormat:'half-float-mm',
  boundedOpticalProfile:{widthPx:observation.width,heightPx:observation.height,filmWidthMm:p.film?.sampledWidthMm,filmHeightMm:p.film?.sampledHeightMm,executionApi:observation.acceptedUi?.['data-actual-execution-api'],quality:observation.renderQuality,fragmentHighPrecision:observation.fragmentHighFloat?.precision,storageFormat:observation.cocPixelType==='Uint16Array'?'half-float-mm':'unsupported',focalLengthMm:s.focalLengthMm,apertureFNumber:s.aperture},
  inverseProjectionMatrixElements:observation.projectionInverse,projectionMatrixElements:observation.projection,
  cameraWorldMatrixElements:observation.cameraWorld,pixelX:cell.pixelX,pixelY:cell.pixelY,
  renderWidthPx:observation.width,renderHeightPx:observation.height,gpuObserver,
 });
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const [root,tag,rowText,colText]=process.argv.slice(2),row=Number(rowText),col=Number(colText);
 if(!root||!tag||!Number.isInteger(row)||row<0||row>=64||!Number.isInteger(col)||col<0||col>=80)throw Error('Usage: assess-reset.mjs <capture-directory> <tag> <row> <column>');
 const observation=JSON.parse(readFileSync(join(root,tag+'.json'),'utf8'));
 const witnesses=JSON.parse(execFileSync(process.execPath,[resolve('scripts/ground-glass-a2/witnesses.mjs'),root,tag],{encoding:'utf8',maxBuffer:16*1024*1024}));
 const cell=witnesses.rows[row*80+col];console.log(JSON.stringify({frameId:observation.frameId,cell,result:evaluateCapturedResetCell(observation,cell)},null,2));
}
