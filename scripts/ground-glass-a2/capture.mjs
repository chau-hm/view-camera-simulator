import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdir,rm} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {injectUnique} from '../ground-glass-a1/source-injection.mjs';

// Adapt the tracked A1 orchestration without modifying its source or historical pins.
const [root,out,expectedSha,policy='legacy']=process.argv.slice(2);
if(!root||!out||!/^[a-f0-9]{64}$/.test(expectedSha||'')||!['legacy','extended','transition'].includes(policy)) throw Error('Usage: node scripts/ground-glass-a2/capture.mjs <root> <output> <reviewed-renderer-sha256> [legacy|extended|transition]');
const useSwiftShader=process.env.A2_CURRENT_SOFTWARE_WEBGL==='1';
if(process.env.A2_CURRENT_SOFTWARE_WEBGL!==undefined&&process.env.A2_CURRENT_SOFTWARE_WEBGL!=='1')throw Error('A2_CURRENT_SOFTWARE_WEBGL must be unset or 1');
if(useSwiftShader && process.platform!=='linux' && !(process.platform==='darwin' && process.arch==='arm64')) {
  throw Error('A2_CURRENT_SOFTWARE_WEBGL=1 requires Linux or Darwin arm64');
}
const a1=resolve(root,'scripts/ground-glass-a1');const a2=resolve(root,'scripts/ground-glass-a2');
const a2ProducerDigests=Object.fromEntries(await Promise.all(['capture.mjs','instrumentation.mjs','precision-observer.mjs'].map(async name=>[name,createHash('sha256').update(await readFile(resolve(a2,name))).digest('hex')])));
const renderer=await readFile(resolve(root,'src/render/GroundGlassRTT.tsx'));
if(createHash('sha256').update(renderer).digest('hex')!==expectedSha)throw Error('A2 renderer source identity mismatch');
let script=await readFile(resolve(a1,'capture.mjs'),'utf8');
script=injectUnique(script,'import { makePixelProvenance } from "./pixel-provenance.mjs";',`import { makePixelProvenance } from ${JSON.stringify(pathToFileURL(resolve(a1,'pixel-provenance.mjs')).href)};`);
script=injectUnique(script,'import { instrumentRenderer, requireReviewedRenderer } from "./source-injection.mjs";',`import { instrumentA2Renderer } from ${JSON.stringify(pathToFileURL(resolve(a2,'instrumentation.mjs')).href)};`);
script=injectUnique(script,'requireReviewedRenderer(sourceBytes);',`const a2RendererSha = ${JSON.stringify(expectedSha)};`);
script=injectUnique(script,'code = instrumentRenderer(code, tap);','code = instrumentA2Renderer(code, a2RendererSha, tap);');
if(useSwiftShader) {
  script=injectUnique(script,'const launchArgs = ["--use-angle=metal","--enable-unsafe-swiftshader"];','const launchArgs = ["--use-angle=swiftshader","--enable-unsafe-swiftshader"];');
  // Standalone expect uses 5 s independently of page.setDefaultTimeout.
  // Match the GPU tap's bounded wait at startup and in settle().
  const matcher='await expect(rtt).toHaveAttribute("data-frame-result-status","completed"';
  for(const indent of ['  ','    ']) {
    const slot='\n'+indent+matcher;
    script=injectUnique(script,slot+');',slot+',{timeout:35_000});');
  }
}
script=script.replaceAll('new URL("./rtt-tap.txt", import.meta.url)',`new URL(${JSON.stringify(pathToFileURL(resolve(a1,'rtt-tap.txt')).href)})`);
script=script.replaceAll('new URL("./" + file, import.meta.url)',`new URL("./" + file, ${JSON.stringify(pathToFileURL(resolve(a1,'capture.mjs')).href)})`);
script=injectUnique(script,'const url="/simulator/free/architecture-foreground?rttDiagnostics=1&dofProfiling=1"',`const url="/simulator/free/architecture-foreground?rttDiagnostics=1&dofProfiling=1&a2Extent=${policy==='extended'?'extended':'legacy'}"`);
// Bind every saved frame to the effective host policy and current renderer clip.
script=injectUnique(script,'  async function probe(tag,grid=false){',`  let a2ExpectedPolicy=${JSON.stringify(policy==='extended'?'extended':'legacy')};
  async function probe(tag,grid=false){`);
script=injectUnique(script,'    const {raw,final,coc,depth,...data}=result;',`    if(ui["data-rtt-render-extent-policy"]!==a2ExpectedPolicy || result.completion?.request?.requestId!==result.request?.requestId || result.completion?.frameId!==result.frameId || result.completion?.status!=="completed" || result.completion?.request?.effectiveRenderExtentPolicyIdentity!==result.request?.effectiveRenderExtentPolicyIdentity || Number(ui["data-rtt-camera-near-world"])!==result.nearM || Number(ui["data-rtt-camera-far-world"])!==result.farM) throw Error("A2 effective policy or capture provenance mismatch");
    const {raw,final,coc,depth,...data}=result;`);
const sequence=policy === 'transition' ? `  await probe("legacy-reset",true);
  const priorId=await rtt.getAttribute("data-frame-request-id");
  await page.evaluate(()=>{const u=new URL(location.href);u.searchParams.set("a2Extent","extended");history.pushState({},"",u);dispatchEvent(new PopStateEvent("popstate"));});
  a2ExpectedPolicy="extended";
  await expect(rtt).toHaveAttribute("data-rtt-render-extent-policy","extended",{timeout:35000});
  await expect.poll(()=>rtt.getAttribute("data-frame-request-id"),{timeout:35000}).not.toBe(priorId);
  await probe("extended-reset",true);
  const extendedId=await rtt.getAttribute("data-frame-request-id");
  await page.evaluate(()=>{const u=new URL(location.href);u.searchParams.set("a2Extent","legacy");history.pushState({},"",u);dispatchEvent(new PopStateEvent("popstate"));});
  a2ExpectedPolicy="legacy";
  await expect(rtt).toHaveAttribute("data-rtt-render-extent-policy","legacy",{timeout:35000});
  await expect.poll(()=>rtt.getAttribute("data-frame-request-id"),{timeout:35000}).not.toBe(extendedId);
  await probe("legacy-return-reset",true);` : `  await probe("reset-1",true);`;
const opticalReferences=policy === 'transition' ? `
  await setStep("Focus distance",3500);
  await probe("accuracy-background-3500",true);
  await setStep("Focus distance",12500);
  await probe("accuracy-foreground-12500",true);` : '';
script=injectUnique(script,'  await setStep("Rise",20);',`${sequence}${opticalReferences}
  await setStep("Rise",20);`);
script=injectUnique(script,'...data,ui,acceptedUi,cameraState,url:page.url(),seed,browser:browser.version(),launchArgs,producerDigests,',`...data,ui,acceptedUi,cameraState,url:page.url(),seed,browser:browser.version(),launchArgs,producerDigests,a2CaptureRendererSha:a2RendererSha,a2Policy:${JSON.stringify(policy)},a2ExecutionBackend:${JSON.stringify(useSwiftShader?process.platform+'-swiftshader-webgl2':'host-default-webgl2')},a2ProducerDigests:${JSON.stringify(a2ProducerDigests)},`);
const dir=resolve(root,'.dream-loop/research/a2-generated');await mkdir(dir,{recursive:true});const file=resolve(dir,`capture-${process.pid}.mjs`);await writeFile(file,script);
try {const child=spawn(process.execPath,[file,root,out,'final-historical','matched'],{stdio:'inherit',env:process.env});const code=await new Promise((done,reject)=>{child.on('error',reject);child.on('exit',done);});if(code!==0)throw Error(`A2 capture failed: ${code}`);} finally {await rm(file,{force:true});}
