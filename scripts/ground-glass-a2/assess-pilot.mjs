import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {gunzipSync} from 'node:zlib';
import {evaluateCapturedResetCell} from './assess-reset.mjs';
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
const requiredPasses=['sceneRender','cocFootprint','farGather','nearGather','composite','display'];
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const read=(root,name)=>readFileSync(join(root,name));
const readJson=(root,name)=>JSON.parse(read(root,name));
const close=(a,b)=>Number.isFinite(a)&&Math.abs(a-b)<1e-8;
const issue=(ok,text,issues)=>{if(!ok)issues.push(text);};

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
function checkCaptureIdentity(o,root,tag,expectedPolicy,focus,issues){
 const ui=o?.acceptedUi,c=o?.completion,source=o?.source, state=o?.cameraState;
 issue(o?.tag===tag && typeof source==='string' && /^[a-f0-9]{40}$/.test(source),`${tag}:invalid-capture-identity`,issues);
 if(typeof source==='string'&&/^[a-f0-9]{40}$/.test(source)){
  try {
   execFileSync('git',['merge-base','--is-ancestor',source,'HEAD']);
   const rawDiff=execFileSync('git',['diff','--raw','--no-abbrev','--no-renames','-z',source,'HEAD','--',...CAPTURE_PATHS],{encoding:'utf8',maxBuffer:4*1024*1024});
   if(!isAuditedCaptureSourceDiff(source,rawDiff))throw Error('capture source diff is not the reviewed exact blob set');
   execFileSync('git',['diff','--quiet','HEAD','--',...CAPTURE_PATHS]);
   for(const name of ['capture.mjs','instrumentation.mjs','precision-observer.mjs']){
    const bytes=execFileSync('git',['show',`${source}:scripts/ground-glass-a2/${name}`],{maxBuffer:4*1024*1024});
    issue(digest(bytes)===o?.a2ProducerDigests?.[name],`${tag}:producer-${name}`,issues);
   }
   const renderer=execFileSync('git',['show',`${source}:src/render/GroundGlassRTT.tsx`],{maxBuffer:4*1024*1024});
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
export function evaluatePilotApplicationEvidence(root){
 const issues=[],results={},observations=new Map(),surveys=new Map();
 try {
  for(const [path,expected] of Object.entries(RETAINED_SHA256))issue(digest(read(root,path))===expected,`retained-digest:${path}`,issues);
  for(const role of ROLES){
   if(!observations.has(role.tag)){
    const o=readJson(root,`${role.tag}.json`);observations.set(role.tag,o);
    checkCaptureIdentity(o,root,role.tag,role.policy,role.focus,issues);
    surveys.set(role.tag,JSON.parse(execFileSync(process.execPath,[resolve('scripts/ground-glass-a2/witnesses.mjs'),root,role.tag],{encoding:'utf8',maxBuffer:20*1024*1024})));
   }
   const o=observations.get(role.tag), survey=surveys.get(role.tag), cell=survey.rows[role.row*80+role.col];
   issue(cell?.row===role.row&&cell?.col===role.col&&cell?.kind===role.kind&&cell?.name===role.name,`${role.id}:surface`,issues);
   const result=evaluateCapturedResetCell(o,cell);
   issue(result.accepted===true&&result.stage1Accepted===true&&result.stage2CandidateCompatible===true&&result.stage3Accepted===true&&result.boundedOptical?.storageAccepted===true,`${role.id}:optical-chain`,issues);
   if(role.sign)issue(Math.sign(result.expectedCocAtHitMm)===role.sign,`${role.id}:sign`,issues);
   if(role.minDiameterPx)issue(Math.abs(result.expectedCocAtHitMm)*655/127>=role.minDiameterPx,`${role.id}:defocus`,issues);
   results[role.id]={frameId:o.frameId,row:role.row,col:role.col,pixelX:cell.pixelX,pixelY:cell.pixelY,name:cell.name,expectedCocMm:result.expectedCocAtHitMm,accepted:result.accepted};
  }
  checkCaptureIdentity(readJson(root,'legacy-return-reset.json'),root,'legacy-return-reset','legacy',9490,issues);
  const transition=JSON.parse(execFileSync(process.execPath,['--experimental-strip-types',resolve('scripts/ground-glass-a2/assess-transition.mjs'),root],{encoding:'utf8',maxBuffer:4*1024*1024}));
  issue(transition.rasterRecovered>0&&transition.clearToDepth===transition.rasterRecovered&&transition.unchangedMismatches===0&&transition.canonicalStateEqual===true,'transition:recovery',issues);
  for(const mode of ['raw','final','depth80x64'])issue(read(root,`legacy-reset-${mode}.rgba`).equals(read(root,`legacy-return-reset-${mode}.rgba`)),`rollback:${mode}`,issues);
  issue(gunzipSync(read(root,'legacy-reset-coc.bin.gz')).equals(gunzipSync(read(root,'legacy-return-reset-coc.bin.gz'))),'rollback:coc',issues);
  return {accepted:issues.length===0,issues,witnesses:results,transition:{rasterRecovered:transition.rasterRecovered,clearToDepth:transition.clearToDepth,unchangedMismatches:transition.unchangedMismatches}};
 } catch(e){issues.push(`evidence-error:${e.message}`);return {accepted:false,issues,witnesses:results};}
}

/** Derive an aggregate only by re-evaluating raw retained application and fixture observations. */
export async function evaluatePilotAggregate(root,fixtureObservation){
 const application=typeof root==='string' ? evaluatePilotApplicationEvidence(root) : {accepted:false,issues:['missing-application-capture']};
 let fixture={accepted:false,issues:['missing-controlled-clip-fixture']};
 if(fixtureObservation && typeof fixtureObservation==='object'){
  try {
   const module=await import(/* @vite-ignore */ new URL('./clip-fixture-assessment.ts',import.meta.url).href);
   const source=fixtureObservation?.producer?.sourceCommit, hashes=fixtureObservation?.producer?.currentSourceSha256;
   if(typeof source!=='string'||!/^[a-f0-9]{40}$/.test(source)||!hashes||!module.A2_GROUND_GLASS_CLIP_FIXTURE_SOURCE_PATHS)throw Error('missing fixture source identity');
   execFileSync('git',['merge-base','--is-ancestor',source,'HEAD']);
   const entries=Object.entries(module.A2_GROUND_GLASS_CLIP_FIXTURE_SOURCE_PATHS);
   if(entries.length<6)throw Error('incomplete fixture source map');
   for(const [name,path] of entries){
    if(typeof path!=='string'||digest(execFileSync('git',['show',`${source}:${path}`],{maxBuffer:4*1024*1024}))!==hashes[name])throw Error(`fixture source mismatch:${name}`);
   }
   const paths=entries.map(([,path])=>path);
   execFileSync('git',['diff','--quiet',source,'HEAD','--',...paths]);
   execFileSync('git',['diff','--quiet','HEAD','--',...paths]);
   fixture=module.evaluateA2GroundGlassClipFixtureObservation(fixtureObservation);
  } catch(e){fixture={accepted:false,issues:[`fixture-evaluation-error:${e.message}`]};}
 }
 const issues=[];
 if(application?.accepted!==true||!Array.isArray(application.issues)||application.issues.length)issues.push('application-evidence-unqualified');
 if(fixture?.accepted!==true||!Array.isArray(fixture.issues)||fixture.issues.length)issues.push('controlled-clip-fixture-unqualified');
 return {decision:issues.length?'BLOCKED':'QUALIFIED',accepted:issues.length===0,issues,application,fixture,
  strongerForeground:{status:'unavailable',reason:'No supported aperture produces a >1-pixel curb CoC; f/11 foreground remains qualified.'}};
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const [root,fixturePath]=process.argv.slice(2);if(!root)throw Error('Usage: node --experimental-strip-types assess-pilot.mjs <application-capture-dir> [fixture-observation.json]');
 let fixture=null;
 if(fixturePath){try{const parsed=JSON.parse(readFileSync(resolve(fixturePath),'utf8'));fixture=parsed?.observation??parsed;}catch(e){fixture={invalidInput:e.message};}}
 const result=await evaluatePilotAggregate(root,fixture);console.log(JSON.stringify(result,null,2));if(!result.accepted)process.exitCode=1;
}
