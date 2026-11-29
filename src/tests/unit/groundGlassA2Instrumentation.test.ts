import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {describe,expect,it} from 'vitest';
import {decodeRgb24,decodeFloat32Depth,instrumentA2Renderer} from '../../../scripts/ground-glass-a2/instrumentation.mjs';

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
