import {describe, expect, it} from 'vitest';
import {evaluatePilotAggregate, isAuditedCaptureSourceDiff} from '../../../scripts/ground-glass-a2/assess-pilot.mjs';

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
 it('does not promote nonexistent application evidence to a qualification',async()=>{
  const result=await evaluatePilotAggregate('/nonexistent-a2-retained-evidence',null);
  expect(result.accepted).toBe(false);
  expect(result.issues).toContain('application-evidence-unqualified');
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
