// The data of the public page from status.json and the list of runs (docs/plans/results-page/plan.md, "Data"; spec R4).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { score } from '../site/lib/score.js';
import { checkSiteData, daysSinceLastRound, publishedRows, siteFile, siteRows } from '../src/site-data.js';

const run = (round, attempt, startedAt, updatedAt, conclusion = 'success') =>
  ({ displayTitle: `Round ${round} (live), attempt ${attempt}`, conclusion, startedAt, updatedAt });

test('a round gets its date in Prague, its cost and the minutes of its last finished attempt', () => {
  const status = { rounds: [{ round: 1, state: 'caught', tested: true, costUsd: 0.0861244, failedKeys: [] }] };
  const runs = [
    run(1, 1, '2026-12-20T23:10:00Z', '2026-12-20T23:13:00Z', 'failure'),
    run(1, 2, '2026-12-20T23:30:00Z', '2026-12-20T23:47:20Z'),
    run(1, 3, '2026-12-20T23:50:00Z', '2026-12-20T23:51:00Z', 'cancelled'),
    { displayTitle: 'Round 1 (rehearsal), attempt 9', conclusion: 'success', startedAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-01T11:00:00Z' },
  ];
  assert.deepEqual(siteRows({ status, runs }).rows, [{ round: 1, date: '2026-12-21', state: 'caught', costUsd: 0.086124, minutes: 17 }]);
});

test('a round without a result waits and a disputed round stays disputed', () => {
  const status = { rounds: [{ round: 2, state: 'not_caught', costUsd: 0.1 }, { round: 3, state: null, costUsd: 0.02 }] };
  const runs = [run(2, 1, '2026-12-20T10:00:00Z', '2026-12-20T10:18:00Z')];
  const { rows, waiting } = siteRows({ status, runs, previous: [{ round: 2, disputed: true }] });
  assert.equal(rows[0].disputed, true);
  assert.deepEqual(waiting, [3]);
});

test('a round that began its tests and has no result is an environment failure, not a waiting one', () => {
  const status = { rounds: [{ round: 2, state: null, tested: true, costUsd: 0.1 }, { round: 3, state: null, tested: false, costUsd: 0.1 }] };
  const { rows, waiting } = siteRows({ status, runs: [run(2, 1, '2026-12-20T10:00:00Z', '2026-12-20T10:18:00Z', 'failure')] });
  assert.deepEqual(rows.map(({ round, state }) => [round, state]), [[2, 'infra_fail']]);
  assert.deepEqual(waiting, [3]);
});

test('a round with a wrong setup is not on the page', () => {
  const status = { rounds: [{ round: 2, state: 'config_error', tested: false, costUsd: 0 }] };
  assert.deepEqual(siteRows({ status, runs: [run(2, 1, '2026-12-20T10:00:00Z', '2026-12-20T10:01:00Z', 'failure')] }), { rows: [], waiting: [] });
});

test('a round whose run is no longer in the list keeps the date and the minutes it has on the page', () => {
  const status = { rounds: [{ round: 2, state: 'caught', tested: true, costUsd: 0.1 }] };
  const previous = [{ round: 2, date: '2026-12-20', state: 'caught', costUsd: 0.1, minutes: 18 }];
  assert.deepEqual(siteRows({ status, runs: [], previous }).rows, previous);
});

test('the review of a round, set by hand, stays and keeps its two answers only', () => {
  const status = { rounds: [{ round: 2, state: 'not_caught', costUsd: 0.1 }, { round: 3, state: 'caught', costUsd: 0.1 }] };
  const runs = [run(2, 1, '2026-12-20T10:00:00Z', '2026-12-20T10:18:00Z'), run(3, 1, '2026-12-20T11:00:00Z', '2026-12-20T11:18:00Z')];
  const { rows } = siteRows({ status, runs, previous: [{ round: 2, review: { agrees: true, realistic: false } }] });
  assert.deepEqual(rows[0].review, { realistic: false, agrees: true });
  assert.equal(Object.hasOwn(rows[1], 'review'), false);
});

test('a review with anything but two yes/no answers stops the update, so no text about the bug gets to the page', () => {
  const status = { rounds: [{ round: 2, state: 'caught', costUsd: 0.1 }] };
  const runs = [run(2, 1, '2026-12-20T10:00:00Z', '2026-12-20T10:18:00Z')];
  for (const review of [
    { realistic: true, agrees: true, note: 'the booking form keeps a cancelled slot' },
    { realistic: 'ano', agrees: true },
    { realistic: true },
    'ano',
    { by: 'ai', confirmed: 'ano' },
    { by: 'ai', confirmed: true, reason: 'the booking form keeps a cancelled slot' },
    { by: 'the booking form', confirmed: true },
    { by: 'ai', realistic: true, agrees: true },
  ]) {
    assert.throws(() => siteRows({ status, runs, previous: [{ round: 2, review }] }), /two yes\/no answers/);
  }
});

test('a round gets the review by an AI from the status and a review by a person is never replaced', () => {
  const ai = (confirmed) => ({ by: 'ai', confirmed });
  const reviewed = (round, review) => ({ round, state: 'caught', costUsd: 0.1, review });
  const status = { rounds: [reviewed(2, ai(false)), reviewed(3, ai(false)), reviewed(4, null)] };
  const runs = [2, 3, 4].map((round) => run(round, 1, '2026-12-20T10:00:00Z', '2026-12-20T10:18:00Z'));
  const person = { realistic: true, agrees: true };
  const { rows } = siteRows({ status, runs, previous: [{ round: 2, review: person }] });
  assert.deepEqual(rows.map(({ review }) => review), [person, ai(false), undefined]);
});

test('a review by an AI that is on the page cannot change or disappear', () => {
  const runs = [run(3, 1, '2026-12-20T10:00:00Z', '2026-12-20T10:18:00Z')];
  const previous = [{ round: 3, review: { by: 'ai', confirmed: false } }];
  const update = (review) => siteRows({ status: { rounds: [{ round: 3, state: 'caught', costUsd: 0.1, review }] }, runs, previous });
  assert.deepEqual(update({ confirmed: false, by: 'ai' }).rows[0].review, previous[0].review);
  for (const review of [null, undefined, { by: 'ai', confirmed: true }]) assert.throws(() => update(review), /round 3: its review on the page would change/);
});

test('a round without a result cannot have a review', () => {
  const status = { rounds: [{ round: 2, state: 'infra_fail', costUsd: 0.1 }] };
  const runs = [run(2, 1, '2026-12-20T10:00:00Z', '2026-12-20T10:18:00Z')];
  assert.throws(() => siteRows({ status, runs, previous: [{ round: 2, review: { realistic: true, agrees: true } }] }), /no result to review/);
});

test('a state that is not a known state stops the update, so no text gets to the page', () => {
  const status = { rounds: [{ round: 1, state: 'the bug was in the booking form', costUsd: 0.1 }] };
  assert.throws(() => siteRows({ status, runs: [run(1, 1, '2026-12-20T10:00:00Z', '2026-12-20T10:18:00Z')] }), /known states/);
});

test('a round without a finished run is not filled in', () => {
  const status = { rounds: [{ round: 4, state: 'caught', costUsd: 0.1 }] };
  assert.throws(() => siteRows({ status, runs: [run(4, 1, '2026-12-20T10:00:00Z', '2026-12-20T10:01:00Z', 'cancelled')] }), /no finished run/);
});

test('the file has one round per line and parses back to the rows', () => {
  const rows = [{ round: 1, date: '2026-12-20', state: 'caught', costUsd: 0.086124, minutes: 17 }];
  const text = siteFile(rows);
  assert.equal(text, '{\n  "rounds": [\n    { "round": 1, "date": "2026-12-20", "state": "caught", "costUsd": 0.086124, "minutes": 17 }\n  ]\n}\n');
  assert.deepEqual(JSON.parse(text).rounds, rows);
});

test('text written by hand into rounds.json is refused in every place and not repeated', () => {
  const row = { round: 1, date: '2026-12-20', state: 'caught', costUsd: 0.1, minutes: 17 };
  const text = 'the cancelled slot stays blocked';
  checkSiteData({ rounds: [{ ...row, disputed: true, review: { realistic: true, agrees: false } }] });
  checkSiteData({ rounds: [{ ...row, review: { by: 'ai', confirmed: false } }] });
  const damaged = [
    { rounds: [row], note: text },
    ...['round', 'date', 'suiteCommit', 'suiteDate', 'state', 'costUsd', 'minutes', 'disputed', 'review', 'note'].map((field) => ({ rounds: [{ ...row, [field]: text }] })),
    { rounds: [{ round: 1 }] },
  ];
  for (const data of damaged) assert.throws(() => checkSiteData(data), (error) => !error.message.includes(text));
});

test('a mark disputed in another form stops the update instead of getting lost', () => {
  assert.throws(() => siteRows({ status: { rounds: [] }, runs: [], previous: [{ round: 1, disputed: 'yes' }] }), /only be true/);
});

// The whole way of the data: the records of the private repository (status.json) -> rounds.json -> the score on the page (R6).
test('published-score-matches-round-records', () => {
  const records = (states) => ({
    status: { rounds: states.map((state, i) => ({ round: i + 1, state, costUsd: 0.1 })) },
    runs: states.map((_, i) => run(i + 1, 1, '2026-12-20T10:00:00Z', '2026-12-20T10:18:00Z')),
  });
  const published = (states, disputed = []) =>
    score(JSON.parse(siteFile(siteRows({ ...records(states), previous: disputed.map((round) => ({ round, disputed: true })) }).rows)).rounds);

  // Rounds 1 to 7 caught, 8 to 10 not caught, 11 to 13 without a valid result, 14 without any result yet.
  const states = [...Array(7).fill('caught'), ...Array(3).fill('not_caught'), 'invalid', 'infra_fail', 'baseline_test_fail', null];
  const all = published(states);
  assert.deepEqual([all.caught, all.valid.length, all.shown], [7, 10, true]);

  // A disputed round leaves both numbers, and with 9 valid rounds the score is hidden again.
  const withoutOne = published(states, [2]);
  assert.deepEqual([withoutOne.caught, withoutOne.valid.length, withoutOne.shown], [6, 9, false]);
});

// --- The input of publish-rounds.yml ---------------------------------------------

const PAGE = [{ round: 1, date: '2026-12-20', state: 'caught', costUsd: 0.1, minutes: 18, review: { realistic: true, agrees: true } }];
const input = (rounds, runs) => ({
  rounds: rounds.map(([round, state, tested = true]) => ({ round, state, tested, costUsd: 0.1, review: null })),
  runs: runs ?? rounds.map(([round]) => run(round, 1, '2026-12-20T10:00:00Z', '2026-12-20T10:18:00Z')),
});

test('a new round is added and the earlier ones keep their review and their mark disputed', () => {
  const previous = [{ ...PAGE[0], disputed: true }];
  const rows = publishedRows({ data: input([[1, 'caught'], [2, 'not_caught']]), previous });
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0], previous[0]);
  assert.equal(rows[1].state, 'not_caught');
});

test('the same data give the same file', () => {
  const rows = publishedRows({ data: input([[1, 'caught']]), previous: PAGE });
  assert.equal(siteFile(rows), siteFile(publishedRows({ data: input([[1, 'caught']]), previous: rows })));
});

test('a round on the page cannot disappear', () => {
  for (const rounds of [[], [[2, 'caught']], [[1, null, false]], [[1, 'config_error', false]]]) {
    assert.throws(() => publishedRows({ data: input(rounds), previous: PAGE }), /round 1: it is on the page and would disappear/);
  }
});

test('a result on the page cannot change', () => {
  for (const state of ['not_caught', 'infra_fail']) {
    const previous = [{ round: 1, date: '2026-12-20', state: 'caught', costUsd: 0.1, minutes: 18 }];
    assert.throws(() => publishedRows({ data: input([[1, state]]), previous }), /round 1: its result on the page would change/);
  }
});

test('an input in another form is refused and its text is not repeated', () => {
  const text = 'the cancelled slot stays blocked';
  const good = input([[1, 'caught']]);
  const damaged = [
    null, text, [], {}, { ...good, note: text }, { rounds: good.rounds }, { rounds: text, runs: [] }, { rounds: [null], runs: [] },
    ...['round', 'state', 'tested', 'costUsd', 'review', 'note'].map((field) => ({ ...good, rounds: [{ ...good.rounds[0], [field]: text }] })),
    { ...good, rounds: [{ round: 1, state: 'caught', costUsd: 0.1, review: null }] },
    { ...good, rounds: [{ round: 1, state: 'caught', tested: true, costUsd: 0.1 }] },
    // A person writes a review only by hand in this repository.
    { ...good, rounds: [{ ...good.rounds[0], review: { realistic: true, agrees: true } }] },
    { ...good, rounds: [{ ...good.rounds[0], state: 'infra_fail', review: { by: 'ai', confirmed: true } }] },
    { ...good, rounds: [good.rounds[0], good.rounds[0]] },
    ...['displayTitle', 'conclusion', 'startedAt', 'updatedAt', 'note'].map((field) => ({ ...good, runs: [{ ...good.runs[0], [field]: text }] })),
    { ...good, runs: [{ ...good.runs[0], displayTitle: 'Round 1 (rehearsal), attempt 1' }] },
  ];
  for (const data of damaged) {
    assert.throws(() => publishedRows({ data, previous: PAGE }), (error) => error.constructor === Error && !error.message.includes(text), JSON.stringify(data));
  }
});

test('the days since the last round are counted by the day in Prague', () => {
  const rows = [{ round: 2, date: '2026-12-20' }, { round: 1, date: '2026-12-17' }];
  assert.equal(daysSinceLastRound(rows, '2026-12-20T22:59:00Z'), 0);
  assert.equal(daysSinceLastRound(rows, '2026-12-20T23:01:00Z'), 1);
  assert.equal(daysSinceLastRound([{ round: 1, date: '2027-03-27' }], '2027-03-29T10:00:00Z'), 2);
  assert.throws(() => daysSinceLastRound([], '2026-12-20T10:00:00Z'), /no round/);
  assert.throws(() => daysSinceLastRound(rows, '2026-12-19T10:00:00Z'), /future/);
});
