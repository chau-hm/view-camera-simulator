import {spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {describe,expect,it} from 'vitest';
// Historical test-owned helper has no TypeScript declaration.
// @ts-expect-error JavaScript evidence helper
import {makePixelProvenance} from '../../../scripts/ground-glass-a1/pixel-provenance.mjs';

describe('A2 retained transition assessor',()=>{
 it('accepts current synthetic transactions and rejects a substituted stale frame',()=>{
  const root=mkdtempSync(join(tmpdir(),'a2-transition-'));
  try {
   const names=['legacy-reset','extended-reset','legacy-return-reset'];
   for(const [i,name] of names.entries()){
    const id=`request-${i}`,frame=`frame-${i}`,generation='renderer-1';
    const pixels=Buffer.alloc(32*32*4);for(let x=0;x<1024;x++){pixels[4*x]=x%256;pixels[4*x+3]=255;}
    const prov=makePixelProvenance(pixels,32,32,frame);
    for(const kind of ['raw','final']){writeFileSync(join(root,`${name}-${kind}.rgba`),pixels);writeFileSync(join(root,`${name}-${kind}32.rgba`),prov.sample);}
    const depths=Buffer.alloc(80*64*4,255);if(i===1){depths[0]=0;depths[1]=0;depths[2]=0;}
    writeFileSync(join(root,`${name}-depth80x64.rgba`),depths);
    const grid: unknown[][]=Array.from({length:5120},()=>['open']);grid[63*80]=i===1?['architecture',15,'wall',{pixelX:0,pixelY:0}]:['clipped',15,'wall',{pixelX:0,pixelY:0}];
    const request={requestId:id,sceneId:'architecture-foreground',channelId:'default'};
    const o={frameId:frame,request,completion:{status:'completed',request,generation:{generationId:generation},frameId:frame,requiredOperations:'all-completed'},expectedSubjectGeneration:1,subjectGeneration:1,width:32,height:32,preparation:{optics:{focalLengthMm:150,apertureFNumber:11,imageDistanceMm:152},film:{widthMm:127,heightMm:101.6},render:{widthPx:32,heightPx:32}},passes:['sceneRender','cocFootprint','farGather','nearGather','composite','display'],pixelProvenance:{raw:prov.evidence,final:prov.evidence},attachmentDepthBits:24,depthEncoding:'rgb24-normalized',acceptedUi:{'data-rtt-render-extent-policy':i===1?'extended':'legacy','data-actual-execution-api':'webgl2','data-frame-request-id':id,'data-last-completed-request-id':id,'data-renderer-generation':generation},nearM:.01,farM:i===1?18:13.53,cameraState:{same:true},grid};
    writeFileSync(join(root,`${name}.json`),JSON.stringify(o));
   }
   // Make the recovered RGB pixel observably different and update its valid provenance.
   const extended=join(root,'extended-reset.json');const o=JSON.parse(readFileSync(extended,'utf8'));
   const pixels=Buffer.from(readFileSync(join(root,'extended-reset-raw.rgba')));pixels[0]=127;const prov=makePixelProvenance(pixels,32,32,o.frameId);o.pixelProvenance.raw=prov.evidence;writeFileSync(join(root,'extended-reset-raw.rgba'),pixels);writeFileSync(join(root,'extended-reset-raw32.rgba'),prov.sample);writeFileSync(extended,JSON.stringify(o));
   const run=()=>spawnSync(process.execPath,['--experimental-strip-types','scripts/ground-glass-a2/assess-transition.mjs',root],{encoding:'utf8'});
   const positive=run();expect(positive.status).toBe(0);
   expect(JSON.parse(positive.stdout).depthBackedRasterRecovered).toBe(1);
   const depthPath=join(root,'extended-reset-depth80x64.rgba');
   const validDepth=readFileSync(depthPath);
   // Changed RGB without a clear-to-finite depth transition is not recovery.
   writeFileSync(depthPath,Buffer.alloc(80*64*4,255));expect(run().status).not.toBe(0);
   // Equal marginal counts at different independently identified first hits are insufficient.
   const second=63*80+1;
   for(const name of names){
    const path=join(root,`${name}.json`),record=JSON.parse(readFileSync(path,'utf8'));
    record.grid[second]=name==='extended-reset'?['architecture',15,'wall-2',{pixelX:1,pixelY:0}]:['clipped',15,'wall-2',{pixelX:1,pixelY:0}];
    writeFileSync(path,JSON.stringify(record));
   }
   const disjoint=Buffer.alloc(80*64*4,255);disjoint[4]=0;disjoint[5]=0;disjoint[6]=0;
   writeFileSync(depthPath,disjoint);
   const mismatch=run();expect(mismatch.status).not.toBe(0);
   expect(JSON.parse(mismatch.stdout)).toMatchObject({rasterRecovered:1,clearToDepth:1,depthBackedRasterRecovered:0});
   rmSync(depthPath);expect(run().status).not.toBe(0);
   writeFileSync(depthPath,validDepth);
   for(const [i,name] of names.entries()){
    const path=join(root,`${name}.json`),record=JSON.parse(readFileSync(path,'utf8'));
    record.depthEncoding='float32-bits-rgba8-le';record.depthSampling='texelFetch-pixel-center';
    writeFileSync(path,JSON.stringify(record));
    const bytes=Buffer.alloc(80*64*4);for(let j=0;j<80*64;j++)bytes.writeFloatLE(i===1&&j===0?0.5:1,j*4);
    writeFileSync(join(root,`${name}-depth80x64.rgba`),bytes);
   }
   expect(run().status).toBe(0);
   const extendedDepth=join(root,'extended-reset-depth80x64.rgba');const bytes=readFileSync(extendedDepth);
   bytes.writeFloatLE(NaN,0);writeFileSync(extendedDepth,bytes);expect(run().status).not.toBe(0);
   bytes.writeFloatLE(0.5,0);writeFileSync(extendedDepth,bytes);
   const current=JSON.parse(readFileSync(extended,'utf8'));current.completion.frameId='stale';writeFileSync(extended,JSON.stringify(current));expect(run().status).not.toBe(0);
  } finally {rmSync(root,{recursive:true,force:true});}
 });
});
