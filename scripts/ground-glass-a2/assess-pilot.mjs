import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {gunzipSync} from 'node:zlib';
import {evaluateCapturedResetCell} from './assess-reset.mjs';
import {evaluateResetTransition} from './assess-transition.mjs';
import {evaluatePixelProvenance} from '../ground-glass-a1/pixel-provenance.mjs';

const ROLES=Object.freeze([
 {id:'legacy-common',tag:'legacy-reset',row:32,col:40,policy:'legacy',focus:9490,kind:'hero',name:'architecture-foreground-front-glazing'},
 {id:'extended-common',tag:'extended-reset',row:32,col:40,policy:'extended',focus:9490,kind:'hero',name:'architecture-foreground-front-glazing'},
 {id:'extended-recovered',tag:'extended-reset',row:21,col:5,policy:'extended',focus:9490,kind:'architecture',name:'courtyard-building-east-return-courtyard-stone-coping'},
 {id:'strong-background',tag:'accuracy-background-3500',row:32,col:40,policy:'legacy',focus:3500,kind:'hero',name:'architecture-foreground-front-glazing',minDiameterPx:1,sign:1},
 {id:'foreground',tag:'accuracy-foreground-12500',row:46,col:34,policy:'legacy',focus:12500,kind:'forecourt',name:'architecture-foreground-forecourt-building-curb',sign:-1},
]);
// Fixed reviewed SHA-256 references from the prior 175-entry archive; never derive expectations from candidate observations.
const RETAINED_SHA256=Object.freeze({
 'accuracy-background-3500-coc.bin.gz':'92fa68b4d6fe171346c9030577a410cb4fc31596a8c7b82a7dfd3ac604882544',
 'accuracy-background-3500-depth80x64.rgba':'5675820b41e74ccbd9c25adeaf9d0a409036cef016cb8c11a7407571b905b3fc',
 'accuracy-background-3500.json':'1d076d0f47c26dce45ac6d516ebe053a2fe30dd637baefff9292a79129cbd7ca',
 'accuracy-foreground-12500-coc.bin.gz':'c2ca6e36724c3796d3f115cb21940647a60c5e52c57960e993d470128f1bb729',
 'accuracy-foreground-12500-depth80x64.rgba':'232e1761f58139c0568a5f69528de487e3f955de52d6bccae89ae541cf721a83',
 'accuracy-foreground-12500.json':'be759421ea6f5ef6fcb46bd5e523e82071e3198af69f7e2d6374ef3df8cf7c85',
 'extended-reset-coc.bin.gz':'7068a10c8308547108cb5d0349a67db9182f0adef3917ea153916932e8392fe3',
 'extended-reset-depth80x64.rgba':'64b553dc4b74591ca74348657c03420ab72b3003fe269b74859ddf4262702806',
 'extended-reset.json':'00287aee197936ee7a26d289387a2d3f51aa4a05c3f5f713e9961f3067d7cc66',
 'legacy-reset-coc.bin.gz':'ef592f764105aab0df832f1f2a98f60de727196bf409e05e7522e214799c031a',
 'legacy-reset-depth80x64.rgba':'4f492c8f8952760160de001fd6c0ee10eeaaea262c5aae829eb2a358381bcca6',
 'legacy-reset.json':'f13e67ccb6d8dd5a9f786545b8552a2f1963223f795d7aeca21a7ed8bc6fe344',
 'legacy-return-reset-coc.bin.gz':'ef592f764105aab0df832f1f2a98f60de727196bf409e05e7522e214799c031a',
 'legacy-return-reset-depth80x64.rgba':'4f492c8f8952760160de001fd6c0ee10eeaaea262c5aae829eb2a358381bcca6',
 'legacy-return-reset.json':'144a3517886485dca476f0250e94da61106e3f4b01f22537582dea280be1a56b',
});
// Separate clean-source recapture profile; historical retained digests above remain immutable.
const CURRENT_CAPTURE_SOURCE='dc9f4983616e7b741e65f2c35fe01f9e8fd15908';
const CURRENT_CAPTURE_SHA256=Object.freeze({
 "legacy-reset.json": "77301e7fad13a2f39edca58372b08d01a62a18f8527e04d867848b164faf71fa",
 "legacy-reset-coc.bin.gz": "ef592f764105aab0df832f1f2a98f60de727196bf409e05e7522e214799c031a",
 "legacy-reset-depth80x64.rgba": "4f492c8f8952760160de001fd6c0ee10eeaaea262c5aae829eb2a358381bcca6",
 "legacy-reset-raw.rgba": "5a198fd69a273f5b86d8e003058c6e86a1dd891bac81431ef2934dbe6579af24",
 "legacy-reset-raw32.rgba": "9424457b259c36561b520d0bd4ceca4c5835de81174e899e8619e99eb49537a9",
 "legacy-reset-final.rgba": "2cdeb7c20030543def5cd4a8cce4ac42f01d9c0908d5ef3c394cb75a63a2e19f",
 "legacy-reset-final32.rgba": "3405a01208d1bb4996180d2b5d59abdc2612c87133317045d9cc4efde35176a6",
 "extended-reset.json": "7dc7a50718d7a6493fe2f39f5bb3d5455776f387b2dcc3717667c0f7072ce8db",
 "extended-reset-coc.bin.gz": "7068a10c8308547108cb5d0349a67db9182f0adef3917ea153916932e8392fe3",
 "extended-reset-depth80x64.rgba": "64b553dc4b74591ca74348657c03420ab72b3003fe269b74859ddf4262702806",
 "extended-reset-raw.rgba": "04d933453e11d15a9d9c35547ff33125b1d69d2aecd847e19adeb4961affeedc",
 "extended-reset-raw32.rgba": "0096da3d8b6307031d6af8fd9819427952092fc41ecde5c89ceb74423395021e",
 "extended-reset-final.rgba": "19a4f006dc210ebdf4c497b600de7c38d780ae7389471df4394f8a8bb3ed7ea8",
 "extended-reset-final32.rgba": "b011debb9589ee976a3e200d4e43462d3efb2689ec0c2a6e2cf2715e5f3492ac",
 "legacy-return-reset.json": "bda04590aae4a4f9499e4bc341199f5102ecef0276ccc3b58f45e6419dd5efb2",
 "legacy-return-reset-coc.bin.gz": "ef592f764105aab0df832f1f2a98f60de727196bf409e05e7522e214799c031a",
 "legacy-return-reset-depth80x64.rgba": "4f492c8f8952760160de001fd6c0ee10eeaaea262c5aae829eb2a358381bcca6",
 "legacy-return-reset-raw.rgba": "5a198fd69a273f5b86d8e003058c6e86a1dd891bac81431ef2934dbe6579af24",
 "legacy-return-reset-raw32.rgba": "9424457b259c36561b520d0bd4ceca4c5835de81174e899e8619e99eb49537a9",
 "legacy-return-reset-final.rgba": "2cdeb7c20030543def5cd4a8cce4ac42f01d9c0908d5ef3c394cb75a63a2e19f",
 "legacy-return-reset-final32.rgba": "3405a01208d1bb4996180d2b5d59abdc2612c87133317045d9cc4efde35176a6",
 "accuracy-background-3500.json": "1298464462c5f5cda3014adfa220e2ba66b883b539ff1a59142bbd70941dbce1",
 "accuracy-background-3500-coc.bin.gz": "92fa68b4d6fe171346c9030577a410cb4fc31596a8c7b82a7dfd3ac604882544",
 "accuracy-background-3500-depth80x64.rgba": "5675820b41e74ccbd9c25adeaf9d0a409036cef016cb8c11a7407571b905b3fc",
 "accuracy-background-3500-raw.rgba": "419c2e885f9e9e322e6c9f4dcfbc726299e63f9b26ab65c5a52b116a7b89d480",
 "accuracy-background-3500-raw32.rgba": "2fa992ac08cccd5b015ed252875c8d1f779346b85b8c22140f5d4e71390577a2",
 "accuracy-background-3500-final.rgba": "d4e0d76d8ed7a5bbd6eb7007f95883c02fe28337ed6e4cd3b91e4111470ab762",
 "accuracy-background-3500-final32.rgba": "7e682816c1bfb86c355264effb7dbe0799fa71788a167739f49a659af9520400",
 "accuracy-foreground-12500.json": "420218c16b4c0d22730e2b1ce7978d4dc573918d398c8e199cd3299554c9a1e0",
 "accuracy-foreground-12500-coc.bin.gz": "c2ca6e36724c3796d3f115cb21940647a60c5e52c57960e993d470128f1bb729",
 "accuracy-foreground-12500-depth80x64.rgba": "232e1761f58139c0568a5f69528de487e3f955de52d6bccae89ae541cf721a83",
 "accuracy-foreground-12500-raw.rgba": "304c90fc46a6d4ea99cad9a45f0d73fdb48ff8a8079f42191f68ed8255e725d5",
 "accuracy-foreground-12500-raw32.rgba": "247237e13e509873cadd474473d222b15b7518fda9e88e9886469736df395006",
 "accuracy-foreground-12500-final.rgba": "8430437a8f9d9286d65073fe417976403f843c33a235bb70b0e63f6416264c98",
 "accuracy-foreground-12500-final32.rgba": "7ae3162e1412ab9900e26686bd682fe592ab8ea1e39524bf41eff44142e014a4"
});
const requiredPasses=['sceneRender','cocFootprint','farGather','nearGather','composite','display'];
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const read=(root,name)=>readFileSync(join(root,name));
const readJson=(root,name)=>JSON.parse(read(root,name));
const TRUSTED_SCRIPT_DIR=dirname(fileURLToPath(import.meta.url));
const close=(a,b)=>Number.isFinite(a)&&Math.abs(a-b)<1e-8;
const issue=(ok,text,issues)=>{if(!ok)issues.push(text);};
const CLEAR_DEPTH_BLOCKER='clear-depth-edge-sensitivity-unqualified';
const CLEAR_EDGE_SPEC_PATH='docs/architecture/environment-readiness/11-opt-in-courtyard-render-extent.md';
const CLEAR_EDGE_SPEC_SHA256='5e778fae7c21c6c471e5d178a4d8fe788cea91a57ddf07be8cb5e33bfeabbfde';
const CLEAR_EDGE_SPEC_START='# A2 clear-depth edge contract (pre-confirmatory)\n';
const CLEAR_EDGE_SPEC_END='No GPU experiment was run while preparing this specification. If the fixed source colors, actual edge coverage, depth attachment or deterministic fault sensitivity differ from these predeclared premises, retain the observation as failed/incomplete and correct the fixture contract before a new confirmatory run; do not tune acceptance to candidate output.\n';
const CLEAR_EDGE_SOURCE_PATHS=Object.freeze({
 fixtureHtml:'src/tests/e2e/fixtures/ground-glass-a2-clear-edge.html',
 fixtureHarness:'src/tests/e2e/fixtures/ground-glass-a2-clear-edge-harness.ts',
 playwrightSpec:'src/tests/render-quality/e2e/ground-glass-a2-clear-edge.spec.ts',
 assessment:'scripts/ground-glass-a2/clear-edge-assessment.ts',
 shaderSource:'src/render/groundGlassDofShaderSources.ts',
 shaderMath:'src/render/groundGlassDofShaders.ts',
 shaderBinding:'src/render/groundGlassShaderBindings.ts',
 packageManifest:'package.json',
 dependencyLock:'package-lock.json',
 basePlaywrightConfig:'playwright.config.ts',
 renderQualityPlaywrightConfig:'playwright.rq3a.config.ts',
 viteConfig:'vite.config.ts',
});

// Capture 8dd19fdc was independently audited against the Mirror Shift studio
// merge. The registry adds only a Mirror Shift bounds import and rttBounds
// property; the added import constructs only Mirror Shift bounds at module
// initialization. The other four changes are confined to that scene. This is
// an exact Git-object audit, not an exemption for a path or scene: any other
// changed blob, mode, path or source identity requires a new review/capture.
const AUDITED_CAPTURE_SOURCE='8dd19fdca4255c7f5a65e51932820b5de82fe764';
const AUDITED_CAPTURE_DIFF=Object.freeze([
 [':000000 100644 0000000000000000000000000000000000000000 38816e825c27d6196c9c72a39ff3641914919228 A','src/render/MirrorShiftStudioRoom.ts'],
 [':100644 100644 274c3abd05015de58faca4e0760136bafd47febe 9c7875441714126800b8d10ce67ddfe9705f6c9e M','src/render/MirrorShiftSubjectFactory.tsx'],
 [':100644 100644 5a48019aa5d366fa5b93903b9dd0b8fe21f84639 8c6546b2eb30b54830b432028a0acfe2ec5c9b06 M','src/render/mirrorShiftLighting.ts'],
 [':100644 100644 9c2657f2eddd0a777d4ccfc1bb9182713b0ee20e 1b05586dd52e7587f2391eec311156c32fdcb506 M','src/render/sceneSubjectRegistry.tsx'],
 [':100644 100644 da01b9d321132b245f668560536c8fa569675983 1c7950648363d3bdca5c530deb48570a11c7dd78 M','src/scenes/definitions/mirror-shift.ts'],
]);
const CAPTURE_PATHS=Object.freeze([
 'src/render','src/core','src/scenes','src/app','src/components','src/config','src/hooks','src/i18n','src/state','src/styles','src/types','src/ui','src/utils','src/index.css','src/main.tsx',
 'public','index.html','package.json','package-lock.json','vite.config.ts','playwright.config.ts','vitest.config.ts','tsconfig.json','tsconfig.app.json','tsconfig.node.json',
 'scripts/ground-glass-a2/capture.mjs','scripts/ground-glass-a2/instrumentation.mjs','scripts/ground-glass-a2/precision-observer.mjs','scripts/ground-glass-a2/witnesses.mjs','scripts/ground-glass-a1','src/tests/e2e/helpers/groundGlassA1Frame.ts',
]);

/** Verify the complete raw Git diff, including modes, object IDs and paths. */
export function isAuditedCaptureSourceDiff(source,rawDiff){
 if(typeof rawDiff!=='string')return false;
 if(rawDiff==='')return true;
 // Exact reviewed production policy-selection change; optical renderer and scene bytes remain unchanged.
 if(source===CURRENT_CAPTURE_SOURCE)return rawDiff===':100644 100644 158625bf77d2eb7e60ceb9882061179a3be808b5 c781b01a618b9587e2ca7886a1af7e24c2b0bfe0 M\0src/render/GroundGlassRenderSurface.tsx\0' || rawDiff===":100644 100644 44b7cdb072f402ca635a49d75d004d5cc2398f0b 1ba2d58b027564134218e8af8b5a86a8227f649a M\u0000scripts/ground-glass-a2/capture.mjs\u0000:100644 100644 158625bf77d2eb7e60ceb9882061179a3be808b5 c781b01a618b9587e2ca7886a1af7e24c2b0bfe0 M\u0000src/render/GroundGlassRenderSurface.tsx\u0000:100644 100644 455fe687c8e0bda621843cec1959ace59f94e2a9 4952ff13811d8cc3272f2d7c65be03a5a0e1ebf7 M\u0000src/render/ObliqueTabletopSubjectFactory.tsx\u0000:100644 100644 a055889ea1390b7d3b68d456d8c5b2099041e472 a634008ab41fb26e4232f5d600c3339644c58dbd M\u0000src/render/SceneAssetSubjects.tsx\u0000:000000 100644 0000000000000000000000000000000000000000 b54f7344b3902442120c15a0558e22658b69b03f A\u0000src/render/oblique-tabletop/StudioFurnishings.ts\u0000:000000 100644 0000000000000000000000000000000000000000 fdf7cc240572b6d3524313332601b11fce631dff A\u0000src/render/oblique-tabletop/StudioPalette.ts\u0000:100644 100644 d59f3cfd3e0bf7b3875b720caf650a820142c869 9dfc3d2e0f01988e05389776afaf62dad78e9f77 M\u0000src/render/oblique-tabletop/StudioProps.ts\u0000:100644 100644 54e204415375078b4b8ae48b6c4bae48b7653b22 0ee019797d16981503af019467ebec7deeab418e M\u0000src/render/oblique-tabletop/StudioRoom.ts\u0000:000000 100644 0000000000000000000000000000000000000000 6c01aa769cdbbbf3a799bb0cf6ca6698794a218e A\u0000src/render/oblique-tabletop/StudioSurfaceGroups.ts\u0000:000000 100644 0000000000000000000000000000000000000000 b0b04096f1238c21aee65ca0cd371fe8c5a6d5ff A\u0000src/render/oblique-tabletop/StudioVariationFurnishings.ts\u0000:000000 100644 0000000000000000000000000000000000000000 481608e775f7c70553ae2399063f4d2ccdabab4b A\u0000src/render/oblique-tabletop/StudioWallDisplays.ts\u0000:100644 100644 7c26526ffb7b4b18c950e5f0ffeed5fcb4bad064 0437d9e0da732841a3cd591a0ae4764122dcf134 M\u0000src/render/sceneSubjectRegistry.tsx\u0000:100644 100644 0c1f44e77fbd3584ce5ba9597d7c0541fa2d1ab6 e88bb186d7f62dbc079234bbb38206fa451eaa54 M\u0000src/scenes/definitions/oblique-tabletop.ts\u0000:000000 100644 0000000000000000000000000000000000000000 787e784f70996914efd183830ef312f1017ad269 A\u0000src/scenes/obliqueTabletopStudioVariation.ts\u0000";
 if(source!==AUDITED_CAPTURE_SOURCE)return false;
 const fields=rawDiff.split('\0');
 if(fields.pop()!==''||fields.length!==AUDITED_CAPTURE_DIFF.length*2)return false;
 const entries=[];
 for(let i=0;i<fields.length;i+=2)entries.push(`${fields[i]}\0${fields[i+1]}`);
 const expected=AUDITED_CAPTURE_DIFF.map(([metadata,path])=>`${metadata}\0${path}`).sort();
 entries.sort();
 return entries.every((entry,index)=>entry===expected[index]);
}

/** Consume only actual retained frame/pixel data; no caller-supplied PASS booleans. */
function checkCaptureIdentity(o,root,tag,expectedPolicy,focus,issues,expectedSource,repositoryRoot=process.cwd()){
 const ui=o?.acceptedUi,c=o?.completion,source=o?.source, state=o?.cameraState;
 if(expectedSource){
  issue(source===expectedSource,`${tag}:capture-profile-source`,issues);
  issue(o?.trackedSourceClean===true,`${tag}:capture-worktree-was-not-clean`,issues);
 }
 issue(o?.tag===tag && typeof source==='string' && /^[a-f0-9]{40}$/.test(source),`${tag}:invalid-capture-identity`,issues);
 if(typeof source==='string'&&/^[a-f0-9]{40}$/.test(source)){
  try {
   execFileSync('git',['-C',repositoryRoot,'merge-base','--is-ancestor',source,'HEAD']);
   const rawDiff=execFileSync('git',['-C',repositoryRoot,'diff','--raw','--no-abbrev','--no-renames','-z',source,'HEAD','--',...CAPTURE_PATHS],{encoding:'utf8',maxBuffer:4*1024*1024});
   if(!isAuditedCaptureSourceDiff(source,rawDiff))throw Error('capture source diff is not the reviewed exact blob set');
   execFileSync('git',['-C',repositoryRoot,'diff','--quiet','HEAD','--',...CAPTURE_PATHS]);
   for(const name of ['capture.mjs','instrumentation.mjs','precision-observer.mjs']){
    const bytes=execFileSync('git',['-C',repositoryRoot,'show',`${source}:scripts/ground-glass-a2/${name}`],{maxBuffer:4*1024*1024});
    issue(digest(bytes)===o?.a2ProducerDigests?.[name],`${tag}:producer-${name}`,issues);
   }
   const renderer=execFileSync('git',['-C',repositoryRoot,'show',`${source}:src/render/GroundGlassRTT.tsx`],{maxBuffer:4*1024*1024});
   issue(digest(renderer)===o?.a2CaptureRendererSha,`${tag}:renderer-identity`,issues);
  }catch {issues.push(`${tag}:unavailable-reviewed-source`);}
 }
 const url=new URL(o?.url??'http://invalid');
 issue(url.pathname.endsWith('/simulator/free/architecture-foreground')&&url.searchParams.get('seed')==='284719'&&url.searchParams.get('sv')==='1'&&o?.seed==='284719',`${tag}:seed-scene`,issues);
 issue(state?.activeSceneId==='architecture-foreground'&&state?.focalLengthMm===150&&state?.aperture===11&&state?.focusDistanceMm===focus&&
  ['frontTiltDeg','frontSwingDeg','rearTiltDeg','rearSwingDeg','cameraBodyPitchDeg','frontRiseMm','frontShiftMm','rearRiseMm','rearShiftMm'].every(k=>state[k]===0),`${tag}:camera-state`,issues);
 issue(o?.renderQuality==='standard'&&ui?.['data-actual-execution-api']==='webgl2'&&ui?.['data-rtt-channel']==='default'&&ui?.['data-rtt-scene-id']==='architecture-foreground'&&ui?.['data-rtt-preview-mode']==='upright'&&ui?.['data-rtt-raw-debug']==='false'&&ui?.['data-rtt-render-extent-policy']===expectedPolicy,`${tag}:execution-state`,issues);
 issue(close(o?.nearM,.01)&&close(o?.farM,expectedPolicy==='legacy'?13.53:18),`${tag}:clip`,issues);
 issue(c?.status==='completed'&&c?.frameId===o?.frameId&&c?.request?.requestId===o?.request?.requestId&&c?.request?.sceneId===o?.request?.sceneId&&c?.request?.channelId===o?.request?.channelId&&ui?.['data-frame-request-id']===o?.request?.requestId&&ui?.['data-last-completed-request-id']===o?.request?.requestId&&ui?.['data-renderer-generation']===c?.generation?.generationId&&o?.expectedSubjectGeneration===o?.subjectGeneration&&requiredPasses.every(p=>o?.passes?.includes(p)),`${tag}:transaction`,issues);
 for(const mode of ['raw','final']){
  const sourceBytes=read(root,`${tag}-${mode}.rgba`), sample=read(root,`${tag}-${mode}32.rgba`);
  const errors=evaluatePixelProvenance(sourceBytes,sample,o?.pixelProvenance?.[mode],o?.frameId);
  issue(errors.length===0,`${tag}:${mode}-provenance`,issues);
 }
}

/** Fully re-evaluate actual frame evidence and selected pixel witnesses. */
export function evaluatePilotApplicationEvidence(root,profile='historical',candidateContext={}){
 const issues=[],results={},observations=new Map(),surveys=new Map();
 if(!['historical','current-dc9f4983','candidate'].includes(profile))return {accepted:false,issues:['unsupported-capture-profile'],witnesses:{}};
 const repositoryRoot=resolve(candidateContext.repositoryRoot??process.cwd());
 const expectedSource=profile==='current-dc9f4983'?CURRENT_CAPTURE_SOURCE:profile==='candidate'?candidateContext.candidateSha:undefined;
 if(profile==='candidate'&&!/^[a-f0-9]{40}$/.test(expectedSource??''))return {accepted:false,issues:['candidate-capture-profile-requires-exact-sha'],witnesses:{}};
 const retained=profile==='current-dc9f4983'?CURRENT_CAPTURE_SHA256:profile==='historical'?RETAINED_SHA256:{};
 try {
  for(const [path,expected] of Object.entries(retained))issue(digest(read(root,path))===expected,`retained-digest:${path}`,issues);
  for(const role of ROLES){
   if(!observations.has(role.tag)){
    const o=readJson(root,`${role.tag}.json`);observations.set(role.tag,o);
    checkCaptureIdentity(o,root,role.tag,role.policy,role.focus,issues,expectedSource,repositoryRoot);
    surveys.set(role.tag,JSON.parse(execFileSync(process.execPath,[resolve(TRUSTED_SCRIPT_DIR,'witnesses.mjs'),root,role.tag],{encoding:'utf8',maxBuffer:20*1024*1024})));
   }
   const o=observations.get(role.tag), survey=surveys.get(role.tag), cell=survey.rows[role.row*80+role.col];
   issue(cell?.row===role.row&&cell?.col===role.col&&cell?.kind===role.kind&&cell?.name===role.name,`${role.id}:surface`,issues);
   const result=evaluateCapturedResetCell(o,cell);
   issue(result.accepted===true&&result.stage1Accepted===true&&result.stage2CandidateCompatible===true&&result.stage3Accepted===true&&result.boundedOptical?.storageAccepted===true,`${role.id}:optical-chain`,issues);
   if(role.sign)issue(Math.sign(result.expectedCocAtHitMm)===role.sign,`${role.id}:sign`,issues);
   if(role.minDiameterPx)issue(Math.abs(result.expectedCocAtHitMm)*655/127>=role.minDiameterPx,`${role.id}:defocus`,issues);
   results[role.id]={frameId:o.frameId,row:role.row,col:role.col,pixelX:cell.pixelX,pixelY:cell.pixelY,name:cell.name,expectedCocMm:result.expectedCocAtHitMm,accepted:result.accepted};
  }
  checkCaptureIdentity(readJson(root,'legacy-return-reset.json'),root,'legacy-return-reset','legacy',9490,issues,expectedSource,repositoryRoot);
  const {result:transition,accepted:transitionAccepted}=evaluateResetTransition(root,candidateContext);
  if(!transitionAccepted)throw Error('reset-transition-unqualified');
  issue(transition.depthBackedRasterRecovered>0&&transition.depthBackedRasterRecovered===transition.rasterRecovered&&transition.clearToDepth===transition.rasterRecovered&&transition.unchangedMismatches===0&&transition.canonicalStateEqual===true,'transition:recovery',issues);
  for(const mode of ['raw','final','depth80x64'])issue(read(root,`legacy-reset-${mode}.rgba`).equals(read(root,`legacy-return-reset-${mode}.rgba`)),`rollback:${mode}`,issues);
  issue(gunzipSync(read(root,'legacy-reset-coc.bin.gz')).equals(gunzipSync(read(root,'legacy-return-reset-coc.bin.gz'))),'rollback:coc',issues);
  return {accepted:issues.length===0,issues,witnesses:results,transition:{rasterRecovered:transition.rasterRecovered,clearToDepth:transition.clearToDepth,depthBackedRasterRecovered:transition.depthBackedRasterRecovered,unchangedMismatches:transition.unchangedMismatches,...(transition.resetTie?{resetTie:transition.resetTie}:{})}};
 } catch(e){issues.push(`evidence-error:${e.message}`);return {accepted:false,issues,witnesses:results};}
}

function splitFixtureInput(input){
 if(!input||typeof input!=='object')return {clipObservation:input,clearObservation:null};
 const hasEnvelope=Object.hasOwn(input,'clipFixtureObservation')||Object.hasOwn(input,'clearEdgeObservation')||Object.hasOwn(input,'observation');
 if(hasEnvelope)return {clipObservation:input.clipFixtureObservation??input.observation??null,clearObservation:input.clearEdgeObservation??null};
 return {clipObservation:input,clearObservation:null};
}

function assertMappedProducerSource(producer,sourcePaths,label,repositoryRoot=process.cwd()){
 const source=producer?.sourceCommit,hashes=producer?.currentSourceSha256;
 if(typeof source!=='string'||!/^[a-f0-9]{40}$/.test(source))throw Error(`${label}:invalid-source-commit`);
 if(!sourcePaths||typeof sourcePaths!=='object'||Array.isArray(sourcePaths))throw Error(`${label}:missing-source-map`);
 const entries=Object.entries(sourcePaths),names=entries.map(([name])=>name).sort();
 const expectedEntries=Object.entries(CLEAR_EDGE_SOURCE_PATHS).sort(([a],[b])=>a.localeCompare(b));
 const actualEntries=[...entries].sort(([a],[b])=>a.localeCompare(b));
 if(actualEntries.length!==expectedEntries.length||actualEntries.some(([name,path],index)=>
    name!==expectedEntries[index]?.[0]||path!==expectedEntries[index]?.[1]))throw Error(`${label}:unexpected-source-map`);
 if(new Set(names).size!==names.length)throw Error(`${label}:duplicate-source-map-name`);
 if(!hashes||typeof hashes!=='object'||Array.isArray(hashes)||Object.keys(hashes).sort().join('\0')!==names.join('\0'))throw Error(`${label}:source-hash-set-mismatch`);
 execFileSync('git',['-C',repositoryRoot,'merge-base','--is-ancestor',source,'HEAD']);
 const paths=[];
 for(const [name,path] of entries){
  if(typeof path!=='string'||path.length===0||path.startsWith('/')||path.split('/').includes('..'))throw Error(`${label}:invalid-source-path:${name}`);
  if(typeof hashes[name]!=='string'||!/^[a-f0-9]{64}$/.test(hashes[name]))throw Error(`${label}:invalid-source-hash:${name}`);
  const bytes=execFileSync('git',['-C',repositoryRoot,'show',`${source}:${path}`],{maxBuffer:4*1024*1024});
  if(digest(bytes)!==hashes[name])throw Error(`${label}:producer-source-mismatch:${name}`);
  paths.push(path);
 }
 execFileSync('git',['-C',repositoryRoot,'diff','--quiet',source,'HEAD','--',...paths]);
 execFileSync('git',['-C',repositoryRoot,'diff','--quiet','HEAD','--',...paths]);
 return {source,paths};
}

function extractClearEdgeContract(text){
 if(typeof text!=='string')return null;
 const start=text.indexOf(CLEAR_EDGE_SPEC_START);
 if(start<0)return null;
 const contentStart=start;
 const end=text.indexOf(CLEAR_EDGE_SPEC_END,contentStart+CLEAR_EDGE_SPEC_START.length);
 if(end<0)return null;
 return text.slice(contentStart,end+CLEAR_EDGE_SPEC_END.length);
}

function assertClearEdgeContract(producer,repositoryRoot=process.cwd()){
 const contract=producer?.contract;
 if(contract?.path!==CLEAR_EDGE_SPEC_PATH||contract?.sectionSha256!==CLEAR_EDGE_SPEC_SHA256||
    typeof contract?.sourceCommit!=='string'||!/^[a-f0-9]{40}$/.test(contract.sourceCommit)){
  throw Error('clear-edge:invalid-preconfirmatory-contract-identity');
 }
 execFileSync('git',['-C',repositoryRoot,'merge-base','--is-ancestor',contract.sourceCommit,'HEAD']);
 const committed=execFileSync('git',['-C',repositoryRoot,'show',`${contract.sourceCommit}:${CLEAR_EDGE_SPEC_PATH}`],{encoding:'utf8',maxBuffer:4*1024*1024});
 const current=readFileSync(resolve(repositoryRoot,CLEAR_EDGE_SPEC_PATH),'utf8');
 if(digest(Buffer.from(extractClearEdgeContract(committed)??''))!==CLEAR_EDGE_SPEC_SHA256||
    digest(Buffer.from(extractClearEdgeContract(current)??''))!==CLEAR_EDGE_SPEC_SHA256){
  throw Error('clear-edge:preconfirmatory-contract-content-mismatch');
 }
}

function composeClipFixtureDecision(decision){
 const sourceIssues=Array.isArray(decision?.issues)?decision.issues:[];
 const issues=sourceIssues.filter(reason=>reason!==CLEAR_DEPTH_BLOCKER);
 const policies=decision?.policyDecisions;
 const policiesAccepted=['legacy','extended'].every(key=>policies?.[key]?.accepted===true&&
  Array.isArray(policies[key].issues)&&policies[key].issues.length===0);
 if(!Array.isArray(decision?.issues))issues.push('missing-clip-fixture-issues');
 if(!policiesAccepted)issues.push('clip-policy-observations-unqualified');
 return {accepted:issues.length===0,issues,decision};
}

/** Derive an aggregate only by re-evaluating raw retained application and fixture observations. */
export async function evaluatePilotAggregate(root,fixtureInput,profile='historical',candidateContext={}){
 const application=typeof root==='string' ? evaluatePilotApplicationEvidence(root,profile,candidateContext) : {accepted:false,issues:['missing-application-capture'],witnesses:{}};
 const repositoryRoot=resolve(candidateContext.repositoryRoot??process.cwd());
 const {clipObservation,clearObservation}=splitFixtureInput(fixtureInput);
 let clipFixture={accepted:false,issues:['missing-controlled-clip-fixture'],decision:null};
 let clearEdge={accepted:false,issues:['missing-clear-edge-observation'],decision:null};
 if(clipObservation && typeof clipObservation==='object'){
  try {
   const module=await import(/* @vite-ignore */ new URL('./clip-fixture-assessment.ts',import.meta.url).href);
   const source=clipObservation?.producer?.sourceCommit, hashes=clipObservation?.producer?.currentSourceSha256;
   if(typeof source!=='string'||!/^[a-f0-9]{40}$/.test(source)||!hashes||!module.A2_GROUND_GLASS_CLIP_FIXTURE_SOURCE_PATHS)throw Error('missing fixture source identity');
   if(profile==='candidate'&&source!==candidateContext.candidateSha)throw Error('candidate fixture source does not match the candidate SHA');
   execFileSync('git',['-C',repositoryRoot,'merge-base','--is-ancestor',source,'HEAD']);
   const entries=Object.entries(module.A2_GROUND_GLASS_CLIP_FIXTURE_SOURCE_PATHS);
   if(entries.length<6)throw Error('incomplete fixture source map');
   for(const [name,path] of entries){
    if(typeof path!=='string'||digest(execFileSync('git',['-C',repositoryRoot,'show',`${source}:${path}`],{maxBuffer:4*1024*1024}))!==hashes[name])throw Error(`fixture source mismatch:${name}`);
   }
   const paths=entries.map(([,path])=>path);
   execFileSync('git',['-C',repositoryRoot,'diff','--quiet',source,'HEAD','--',...paths]);
   execFileSync('git',['-C',repositoryRoot,'diff','--quiet','HEAD','--',...paths]);
   clipFixture=composeClipFixtureDecision(module.evaluateA2GroundGlassClipFixtureObservation(clipObservation));
  } catch(e){clipFixture={accepted:false,issues:[`clip-fixture-evaluation-error:${e.message}`],decision:null};}
 }
 if(clearObservation && typeof clearObservation==='object'){
  try {
   const module=await import(/* @vite-ignore */ new URL('./clear-edge-assessment.ts',import.meta.url).href);
   if(profile==='candidate'&&clearObservation?.producer?.sourceCommit!==candidateContext.candidateSha)throw Error('candidate clear-edge source does not match the candidate SHA');
   assertMappedProducerSource(clearObservation?.producer,module.A2_GROUND_GLASS_CLEAR_EDGE_SOURCE_PATHS,'clear-edge',repositoryRoot);
   assertClearEdgeContract(clearObservation?.producer,repositoryRoot);
   clearEdge={accepted:false,issues:[],decision:module.evaluateA2GroundGlassClearEdgeObservation(clearObservation)};
   clearEdge.accepted=clearEdge.decision?.accepted===true&&Array.isArray(clearEdge.decision?.issues)&&clearEdge.decision.issues.length===0;
   if(!clearEdge.accepted)clearEdge.issues.push(...(Array.isArray(clearEdge.decision?.issues)?clearEdge.decision.issues:['clear-edge-evaluator-returned-no-decision']));
  } catch(e){clearEdge={accepted:false,issues:[`clear-edge-evaluation-error:${e.message}`],decision:null};}
 }
 const clearAccepted=clearEdge.accepted===true&&clearEdge.issues.length===0;
 const fixtureIssues=[...clipFixture.issues];
 if(!clearAccepted){
  if(!fixtureIssues.includes(CLEAR_DEPTH_BLOCKER))fixtureIssues.push(CLEAR_DEPTH_BLOCKER);
  fixtureIssues.push('clear-edge-evidence-unqualified');
  fixtureIssues.push(...clearEdge.issues.map(reason=>`clear-edge:${reason}`));
 }
 const fixture={accepted:clipFixture.accepted&&clearAccepted,issues:fixtureIssues,clip:clipFixture,clearEdge};
 const issues=[];
 if(application?.accepted!==true||!Array.isArray(application.issues)||application.issues.length)issues.push('application-evidence-unqualified');
 if(fixture?.accepted!==true||!Array.isArray(fixture.issues)||fixture.issues.length)issues.push('controlled-clip-fixture-unqualified');
 return {decision:issues.length?'BLOCKED':'QUALIFIED',accepted:issues.length===0,issues,application,fixture,
  strongerForeground:{status:'unavailable',reason:'No supported aperture produces a >1-pixel curb CoC; f/11 foreground remains qualified.'}};
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const [root,fixturePath,clearEdgePath,profile]=process.argv.slice(2);if(!root)throw Error('Usage: node --experimental-strip-types assess-pilot.mjs <application-capture-dir> [clip-fixture-observation.json] [clear-edge-observation.json] [historical|current-dc9f4983]');
 let fixture=null;
 if(fixturePath){
  try {
   const parsed=JSON.parse(readFileSync(resolve(fixturePath),'utf8'));
   if(clearEdgePath){
    const clip=parsed?.clipFixtureObservation??parsed?.observation??parsed;
    const clearParsed=JSON.parse(readFileSync(resolve(clearEdgePath),'utf8'));
    const clear=clearParsed?.clearEdgeObservation??clearParsed?.observation??clearParsed;
    fixture={clipFixtureObservation:clip,clearEdgeObservation:clear};
   }else fixture=parsed;
  }catch(e){fixture={invalidInput:e.message};}
 }
 const result=await evaluatePilotAggregate(root,fixture,profile);console.log(JSON.stringify(result,null,2));if(!result.accepted)process.exitCode=1;
}
