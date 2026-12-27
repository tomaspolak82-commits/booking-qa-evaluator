// status.json and the text for the review (spec rules R4, R21; architecture rule A11). The bugs in these tests are invented.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import areas from '../config/areas.json' with { type: 'json' };
import models from '../config/models.json' with { type: 'json' };
import { buildStatus, daysOf } from '../src/round-status.js';

const script = fileURLToPath(new URL('../runner/status.mjs', import.meta.url));
const MARKER = 'SECRET-OF-THE-TEST-3f';
const area = areas[0].id;
const SUITE = 'a'.repeat(40);
const MONTH = new Date().toISOString().slice(0, 7);
const skippedKey = { role: 'check', model: models.find(({ route }) => route === 'gemini').id, reason: 'config_error' };
const prepared = (change = {}) => ({
  area, suiteCommit: SUITE, costUsd: 0.25, failures: [],
  candidates: [
    { number: 1, mutant: { file: 'a.ts', original: 'rejected', replacement: 'rejected' }, checkReason: MARKER, skipped: [] },
    { number: 2, mutant: { file: `${MARKER}.ts`, original: `${MARKER} old`, replacement: `${MARKER} new` }, checkReason: MARKER, skipped: [] },
  ], ...change,
});
const summary = (round, state) => ({
  round, date: `${MONTH}-01`, area, suiteCommit: SUITE, suiteDate: '2026-01-01', state, costUsd: 0.25, minutes: 15,
});
const record = (status) => ({ tests: [
  { id: 'x', titlePath: [MARKER, 'the guest books'], status, error: status === 'failed' ? { message: `Error: ${MARKER}` } : null },
  { id: 'y', titlePath: ['another'], status: 'passed', error: null },
] });
const round = (n, state, change = {}) => ({
  [`rounds/${n}/prepared.json`]: prepared(change),
  [`rounds/${n}/round.json`]: { bug: { number: 2 } },
  [`rounds/${n}/rationale.md`]: `# ${MARKER} rationale`,
  [`rounds/${n}/verdict.json`]: { state, caughtBy: state === 'caught' ? ['x'] : [] },
  [`rounds/${n}/baseline-record.json`]: record('passed'),
  [`rounds/${n}/mutant-record.json`]: record(state === 'caught' ? 'failed' : 'passed'),
  [`summaries/${n}.json`]: summary(n, state),
});

function run(files, days = [`day ${MONTH}-02`, '', ...Object.keys(files)].join('\n')) {
  const root = mkdtempSync(join(tmpdir(), 'evaluator-status-'));
  for (const [name, value] of Object.entries({ ...files, '../days.txt': days })) {
    const file = join(root, 'runs', name);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value));
  }
  const { status, stdout, stderr } = spawnSync(process.execPath, [script], {
    encoding: 'utf8', env: { ...process.env, RUNS_DIR: join(root, 'runs'), DAYS_FILE: join(root, 'days.txt'), ERROR_FILE: join(root, 'error/e.log') },
  });
  assert.ok(!(stdout + stderr).includes(MARKER), 'the bug leaked to the output');
  const text = (name) => (existsSync(join(root, 'runs', name)) ? readFileSync(join(root, 'runs', name), 'utf8') : null);
  return { code: status, output: stdout, text };
}

test('the status says the states, the prices and the failed keys and nothing about a bug', () => {
  const { code, output, text } = run({
    ...round(1, 'caught'), ...round(2, 'not_caught', { failures: [{ kind: 'x', skipped: [skippedKey] }] }),
    'rehearsals/1/prepared.json': prepared({ costUsd: 0.5 }), 'model-trials/1/mutants.json': { costUsd: 1, attempts: [] },
  });
  assert.deepEqual([code, output], [0, 'status: ok rounds=2 prompts=2\n']);
  assert.ok(!text('status.json').includes(MARKER) && !text('status.json').includes(area));
  const { writtenAt, ...stored } = JSON.parse(text('status.json'));
  assert.ok(Math.abs(Date.now() - Date.parse(writtenAt)) < 60_000);
  assert.deepEqual(stored, {
    month: { month: MONTH, costUsd: 2 },
    rounds: [
      { round: 1, state: 'caught', tested: true, costUsd: 0.25, suiteCommit: SUITE, failedKeys: [] },
      { round: 2, state: 'not_caught', tested: true, costUsd: 0.25, suiteCommit: SUITE, failedKeys: ['gemini'] },
    ],
  });
});

test('a round without a result is told from one whose tests began, and neither gets a text for the review', () => {
  const { 'summaries/2.json': _, ...noSummary } = round(2, 'infra_fail');
  const { code, text } = run({ 'rounds/1/prepared.json': prepared(), ...noSummary, ...round(3, 'invalid') });
  assert.equal(code, 0);
  assert.deepEqual(JSON.parse(text('status.json')).rounds.map(({ state, tested }) => [state, tested]), [[null, false], [null, true], ['invalid', true]]);
  for (const n of [1, 2, 3]) assert.equal(text(`rounds/${n}/review-prompt.txt`), null);
});

test('the text for the review has the used bug, the result and the answer to fill in', () => {
  const { text } = run({ ...round(1, 'caught'), ...round(2, 'not_caught') });
  const caught = text('rounds/1/review-prompt.txt');
  for (const part of [`# ${MARKER} rationale`, `${MARKER} old`, `${MARKER} new`, 'Výsledek: chycená', `${MARKER} › the guest books`, `Error: ${MARKER}`,
    'Kopie s chybou: testů 2, spadlo 1', 'Kolo 1\nchyba je reálná: ano / ne / nevím\ns výsledkem souhlasím: ano / ne / nevím']) assert.ok(caught.includes(part), part);
  assert.ok(!caught.includes('rejected'));
  const missed = text('rounds/2/review-prompt.txt');
  assert.ok(missed.includes('Výsledek: nechycená') && missed.includes('Testy, které chybu chytily: 0') && missed.includes('Kolo 2\n'));
});

test('a damaged file is an error and no status is written', () => {
  const good = round(1, 'caught');
  for (const bad of [
    { 'rounds/1/prepared.json': '{' }, { 'rounds/1/prepared.json': prepared({ costUsd: undefined }) },
    { 'rounds/1/prepared.json': prepared({ suiteCommit: MARKER }) }, { 'summaries/1.json': { ...summary(1, 'caught'), note: MARKER } },
    { 'summaries/1.json': summary(2, 'caught') }, { 'summaries/1.json': summary(1, MARKER) },
  ]) {
    const { code, output, text } = run({ ...good, ...bad });
    assert.deepEqual([code, output, text('status.json')], [1, 'error: unhandled\n', null]);
  }
});

test('a price counts in the month of the last change of its file', () => {
  const days = daysOf('day 2026-12-03\n\nrounds/1/prepared.json\n\nday 2026-11-30\n\nrounds/1/prepared.json\nrounds/2/prepared.json\n');
  assert.deepEqual(days, { 'rounds/1/prepared.json': '2026-12-03', 'rounds/2/prepared.json': '2026-11-30' });
  const paid = [{ path: 'rounds/1/prepared.json', costUsd: 1 }, { path: 'rounds/2/prepared.json', costUsd: 5 }];
  const status = (list) => buildStatus({ rounds: [], paid: list, days, writtenAt: '2026-12-31T10:00:00.000Z', models, areas: [area] });
  assert.deepEqual(status(paid).month, { month: '2026-12', costUsd: 1 });
  assert.throws(() => status([{ path: 'rounds/3/prepared.json', costUsd: 1 }]), /no day/);
  assert.throws(() => daysOf('rounds/1/prepared.json'));
});
