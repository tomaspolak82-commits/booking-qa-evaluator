// The result of a trial of the models, counted from the numbers a person accepted (spec P4, point 15; rule R21).
// The attempts are invented; nothing here comes from the application.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { acceptedNumbers, trialScore } from '../src/trial-score.js';
import models from '../config/models.json' with { type: 'json' };

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const MARKER = 'SECRET-OF-THE-TEST-7a';
const main = models.filter(({ backup }) => !backup).map(({ id }) => id);
const [first, second] = main;

const attempt = (model, number, change = {}) => ({
  model, number, problems: number === null ? ['not_confirmed'] : [], costUsd: 0.1, madeBy: { model, family: MARKER, version: MARKER },
  area: MARKER, mutant: { file: MARKER, original: MARKER, replacement: MARKER, rationale: { change: MARKER } }, ...change,
});
const score = (attempts, accepted) => trialScore({ attempts, models: main, accepted }).map(({ costUsd, ...row }) => row);

test('each main model gets its own counts and its price', () => {
  const attempts = [attempt(first, 2), attempt(second, 1), attempt(first, 3), attempt(first, null), attempt(second, null)];
  const rows = trialScore({ attempts, models: main, accepted: [1, 3] });
  assert.deepEqual(rows.map(({ costUsd, ...row }) => row), [
    { model: first, attempts: 3, unanswered: 0, unjudged: 0, usable: 2, accepted: 1 },
    { model: second, attempts: 2, unanswered: 0, unjudged: 0, usable: 1, accepted: 1 },
  ]);
  assert.ok(Math.abs(rows[0].costUsd - 0.3) < 1e-9);
});

test('a bug made by another model, or by none, means that the tried model did not answer', () => {
  const attempts = [
    attempt(first, 1, { madeBy: { model: second } }),
    attempt(first, null, { madeBy: null, problems: ['api_unavailable'] }),
    attempt(second, 2),
  ];
  assert.deepEqual(score(attempts, [1, 2]), [
    { model: first, attempts: 2, unanswered: 2, unjudged: 0, usable: 0, accepted: 0 },
    { model: second, attempts: 1, unanswered: 0, unjudged: 0, usable: 1, accepted: 1 },
  ]);
});

test('a bug that nobody checked or built is not counted against its model in silence', () => {
  const attempts = ['api_unavailable', 'config_error', 'not_built', 'build_failed'].map((code) => attempt(first, null, { problems: [code] }));
  assert.equal(score(attempts, [])[0].unjudged, 3);
});

test('nothing accepted is a valid answer, also for a trial without attempts', () => {
  assert.deepEqual(score([attempt(first, 1)], []).map(({ accepted }) => accepted), [0, 0]);
  assert.deepEqual(score([], []).map(({ attempts }) => attempts), [0, 0]);
});

test('an unknown number and an attempt of an unknown model are errors', () => {
  assert.throws(() => score([attempt(first, 1), attempt(second, null)], [2]), /unknown number/);
  assert.throws(() => score([attempt('another-model', 1)], []), /unknown model/);
});

test('the numbers are read from a text, a repeated or malformed one is an error', () => {
  assert.deepEqual(acceptedNumbers(''), []);
  assert.deepEqual(acceptedNumbers('  '), []);
  assert.deepEqual(acceptedNumbers('3, 1,10'), [3, 1, 10]);
  for (const text of ['1,1', '1,,2', '1,', '0', '-1', '1.5', '1 2', 'x', undefined]) {
    assert.throws(() => acceptedNumbers(text), /invalid input/, String(text));
  }
});

function run(accepted, file) {
  const root = mkdtempSync(join(tmpdir(), 'evaluator-score-'));
  const mutants = join(root, 'mutants.json');
  if (file !== undefined) writeFileSync(mutants, file);
  const { status, stdout, stderr } = spawnSync(process.execPath, [join(ROOT, 'runner/trial-score.mjs')], {
    encoding: 'utf8', env: { ...process.env, ACCEPTED: accepted, MUTANTS_FILE: mutants, ERROR_FILE: join(root, 'error/e.log') },
  });
  return [status, stdout, stderr];
}

test('the log has only counts and the price, nothing else of the stored trial', () => {
  const stored = JSON.stringify({ costUsd: 0.4, attempts: [attempt(first, 1), attempt(second, 2), attempt(first, null)] });
  assert.deepEqual(run('1,2', stored), [0, [
    'score: ok model=1 attempts=2 unanswered=0 unjudged=0 usable=1 accepted=1 cost=0.2',
    'score: ok model=2 attempts=1 unanswered=0 unjudged=0 usable=1 accepted=1 cost=0.1',
    '',
  ].join('\n'), '']);
});

test('an error says nothing about the trial', () => {
  const stored = JSON.stringify({ attempts: [attempt(first, 1)] });
  assert.deepEqual(run('7', stored), [1, 'error: unhandled\n', '']);
  assert.deepEqual(run('', `{ "${MARKER}`), [1, 'error: unhandled\n', '']);
  assert.deepEqual(run('', undefined), [1, 'error: ENOENT\n', '']);
});
