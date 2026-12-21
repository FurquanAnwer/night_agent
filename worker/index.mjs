import { readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { AgentWorkflowRunner, OmegaRuntime, ToolRegistry, ProviderRegistry, defineWorkflow, inputStep, outputStep, toolStep, tool } from '@future-agi/omega-core';
import { diagnose } from '../lib/diagnose.mjs';
import { failedRuns, logsForRun } from '../lib/github.mjs';
import { RUNS, atomic, readJson, record } from '../lib/store.mjs';

const fixture = JSON.parse(readFileSync(new URL('../fixtures/lockfile-failure.json', import.meta.url), 'utf8'));
const demo = process.argv.includes('--demo');
const once = demo || process.argv.includes('--once');
const repo = process.env.GITHUB_REPO;
const token = process.env.GITHUB_TOKEN;
if (!demo && (!repo || !/^[\w.-]+\/[\w.-]+$/.test(repo) || !token)) {
  throw new Error('Set GITHUB_REPO=owner/repo and GITHUB_TOKEN, or use --demo.');
}

function execute(command, args, cwd, timeout = 120000) {
  return new Promise(resolveResult => {
    const child = spawn(command, args, { cwd, env: process.env, shell: false });
    let output = '';
    const capture = data => { output = (output + data.toString()).slice(-10000); };
    child.stdout.on('data', capture); child.stderr.on('data', capture);
    const timer = setTimeout(() => child.kill('SIGKILL'), timeout);
    child.on('error', error => { clearTimeout(timer); resolveResult({ ok: false, output: error.message }); });
    child.on('close', code => { clearTimeout(timer); resolveResult({ ok: code === 0, output }); });
  });
}

function workflow() {
  return defineWorkflow({ id: 'ci-failure-triage', name: 'CI failure triage', steps: [
    inputStep(),
    toolStep('investigate', 'investigate', { arguments: { logs: '{{input.logs}}' } }),
    toolStep('prepare_fix', 'prepare_fix', { arguments: { kind: '{{nodes.investigate.content.kind}}' } }),
    toolStep('verify', 'verify', { arguments: { kind: '{{nodes.investigate.content.kind}}' } }),
    outputStep('final', { inputFrom: 'nodes.verify.content' })
  ] }).workflow;
}

async function processRun(run) {
  const id = String(run.id);
  const checkpointFile = join(RUNS, `checkpoint-${id}.json`);
  const reportFile = join(RUNS, `report-${id}.json`);
  if (existsSync(reportFile)) return;
  const contextFile = join(RUNS, `context-${id}.json`);
  const context = readJson(contextFile, { diagnosis: null, fix: null, verification: null });
  const saveContext = () => atomic(contextFile, context);
  const tools = new ToolRegistry();
  tools.register(tool({ name: 'investigate', description: 'Classify the failure from job logs.', inputSchema: { logs: 'string' }, execute: ({ logs }) => {
    context.diagnosis = diagnose(logs);
    saveContext();
    record({ runId: id, agent: 'investigator', stage: 'diagnosed', kind: context.diagnosis.kind });
    return context.diagnosis;
  } }));
  tools.register(tool({ name: 'prepare_fix', description: 'Ask Tirion to prepare a lockfile patch in an isolated checkout.', inputSchema: { kind: 'string' }, execute: async ({ kind }) => {
    if (kind !== 'lockfile-mismatch') { context.fix = { status: 'human-review', detail: 'Unsupported failure type.' }; saveContext(); return context.fix; }
    if (demo) { context.fix = { status: 'demo', detail: 'Synthetic log; no code changed.' }; saveContext(); return context.fix; }
    const target = process.env.TARGET_DIR;
    if (process.env.ENABLE_TIRION !== '1' || !target || !existsSync(resolve(target, '.git'))) { context.fix = { status: 'manual', detail: 'Review the diagnosis, then configure an isolated TARGET_DIR and ENABLE_TIRION=1.' }; saveContext(); return context.fix; }
    const prompt = 'The GitHub Actions npm ci job reports a lockfile mismatch. Inspect package.json and package-lock.json, update only the lockfile as needed, and explain the change. Do not commit or push. Do not edit tests or application code.';
    const result = await execute('tirion', ['--prompt', prompt], resolve(target), 180000);
    context.fix = { status: result.ok ? 'prepared' : 'failed', detail: result.output.slice(-2000) };
    saveContext();
    record({ runId: id, agent: 'fixer', stage: context.fix.status });
    return context.fix;
  } }));
  tools.register(tool({ name: 'verify', description: 'Run npm ci and tests after a prepared patch.', inputSchema: { kind: 'string' }, execute: async ({ kind }) => {
    if (kind !== 'lockfile-mismatch' || context.fix?.status !== 'prepared') return { status: 'not-run', detail: 'No local patch was prepared.' };
    const cwd = resolve(process.env.TARGET_DIR);
    const install = await execute('npm', ['ci', '--ignore-scripts'], cwd);
    const tests = install.ok ? await execute('npm', ['test'], cwd) : { ok: false, output: 'npm ci failed; tests skipped.' };
    context.verification = { status: install.ok && tests.ok ? 'passed' : 'failed', install: install.output.slice(-1000), tests: tests.output.slice(-1000) };
    saveContext();
    record({ runId: id, agent: 'verifier', stage: context.verification.status });
    return context.verification;
  } }));
  const runtime = new OmegaRuntime({ tools, providers: new ProviderRegistry() });
  const runner = new AgentWorkflowRunner({ runtime, agents: [], onEvent: event => {
    if (event.kind === 'workflow.checkpointed') {
      atomic(checkpointFile, { workflowRunId: event.workflowRunId, checkpoint: event.checkpoint });
      record({ runId: id, agent: 'omega', stage: 'checkpoint', superstep: event.checkpoint.superstep, completed: event.checkpoint.completedNodeIds });
    }
  } });
  const input = { logs: run.logs };
  const saved = readJson(checkpointFile);
  record({ runId: id, agent: 'omega', stage: saved ? 'resumed' : 'started', url: run.html_url });
  const result = saved ? await runner.resume(workflow(), { input }, { checkpoint: saved.checkpoint }) : await runner.run(workflow(), { input });
  // A resumed workflow can skip tools whose outputs were checkpointed. Derive the report from their saved output.
  const diagnosis = context.diagnosis ?? result.steps?.find(step => step.nodeId === 'investigate')?.content ?? diagnose(run.logs);
  const report = { id: run.id, repo: demo ? 'demo/sample' : repo, url: run.html_url, workflow: run.name, headSha: run.head_sha, finishedAt: new Date().toISOString(), status: result.status, diagnosis, fix: context.fix ?? { status: 'not-run' }, verification: context.verification ?? { status: 'not-run' }, recommendation: diagnosis.recommendation };
  atomic(reportFile, report);
  record({ runId: id, agent: 'reporter', stage: 'reported', status: result.status });
  console.log(JSON.stringify(report, null, 2));
}

const started = Date.now();
const hours = Number(process.env.RUN_HOURS ?? 6);
const pollMs = Math.max(15, Number(process.env.POLL_SECONDS ?? 300)) * 1000;
if (!Number.isFinite(hours) || hours <= 0) throw new Error('RUN_HOURS must be positive.');
do {
  try {
    const runs = demo ? [fixture] : await failedRuns(repo, token);
    for (const run of runs) {
      if (existsSync(join(RUNS, `report-${run.id}.json`))) continue;
      await processRun({ ...run, logs: demo ? run.logs : await logsForRun(repo, token, run.id) });
    }
    record({ agent: 'watcher', stage: 'poll', checked: runs.length });
  } catch (error) { record({ agent: 'watcher', stage: 'error', message: String(error) }); console.error(error); if (once) process.exitCode = 1; }
  if (once || Date.now() - started >= hours * 3600000) break;
  await new Promise(done => setTimeout(done, pollMs));
} while (true);
