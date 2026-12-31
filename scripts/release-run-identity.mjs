// Main CI run identity is also required by release jobs that do not qualify candidates.
export const REPO = 'chau-hm/view-camera-simulator';

export function verifyRun(run, { id, attempt, source, path, event, workflowId }) {
  if (String(run.id) !== id || run.run_attempt !== Number(attempt) || run.path !== path || run.workflow_id !== workflowId ||
      run.event !== event || run.status !== 'completed' || run.conclusion !== 'success' || run.head_sha !== source ||
      run.head_branch !== 'main' || run.repository?.full_name !== REPO || run.head_repository?.full_name !== REPO) throw new Error(`INELIGIBLE:Untrusted run: ${id} attempt ${attempt}`);
}

export const REPO_ID = 1283640696;
export const MAX_ARCHIVE = 128 * 1024 * 1024;
export function verifyArtifactMetadata(artifact, { artifactId, producerId, attempt, source, now = Date.now() }) {
  if (String(artifact.id) !== artifactId || artifact.name !== `pages-candidate-${producerId}-${attempt}` || artifact.expired !== false ||
      !Number.isSafeInteger(artifact.size_in_bytes) || artifact.size_in_bytes <= 0 || artifact.size_in_bytes > MAX_ARCHIVE ||
      !/^sha256:[a-f0-9]{64}$/.test(artifact.digest ?? '') || !Number.isFinite(Date.parse(artifact.created_at)) || !Number.isFinite(Date.parse(artifact.expires_at)) || Date.parse(artifact.expires_at) <= now ||
      String(artifact.workflow_run?.id) !== producerId || artifact.workflow_run?.head_sha !== source || artifact.workflow_run?.head_branch !== 'main' ||
      artifact.workflow_run?.repository_id !== REPO_ID || artifact.workflow_run?.head_repository_id !== REPO_ID) throw new Error('INELIGIBLE:Untrusted, missing, expired or mismatched artifact');
}
