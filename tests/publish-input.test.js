// What goes from the private repository to publish-rounds.yml (spec P10, R4). GitHub is simulated.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { publishInput, sendRounds } from '../runner/publish-input.mjs';
import { publishedRows } from '../src/site-data.js';
import { DUE, at, finished, jobsOf, r10, run } from './fixtures/planner.mjs';

const MARKER = 'SECRET-OF-THE-TEST-9d';

test('only the public fields of live rounds go out and the other side takes them', () => {
  const { runs, status } = finished();
  status.rounds[1].note = MARKER;
  const others = [run('Round 3 (rehearsal), attempt 1', DUE), run('Round 5, attempt 1', DUE), run(MARKER, DUE)];
  const data = publishInput({ status, runs: [...others, ...runs.map((r) => ({ ...r, note: MARKER }))] });
  assert.ok(!JSON.stringify(data).includes(MARKER));
  assert.deepEqual(data.runs.map(({ displayTitle }) => displayTitle), ['Round 11 (live), attempt 1', 'Round 10 (live), attempt 1']);
  assert.deepEqual(publishedRows({ data, previous: [] }).map(({ round, state }) => [round, state]), [[10, 'caught'], [11, 'caught']]);
});

test('of a review by an AI only the yes or no goes out', () => {
  const { runs, status } = finished({ change: { review: { by: 'ai', confirmed: false } } });
  const rows = publishedRows({ data: publishInput({ status, runs }), previous: [] });
  assert.deepEqual(rows.map(({ review }) => review), [undefined, { by: 'ai', confirmed: false }]);
  status.rounds[1].review.reason = MARKER;
  assert.throws(() => publishedRows({ data: publishInput({ status, runs }), previous: [] }), (error) => !error.message.includes(MARKER));
});

async function send(change = {}, { token = true, runs, jobs } = {}) {
  const input = finished(change);
  const sent = [];
  const hub = {
    runsOf: async () => runs ?? input.runs, status: async () => input.status,
    jobs: async (repo, id) => (jobs ?? input.jobs).filter(({ runId }) => runId === id),
  };
  const code = await sendRounds({ hub, publisher: token ? { start: async (...args) => sent.push(args) } : null, repo: 'owner/private' });
  assert.equal(code, 0);
  return sent;
}

test('the rounds are sent after a clean check of the logs', async () => {
  const [[repo, workflow, { data }], ...more] = await send();
  assert.deepEqual([repo, workflow, more.length], ['tomaspolak82-commits/booking-qa-evaluator', 'publish-rounds.yml', 0]);
  assert.deepEqual(JSON.parse(data).rounds.map(({ round }) => round), [10, 11]);
});

test('nothing is sent without a token or without a clean check of the logs of the last finished round', async () => {
  assert.deepEqual(await send({}, { token: false }), []);
  for (const conclusion of ['failure', 'cancelled', undefined]) assert.deepEqual(await send({ jobs: { 'log-check': conclusion } }), []);
  const active = run('Round 12 (live), attempt 1', at(DUE, 60), null);
  assert.equal((await send({}, { runs: [active, r10], jobs: jobsOf(r10) })).length, 1);
  assert.deepEqual(await send({}, { runs: [active, r10], jobs: jobsOf(r10, { 'log-check': 'failure' }) }), []);
});
