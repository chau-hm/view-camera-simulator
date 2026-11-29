// Interpret one reviewed, source-bound Mirror Shift push run. This establishes
// only that push's browser evidence; it is not cumulative qualification or
// issuer authentication. The caller must obtain metadata and step logs from
// GitHub and verify the source workflow and routing dependency blobs from Git.
// The returned decision is not an authenticated issuer result.
const REPOSITORY = 'chau-hm/view-camera-simulator';
const WORKFLOW = '.github/workflows/mirror-shift-qualification.yml';
const REVIEWED_WORKFLOW = '28afdd9eed1d88749cf3956233ffdb04f30090a9';
const SHA = /^[a-f0-9]{40}$/;
const ID = /^[1-9][0-9]*$/;
const ROUTE = 'Select current-head browser contracts';
const SETUP = 'Install dependencies and Chromium';
const REFLECTION = 'Run Mirror Shift WebGL reflection qualification';
const GATHER = 'Run ordinary Ground Glass gather qualification';

export function assessMirrorShiftRun({ source, workflowBlob, run, attempt, jobs, routeLog }) {
  const fail = (reason) => { throw new Error(`mirror-shift-evidence-unverified:${reason}`); };
  if (!SHA.test(source ?? '') || workflowBlob !== REVIEWED_WORKFLOW || !ID.test(String(run?.id ?? '')) ||
      !Number.isSafeInteger(attempt) || attempt < 1 || run.run_attempt !== attempt || run.path !== WORKFLOW ||
      run.event !== 'push' || run.head_branch !== 'main' || run.head_sha !== source ||
      run.repository?.full_name !== REPOSITORY || run.head_repository?.full_name !== REPOSITORY ||
      run.status !== 'completed' || run.conclusion !== 'success') fail('run');
  if (!Array.isArray(jobs?.jobs) || jobs.total_count !== jobs.jobs.length || jobs.jobs.some((job) =>
    !ID.test(String(job.id ?? '')) || String(job.run_id) !== String(run.id) || job.run_attempt !== attempt || job.head_sha !== source) ||
      new Set(jobs.jobs.map((job) => String(job.id))).size !== jobs.jobs.length) fail('job-inventory');
  const matches = jobs.jobs.filter((job) => job.name === 'reflection');
  if (matches.length !== 1 || matches[0].status !== 'completed' || matches[0].conclusion !== 'success' || !Array.isArray(matches[0].steps)) fail('job');
  const numbers = matches[0].steps.map((entry) => entry.number);
  if (numbers.some((number) => !Number.isSafeInteger(number) || number < 1) || new Set(numbers).size !== numbers.length) fail('step-inventory');
  const step = (name, expected) => {
    const entries = matches[0].steps.filter((item) => item.name === name);
    if (entries.length !== 1 || entries[0].status !== 'completed' || entries[0].conclusion !== expected ||
        !Number.isSafeInteger(entries[0].number) || entries[0].number < 1) fail(`step:${name}`);
    return entries[0];
  };
  const routeStep = step(ROUTE, 'success');
  if (typeof routeLog !== 'string') fail('route-log');
  const decisions = [...routeLog.matchAll(/(?:^|\n)[^\n]*?Inspected ([0-9]+) changed paths\. Mirror Shift reflection: (true|false)\. Shared gather: (true|false)\.(?:\r?$)/gm)];
  if (decisions.length !== 1) fail('route-decision');
  const reflection = decisions[0][2] === 'true', sharedGather = decisions[0][3] === 'true';
  if (sharedGather && !reflection) fail('inconsistent-route');
  step(SETUP, reflection ? 'success' : 'skipped');
  step(REFLECTION, reflection ? 'success' : 'skipped');
  step(GATHER, sharedGather ? 'success' : 'skipped');
  return { status: 'PUSH_BROWSER_EVIDENCE_CONSISTENT', source, runId: String(run.id), attempt, jobId: String(matches[0].id), routeStep: routeStep.number,
    changedPathCount: Number(decisions[0][1]), reflection: reflection ? 'EXECUTED' : 'NOT_APPLICABLE_TO_PUSH',
    sharedGather: sharedGather ? 'EXECUTED' : 'NOT_APPLICABLE_TO_PUSH', cumulativeQualification: 'NOT_ESTABLISHED' };
}
