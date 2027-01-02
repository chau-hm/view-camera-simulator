import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { authenticateA2HistoricalProfile } from '../../../scripts/ground-glass-a2/historical-profile.mjs';
import { injectUnique } from '../../../scripts/ground-glass-a1/source-injection.mjs';
import { isAuditedCaptureSourceDiff } from '../../../scripts/ground-glass-a2/assess-pilot.mjs';
import { isAuditedTiltedActivationDiff } from '../../../scripts/ground-glass-a2/assess-tilted.mjs';

const common=['src/render','src/core','src/scenes','src/app','src/components','src/config','src/hooks','src/i18n','src/state','src/styles','src/types','src/ui','src/utils','src/index.css','src/main.tsx','public','index.html','package.json','package-lock.json','vite.config.ts','playwright.config.ts','vitest.config.ts','tsconfig.json','tsconfig.app.json','tsconfig.node.json'];
const a2=['scripts/ground-glass-a2/capture.mjs','scripts/ground-glass-a2/instrumentation.mjs','scripts/ground-glass-a2/precision-observer.mjs','scripts/ground-glass-a2/witnesses.mjs'];
const raw=(source:string,reviewed:string,paths:string[])=>execFileSync('git',['--no-replace-objects','diff','--raw','--no-abbrev','--no-renames','-z',source,reviewed,'--',...paths],{encoding:'utf8'});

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
 it.each(['capture.mjs','capture-tilted.mjs'])('bounds software frame completion waits without changing other frame checks in %s',name=>{
  const producer=readFileSync('scripts/ground-glass-a1/capture.mjs','utf8');
  const launcher=readFileSync('scripts/ground-glass-a2/'+name,'utf8');
  const selection=launcher.match(/^const useSwiftShader=[\s\S]*?^\}/m)?.[0];
  const backend=launcher.match(/a2ExecutionBackend:\$\{JSON.stringify\(([^)]+)\)\}/)?.[1];
  expect(selection && backend).toBeTruthy();
  const select=(platform:string,arch:string)=>runInNewContext(selection!+'\n'+backend,{
    process:{platform,arch,env:{A2_CURRENT_SOFTWARE_WEBGL:'1'}},
  });
  expect(select('darwin','arm64')).toBe('darwin-swiftshader-webgl2');
  expect(select('linux','x64')).toBe('linux-swiftshader-webgl2');
  expect(()=>select('darwin','x64')).toThrow(/requires Linux or Darwin arm64/);
  const block=launcher.match(/^if\(useSwiftShader\) \{[\s\S]*?^\}/m)?.[0];
  expect(block).toBeDefined();
  const adapt=(script:string,useSwiftShader=true)=>runInNewContext(block!+'\nscript',{script,useSwiftShader,injectUnique}) as string;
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
 it('authenticates the original producer diffs in the detached historical context',()=>{
  const { source: reviewed, resetProducer: resetSource, tiltedProducer: tiltedSource } = authenticateA2HistoricalProfile();
  const reset=raw(resetSource,reviewed,[...common,...a2,'scripts/ground-glass-a1','src/tests/e2e/helpers/groundGlassA1Frame.ts']);
  const tilted=raw(tiltedSource,reviewed,[...common,...a2,'scripts/ground-glass-a2/capture-tilted.mjs','scripts/ground-glass-a1/capture.mjs','scripts/ground-glass-a1/assess.mjs','scripts/ground-glass-a1/source-injection.mjs','scripts/ground-glass-a1/rtt-tap.txt','scripts/ground-glass-a1/pixel-provenance.mjs','src/tests/e2e/helpers/groundGlassA1Frame.ts']);
  const packageChange = ':100644 100644 67632e46d4929703cfea38ebb7635f2f3bed58e0 77fa4ffdc163dd2c66020b42350af128b1d90a61 M\0package.json\0';
  for (const [diff, assess, source, launcherPath] of [
    [reset, isAuditedCaptureSourceDiff, resetSource, 'capture.mjs'],
    [tilted, isAuditedTiltedActivationDiff, tiltedSource, 'capture-tilted.mjs'],
  ] as const) {
    expect(assess(source, diff)).toBe(true);
    expect(assess('0'.repeat(40), diff)).toBe(false);
    const launcher = 'scripts/ground-glass-a2/' + launcherPath;
    const original = execFileSync('git', ['rev-parse', reviewed + ':' + launcher], { encoding: 'utf8' }).trim();
    const wrongLauncher = ':100644 100644 ' + original + ' ' + 'f'.repeat(40) + ' M\0' + launcher + '\0' + diff;
    const wrongSurface = diff.replace('c781b01a', 'ffffffff');
    expect(wrongSurface).not.toBe(diff);
    for (const invalid of [wrongSurface, wrongLauncher, diff + 'x', packageChange + diff, diff + packageChange,
      packageChange + packageChange + diff, packageChange.replace('77fa4ffd', 'ffffffff') + diff]) {
      expect(assess(source, invalid)).toBe(false);
    }
  }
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
