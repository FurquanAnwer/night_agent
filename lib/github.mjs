const BASE = 'https://api.github.com';
export async function github(path, token, accept = 'application/vnd.github+json') {
  const response = await fetch(`${BASE}${path}`, { headers: { Authorization: `Bearer ${token}`, Accept: accept, 'X-GitHub-Api-Version': '2022-11-28' }, redirect: 'follow' });
  if (!response.ok) throw new Error(`GitHub API ${response.status} at ${path}`);
  return accept === 'application/vnd.github+json' ? response.json() : response.text();
}
export async function failedRuns(repo, token) {
  const data = await github(`/repos/${repo}/actions/runs?status=failure&per_page=20`, token);
  return data.workflow_runs ?? [];
}
export async function logsForRun(repo, token, runId) {
  const data = await github(`/repos/${repo}/actions/runs/${runId}/jobs?per_page=100`, token);
  const failed = (data.jobs ?? []).filter(job => job.conclusion === 'failure');
  const parts = [];
  for (const job of failed) {
    const logs = await github(`/repos/${repo}/actions/jobs/${job.id}/logs`, token, 'text/plain');
    parts.push(`Job: ${job.name}\n${logs}`);
  }
  return parts.join('\n').slice(-200_000);
}
