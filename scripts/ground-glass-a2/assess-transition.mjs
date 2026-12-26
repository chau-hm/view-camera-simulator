import {readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {R188_RASTER_PROFILE} from './r188-raster-profile.mjs';
import {verifyR188ResetTie} from './reset-source-era-r188.mjs';
import {evaluatePixelProvenance} from '../ground-glass-a1/pixel-provenance.mjs';
import {evaluateGroundGlassA1Frame} from '../../src/tests/e2e/helpers/groundGlassA1Frame.ts';
const names=['legacy-reset','extended-reset','legacy-return-reset'];

export function evaluateResetTransition(root,{sourceEra,candidateSha}={}){
 if(sourceEra!==undefined&&sourceEra!==R188_RASTER_PROFILE)throw Error('reset-transition-unreviewed-source-era');
 const frames=names.map(tag=>{
  const o=JSON.parse(readFileSync(join(root,tag+'.json'),'utf8'));
  const samples=Object.fromEntries(['raw','final'].map(kind=>{
    const source=readFileSync(join(root,tag+'-'+kind+'.rgba')),sample=readFileSync(join(root,tag+'-'+kind+'32.rgba'));
    return [kind,{source,sample,issues:evaluatePixelProvenance(source,sample,o.pixelProvenance[kind],o.frameId)}];
  }));
  const c=o.completion,p=o.preparation,gen=c.generation.generationId,subject=o.subjectGeneration;
  const frame={request:{...o.request,rendererGeneration:gen,subjectGeneration:subject},completed:{...c.request,rendererGeneration:gen,subjectGeneration:subject,frameId:c.frameId,requiredOperations:c.requiredOperations},capture:{requestId:o.request.requestId,rendererGeneration:gen,subjectGeneration:subject,frameId:c.frameId,width:32,height:32,format:'rgba8',pixels:samples.final.sample},preparation:p&&{requestId:o.request.requestId,rendererGeneration:gen,subjectGeneration:subject,frameId:c.frameId,focalLengthMm:p.optics?.focalLengthMm,apertureFNumber:p.optics?.apertureFNumber,imageDistanceMm:p.optics?.imageDistanceMm,filmWidthMm:p.film?.widthMm,filmHeightMm:p.film?.heightMm,renderWidthPx:p.render?.widthPx,renderHeightPx:p.render?.heightPx},executedPasses:o.passes};
  const frameIssues=evaluateGroundGlassA1Frame(frame,'processed');
  if(o.frameId!==c.frameId||c.status!=='completed'||o.expectedSubjectGeneration!==subject||o.acceptedUi?.['data-frame-request-id']!==o.request.requestId||o.acceptedUi?.['data-last-completed-request-id']!==o.request.requestId||o.acceptedUi?.['data-renderer-generation']!==gen)frameIssues.push('capture-transaction-mismatch');
  return {tag,o,samples,frame,frameIssues};
 });
 const resetTie=sourceEra===R188_RASTER_PROFILE?verifyR188ResetTie(root,frames.map(frame=>frame.o),candidateSha):null;
 const checks=frames.map(({tag,o,samples,frameIssues})=>({tag,frameId:o.frameId,requestId:o.request.requestId,near:o.nearM,far:o.farM,policy:o.acceptedUi['data-rtt-render-extent-policy'],frameIssues,rawIssues:samples.raw.issues,finalIssues:samples.final.issues}));
 const stale=[[0,1],[1,2]].map(([a,b])=>({old:names[a],current:names[b],issues:evaluateGroundGlassA1Frame({...frames[b].frame,capture:frames[a].frame.capture},'processed')}));
 const ledger={};let unchangedMismatches=0,rasterRecovered=0,clearToDepth=0,depthBackedRasterRecovered=0;const example=[];
 const depthBuffers=names.map(tag=>readFileSync(join(root,tag+'-depth80x64.rgba')));
 const encoding=frames[0].o.depthEncoding;
 if(!['rgb24-normalized','float32-bits-rgba8-le'].includes(encoding)||depthBuffers.some(bytes=>bytes.length!==80*64*4)||frames.some(({o})=>o.grid?.length!==5120||o.attachmentDepthBits!==24||o.depthEncoding!==encoding||(encoding==='float32-bits-rgba8-le'&&o.depthSampling!=='texelFetch-pixel-center')||o.acceptedUi?.['data-actual-execution-api']!=='webgl2'))throw Error('Invalid A2 depth observation');
 const depthAt=(buffer,offset)=>{
  const value=encoding==='float32-bits-rgba8-le' ? buffer.readFloatLE(offset) : ((buffer[offset]<<16)|(buffer[offset+1]<<8)|buffer[offset+2])/16777215;
  if(!Number.isFinite(value)||value<0||value>1)throw Error('Invalid A2 sampled depth');
  return value;
 };
 for(let i=0;i<5120;i++){
  const a=frames[0].o.grid[i],b=frames[1].o.grid[i],key=a[0]+'→'+b[0];ledger[key]=(ledger[key]??0)+1;
  if(a[0]!=='clipped'&&(a[0]!==b[0]||(a[2]!==b[2]&&i!==resetTie?.index)||(typeof a[1]==='number'&&Math.abs(a[1]-b[1])>1e-7)))unchangedMismatches++;
  if(a[0]==='clipped'&&['architecture','added-ground'].includes(b[0])){
   const row=Math.floor(i/80),col=i%80,{pixelX:x,pixelY:y}=b[3],offset=(y*frames[0].o.width+x)*4,depthOffset=((63-row)*80+col)*4;
   const raw0=frames[0].samples.raw.source.subarray(offset,offset+4),raw1=frames[1].samples.raw.source.subarray(offset,offset+4);
   const depth0=depthAt(depthBuffers[0],depthOffset),depth1=depthAt(depthBuffers[1],depthOffset);
   const colorChanged=!raw0.subarray(0,3).equals(raw1.subarray(0,3)),clear=depth0===1&&depth1<1;
   if(colorChanged)rasterRecovered++;if(clear)clearToDepth++;if(colorChanged&&clear)depthBackedRasterRecovered++;
   if(example.length<3&&colorChanged&&clear)example.push({row,col,pixelX:x,pixelY:y,name:b[2],depthM:b[1],legacyRgba:[...raw0],extendedRgba:[...raw1],legacyDepth:depth0,extendedDepth:depth1,depthEncoding:encoding});
  }
 }
 const result={checks,stale,ledger,unchangedMismatches,rasterRecovered,clearToDepth,depthBackedRasterRecovered,example,...(resetTie?{resetTie}:{}),canonicalStateEqual:JSON.stringify(frames[0].o.cameraState)===JSON.stringify(frames[1].o.cameraState)&&JSON.stringify(frames[0].o.cameraState)===JSON.stringify(frames[2].o.cameraState)};
 const accepted=!(checks.some(c=>c.frameIssues.length||c.rawIssues.length||c.finalIssues.length)||checks.map(c=>c.policy).join(',')!=='legacy,extended,legacy'||new Set(checks.map(c=>c.requestId)).size!==3||checks[0].near!==checks[1].near||checks[0].near!==checks[2].near||checks[1].far<=checks[0].far||checks[0].far!==checks[2].far||stale.some(x=>!x.issues.includes('capture-transaction-mismatch'))||unchangedMismatches||!result.canonicalStateEqual||!depthBackedRasterRecovered||depthBackedRasterRecovered!==rasterRecovered||clearToDepth!==rasterRecovered);
 return {result,accepted};
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const [root]=process.argv.slice(2);if(!root)throw Error('Usage: node --experimental-strip-types assess-transition.mjs <capture-directory>');
 const {result,accepted}=evaluateResetTransition(root);
 console.log(JSON.stringify(result,null,2));
 if(!accepted)process.exitCode=1;
}
