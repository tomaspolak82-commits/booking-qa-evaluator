// The script of plan-round.yml: which calls to GitHub it makes for each decision. GitHub is simulated.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { github } from '../runner/github.mjs';
import { planOnce } from '../runner/plan-round.mjs';
import { DUE, NEWER_SUITE, at, base, finished, jobsOf, r10, run } from './fixtures/planner.mjs';

const REPO = 'owner/private';
const raw = (r) => ({ id: r.id, display_title: r.title, status: r.status, conclusion: r.conclusion, created_at: r.createdAt, run_started_at: r.startedAt, updated_at: r.updatedAt });

// seen: the started round appears in the list; when false, never.
async function check(input, { manual = false, seen = true } = {}) {
  const calls = [];
  let started = null;
  const fetch = async (url, { method, body }) => {
    const path = url.replace('https://api.test/', '');
    if (method !== 'GET') {
      calls.push([method, path, ...(body ? [JSON.parse(body)] : [])]);
      const inputs = body && JSON.parse(body).inputs;
      if (inputs?.round_id) started = run(`Round ${inputs.round_id} (live), attempt ${inputs.attempt}`, input.now, null);
      return new Response(null, { status: 204 });
    }
    const answer = () => {
      if (path.includes('/workflows/round.yml/runs')) return { workflow_runs: [...(seen && started ? [started] : []), ...input.runs].map(raw) };
      if (path.includes('/jobs')) return { jobs: input.jobs };
      if (path.includes('/actions/runs?')) return { workflow_runs: path.includes('page=1&') ? input.runs.map(raw) : [] };
      if (path.includes('/contents/status.json')) return input.status;
      if (path.endsWith('booking-qa-suite/commits/main')) return { sha: input.suiteHead };
      throw new Error(`unexpected ${path}`);
    };
    return Response.json(answer());
  };
  const outputFile = join(mkdtempSync(join(tmpdir(), 'planner-')), 'output');
  const hub = github({ api: 'https://api.test', token: 'x', fetch });
  const code = await planOnce({ hub, repo: REPO, manual, now: input.now, wait: async () => {}, outputFile });
  return { code, calls, output: existsSync(outputFile) ? readFileSync(outputFile, 'utf8') : '' };
}

test('a due round is started once with texts as inputs', async () => {
  const { code, calls } = await check(base());
  assert.equal(code, 0);
  assert.deepEqual(calls, [['POST', `repos/${REPO}/actions/workflows/round.yml/dispatches`,
    { ref: 'main', inputs: { round_id: '11', attempt: '1', suite_commit: NEWER_SUITE, mode: 'live' } }]]);
});

test('a round that does not appear in the list is an error, so that somebody looks', async () => {
  await assert.rejects(check(base(), { seen: false }), /not in the list/);
});

test('waiting does nothing, a missing status is made again', async () => {
  assert.deepEqual(await check({ ...base(), now: at(DUE, -60) }), { code: 0, calls: [], output: '' });
  const trial = run('Model trial 2', at(r10.updatedAt, 60));
  const { code, calls } = await check({ ...base(), runs: [trial, r10] });
  assert.deepEqual([code, calls], [0, [['POST', `repos/${REPO}/actions/workflows/status.yml/dispatches`, { ref: 'main', inputs: {} }]]]);
});

test('a stop turns off only the planner, fails and says the reason; a person starts a round after it', async () => {
  const input = finished({ jobs: { 'log-check': 'failure' } });
  const { code, calls, output } = await check(input);
  assert.deepEqual([code, calls, output], [1, [['PUT', `repos/${REPO}/actions/workflows/plan-round.yml/disable`]], 'reason=leak\n']);
  const again = await check(input, { manual: true });
  assert.deepEqual([again.code, again.calls.length, again.calls[0][2].inputs.round_id], [0, 1, '12']);
});

test('all pages of the runs are read and an error of GitHub has no text of it', async () => {
  const many = Array.from({ length: 250 }, () => raw(run('Plan round', DUE, 1)));
  const paged = async (url) => {
    const page = Number(new URL(url).searchParams.get('page'));
    return Response.json({ workflow_runs: many.slice((page - 1) * 100, page * 100) });
  };
  assert.equal((await github({ api: 'https://api.test', token: 'x', fetch: paged }).runs(REPO, DUE)).length, 250);
  const broken = github({ api: 'https://api.test', token: 'x', fetch: async () => new Response('SECRET', { status: 502 }) });
  await assert.rejects(broken.head(REPO), (error) => error.message === 'GitHub GET: HTTP 502');
});
