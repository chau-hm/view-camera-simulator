import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { isAuditedCaptureSourceDiff } from '../../../scripts/ground-glass-a2/assess-pilot.mjs';
import { isAuditedTiltedActivationDiff } from '../../../scripts/ground-glass-a2/assess-tilted.mjs';

const common=['src/render','src/core','src/scenes','src/app','src/components','src/config','src/hooks','src/i18n','src/state','src/styles','src/types','src/ui','src/utils','src/index.css','src/main.tsx','public','index.html','package.json','package-lock.json','vite.config.ts','playwright.config.ts','vitest.config.ts','tsconfig.json','tsconfig.app.json','tsconfig.node.json'];
const a2=['scripts/ground-glass-a2/capture.mjs','scripts/ground-glass-a2/instrumentation.mjs','scripts/ground-glass-a2/precision-observer.mjs','scripts/ground-glass-a2/witnesses.mjs'];
const raw=(source:string,paths:string[])=>execFileSync('git',['diff','--raw','--no-abbrev','--no-renames','-z',source,'HEAD','--',...paths],{encoding:'utf8'});

// Bootstrap adds only the two reviewed Linux launchers to the original
// current-checkout diff. Pin their modes, paths and producer blob pairs.
function reviewedLauncherDiff(diff: string) {
  return diff
    .replace(':100644 100644 634c67f83790b4714c4f6d4b29d60e0db6afe713 4fcdc4dce90410764925358a88fb35de050daeef M\0scripts/ground-glass-a2/capture-tilted.mjs\0',
      ':100644 100644 634c67f83790b4714c4f6d4b29d60e0db6afe713 4629997af47efd6c23b8fa6fb2b99b2cdf063601 M\0scripts/ground-glass-a2/capture-tilted.mjs\0')
    .replace(':100644 100644 44b7cdb072f402ca635a49d75d004d5cc2398f0b fbe7d0c5755d0ed6b7b93a17af3a9bba9ad35dc4 M\0scripts/ground-glass-a2/capture.mjs\0',
      ':100644 100644 44b7cdb072f402ca635a49d75d004d5cc2398f0b 1ba2d58b027564134218e8af8b5a86a8227f649a M\0scripts/ground-glass-a2/capture.mjs\0');
}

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
  expect(isAuditedCaptureSourceDiff(resetSource,reviewedLauncherDiff(reset))).toBe(true);
  expect(isAuditedTiltedActivationDiff(tiltedSource,reviewedLauncherDiff(tilted))).toBe(true);
  expect(isAuditedCaptureSourceDiff(resetSource,reviewedLauncherDiff(reset+'x'))).toBe(false);
  expect(isAuditedTiltedActivationDiff(tiltedSource,reviewedLauncherDiff(tilted+'x'))).toBe(false);
  expect(isAuditedTiltedActivationDiff('0'.repeat(40),tilted)).toBe(false);
  const wrongLauncher = reset.replace('fbe7d0c5755d0ed6b7b93a17af3a9bba9ad35dc4', 'f'.repeat(40));
  expect(wrongLauncher).not.toBe(reset);
  expect(isAuditedCaptureSourceDiff(resetSource,reviewedLauncherDiff(wrongLauncher))).toBe(false);
  expect(isAuditedCaptureSourceDiff('0'.repeat(40),reviewedLauncherDiff(reset))).toBe(false);
 });
});

describe("A2 checkout preflight", () => {
  it.each(["remote", "missing", "commit", "tree", "missing blob", "blob"] as const)("fails closed on %s evidence", async (failure) => {
    // @ts-expect-error JavaScript preflight has no declaration
    const { prepareA2TestSources } = await import("../../../scripts/fetch-a2-test-sources.mjs");
    const source = "dc9f4983616e7b741e65f2c35fe01f9e8fd15908";
    const tree = "d2249c0e4e76c6bbfec498eb0f2bb4c0717b5050";
    const blob = "9fa26c68e6e6fdbd9026fb9a6410fa07c25eb892";
    const calls: string[][] = [];
    const run = (_command: string, args: string[]) => {
      calls.push(args);
      const [, action, ...rest] = args;
      if (action === "remote") return { status: 0, stdout: failure === "remote" ? "https://example.com/other.git" : "https://github.com/chau-hm/view-camera-simulator.git" };
      if (action === "fetch") return { status: 1, stdout: "" };
      if (rest.at(-1) === `${source}^{commit}`) return { status: failure === "missing" ? 1 : 0, stdout: failure === "commit" ? tree : source };
      if (rest.at(-1) === `${source}^{tree}`) return { status: 0, stdout: failure === "tree" ? source : tree };
      if (action === "cat-file") return { status: failure === "missing blob" ? 1 : 0, stdout: "blob" };
      return { status: 0, stdout: failure === "blob" ? source : blob };
    };
    const expected = {
      remote: /canonical origin required/, missing: /source unavailable/, commit: /commit mismatch/,
      tree: /tree mismatch/, "missing blob": /blob unavailable/, blob: /blob mismatch/,
    };
    expect(() => prepareA2TestSources({ run })).toThrow(expected[failure]);
    const fetches = calls.filter((args) => args[1] === "fetch");
    expect(fetches).toHaveLength(failure === "missing" ? 1 : 0);
    if (failure === "missing") expect(fetches[0]?.slice(-2)).toEqual(["https://github.com/chau-hm/view-camera-simulator.git", source]);
  });
});
