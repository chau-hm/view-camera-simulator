import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {describe,expect,it} from 'vitest';
import {decodeRgb24,instrumentA2Renderer} from '../../../scripts/ground-glass-a2/instrumentation.mjs';

describe('A2 test-only depth observation',()=>{
  const renderer=readFileSync('src/render/GroundGlassRTT.tsx','utf8');
  const tap=readFileSync('scripts/ground-glass-a1/rtt-tap.txt','utf8');
  const sha=createHash('sha256').update(renderer).digest('hex');
  it('requires the declared current renderer and unique A1 anchors',()=>{
    const result=instrumentA2Renderer(renderer,sha,tap);
    expect(result).toContain('FRAMEBUFFER_ATTACHMENT_DEPTH_SIZE');
    expect(result).toContain('16777215.');
    expect(result).toContain('faceIndex:accepted.faceIndex');
    expect(()=>instrumentA2Renderer(renderer,'0'.repeat(64),tap)).toThrow(/identity/);
    expect(()=>instrumentA2Renderer(renderer,sha,tap.replace('        let depth = null;',''))).toThrow(/unique source slot/);
  });
  it('decodes full three-byte normalized depth',()=>{
    expect(decodeRgb24(0,0,0)).toBe(0);
    expect(decodeRgb24(255,255,255)).toBe(1);
    expect(decodeRgb24(0,0,1)).toBe(1/16777215);
  });
});
