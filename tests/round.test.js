// The whole round with a fake exec (tests/fixtures/round-child.mjs): what it runs, what it writes, what it prints.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import areas from '../config/areas.json' with { type: 'json' };
import { CHECK_MINUTES } from '../runner/app-check.mjs';
import { LIMIT_MINUTES } from '../runner/round.mjs';
import { startRound } from '../runner/start.mjs';
import { storeRecord } from '../runner/store.mjs';
import { summaryProblems } from '../src/public-summary.js';

const MARKER = 'QA-TRIAL-MARKER-5c1e';
const child = fileURLToPath(new URL('./fixtures/round-child.mjs', import.meta.url));
const script = fileURLToPath(new URL('../runner/round.mjs', import.meta.url));

const AREA = areas[0].id;
// candidates.json of a round with generated bugs, as the job start makes it.
const made = (numbers, change = {}) => ({
  area: AREA, attemptsUsed: 3, costUsd: 0.25, minutes: 5,
  candidates: numbers.map((number) => ({
    number, file: 'src/texts/cs.ts', original: 'u nás, nebo u vás.', replacement: `u nás, nebo u vás. ${MARKER} BUG-${number}`,
  })),
  ...change,
});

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

function round(root, { candidates, ...plan }) {
  if (candidates) writeFileSync(join(root, 'candidates.json'), JSON.stringify(candidates));
  rmSync(join(root, 'out'), { recursive: true, force: true });
  rmSync(join(root, 'calls.jsonl'), { force: true });
  const result = spawnSync(process.execPath, [child, root, JSON.stringify(plan)], { encoding: 'utf8' });
  const output = result.stdout + result.stderr;
  assert.ok(!output.includes(MARKER), 'the marker leaked to the output');
  const calls = existsSync(join(root, 'calls.jsonl'))
    ? readFileSync(join(root, 'calls.jsonl'), 'utf8').trim().split('\n').map((line) => JSON.parse(line))
    : [];
  return { code: result.status, output, calls, suiteRuns: calls.filter((c) => c.line.includes('ci-run.mjs')), builds: calls.filter((c) => c.line.endsWith('next build')) };
}

const out = (root, name) => join(root, 'out', name);
const json = (file) => JSON.parse(readFileSync(file, 'utf8'));
const files = (root) => (existsSync(join(root, 'out')) ? readdirSync(join(root, 'out')) : []);
// What the job "record" of round.yml does. Returns its exit code: 0 when it refused nothing.
const record = (root) =>
  storeRecord({
    inputs: { roundId: '1', attempt: '1', suiteCommit: 'a'.repeat(40), mode: 'trial' }, evaluatorCommit: 'e'.repeat(40), from: join(root, 'out'), runs: join(root, 'runs'),
  });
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
  assert.deepEqual(readdirSync(out(root, 'logs')).sort(), ['app-check.log', 'baseline-build.log', 'baseline.log', 'mutant-build.log', 'mutant.log', 'setup.log', 'suite-date.log']);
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
    'node node_modules/next/dist/bin/next build',
    'node node_modules/next/dist/bin/next start -p 3199 -H 127.0.0.1',
    'node node_modules/next/dist/bin/next build',
    'node node_modules/next/dist/bin/next start -p 3199 -H 127.0.0.1',
    'node scripts/ci-run.mjs',
    'node scripts/ci-run.mjs',
  ]);
  assert.equal(calls[1].cwd, join(root, 'suite', 'app_src'));
  const password = calls[3].password;
  assert.match(password, /^[0-9a-f]{48}$/);
  assert.deepEqual(calls.map((c) => c.password === password), [false, false, false, true, true, false, true, true, true, true, true, true]);
  assert.deepEqual(calls.map((c) => c.bug), [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 1], 'the clean run sees the clean app');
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
  assert.deepEqual(json(out(root, 'attempts/1.json')), { state: 'infra_fail', step: 'bug_text' });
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
    assert.deepEqual(json(out(root, 'bugs.json')), { used: null, failed: [] }, 'a bug that was not run is not used');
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
  // The clean app and three bugs are checked before the tests.
  assert.ok(job >= LIMIT_MINUTES.baseline + LIMIT_MINUTES.mutant + 4 * (CHECK_MINUTES.build + CHECK_MINUTES.start) + 15);
});

test('a summary that does not pass the check is not written and the round is infra_fail', () => {
  const root = workspace();
  const result = round(root, { baseline: GREEN, mutant: RED, suiteDate: MARKER });
  assert.equal(result.code, 1);
  assert.equal(json(out(root, 'verdict.json')).state, 'infra_fail');
  assert.equal(existsSync(out(root, 'summary.json')), false);
});

test('a round with generated bugs uses the first one; area, price and minutes of the preparation are in the summary', () => {
  for (const mode of ['rehearsal', 'live']) {
    const root = workspace();
    const result = round(root, { mode, candidates: made([1, 2, 3]), baseline: GREEN, mutant: RED });
    assert.equal(result.code, 0, result.output);
    assert.deepEqual(json(out(root, 'bugs.json')), { used: 1, failed: [] });
    const summary = json(out(root, 'summary.json'));
    assert.deepEqual([summary.state, summary.area, summary.costUsd, summary.minutes], ['caught', AREA, 0.25, 33.5]);
    assert.deepEqual(result.builds.map((c) => c.bug), [0, 1]);
    assert.equal(existsSync(join(root, 'candidates.json')), false, 'the app could read the other bugs');
  }
});

test('R17 broken-baseline-is-not-invalid: an app that does not build without a bug ends as baseline_build_fail', () => {
  for (const candidates of [made([]), made([1, 2, 3])]) {
    const root = workspace();
    const result = round(root, { mode: 'live', candidates, clean: 'build_fail', bugs: ['build_fail', 'build_fail', 'build_fail'] });
    assert.equal(result.code, 0);
    assert.deepEqual(json(out(root, 'verdict.json')), { state: 'baseline_build_fail', caughtBy: [] });
    assert.equal(json(out(root, 'summary.json')).state, 'baseline_build_fail');
    assert.deepEqual([result.builds.length, result.suiteRuns.length], [1, 0]);
  }
});

test('P4: a bug with which the app does not build or start is left out and the next one is used', () => {
  for (const [end, problem] of [['build_fail', 'build_failed'], ['build_timeout', 'build_failed'], ['start_fail', 'start_failed'], ['start_timeout', 'start_failed']]) {
    const root = workspace();
    const result = round(root, { mode: 'live', candidates: made([1, 3]), bugs: [end], baseline: GREEN, mutant: RED });
    assert.equal(result.code, 0, result.output);
    assert.deepEqual(json(out(root, 'bugs.json')), { used: 3, failed: [{ number: 1, problem }] });
    assert.deepEqual(result.suiteRuns.map((c) => c.bug), [0, 3]);
    assert.equal(json(out(root, 'verdict.json')).state, 'caught');
  }
});

test('P4: no usable bug after all the attempts is invalid, without any test', () => {
  for (const candidates of [made([1, 2, 3]), made([])]) {
    const root = workspace();
    const result = round(root, { mode: 'live', candidates, bugs: ['build_fail', 'start_fail', 'build_fail'] });
    assert.equal(result.code, 0);
    assert.deepEqual(json(out(root, 'verdict.json')), { state: 'invalid', caughtBy: [] });
    assert.equal(json(out(root, 'summary.json')).state, 'invalid');
    assert.equal(json(out(root, 'bugs.json')).failed.length, candidates.candidates.length);
    assert.equal(result.suiteRuns.length, 0);
  }
});

test('no usable bug while an attempt is left: no result, so the next attempt of the round makes another bug', () => {
  const root = workspace();
  const result = round(root, { mode: 'live', candidates: made([1, 2], { attemptsUsed: 2 }), bugs: ['build_fail', 'build_fail'] });
  assert.equal(result.code, 1);
  assert.deepEqual(json(out(root, 'attempts/1.json')), { state: 'infra_fail', step: 'no_bug' });
  assert.deepEqual([existsSync(out(root, 'verdict.json')), result.suiteRuns.length], [false, 0]);
});

test('a check of the app broken by the environment says nothing about a bug: the round may run again', () => {
  for (const [plan, step] of [[{ clean: 'build_timeout' }, 'clean_build'], [{ clean: 'start_fail' }, 'clean_start'], [{ clean: 'start_timeout' }, 'clean_start']]) {
    const root = workspace();
    const result = round(root, { mode: 'live', candidates: made([1]), ...plan });
    assert.deepEqual([result.code, json(out(root, 'attempts/1.json'))], [1, { state: 'infra_fail', step }]);
    assert.equal(existsSync(out(root, 'verdict.json')), false);
  }
  const root = workspace();
  const result = round(root, { mode: 'live', candidates: made([1, 2, 3]), bugs: ['build_missing'] });
  assert.equal(result.code, 1);
  assert.deepEqual([existsSync(out(root, 'verdict.json')), json(out(root, 'bugs.json')).failed], [false, []]);
});

test('a generated round without its bugs does not start the tests', () => {
  const root = workspace();
  const result = round(root, { mode: 'live', baseline: GREEN, mutant: RED });
  assert.deepEqual([result.code, result.suiteRuns.length, existsSync(out(root, 'verdict.json'))], [1, 0, false]);
});

test('a round killed during the run with the bug has it as used, one killed before does not', () => {
  for (const [plan, used] of [[{ baseline: 'killed' }, null], [{ baseline: GREEN, mutant: 'killed' }, 1]]) {
    const root = workspace();
    round(root, { mode: 'live', candidates: made([1]), ...plan });
    assert.equal(json(out(root, 'bugs.json')).used, used);
  }
});

test('invalid inputs stop the round before anything runs', () => {
  const bad = [
    { roundId: '0' }, { roundId: '1.5' }, { roundId: '../1' }, { roundId: '' }, { attempt: '0' }, { attempt: 'x' },
    { suiteCommit: 'main' }, { suiteCommit: 'A'.repeat(40) }, { mode: 'other' }, { mode: '' },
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
