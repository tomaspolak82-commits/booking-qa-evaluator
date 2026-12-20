// Score of the public page (spec R3, R6, P10).
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { STATES } from '../src/verdict.js';
import { PREPARATION_STATES } from '../src/public-summary.js';
import { score } from '../site/lib/score.js';

const rounds = (...states) => states.map((state, i) => ({ round: i + 1, state }));
const caught = (n) => rounds(...Array(n).fill('caught'));

test('the score is hidden with 9 valid rounds and shown with 10', () => {
  assert.equal(score(caught(9)).shown, false);
  assert.equal(score(caught(10)).shown, true);
});

test('non-valid-rounds-excluded-from-score', () => {
  const all = rounds(...new Set([...STATES, ...PREPARATION_STATES]));
  const result = score(all);
  assert.deepEqual(result.valid.map((r) => r.state).sort(), ['caught', 'not_caught']);
  assert.equal(result.caught, 1);
});

test('a disputed round does not count', () => {
  const list = caught(10);
  list[0].disputed = true;
  const result = score(list);
  assert.equal(result.valid.length, 9);
  assert.equal(result.caught, 9);
  assert.equal(result.shown, false);
});

test('an unknown state is an error, not a skipped round', () => {
  assert.throws(() => score(rounds('caught', 'oops')), /round 2 has an unknown state/);
});

test('the data of the page have only public fields', () => {
  const data = JSON.parse(readFileSync(new URL('../site/data/rounds.json', import.meta.url), 'utf8'));
  const allowed = ['round', 'date', 'area', 'suiteCommit', 'suiteDate', 'state', 'costUsd', 'minutes', 'disputed'];
  for (const round of data.rounds) assert.deepEqual(Object.keys(round).filter((k) => !allowed.includes(k)), []);
  score(data.rounds);
});
