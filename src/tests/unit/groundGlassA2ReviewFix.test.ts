import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { isAuditedCaptureSourceDiff } from '../../../scripts/ground-glass-a2/assess-pilot.mjs';
import { isAuditedTiltedActivationDiff } from '../../../scripts/ground-glass-a2/assess-tilted.mjs';

const common=['src/render','src/core','src/scenes','src/app','src/components','src/config','src/hooks','src/i18n','src/state','src/styles','src/types','src/ui','src/utils','src/index.css','src/main.tsx','public','index.html','package.json','package-lock.json','vite.config.ts','playwright.config.ts','vitest.config.ts','tsconfig.json','tsconfig.app.json','tsconfig.node.json'];
const a2=['scripts/ground-glass-a2/capture.mjs','scripts/ground-glass-a2/instrumentation.mjs','scripts/ground-glass-a2/precision-observer.mjs','scripts/ground-glass-a2/witnesses.mjs'];
const raw=(source:string,paths:string[])=>execFileSync('git',['diff','--raw','--no-abbrev','--no-renames','-z',source,'HEAD','--',...paths],{encoding:'utf8'});

describe('A2 integrated capture review fixes',()=>{
 it.each(['capture.mjs','capture-tilted.mjs'])('rejects a mislabeled actual frame in %s',name=>{
  const source=readFileSync(`scripts/ground-glass-a2/${name}`,'utf8');
  expect(source).toContain('set("a2Extent","legacy")');
  expect(source).toContain('set("a2Extent","extended")');
  expect(source).not.toContain('delete("a2Extent")');
  const guard=source.match(/if\(ui\["data-rtt-render-extent-policy"\][^\n]+throw Error\("A2 effective policy or capture provenance mismatch"\);/)?.[0];
  expect(guard).toBeTruthy();
  const ui={'data-rtt-render-extent-policy':'legacy','data-rtt-camera-near-world':'0.01','data-rtt-camera-far-world':'13.53'};
  const result={request:{requestId:'r'},completion:{request:{requestId:'r'},frameId:'f',status:'completed'},frameId:'f',nearM:.01,farM:13.53};
  expect(()=>runInNewContext(guard!,{ui,result,a2ExpectedPolicy:'legacy'})).not.toThrow();
  expect(()=>runInNewContext(guard!,{ui:{...ui,'data-rtt-render-extent-policy':'extended'},result,a2ExpectedPolicy:'legacy'})).toThrow();
  expect(()=>runInNewContext(guard!,{ui,result:{...result,completion:{...result.completion,frameId:'stale'}},a2ExpectedPolicy:'legacy'})).toThrow();
  const url=new URL('https://example.test/?seed=284719&sv=1&a2Extent=extended');url.searchParams.set('a2Extent','legacy');
  expect([url.searchParams.get('seed'),url.searchParams.get('sv'),url.searchParams.get('a2Extent')]).toEqual(['284719','1','legacy']);
 });
 it('uses explicit initial legacy and extended URLs',()=>{
  const neutral=readFileSync('scripts/ground-glass-a2/capture.mjs','utf8');
  const tilted=readFileSync('scripts/ground-glass-a2/capture-tilted.mjs','utf8');
  expect(neutral).toContain("&a2Extent=${policy==='extended'?'extended':'legacy'}");
  expect(tilted).toContain('dofProfiling=1&a2Extent=legacy');
 });
 it('accepts only the exact integrated source sets',()=>{
  const resetSource='dc9f4983616e7b741e65f2c35fe01f9e8fd15908',tiltedSource='6b95c8d15efd03cea603de8ae27887f9c765edd0';
  const reset=raw(resetSource,[...common,...a2,'scripts/ground-glass-a1','src/tests/e2e/helpers/groundGlassA1Frame.ts']);
  const tilted=raw(tiltedSource,[...common,...a2,'scripts/ground-glass-a2/capture-tilted.mjs','scripts/ground-glass-a1/capture.mjs','scripts/ground-glass-a1/assess.mjs','scripts/ground-glass-a1/source-injection.mjs','scripts/ground-glass-a1/rtt-tap.txt','scripts/ground-glass-a1/pixel-provenance.mjs','src/tests/e2e/helpers/groundGlassA1Frame.ts']);
  expect(isAuditedCaptureSourceDiff(resetSource,reset)).toBe(true);
  expect(isAuditedTiltedActivationDiff(tiltedSource,tilted)).toBe(true);
  expect(isAuditedCaptureSourceDiff(resetSource,reset+'x')).toBe(false);
  expect(isAuditedTiltedActivationDiff(tiltedSource,tilted+'x')).toBe(false);
  expect(isAuditedTiltedActivationDiff('0'.repeat(40),tilted)).toBe(false);
  expect(isAuditedCaptureSourceDiff('0'.repeat(40),reset)).toBe(false);
 });
});
