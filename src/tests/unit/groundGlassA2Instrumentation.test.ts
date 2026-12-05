import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {describe,expect,it} from 'vitest';
import {decodeRgb24,decodeFloat32Depth,instrumentA2Renderer} from '../../../scripts/ground-glass-a2/instrumentation.mjs';
import {decodeA2GpuPrecisionObserverCell} from '../../../scripts/ground-glass-a2/precision-observer.mjs';

describe('A2 test-only depth observation',()=>{
  const renderer=readFileSync('src/render/GroundGlassRTT.tsx','utf8');
  const tap=readFileSync('scripts/ground-glass-a1/rtt-tap.txt','utf8');
  const sha=createHash('sha256').update(renderer).digest('hex');
  it('requires the declared current renderer and unique A1 anchors',()=>{
    const result=instrumentA2Renderer(renderer,sha,tap);
    expect(result).toContain('FRAMEBUFFER_ATTACHMENT_DEPTH_SIZE');
    expect(result).toContain('floatBitsToUint(texelFetch');
    expect(result).toContain('rawContext.disable(rawContext.DITHER)');
    expect(result).toContain('faceIndex:accepted.faceIndex');
    expect(result).toContain('calculatePhysicalBlurFootprintFromWorldPosition(worldPos)');
    expect(result).toContain('footprint.majorRadiusMm');
    expect(result).toContain('footprint.minorRadiusMm');
    expect(result).toContain('test-owned-replay-of-production-physical-footprint-function');
    expect(result).toContain('"majorRadiusMm","minorRadiusMm"');
    expect(result).toContain('a2GpuObserver');
    expect(result).toContain('triangleWorldM:triangleWorld(accepted)');
    expect(()=>instrumentA2Renderer(renderer,'0'.repeat(64),tap)).toThrow(/identity/);
    expect(()=>instrumentA2Renderer(renderer,sha,tap.replace('        let depth = null;',''))).toThrow(/unique source slot/);
  });
  it('decodes full three-byte normalized depth',()=>{
    expect(decodeRgb24(0,0,0)).toBe(0);
    expect(decodeRgb24(255,255,255)).toBe(1);
    expect(decodeRgb24(0,0,1)).toBe(1/16777215);
  });
  it('decodes the exact little-endian binary32 representation and rejects truncated input',()=>{
    const bytes=new Uint8Array(8),view=new DataView(bytes.buffer);view.setFloat32(4,Math.fround(0.9999),true);
    expect(decodeFloat32Depth(bytes,4)).toEqual({bits:view.getUint32(4,true),depth:Math.fround(0.9999)});
    expect(decodeFloat32Depth(Uint8Array.from([0,0,128,63])).depth).toBe(1);
    expect(()=>decodeFloat32Depth(bytes,5)).toThrow(/Malformed/);
  });
  it('decodes optional pre-storage footprint axes at the retained top-left survey cell',()=>{
    const count=80*64;
    const channel=(index:number,value:number)=>{
      const bytes=Buffer.alloc(count*4);
      new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).setFloat32(index*4,value,true);
      return bytes.toString('base64');
    };
    const row=5,col=7,rasterIndex=(63-row)*80+col;
    const base={encoding:'float32-bits-rgba8-le',origin:'bottom-left',sampling:'texelFetch-pixel-center',width:80,height:64,
      worldX:channel(rasterIndex,-.1),worldY:channel(rasterIndex,.2),worldZ:channel(rasterIndex,9.5),signedCoCMm:channel(rasterIndex,.4)} as const;
    const observed=decodeA2GpuPrecisionObserverCell({...base,majorRadiusMm:channel(rasterIndex,.21),minorRadiusMm:channel(rasterIndex,.19)},row,col);
    expect(observed).toEqual({rasterIndex,worldPositionM:{x:Math.fround(-.1),y:Math.fround(.2),z:9.5},signedCoCDiameterMm:Math.fround(.4),majorRadiusMm:Math.fround(.21),minorRadiusMm:Math.fround(.19)});
    const historical=decodeA2GpuPrecisionObserverCell(base,row,col);
    expect(historical.majorRadiusMm).toBeUndefined();
    expect(historical.minorRadiusMm).toBeUndefined();
  });
  it('fails closed before launching the capture on an invalid or unreviewed source identity',()=>{
    const script='scripts/ground-glass-a2/capture.mjs';
    const invalid=spawnSync(process.execPath,[script,process.cwd(),'/tmp/a2-unreviewed','invalid','legacy'],{encoding:'utf8'});
    expect(invalid.status).not.toBe(0);
    expect(invalid.stderr).toMatch(/Usage/);
    const mismatch=spawnSync(process.execPath,[script,process.cwd(),'/tmp/a2-unreviewed','0'.repeat(64),'legacy'],{encoding:'utf8'});
    expect(mismatch.status).not.toBe(0);
    expect(mismatch.stderr).toMatch(/renderer source identity mismatch/);
  });
  it('refuses to interpret depth witnesses without a capture directory',()=>{
    const result=spawnSync(process.execPath,['scripts/ground-glass-a2/witnesses.mjs'],{encoding:'utf8'});
    expect(result.status).not.toBe(0);
    expect(result.stderr).toMatch(/Usage/);
  });
});
