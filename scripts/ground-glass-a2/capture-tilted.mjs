import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdir,rm} from 'node:fs/promises';
import {spawn,spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {injectUnique} from '../ground-glass-a1/source-injection.mjs';

// Keep the accepted neutral capture producer and its source pins unchanged.
// This separately identified wrapper reuses its Playwright and pixel pipeline.
const [root,out,expectedSha,mode='capture']=process.argv.slice(2);
if(!root||!out||!/^[a-f0-9]{64}$/.test(expectedSha||'')||!['capture','dry-run'].includes(mode)) {
  throw Error('Usage: node scripts/ground-glass-a2/capture-tilted.mjs <root> <output> <reviewed-renderer-sha256> [capture|dry-run]');
}
const useSwiftShader=process.env.A2_CURRENT_SOFTWARE_WEBGL==='1';
if(process.env.A2_CURRENT_SOFTWARE_WEBGL!==undefined&&process.env.A2_CURRENT_SOFTWARE_WEBGL!=='1')throw Error('A2_CURRENT_SOFTWARE_WEBGL must be unset or 1');
if(useSwiftShader && process.platform!=='linux' && !(process.platform==='darwin' && process.arch==='arm64')) {
  throw Error('A2_CURRENT_SOFTWARE_WEBGL=1 requires Linux or Darwin arm64');
}

const a1=resolve(root,'scripts/ground-glass-a1');
const a2=resolve(root,'scripts/ground-glass-a2');
const wrapperPath=resolve(a2,'capture-tilted.mjs');
if(resolve(fileURLToPath(import.meta.url))!==wrapperPath) {
  throw Error('Run the tilted capture wrapper from the supplied source root');
}
const a2ProducerDigests=Object.fromEntries(await Promise.all(
  ['capture-tilted.mjs','raster-tap.mjs','raster-observer.mjs','instrumentation.mjs','precision-observer.mjs'].map(async name=>[
    name,createHash('sha256').update(await readFile(resolve(a2,name))).digest('hex'),
  ]),
));
const renderer=await readFile(resolve(root,'src/render/GroundGlassRTT.tsx'));
if(createHash('sha256').update(renderer).digest('hex')!==expectedSha) {
  throw Error('A2 renderer source identity mismatch');
}

let script=await readFile(resolve(a1,'capture.mjs'),'utf8');
script=injectUnique(script,
  'import { makePixelProvenance } from "./pixel-provenance.mjs";',
  `import { makePixelProvenance } from ${JSON.stringify(pathToFileURL(resolve(a1,'pixel-provenance.mjs')).href)};`,
);
script=injectUnique(script,
  'import { instrumentRenderer, requireReviewedRenderer } from "./source-injection.mjs";',
  `import { addRasterTap } from ${JSON.stringify(pathToFileURL(resolve(a2,'raster-tap.mjs')).href)};\nimport { instrumentA2Renderer } from ${JSON.stringify(pathToFileURL(resolve(a2,'instrumentation.mjs')).href)};`,
);
script=injectUnique(script,'requireReviewedRenderer(sourceBytes);',`const a2RendererSha = ${JSON.stringify(expectedSha)};`);
script=injectUnique(script,'code = instrumentRenderer(code, tap);','code = addRasterTap(instrumentA2Renderer(code, a2RendererSha, tap));');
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
// The raster profile requires SwiftShader on local recaptures too.
if(!useSwiftShader) {
  script=injectUnique(script,'--use-angle=metal','--use-angle=swiftshader');
}
script=script.replaceAll('new URL("./rtt-tap.txt", import.meta.url)',
  `new URL(${JSON.stringify(pathToFileURL(resolve(a1,'rtt-tap.txt')).href)})`);
script=script.replaceAll('new URL("./" + file, import.meta.url)',
  `new URL("./" + file, ${JSON.stringify(pathToFileURL(resolve(a1,'capture.mjs')).href)})`);
script=injectUnique(script,'const url="/simulator/free/architecture-foreground?rttDiagnostics=1&dofProfiling=1"', 'const url="/simulator/free/architecture-foreground?rttDiagnostics=1&dofProfiling=1&a2Extent=legacy"');
script=injectUnique(script,'  async function probe(tag,grid=false){',`  let a2ExpectedPolicy="legacy";
  async function probe(tag,grid=false){`);
script=injectUnique(script,'    const {raw,final,coc,depth,...data}=result;',`    if(ui["data-rtt-render-extent-policy"]!==a2ExpectedPolicy || result.completion?.request?.requestId!==result.request?.requestId || result.completion?.frameId!==result.frameId || result.completion?.status!=="completed" || result.completion?.request?.effectiveRenderExtentPolicyIdentity!==result.request?.effectiveRenderExtentPolicyIdentity || Number(ui["data-rtt-camera-near-world"])!==result.nearM || Number(ui["data-rtt-camera-far-world"])!==result.farM) throw Error("A2 effective policy or capture provenance mismatch");
    const {raw,final,coc,depth,...data}=result;
    if (grid) {
      const {geometry,...raster}=data.a2Raster;
      const geometrySha256=createHash("sha256").update(geometry).digest("hex");
      // Retain the common mounted inventory once. Every frame independently binds it.
      if(tag==="tilted-stress-legacy")await writeFile(resolve(output,"raster-geometry.json"),geometry);
      const observerSha256=createHash("sha256").update(JSON.stringify(data.a2GpuObserver)).digest("hex");
      data.a2Raster={...raster,geometrySha256,observerSha256};
    }`);
const matchedTiltedSequence=`  async function setA2ExtentPolicy(policy){
    const previousRequestId=await rtt.getAttribute("data-frame-request-id");
    await page.evaluate(policy=>{
      const url=new URL(location.href);
      if(policy==="extended")url.searchParams.set("a2Extent","extended");
      else if(policy==="legacy")url.searchParams.set("a2Extent","legacy");
      else throw new Error("Unsupported A2 extent policy "+policy);
      history.pushState({},"",url);
      dispatchEvent(new PopStateEvent("popstate"));
    },policy);
    a2ExpectedPolicy=policy;
    await expect(rtt).toHaveAttribute("data-rtt-render-extent-policy",policy,{timeout:35000});
    await expect.poll(()=>rtt.getAttribute("data-frame-request-id"),{timeout:35000}).not.toBe(previousRequestId);
    await settle();
  }
  await expect(rtt).toHaveAttribute("data-rtt-render-extent-policy","legacy");
  await probe("tilted-stress-legacy",true);
  await setA2ExtentPolicy("extended");
  await probe("tilted-stress-extended",true);
  await setA2ExtentPolicy("legacy");
  await setStep("Tilt",2);
  await setStep("Focus distance",6830);
  await expect(rtt).toHaveAttribute("data-rtt-render-extent-policy","legacy");
  await probe("tilted-calibrated-legacy",true);
  await setA2ExtentPolicy("extended");
  await expect(rtt).toHaveAttribute("data-rtt-render-extent-policy","extended");
  await probe("tilted-calibrated-extended",true);
  await setA2ExtentPolicy("legacy");`;
script=injectUnique(script,
  'for(let i=1;i<=1;i++)await probe("stress-"+i,process.env.A1_GRID === "1");',
  matchedTiltedSequence,
);
script=injectUnique(script,
  '...data,ui,acceptedUi,cameraState,url:page.url(),seed,browser:browser.version(),launchArgs,producerDigests,',
  `...data,ui,acceptedUi,cameraState,url:page.url(),seed,browser:browser.version(),launchArgs,producerDigests,a2CaptureRendererSha:a2RendererSha,a2CaptureEntrypoint:"capture-tilted.mjs",a2CaptureVariant:"matched-tilted-v1",a2Policy:acceptedUi["data-rtt-render-extent-policy"],a2ExecutionBackend:${JSON.stringify(useSwiftShader?process.platform+'-swiftshader-webgl2':'local-swiftshader-webgl2')},a2ProducerDigests:${JSON.stringify(a2ProducerDigests)},`,
);

const requiredTags=[
  'tilted-stress-legacy','tilted-stress-extended',
  'tilted-calibrated-legacy','tilted-calibrated-extended',
];
for(const tag of requiredTags) {
  if(!script.includes(`await probe(${JSON.stringify(tag)},true);`)) {
    throw Error(`Generated capture is missing required grid observation ${tag}`);
  }
}

const generatedDirectory=resolve(root,'.dream-loop/research/a2-generated');
await mkdir(generatedDirectory,{recursive:true});
const generatedPath=resolve(generatedDirectory,`capture-tilted-${process.pid}.mjs`);
await writeFile(generatedPath,script);
try {
  if(mode==='dry-run') {
    const check=spawnSync(process.execPath,['--check',generatedPath],{encoding:'utf8'});
    if(check.status!==0)throw Error(`Generated tilted capture failed syntax check: ${check.stderr||check.stdout}`);
    console.log(JSON.stringify({
      dryRun:true,
      wrapperSha256:a2ProducerDigests['capture-tilted.mjs'],
      rendererSha256:expectedSha,
      a2ProducerDigests,
      observations:requiredTags,
      policyOrder:['legacy','extended','legacy','extended','legacy'],
      generatedSyntax:'valid',
    },null,2));
  } else {
    const child=spawn(process.execPath,[generatedPath,root,out,'final-historical','matched'],{stdio:'inherit',env:process.env});
    const code=await new Promise((done,reject)=>{child.on('error',reject);child.on('exit',done);});
    if(code!==0)throw Error(`A2 tilted capture failed: ${code}`);
  }
} finally {
  await rm(generatedPath,{force:true});
}
