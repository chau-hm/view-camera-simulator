import {describe, expect, it} from 'vitest';
import {evaluatePilotAggregate} from '../../../scripts/ground-glass-a2/assess-pilot.mjs';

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
