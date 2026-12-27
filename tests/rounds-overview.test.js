// Overview of all rounds on the public page (site/lib/rounds.js; docs/roadmap.md, "Obsah veřejné stránky").
import assert from 'node:assert/strict';
import test from 'node:test';
import { STATES } from '../src/verdict.js';
import { PREPARATION_STATES } from '../src/public-summary.js';
import { REASON, filterRounds, isUnconfirmed, overview, roundFromHash, sentence, wilson } from '../site/lib/rounds.js';

const round = (n, state, extra = {}) => ({ round: n, date: `2026-12-${String(n).padStart(2, '0')}`, state, costUsd: n / 10, minutes: n * 2, ...extra });
const ROUNDS = [
  round(1, 'caught'),
  round(2, 'not_caught'),
  round(3, 'infra_fail'),
  round(4, 'caught', { disputed: true }),
  round(5, 'infra_fail'),
  round(6, 'budget_stop'),
];

test('every state without a result has a reason in words', () => {
  const without = [...STATES, ...PREPARATION_STATES].filter((s) => !['caught', 'not_caught'].includes(s));
  assert.deepEqual(Object.keys(REASON).sort(), without.sort());
});

test('the overview counts valid, disputed and resultless rounds, with reasons', () => {
  const o = overview(ROUNDS);
  assert.equal(o.total, 6);
  assert.equal(o.valid, 2);
  assert.equal(o.disputed, 1);
  assert.equal(o.withoutResult, 3);
  assert.deepEqual(o.reasons.map((r) => [r.state, r.count]), [['infra_fail', 2], ['budget_stop', 1]]);
});

test('the overview counts caught and missed bugs of valid rounds and clean runs that passed', () => {
  const o = overview([...ROUNDS, round(7, 'baseline_test_fail'), round(8, 'invalid')]);
  assert.equal(o.caught, 1);
  assert.equal(o.missed, 1);
  // Rounds 1, 2 and the disputed 4 passed the clean run, 7 failed it; 3, 5, 6 and 8 tell nothing about it.
  assert.deepEqual(o.cleanRuns, { passed: 3, total: 4 });
});

test('the overview says who reviewed the valid rounds and how many were not confirmed', () => {
  const person = (agrees) => ({ review: { realistic: true, agrees } });
  const ai = (confirmed) => ({ review: { by: 'ai', confirmed } });
  const o = overview([
    round(1, 'caught', person(true)),
    round(2, 'not_caught', person(false)),
    round(3, 'caught'), // not reviewed yet
    round(4, 'caught', ai(true)),
    round(5, 'not_caught', ai(false)),
    round(6, 'not_caught', ai(false)),
    round(7, 'caught', { ...ai(false), disputed: true }), // out of the score
    round(8, 'infra_fail'),
  ]);
  assert.equal(o.valid, 6);
  assert.deepEqual(o.reviews, { person: 2, ai: 3, unconfirmed: 3 });
});

test('a round is unconfirmed only when it has a review that does not agree', () => {
  for (const review of [{ by: 'ai', confirmed: true }, { realistic: true, agrees: true }]) assert.equal(isUnconfirmed({ review }), false);
  for (const review of [{ by: 'ai', confirmed: false }, { realistic: false, agrees: true }, { realistic: true, agrees: false }]) assert.equal(isUnconfirmed({ review }), true);
  assert.equal(isUnconfirmed({}), false);
});

test('the cost of one missed bug counts every round run, and is null before any bug is missed', () => {
  const o = overview([round(1, 'caught'), round(2, 'not_caught'), round(3, 'infra_fail'), round(4, 'not_caught')]);
  assert.ok(Math.abs(o.costPerMissed - 1.0 / 2) < 1e-9);
  assert.equal(overview([round(1, 'caught'), round(2, 'not_caught', { disputed: true })]).costPerMissed, null);
});

test('the Wilson interval matches known values and refuses impossible shares', () => {
  const near = (a, b) => Math.abs(a - b) < 0.0005;
  const eight = wilson(8, 10);
  assert.ok(near(eight.low, 0.4902) && near(eight.high, 0.9433), JSON.stringify(eight));
  assert.ok(near(wilson(0, 10).low, 0) && near(wilson(0, 10).high, 0.2775));
  assert.ok(near(wilson(10, 10).low, 0.7225) && near(wilson(10, 10).high, 1));
  for (const [k, n] of [[1, 0], [-1, 5], [6, 5], [1.5, 5]]) assert.throws(() => wilson(k, n));
});

test('the overview gives the period, the last round, totals and averages of all rounds', () => {
  const o = overview([round(3, 'caught'), round(1, 'not_caught')]);
  assert.equal(o.from, '2026-12-01');
  assert.equal(o.to, '2026-12-03');
  assert.equal(o.last, 3);
  assert.ok(Math.abs(o.cost.total - 0.4) < 1e-9);
  assert.ok(Math.abs(o.cost.average - 0.2) < 1e-9);
  assert.equal(o.minutes.total, 8);
  assert.equal(o.minutes.average, 4);
});

test('no rounds give no overview, an unknown state stops it', () => {
  assert.equal(overview([]), null);
  assert.throws(() => overview([round(1, 'lost')]), /unknown state/);
  assert.throws(() => sentence(round(1, 'lost')), /unknown state/);
});

test('the filter puts a disputed round among the rounds without a result', () => {
  const numbers = (filter) => filterRounds(ROUNDS, filter).map((r) => r.round);
  assert.deepEqual(numbers('all'), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(numbers('caught'), [1]);
  assert.deepEqual(numbers('not_caught'), [2]);
  assert.deepEqual(numbers('other'), [3, 4, 5, 6]);
  assert.throws(() => filterRounds(ROUNDS, 'some'), /unknown filter/);
});

test('one sentence says the result of a round', () => {
  assert.match(sentence(ROUNDS[0]), /chytily/);
  assert.match(sentence(ROUNDS[1]), /unikla/);
  assert.match(sentence(ROUNDS[2]), /bez výsledku: selhalo prostředí/);
  assert.match(sentence(ROUNDS[3]), /vyřazené/);
});

test('the page address #kolo-N opens round N and nothing else does', () => {
  assert.equal(roundFromHash('#kolo-5'), 5);
  assert.equal(roundFromHash('#kolo-12'), 12);
  for (const hash of ['', '#kola', '#kolo-0', '#kolo-05', '#kolo-5x', '#kolo-']) assert.equal(roundFromHash(hash), null);
});
