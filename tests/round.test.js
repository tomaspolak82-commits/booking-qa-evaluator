// The whole round with a fake exec (tests/fixtures/round-child.mjs): what it runs, what it writes, what it prints.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LIMIT_MINUTES } from '../runner/round.mjs';
import { startRound } from '../runner/start.mjs';
import { storeRecord } from '../runner/store.mjs';
import { summaryProblems } from '../src/public-summary.js';

const MARKER = 'QA-TRIAL-MARKER-5c1e';
const child = fileURLToPath(new URL('./fixtures/round-child.mjs', import.meta.url));
const script = fileURLToPath(new URL('../runner/round.mjs', import.meta.url));

const t = (id, status) => ({ id, status, expectedStatus: 'passed', title: MARKER });
const GREEN = { status: 'ok', tests: [t('a', 'passed'), t('b', 'passed')] };
const RED = { status: 'test_fail', tests: [t('a', 'passed'), t('b', 'failed')] };

function workspace(app = 'const a = "kde masáž proběhne: u nás, nebo u vás.",\n') {
  const root = mkdtempSync(join(tmpdir(), 'evaluator-round-'));
  mkdirSync(join(root, 'suite/app_src/src/texts'), { recursive: true });
  mkdirSync(join(root, 'suite/scripts/lib'), { recursive: true });
  writeFileSync(join(root, 'suite/scripts/lib/config.mjs'), `export const APP_COMMIT = '${'b'.repeat(40)}';\n`);
  writeFileSync(join(root, 'suite/app_src/src/texts/cs.ts'), app);
  return root;
}

function round(root, plan) {
  rmSync(join(root, 'out'), { recursive: true, force: true });
  rmSync(join(root, 'calls.jsonl'), { force: true });
  const result = spawnSync(process.execPath, [child, root, JSON.stringify(plan)], { encoding: 'utf8' });
  const output = result.stdout + result.stderr;
  assert.ok(!output.includes(MARKER), 'the marker leaked to the output');
  const calls = existsSync(join(root, 'calls.jsonl'))
    ? readFileSync(join(root, 'calls.jsonl'), 'utf8').trim().split('\n').map((line) => JSON.parse(line))
    : [];
  return { code: result.status, output, calls, suiteRuns: calls.filter((c) => c.line.includes('ci-run.mjs')) };
}

const out = (root, name) => join(root, 'out', name);
const json = (file) => JSON.parse(readFileSync(file, 'utf8'));
const files = (root) => (existsSync(join(root, 'out')) ? readdirSync(join(root, 'out')) : []);
// What the job "record" of round.yml does. Returns its exit code: 0 when it refused nothing.
const record = (root) =>
  storeRecord({ from: join(root, 'out'), to: join(root, 'runs/trials/1'), roundId: 1, suiteCommit: 'a'.repeat(40) });
// What the job "start" does with the next attempt: true when the tests may run.
function startsAgain(root) {
  const outputFile = join(root, 'outputs');
  rmSync(outputFile, { force: true });
  startRound({
    inputs: { roundId: '1', attempt: '2', suiteCommit: 'a'.repeat(40), mode: 'trial' },
    paths: { suite: join(root, 'suite'), runs: join(root, 'runs') },
    runAttempt: '1',
    outputFile,
  });
  return existsSync(outputFile);
}

test('a caught bug: verdict, summary, records and logs; the same round does not start again', () => {
  const root = workspace();
  const first = round(root, { baseline: GREEN, mutant: RED });
  assert.equal(first.code, 0, first.output);
  assert.deepEqual(json(out(root, 'verdict.json')), { state: 'caught', caughtBy: ['b'] });

  const summary = json(out(root, 'summary.json'));
  assert.deepEqual(summaryProblems(summary, { areas: ['trial'] }), []);
  assert.deepEqual(summary, {
    round: 1, date: '2026-12-19', area: 'trial', suiteCommit: 'a'.repeat(40), suiteDate: '2026-12-18', state: 'caught', costUsd: 0, minutes: 28.5,
  });
  assert.ok(!readFileSync(out(root, 'summary.json'), 'utf8').includes(MARKER));
  assert.equal(json(out(root, 'baseline-record.json')).tests.length, 2);
  assert.equal(json(out(root, 'mutant-record.json')).tests[1].status, 'failed');
  assert.deepEqual(readdirSync(out(root, 'logs')).sort(), ['baseline-build.log', 'baseline.log', 'mutant-build.log', 'mutant.log', 'setup.log', 'suite-date.log']);
  assert.equal(readFileSync(out(root, 'logs/baseline-build.log'), 'utf8'), 'build 1\n');
  assert.equal(readFileSync(out(root, 'logs/mutant-build.log'), 'utf8'), 'build 2\n');
  assert.equal(json(out(root, 'mutant-result.json')).status, 'test_fail');
  assert.ok(first.suiteRuns.every((c) => c.timeoutMs > 0), 'a run of the tests needs a time limit');
  assert.deepEqual(first.suiteRuns.map((c) => c.dirty), [null, '1'], 'only the second run may test a changed app');

  assert.equal(record(root), 0);
  assert.equal(startsAgain(root), false);
});

test('preparation runs the commands of the suite in order, the password only where the database is used', () => {
  const root = workspace();
  const { calls } = round(root, { baseline: GREEN, mutant: GREEN });
  assert.deepEqual(calls.map((c) => c.line), [
    'bash scripts/ci/retry.sh npm ci',
    'bash ../scripts/ci/retry.sh npm ci',
    'bash scripts/ci/retry.sh node node_modules/@playwright/test/cli.js install --with-deps chromium',
    'bash scripts/ci/retry.sh bash scripts/ci/db-up.sh',
    'bash scripts/ci/retry.sh node scripts/ci-setup-db.mjs',
    'git log -1 --format=%cs',
    'node scripts/ci-run.mjs',
    'node scripts/ci-run.mjs',
  ]);
  assert.equal(calls[1].cwd, join(root, 'suite', 'app_src'));
  const password = calls[3].password;
  assert.match(password, /^[0-9a-f]{48}$/);
  assert.deepEqual(calls.map((c) => c.password === password), [false, false, false, true, true, false, true, true]);
  assert.deepEqual(json(out(root, 'verdict.json')), { state: 'not_caught', caughtBy: [] });
});

test('a failed preparation writes only the attempt, the next attempt of the round runs', () => {
  const root = workspace();
  const failed = round(root, { fail: 'db-up.sh', baseline: GREEN, mutant: RED });
  assert.equal(failed.code, 1);
  assert.deepEqual(files(root).sort(), ['attempts', 'logs']);
  assert.deepEqual(json(out(root, 'attempts/1.json')), { state: 'infra_fail', step: 'database' });
  assert.equal(failed.suiteRuns.length, 0);

  assert.equal(record(root), 0);
  assert.equal(startsAgain(root), true);
  const next = round(root, { attempt: '2', baseline: GREEN, mutant: RED });
  assert.equal(next.code, 0);
  assert.equal(json(out(root, 'verdict.json')).state, 'caught');
});

test('a trial bug that does not fit the app is a failed preparation, not an invalid round', () => {
  const root = workspace('another text');
  const result = round(root, { baseline: GREEN, mutant: RED });
  assert.equal(result.code, 1);
  assert.deepEqual(json(out(root, 'attempts/1.json')), { state: 'infra_fail', step: 'trial_bug' });
  assert.equal(existsSync(out(root, 'verdict.json')), false);
  assert.equal(result.suiteRuns.length, 0);
});

test('a clean run with a known bug of the app goes on to the run with the bug', () => {
  const root = workspace();
  const result = round(root, { baseline: { ...GREEN, status: 'known_bug' }, mutant: RED });
  assert.equal(result.suiteRuns.length, 2);
  assert.equal(json(out(root, 'verdict.json')).state, 'caught');
});

test('a red clean run ends the round without the second run and leaves the app clean', () => {
  for (const [baseline, state] of [[RED, 'baseline_test_fail'], [{ status: 'build_fail' }, 'baseline_build_fail'], ['nothing', 'infra_fail']]) {
    const root = workspace();
    const result = round(root, { baseline, mutant: RED });
    assert.equal(result.code, 0);
    assert.equal(result.suiteRuns.length, 1);
    assert.deepEqual(json(out(root, 'verdict.json')), { state, caughtBy: [] });
    assert.equal(json(out(root, 'summary.json')).state, state);
    assert.ok(!readFileSync(join(root, 'suite/app_src/src/texts/cs.ts'), 'utf8').includes(MARKER));
    assert.equal(result.output.includes('no_result'), baseline === 'nothing');
  }
});

test('results of an earlier run are never taken for results of this one', () => {
  const root = workspace();
  const result = round(root, { baseline: GREEN, mutant: 'nothing' });
  assert.equal(result.code, 0);
  assert.equal(json(out(root, 'verdict.json')).state, 'infra_fail');
  assert.equal(existsSync(out(root, 'mutant-record.json')), false);
});

test('a crash after the clean run started is final infra_fail, so no test runs twice', () => {
  const root = workspace();
  const result = round(root, { baseline: 'broken', mutant: RED });
  assert.equal(result.code, 1);
  assert.deepEqual(json(out(root, 'verdict.json')), { state: 'infra_fail', caughtBy: [] });
  assert.equal(json(out(root, 'summary.json')).state, 'infra_fail');
  assert.ok(readFileSync(out(root, 'logs/error.log'), 'utf8').length > 0);
  assert.equal(record(root), 0);
  assert.equal(startsAgain(root), false);
});

test('a round killed in the middle of the tests already has the final infra_fail', () => {
  for (const plan of [{ baseline: 'killed', mutant: RED }, { baseline: GREEN, mutant: 'killed' }]) {
    const root = workspace();
    assert.equal(round(root, plan).code, 9);
    assert.deepEqual(json(out(root, 'verdict.json')), { state: 'infra_fail', caughtBy: [] });
    const summary = json(out(root, 'summary.json'));
    assert.deepEqual(summaryProblems(summary, { areas: ['trial'] }), []);
    assert.equal(summary.state, 'infra_fail');
    assert.equal(summary.minutes, 114.3, 'time so far plus the limits of both runs');
    assert.equal(record(root), 0);
    assert.equal(startsAgain(root), false);
  }
});

test('a run of the tests over its time limit is infra_fail with a summary', () => {
  const root = workspace();
  const result = round(root, { baseline: GREEN, mutant: 'timeout' });
  assert.equal(result.code, 0);
  assert.match(result.output, /^mutant: timeout /m);
  assert.equal(json(out(root, 'verdict.json')).state, 'infra_fail');
  assert.equal(json(out(root, 'summary.json')).state, 'infra_fail');
});

test('the limit of the job leaves at least 15 minutes for the preparation', () => {
  const workflow = readFileSync(new URL('../.github/workflows/round.yml', import.meta.url), 'utf8');
  const job = Number(workflow.match(/^  measure:[\s\S]*?timeout-minutes: (\d+)/m)[1]);
  assert.ok(job >= LIMIT_MINUTES.baseline + LIMIT_MINUTES.mutant + 15);
});

test('a summary that does not pass the check is not written and the round is infra_fail', () => {
  const root = workspace();
  const result = round(root, { baseline: GREEN, mutant: RED, suiteDate: MARKER });
  assert.equal(result.code, 1);
  assert.equal(json(out(root, 'verdict.json')).state, 'infra_fail');
  assert.equal(existsSync(out(root, 'summary.json')), false);
});

test('invalid inputs stop the round before anything runs', () => {
  const bad = [
    { roundId: '0' }, { roundId: '1.5' }, { roundId: '../1' }, { roundId: '' }, { attempt: '0' }, { attempt: 'x' },
    { suiteCommit: 'main' }, { suiteCommit: 'A'.repeat(40) }, { mode: 'live' }, { mode: '' },
  ];
  for (const inputs of bad) {
    const root = workspace();
    const result = round(root, { ...inputs, baseline: GREEN, mutant: RED });
    assert.equal(result.code, 1);
    assert.match(result.output, /invalid input/, JSON.stringify(inputs));
    assert.deepEqual(result.calls, []);
    assert.deepEqual(files(root), []);
  }
});

test('the command line reads the environment and hides an error from the output', () => {
  const root = workspace();
  const env = {
    ...process.env, ROUND_ID: '1', ATTEMPT: '1', SUITE_COMMIT: MARKER, MODE: 'trial',
    SUITE_DIR: join(root, 'suite'), OUT_DIR: join(root, 'out'),
  };
  const result = spawnSync(process.execPath, [script], { encoding: 'utf8', env });
  assert.equal(result.status, 1);
  assert.equal(result.stdout, 'error: unhandled\n');
  assert.equal(result.stderr, '');
  assert.match(readFileSync(out(root, 'error.log'), 'utf8'), /suiteCommit/);
});
