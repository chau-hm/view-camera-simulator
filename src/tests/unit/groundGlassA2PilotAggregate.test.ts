import {describe, expect, it} from 'vitest';
import * as THREE from 'three';
import {Buffer} from 'node:buffer';
import {gzipSync, gunzipSync} from 'node:zlib';
import {evaluatePilotAggregate, evaluatePilotApplicationEvidence, isAuditedCaptureSourceDiff} from '../../../scripts/ground-glass-a2/assess-pilot.mjs';
import {
 A2_GROUND_GLASS_CLEAR_EDGE_POLICIES,
 A2_GROUND_GLASS_CLEAR_EDGE_SCHEMA,
 A2_GROUND_GLASS_CLEAR_EDGE_SOURCE_PATHS,
 A2_GROUND_GLASS_CLEAR_EDGE_WITNESSES,
 evaluateA2GroundGlassClearEdgeObservation,
 type A2GroundGlassClearEdgeObservation,
} from '../../../scripts/ground-glass-a2/clear-edge-assessment';

const WIDTH=512, HEIGHT=384;
const PIXELS=WIDTH*HEIGHT;
const FILM_HEIGHT_MM=127;
const IMAGE_DISTANCE_MM=240;
const finiteDepthBytes=(nearM:number,farM:number):number[]=>{
 const distanceMm=410,near=nearM*1000,far=farM*1000;
 const depth=far/(far-near)-far*near/((far-near)*distanceMm);
 const packed=Math.floor(depth*2**24);
 return [Math.floor(packed/65536),Math.floor(packed/256)%256,packed%256,255];
};
const putPixel=(pixels:Uint8Array,x:number,y:number,rgba:number[])=>pixels.set(rgba,(y*WIDTH+x)*4);
const encode=(pixels:Uint8Array)=>gzipSync(pixels).toString('base64');
const decode=(encoded:string)=>new Uint8Array(gunzipSync(Buffer.from(encoded,'base64')));

/** Synthetic raw bytes test evaluator sensitivity only; never used as pilot evidence. */
const makeSyntheticClearEdgeObservation=():A2GroundGlassClearEdgeObservation=>{
 const source=new Uint8Array(PIXELS*4);
 const coc=new Uint8Array(PIXELS*4);
 const candidate=new Uint8Array(PIXELS*4);
 const fault=new Uint8Array(PIXELS*4);
 const restored=new Uint8Array(PIXELS*4);
 const {clearEdge,clearInterior,finiteInterior}=A2_GROUND_GLASS_CLEAR_EDGE_WITNESSES;
 for(const witness of [clearEdge,clearInterior])putPixel(coc,witness.pixelX,witness.pixelY,[255,255,255,255]);
 putPixel(source,finiteInterior.pixelX,finiteInterior.pixelY,[5,18,209,255]);
 putPixel(coc,finiteInterior.pixelX,finiteInterior.pixelY,[136,17,17,255]);
 candidate.set(source);fault.set(source);restored.set(source);
 putPixel(fault,clearEdge.pixelX,clearEdge.pixelY,[0,0,10,0]);
 const fovDeg=2*Math.atan(FILM_HEIGHT_MM/(2*IMAGE_DISTANCE_MM))*180/Math.PI;
 const sourceHashes=Object.fromEntries(Object.keys(A2_GROUND_GLASS_CLEAR_EDGE_SOURCE_PATHS).map(name=>[name,'a'.repeat(64)]));
 const sourceCommit='0'.repeat(40);
 const policy=(key:'legacy'|'extended'):A2GroundGlassClearEdgeObservation['policies']['legacy']=>{
  const clip=A2_GROUND_GLASS_CLEAR_EDGE_POLICIES[key];
  const camera=new THREE.PerspectiveCamera(fovDeg,WIDTH/HEIGHT,clip.nearM,clip.farM);
  camera.position.set(0,0,0);
  camera.lookAt(0,0,1);
  camera.updateMatrixWorld(true);
  const clearProbe={pixelX:clearEdge.pixelX,pixelY:clearEdge.pixelY,rgba:[255,0,0,255]};
  const interiorProbe={pixelX:clearInterior.pixelX,pixelY:clearInterior.pixelY,rgba:[255,0,0,255]};
  const finiteProbe={pixelX:finiteInterior.pixelX,pixelY:finiteInterior.pixelY,rgba:finiteDepthBytes(clip.nearM,clip.farM)};
  const gather={candidate:{nearM:clip.nearM,farM:clip.farM},fault:{nearM:clip.nearM,farM:clip.farM},restored:{nearM:clip.nearM,farM:clip.farM}};
  return {
   id:clip.id,nearM:clip.nearM,farM:clip.farM,
   camera:{nearM:clip.nearM,farM:clip.farM,fovDeg,aspect:WIDTH/HEIGHT,
    projectionMatrixElements:Array.from(camera.projectionMatrix.elements),
    inverseProjectionMatrixElements:Array.from(camera.projectionMatrixInverse.elements),
    worldMatrixElements:Array.from(camera.matrixWorld.elements)},
   cocReconstructionUniforms:{inverseProjectionMatrixElements:Array.from(camera.projectionMatrixInverse.elements),
    cameraMatrixWorldElements:Array.from(camera.matrixWorld.elements)},
   shaderClipUniforms:{coc:{nearM:clip.nearM,farM:clip.farM},gather},
   depthAttachment:{format:'DEPTH_COMPONENT16',bits:16,witness:'FRAMEBUFFER_ATTACHMENT_DEPTH_SIZE',configuredType:'THREE.UnsignedShortType',objectType:'TEXTURE'},
   cocAttachment:{format:'RGBA8',componentType:'UNSIGNED_NORMALIZED',redBits:8,greenBits:8,blueBits:8,alphaBits:8,
    witness:'FRAMEBUFFER_ATTACHMENT_COMPONENT_TYPE_AND_CHANNEL_SIZES',objectType:'TEXTURE'},
   renderer:{backend:'webgl2',name:'synthetic unit-test only',version:'WebGL 2 synthetic',
    shadingLanguageVersion:'WebGL GLSL ES synthetic',browserUserAgent:'Chrome synthetic'},
   gatherUniforms:{
    candidate:{sampleCount:32,maximumCoCRadiusPx:16,cocStorageMaxMm:12,footprintStorageMaxMm:6,renderWidth:WIDTH,renderHeight:HEIGHT},
    fault:{sampleCount:32,maximumCoCRadiusPx:16,cocStorageMaxMm:12,footprintStorageMaxMm:6,renderWidth:WIDTH,renderHeight:HEIGHT},
    restored:{sampleCount:32,maximumCoCRadiusPx:16,cocStorageMaxMm:12,footprintStorageMaxMm:6,renderWidth:WIDTH,renderHeight:HEIGHT},
   },
   fixture:{widthPx:WIDTH,heightPx:HEIGHT,filmWidthMm:169.33333333333334,filmHeightMm:127,
    focalLengthMm:150,focusDistanceMm:400,fNumber:2.8,imageDistanceMm:240,planeCenterXMm:33.333,
    planeWidthMm:200,planeHeightMm:120,planeDistanceMm:410,
    projectedEdgesPx:{left:20.01,right:373.99,bottom:85.8,top:298.2},cocStorageMaxMm:12,
    footprintStorageMaxMm:6,maximumGatherRadiusPx:16,sampleCount:32,clearValue:1,
    depthProbeEncoding:'clear-red-marker;otherwise-rgb24-big-endian-floor',
    faultSetting:'remove-far-sample-nearer-than-center-depth-rejection',sourceFilter:'THREE.NearestFilter'},
   depthSamples:{clearEdge:clearProbe,clearInterior:interiorProbe,finiteInterior:finiteProbe},
   pixelReadbacks:{encoding:'gzip-base64-rgba8',widthPx:WIDTH,heightPx:HEIGHT,rasterOrigin:'webgl-bottom-left',
    source:encode(source),coc:encode(coc),finalByVariant:{candidate:encode(candidate),fault:encode(fault),restored:encode(restored)}},
  };
 };
 return {
  schema:A2_GROUND_GLASS_CLEAR_EDGE_SCHEMA,
  producer:{sourceCommit,fixtureHtmlPath:A2_GROUND_GLASS_CLEAR_EDGE_SOURCE_PATHS.fixtureHtml,
   fixtureHarnessPath:A2_GROUND_GLASS_CLEAR_EDGE_SOURCE_PATHS.fixtureHarness,transformVersion:'a2-clear-edge-policy-route/v1',
   currentSourceSha256:sourceHashes as A2GroundGlassClearEdgeObservation['producer']['currentSourceSha256'],
   contract:{path:'docs/architecture/environment-readiness/11-opt-in-courtyard-render-extent.md',sourceCommit,sectionSha256:'b'.repeat(64)}},
  policies:{legacy:policy('legacy'),extended:policy('extended')},
 };
};

describe('production activation capture equivalence',()=>{
 it('accepts only the exact current-source policy blob transition',()=>{
  const source='dc9f4983616e7b741e65f2c35fe01f9e8fd15908';
  const diff=':100644 100644 158625bf77d2eb7e60ceb9882061179a3be808b5 c781b01a618b9587e2ca7886a1af7e24c2b0bfe0 M\0src/render/GroundGlassRenderSurface.tsx\0';
  expect(isAuditedCaptureSourceDiff(source,diff)).toBe(true);
  expect(isAuditedCaptureSourceDiff(source,diff.replace('c781','c780'))).toBe(false);
  expect(isAuditedCaptureSourceDiff(source,diff+diff)).toBe(false);
  expect(isAuditedCaptureSourceDiff('0'.repeat(40),diff)).toBe(false);
 });
});

describe('current recapture profile',()=>{
 it('fails closed for an unsupported profile and missing current capture data',()=>{
  expect(evaluatePilotApplicationEvidence('/nonexistent-a2-retained-evidence','unknown' as 'historical').issues).toContain('unsupported-capture-profile');
  const missing=evaluatePilotApplicationEvidence('/nonexistent-a2-retained-evidence','current-dc9f4983');
  expect(missing.accepted).toBe(false);
  expect(missing.issues.some(issue=>issue.startsWith('evidence-error:'))).toBe(true);
 });
});

describe('A2 reset pilot aggregation',()=>{
 it('does not qualify missing application and clip fixture evidence',async()=>{
  const result=await evaluatePilotAggregate(null,null);
  expect(result.decision).toBe('BLOCKED');
  expect(result.issues).toContain('application-evidence-unqualified');
  expect(result.issues).toContain('controlled-clip-fixture-unqualified');
 });
 it('rejects a fabricated pass claim instead of raw validated captures',async()=>{
  const result=await evaluatePilotAggregate(null,{accepted:true,issues:[]});
  expect(result.accepted).toBe(false);
  expect(result.issues).toContain('controlled-clip-fixture-unqualified');
 });
 it('keeps a clip-fixture claim blocked until independent clear-edge evidence is supplied',async()=>{
  const result=await evaluatePilotAggregate(null,{clipFixtureObservation:{accepted:true,issues:[]}});
  expect(result.accepted).toBe(false);
  expect(result.fixture.accepted).toBe(false);
  expect(result.fixture.issues).toContain('clear-depth-edge-sensitivity-unqualified');
  expect(result.fixture.clearEdge.issues).toContain('missing-clear-edge-observation');
 });
 it('does not trust a caller-supplied clear-edge PASS flag',async()=>{
  const result=await evaluatePilotAggregate(null,{
   clipFixtureObservation:{accepted:true,issues:[]},
   clearEdgeObservation:{accepted:true,issues:[]},
  });
  expect(result.accepted).toBe(false);
  expect(result.fixture.accepted).toBe(false);
  expect(result.fixture.clearEdge.accepted).toBe(false);
  expect(result.fixture.clearEdge.issues.length).toBeGreaterThan(0);
 });
 it('requires capture-time Git source proof even when synthetic raw buffers pass the clear evaluator',async()=>{
  const result=await evaluatePilotAggregate(null,{clearEdgeObservation:makeSyntheticClearEdgeObservation()});
  expect(result.accepted).toBe(false);
  expect(result.fixture.clearEdge.accepted).toBe(false);
  expect(result.fixture.clearEdge.issues[0]).toMatch(/^clear-edge-evaluation-error:/);
 });
 it('does not promote nonexistent application evidence to a qualification',async()=>{
  const result=await evaluatePilotAggregate('/nonexistent-a2-retained-evidence',null);
  expect(result.accepted).toBe(false);
  expect(result.issues).toContain('application-evidence-unqualified');
 });
});

describe('A2 clear-edge evaluator mutation controls',()=>{
 it('passes the fixed synthetic sensitivity fixture only as evaluator test data',()=>{
  const observation=makeSyntheticClearEdgeObservation();
  const decision=evaluateA2GroundGlassClearEdgeObservation(observation);
  expect(decision.accepted).toBe(true);
  for(const key of ['legacy','extended'] as const){
   const policy=decision.policyDecisions[key];
   expect(policy.candidateRestoredBufferIdentical).toBe(true);
   expect(policy.variants.fault.issues).toContain('fault-clear-edge-contaminated');
   expect(policy.faultEdgeMaxChannelDelta).toBeGreaterThanOrEqual(8);
  }
 });
 it('rejects a finite surface relabeled as the clear-edge depth witness',()=>{
  const observation=JSON.parse(JSON.stringify(makeSyntheticClearEdgeObservation())) as A2GroundGlassClearEdgeObservation;
  const mutable=observation as unknown as {policies:{legacy:{depthSamples:{clearEdge:{pixelX:number;pixelY:number;rgba:number[]}}}}};
  mutable.policies.legacy.depthSamples.clearEdge.rgba=[...observation.policies.legacy.depthSamples.finiteInterior.rgba];
  const decision=evaluateA2GroundGlassClearEdgeObservation(observation);
  expect(decision.accepted).toBe(false);
  expect(decision.policyDecisions.legacy.variants.candidate.issues).toContain('clear-witness-has-finite-depth-or-source');
 });
 it('rejects candidate RGB contamination at the preselected clear-edge pixel',()=>{
  const observation=JSON.parse(JSON.stringify(makeSyntheticClearEdgeObservation())) as A2GroundGlassClearEdgeObservation;
  const mutable=observation as unknown as {policies:{legacy:{pixelReadbacks:{finalByVariant:{candidate:string}}}}};
  const pixels=decode(mutable.policies.legacy.pixelReadbacks.finalByVariant.candidate);
  putPixel(pixels,A2_GROUND_GLASS_CLEAR_EDGE_WITNESSES.clearEdge.pixelX,
   A2_GROUND_GLASS_CLEAR_EDGE_WITNESSES.clearEdge.pixelY,[0,0,12,0]);
  mutable.policies.legacy.pixelReadbacks.finalByVariant.candidate=encode(pixels);
  const decision=evaluateA2GroundGlassClearEdgeObservation(observation);
  expect(decision.accepted).toBe(false);
  expect(decision.issues).toContain('legacy:candidate-clear-edge-contaminated');
 });
 it('rejects a fault execution whose edge output no longer differs from candidate',()=>{
  const observation=JSON.parse(JSON.stringify(makeSyntheticClearEdgeObservation())) as A2GroundGlassClearEdgeObservation;
  const mutable=observation as unknown as {policies:{legacy:{pixelReadbacks:{finalByVariant:{candidate:string;fault:string}}}}};
  mutable.policies.legacy.pixelReadbacks.finalByVariant.fault=mutable.policies.legacy.pixelReadbacks.finalByVariant.candidate;
  const decision=evaluateA2GroundGlassClearEdgeObservation(observation);
  expect(decision.accepted).toBe(false);
  expect(decision.issues).toContain('legacy:clear-edge-gpu-fault-not-detected');
 });
 it('rejects contradictory clip and attachment metadata even when raw buffers appear valid',()=>{
  const observation=JSON.parse(JSON.stringify(makeSyntheticClearEdgeObservation())) as A2GroundGlassClearEdgeObservation;
  const mutable=observation as unknown as {policies:{extended:{camera:{farM:number};depthAttachment:{bits:number}}}};
  mutable.policies.extended.camera.farM=17.4;
  mutable.policies.extended.depthAttachment.bits=24;
  const decision=evaluateA2GroundGlassClearEdgeObservation(observation);
  expect(decision.accepted).toBe(false);
  expect(decision.issues).toContain('extended:clear-edge-camera-clip-mismatch');
  expect(decision.issues).toContain('extended:clear-edge-depth-attachment-not-verified-d16');
 });
});


describe('A2 capture source equivalence',()=>{
 const source='8dd19fdca4255c7f5a65e51932820b5de82fe764';
 // Exact reviewed raw diff records; fixed independently of candidate metadata.
 const records=[
  [':000000 100644 0000000000000000000000000000000000000000 38816e825c27d6196c9c72a39ff3641914919228 A','src/render/MirrorShiftStudioRoom.ts'],
  [':100644 100644 274c3abd05015de58faca4e0760136bafd47febe 9c7875441714126800b8d10ce67ddfe9705f6c9e M','src/render/MirrorShiftSubjectFactory.tsx'],
  [':100644 100644 5a48019aa5d366fa5b93903b9dd0b8fe21f84639 8c6546b2eb30b54830b432028a0acfe2ec5c9b06 M','src/render/mirrorShiftLighting.ts'],
  [':100644 100644 9c2657f2eddd0a777d4ccfc1bb9182713b0ee20e 1b05586dd52e7587f2391eec311156c32fdcb506 M','src/render/sceneSubjectRegistry.tsx'],
  [':100644 100644 da01b9d321132b245f668560536c8fa569675983 1c7950648363d3bdca5c530deb48570a11c7dd78 M','src/scenes/definitions/mirror-shift.ts'],
 ];
 const raw=(xs:string[][])=>xs.flat().join('\0')+'\0';
 it('accepts the exact audited object set or an unchanged source',()=>{
  expect(isAuditedCaptureSourceDiff(source,raw(records))).toBe(true);
  expect(isAuditedCaptureSourceDiff(source,raw([...records].reverse()))).toBe(true);
  expect(isAuditedCaptureSourceDiff(source,'')).toBe(true);
 });
 it('rejects unrelated changes and changed or incomplete audited blobs',()=>{
  expect(isAuditedCaptureSourceDiff(source,raw([...records,[':100644 100644 '+ 'a'.repeat(40)+' '+ 'b'.repeat(40)+' M','src/render/GroundGlassRTT.tsx']]))).toBe(false);
  const changed=records.map(x=>[...x]);changed[3]![0]=changed[3]![0]!.replace('1b05586dd52e7587f2391eec311156c32fdcb506','f'.repeat(40));
  expect(isAuditedCaptureSourceDiff(source,raw(changed))).toBe(false);
  expect(isAuditedCaptureSourceDiff(source,raw(records.slice(1)))).toBe(false);
  expect(isAuditedCaptureSourceDiff('0'.repeat(40),raw(records))).toBe(false);
  expect(isAuditedCaptureSourceDiff(source,raw([...records,records[0]!]))).toBe(false);
  expect(isAuditedCaptureSourceDiff(source,raw(records).slice(0,-1))).toBe(false);
 });
});
