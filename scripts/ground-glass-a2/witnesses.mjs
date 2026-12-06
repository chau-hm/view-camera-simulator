import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {join} from 'node:path';
import {DataUtils,NearestFilter} from 'three';
import {decodeRgb24,decodeFloat32Depth} from './instrumentation.mjs';

const [root, tag='reset-1']=process.argv.slice(2);
if(!root)throw Error('Usage: node witnesses.mjs <capture-directory> [tag]');
const o=JSON.parse(readFileSync(join(root,tag+'.json'),'utf8'));
if(o.attachmentDepthBits!==24 || !['rgb24-normalized','float32-bits-rgba8-le'].includes(o.depthEncoding) || (o.depthEncoding==='float32-bits-rgba8-le' && o.depthSampling!=='texelFetch-pixel-center') || o.grid.length!==5120 || o.cocPixelType!=='Uint16Array' || o.depthMinFilter!==NearestFilter || o.depthMagFilter!==NearestFilter || o.depthTextureWidth!==o.width || o.depthTextureHeight!==o.height)throw Error('Unsupported observation representation');
const depth=readFileSync(join(root,tag+'-depth80x64.rgba'));
if(depth.length!==80*64*4)throw Error('Malformed depth readback');
const bytes=gunzipSync(readFileSync(join(root,tag+'-coc.bin.gz')));
if(bytes.length!==o.cocWidth*o.cocHeight*8)throw Error('Malformed half-float CoC buffer');
const coc=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
const rows=o.grid.map((entry,index)=>{
 const row=Math.floor(index/80),col=index%80,di=((63-row)*80+col)*4;
 const witness=entry[3];if(!witness)throw Error('Missing pixel-centre ray');
 const ci=(witness.pixelY*o.cocWidth+witness.pixelX)*8;
 const rgba=[0,1,2,3].map(k=>DataUtils.fromHalfFloat(coc.getUint16(ci+2*k,true)));
 const sampled=o.depthEncoding==='float32-bits-rgba8-le' ? decodeFloat32Depth(depth,di) : null;
 if(sampled && (!Number.isFinite(sampled.depth) || sampled.depth<0 || sampled.depth>1))throw Error('Invalid sampled binary32 depth');
 return {row,col,kind:entry[0],name:entry[2]??null,...witness,normalizedDepth:sampled?.depth ?? decodeRgb24(depth[di],depth[di+1],depth[di+2]),sampledDepthBits:sampled?.bits ?? null,cocRgbaHalfFloat:rgba};
});
console.log(JSON.stringify({frameId:o.frameId,request:o.request,attachmentDepthBits:o.attachmentDepthBits,depthEncoding:o.depthEncoding,nearM:o.nearM,farM:o.farM,projection:o.projection,projectionInverse:o.projectionInverse,cameraWorld:o.cameraWorld,cocPixelType:o.cocPixelType,cocStorageMaxMm:o.cocStorageMaxMm,footprintStorageMaxMm:o.footprintStorageMaxMm,rows},null,2));
