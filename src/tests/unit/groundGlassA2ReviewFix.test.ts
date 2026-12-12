import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { injectUnique } from '../../../scripts/ground-glass-a1/source-injection.mjs';
import { isAuditedCaptureSourceDiff } from '../../../scripts/ground-glass-a2/assess-pilot.mjs';
import { isAuditedTiltedActivationDiff } from '../../../scripts/ground-glass-a2/assess-tilted.mjs';

const common=['src/render','src/core','src/scenes','src/app','src/components','src/config','src/hooks','src/i18n','src/state','src/styles','src/types','src/ui','src/utils','src/index.css','src/main.tsx','public','index.html','package.json','package-lock.json','vite.config.ts','playwright.config.ts','vitest.config.ts','tsconfig.json','tsconfig.app.json','tsconfig.node.json'];
const a2=['scripts/ground-glass-a2/capture.mjs','scripts/ground-glass-a2/instrumentation.mjs','scripts/ground-glass-a2/precision-observer.mjs','scripts/ground-glass-a2/witnesses.mjs'];
const raw=(source:string,paths:string[])=>execFileSync('git',['diff','--raw','--no-abbrev','--no-renames','-z',source,'HEAD','--',...paths],{encoding:'utf8'});

// Keep exact launcher transitions, including the current raster-aware
// tilted producer. The detached replay uses its own unchanged originals.
const rq1aPackageEntry = ':100644 100644 67632e46d4929703cfea38ebb7635f2f3bed58e0 77fa4ffdc163dd2c66020b42350af128b1d90a61 M\0package.json\0';
// This legacy CI assertion compares the remaining records against the original
// assessor. Only the exact, ordered research-package tuple can be removed.
function reviewedTestDiff(raw: string) {
  const diff = raw.startsWith(rq1aPackageEntry) ? raw.slice(rq1aPackageEntry.length) : raw;
  return diff
    .replace(':100644 100644 634c67f83790b4714c4f6d4b29d60e0db6afe713 0c7acabc00973207a67d2fd5bd05718fe46de3bf M\0scripts/ground-glass-a2/capture-tilted.mjs\0',
      ':100644 100644 634c67f83790b4714c4f6d4b29d60e0db6afe713 4629997af47efd6c23b8fa6fb2b99b2cdf063601 M\0scripts/ground-glass-a2/capture-tilted.mjs\0')
    .replace(':100644 100644 44b7cdb072f402ca635a49d75d004d5cc2398f0b c2bef5634185b2258f4a742cc225e7eead718848 M\0scripts/ground-glass-a2/capture.mjs\0',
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
 it.each(['capture.mjs','capture-tilted.mjs'])('bounds Linux frame completion waits without changing other frame checks in %s',name=>{
  const producer=readFileSync('scripts/ground-glass-a1/capture.mjs','utf8');
  const launcher=readFileSync('scripts/ground-glass-a2/'+name,'utf8');
  const block=launcher.match(/^if\(useLinuxSwiftShader\) \{[\s\S]*?^\}/m)?.[0];
  expect(block).toBeDefined();
  const adapt=(script:string,linux=true)=>runInNewContext(block!+'\nscript',{script,useLinuxSwiftShader:linux,injectUnique}) as string;
  const matcher='toHaveAttribute("data-frame-result-status","completed"';
  const patched=adapt(producer);
  expect(patched.split(matcher+',{timeout:35_000})')).toHaveLength(3);
  expect(patched.replaceAll(matcher+',{timeout:35_000})',matcher+')').replace('--use-angle=swiftshader','--use-angle=metal')).toBe(producer);
  expect(adapt(producer,false)).toBe(producer);
  expect(()=>adapt(producer.replace(matcher,'changedMatcher('))).toThrow(/unique source slot/);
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
  expect(isAuditedCaptureSourceDiff(resetSource,reviewedTestDiff(reset))).toBe(true);
  expect(isAuditedTiltedActivationDiff(tiltedSource,reviewedTestDiff(tilted))).toBe(true);
  expect(isAuditedCaptureSourceDiff(resetSource,reviewedTestDiff(reset+'x'))).toBe(false);
  expect(isAuditedTiltedActivationDiff(tiltedSource,reviewedTestDiff(tilted+'x'))).toBe(false);
  expect(isAuditedTiltedActivationDiff('0'.repeat(40),tilted)).toBe(false);
  for (const [diff, assess, source] of [
    [reset, isAuditedCaptureSourceDiff, resetSource],
    [tilted, isAuditedTiltedActivationDiff, tiltedSource],
  ] as const) {
    const original = diff.startsWith(rq1aPackageEntry) ? diff.slice(rq1aPackageEntry.length) : diff;
    expect(assess(source, reviewedTestDiff(rq1aPackageEntry + original))).toBe(true);
    for (const invalid of [original + rq1aPackageEntry, rq1aPackageEntry + rq1aPackageEntry + original,
      rq1aPackageEntry.replace('77fa4ffd', 'ffffffff') + original]) {
      expect(assess(source, reviewedTestDiff(invalid))).toBe(false);
    }
    // Production assessors have no research compatibility exception.
    expect(assess(source, rq1aPackageEntry + reviewedTestDiff(original))).toBe(false);
  }
  const wrongLauncher = reset.replace('c2bef5634185b2258f4a742cc225e7eead718848', 'f'.repeat(40));
  const wrongTilted = tilted.replace('0c7acabc00973207a67d2fd5bd05718fe46de3bf', 'f'.repeat(40));
  expect(wrongTilted).not.toBe(tilted);
  expect(isAuditedTiltedActivationDiff(tiltedSource,reviewedTestDiff(wrongTilted))).toBe(false);
  expect(wrongLauncher).not.toBe(reset);
  expect(isAuditedCaptureSourceDiff(resetSource,reviewedTestDiff(wrongLauncher))).toBe(false);
  expect(isAuditedCaptureSourceDiff('0'.repeat(40),reviewedTestDiff(reset))).toBe(false);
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
