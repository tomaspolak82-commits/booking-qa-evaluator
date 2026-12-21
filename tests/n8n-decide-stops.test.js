// When the tick of n8n stops the measurement, keeps the monthly limits and counts its own failures (spec P7, P12, R4, R7, R18).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import limits from '../config/limits.json' with { type: 'json' };
import { DUE, NO_TESTS, START_11, at, base, context, decide, entry, finished, jobsOf, memory, outage, r10, run, statusOf, statusRun, tick } from './fixtures/n8n-tick.mjs';

// --- Stops ------------------------------------------------------------------------

test('a wrong setup stops everything, the button repeats the same round with the same commit', () => {
  const failedKeys = ['openrouter', 'gemini'];
  const { input } = finished({ state: 'config_error', conclusion: 'failure', jobs: NO_TESTS, change: { failedKeys } });
  const first = decide(input);
  assert.deepEqual([first.action, first.memory.stopped], [{ type: 'mail', kind: 'setup', round: 11 }, 'setup']);
  let quiet = first;
  for (const now of [at(input.now, 15), '2027-01-20T10:00:00Z']) {
    quiet = decide({ ...input, now, memory: quiet.memory });
    assert.deepEqual([quiet.action, quiet.memory.stopped], [null, 'setup']);
  }
  const again = decide({ ...input, now: '2027-01-20T10:00:00Z', memory: { ...quiet.memory, request: 'live' } });
  assert.deepEqual(again.action, { ...START_11, attempt: 2 });
  assert.deepEqual([again.memory.stopped, again.memory.request, again.memory.current.firstFailureAt], [null, null, null]);

  // The record of the round keeps the keys that failed before the repair; they are not told as new.
  const repaired = finished({ attempt: 2, start: '2027-01-20T10:01:00Z', change: { failedKeys }, memory: again.memory });
  const result = decide(repaired.input);
  assert.deepEqual(result.action, { type: 'mail', kind: 'result', round: 11 });
  assert.deepEqual(decide({ ...repaired.input, memory: result.memory }).action, { type: 'publish', round: 11 });
});

test('a trial round after a stop leaves the stopped round and the next live round has a new number', () => {
  const { input } = finished({ state: 'config_error', conclusion: 'failure', jobs: NO_TESTS });
  const stopped = decide(input).memory;
  const { action, memory: after } = decide({ ...input, now: at(input.now, 60), memory: { ...stopped, request: 'trial' } });
  assert.deepEqual([action.type, action.mode, after.mailed, after.current.mode], ['start', 'trial', 11, 'trial']);
});

test('a round that reached its own limit is not repeated and does not stop the measurement', () => {
  const { input, r11 } = finished({ state: 'budget_stop', conclusion: 'failure', jobs: NO_TESTS });
  const { action, memory: after } = decide(input);
  assert.deepEqual([action, after.stopped], [{ type: 'mail', kind: 'budget', round: 11 }, null]);
  assert.notEqual(decide({ ...input, now: at(r11.updatedAt, 40), memory: after }).action?.type, 'start');
});

test('the third invalid round in a row stops the measurement, the second one and an interrupted row do not', () => {
  const stopped = (states) => {
    const rounds = states.map((state, i) => entry(11 - states.length + i, state));
    const { action, memory: after } = decide({ ...finished().input, status: statusOf([...rounds, entry(11, 'invalid')]) });
    assert.deepEqual(action, { type: 'mail', kind: 'result', round: 11 });
    return after.stopped;
  };
  assert.equal(stopped(['caught', 'invalid']), null);
  assert.equal(stopped(['invalid', 'caught', 'invalid']), null);
  assert.equal(stopped(['caught', 'invalid', 'invalid']), 'invalid');
  // After the button a new row begins.
  assert.equal(stopped(['invalid', 'invalid', 'invalid']), null);
});

test('a red log-check stops everything and nothing gets to the page before the button', () => {
  const { input, r11 } = finished({ conclusion: 'failure', jobs: { 'log-check': 'failure' } });
  const first = decide(input);
  assert.deepEqual([first.action, first.memory.stopped], [{ type: 'mail', kind: 'leak', round: 11 }, 'leak']);
  for (const now of [at(r11.updatedAt, 30), '2027-01-20T10:00:00Z']) assert.equal(decide({ ...input, now, memory: first.memory }).action, null);
  const after = decide({ ...input, now: at(r11.updatedAt, 90), memory: { ...first.memory, request: 'live' } });
  assert.deepEqual([after.action.type, after.action.round, after.memory.stopped], ['start', 12, null]);
});

test('a red log-check is told also after a trial, after a round by hand and after the loss of the memory', () => {
  for (const title of ['Round 7 (trial), attempt 1', 'Round 4 (rehearsal), attempt 1', 'Round 11 (live), attempt 1']) {
    const other = run(title, base().now, 18, { conclusion: 'failure' });
    for (const before of [memory(), null]) {
      const jobs = jobsOf(other, { 'log-check': 'failure' });
      const { action, memory: after } = tick({ now: at(other.updatedAt, 1), memory: before, runs: [other, statusRun(r10), r10], jobs });
      assert.deepEqual([action.kind, after.stopped], ['leak', 'leak'], title);
    }
  }
});

test('without a finished log-check the result is not taken, repeated or published', () => {
  for (const conclusion of ['cancelled', undefined]) {
    const { input, r11 } = finished({ conclusion: 'cancelled', jobs: { 'log-check': conclusion } });
    const { action, memory: after } = decide(input);
    assert.deepEqual(action, { type: 'mail', kind: 'environment', round: 11 });
    assert.equal(decide({ ...input, now: at(r11.updatedAt, 30), memory: after }).action, null);
  }
});

test('a run longer than five hours stops the measurement, its late result is published without another mail', () => {
  const active = run('Round 11 (live), attempt 1', DUE, null);
  const { current } = finished().input.memory;
  const input = { runs: [active, statusRun(r10), r10], memory: memory({ current: { ...current, runId: active.id } }) };
  assert.equal(tick({ ...input, now: at(DUE, 299) }).action, null);
  const { action, memory: after } = tick({ ...input, now: at(DUE, 301) });
  assert.deepEqual([action, after.stopped], [{ type: 'mail', kind: 'silent', round: 11 }, 'silent']);
  assert.equal(tick({ ...input, now: at(DUE, 316), memory: after }).action, null);
  assert.deepEqual(decide(finished({ minutes: 330, memory: after }).input).action, { type: 'publish', round: 11 });
});

// --- Budget (R7, P12) -----------------------------------------------------------------

const BUDGET_STOP = [{ type: 'mail', kind: 'budget', round: null }, 'budget'];
const budgetTick = (change) => {
  const { action, memory: after } = tick({ now: DUE, ...change });
  return [action, after.stopped];
};

test('the limits in the file are the limits of the project', () => {
  const used = structuredClone(vm.runInContext('({ usd: LIMITS.usd, minutes: LIMITS.minutes, reserveUsd: LIMITS.reserveUsd })', context));
  assert.deepEqual(used, { usd: limits.budgetUsd, minutes: limits.minutes, reserveUsd: limits.roundUsd });
});

test('a round that could pass the limit of money does not start and one mail comes', () => {
  assert.equal(tick({ now: DUE, status: statusOf([entry(10, 'caught')], '2027-01', 3) }).action.type, 'start');
  const over = { now: DUE, status: statusOf([entry(10, 'caught')], '2027-01', 3.01) };
  assert.deepEqual(budgetTick(over), BUDGET_STOP);
  const stopped = tick(over).memory;
  assert.equal(tick({ ...over, now: at(DUE, 15), memory: stopped }).action, null);
  // The button asks again; the limit still holds.
  assert.deepEqual(budgetTick({ ...over, memory: { ...stopped, request: 'live' } }), BUDGET_STOP);
});

test('a round that could pass the limit of minutes does not start', () => {
  // Every run counts its length and 6 minutes: round 10 with its Status is 24 + 7, the reserve is 250, so 719 are left.
  const runs = (minutes) => [statusRun(r10), r10, run('Trial score 1', '2027-01-05T10:00:00Z', minutes)];
  assert.equal(tick({ now: DUE, runs: runs(713) }).action.type, 'start');
  assert.deepEqual(budgetTick({ runs: runs(713.1) }), BUDGET_STOP);
  const december = run('Trial score 1', '2026-12-30T10:00:00Z', 900);
  assert.equal(tick({ now: DUE, runs: [statusRun(r10), r10, december] }).action.type, 'start');
});

test('another attempt needs the reserve too, the button then repeats the same round', () => {
  const { input, r11 } = outage();
  const over = { ...input, now: at(r11.updatedAt, 20), status: statusOf([entry(10, 'caught'), entry(11, 'api_unavailable')], '2027-01', 3.5) };
  const { action, memory: after } = decide(over);
  assert.deepEqual([action, after.stopped], [{ type: 'mail', kind: 'budget', round: 11 }, 'budget']);
  assert.equal(decide({ ...over, now: at(r11.updatedAt, 35), memory: after }).action, null);
  const next = decide({ ...input, now: at(r11.updatedAt, 600), memory: { ...after, request: 'live' } });
  assert.deepEqual(next.action, { ...START_11, attempt: 2 });
});

test('100 runs that do not reach the beginning of the month are not enough to count the minutes', () => {
  const filler = (from) => Array.from({ length: 98 }, (_, i) => run('Trial score 1', at(from, -i), 0));
  assert.deepEqual(budgetTick({ runs: [statusRun(r10), r10, ...filler('2027-01-10T10:00:00Z')] }), BUDGET_STOP);
  assert.equal(tick({ now: DUE, runs: [statusRun(r10), r10, ...filler('2026-12-20T10:00:00Z')] }).action.type, 'start');
});

test('a status from the last month is enough only when nothing paid ran since', () => {
  const old = run('Round 10 (live), attempt 1', '2026-12-30T13:00:00Z');
  const status = statusOf([entry(10, 'caught')], '2026-12', 4.9);
  const input = { now: '2027-01-02T02:05:00Z', runs: [statusRun(old), old], jobs: jobsOf(old), status };
  assert.equal(tick(input).action.type, 'start');
  const paid = run('Model trial 2', '2027-01-01T10:00:00Z');
  assert.deepEqual(budgetTick({ ...input, runs: [paid, statusRun(old), old] }), BUDGET_STOP);
  assert.deepEqual(budgetTick({ ...input, runs: [statusRun(paid), paid, statusRun(old), old] }), BUDGET_STOP);
});

test('money spent after the last run of Status is not known, so nothing starts', () => {
  const paid = run('Model trial 2', at(DUE, -120));
  assert.deepEqual(budgetTick({ runs: [paid, statusRun(r10), r10] }), BUDGET_STOP);
  assert.equal(tick({ now: DUE, runs: [statusRun(paid), paid, statusRun(r10), r10] }).action.type, 'start');
  // The run of Status is still going: wait, no stop.
  const active = statusRun(paid, { status: 'in_progress', conclusion: null });
  assert.deepEqual(budgetTick({ runs: [active, paid, statusRun(r10), r10] }), [null, null]);
});

// --- Failed ticks -------------------------------------------------------------------------

test('seven failed ticks say nothing, the eighth sends one mail, a good tick begins again', () => {
  const broken = [
    { runs: null }, { status: null }, { jobs: null }, { status: { rounds: [] } }, { status: statusOf([entry(10, 'a text')]) }, { runs: {} }, { jobs: jobsOf({ id: 1 }) },
  ];
  let state = memory({ request: 'live' });
  const mails = [];
  for (let i = 0; i < 20; i += 1) {
    const { action, memory: after } = tick({ now: at(DUE, i * 15), memory: state, ...broken[i % broken.length] });
    if (action) mails.push([i + 1, action]);
    state = after;
  }
  assert.deepEqual(mails, [[8, { type: 'mail', kind: 'environment', round: null }]]);
  assert.deepEqual([state.failedTicks, state.request], [20, 'live']);
  const good = tick({ now: at(DUE, 300), memory: state });
  assert.deepEqual([good.memory.failedTicks, good.action.type], [0, 'start']);
});

test('an unknown commit of the suite is a failed tick only when it is needed', () => {
  const idle = tick({ suiteHead: null });
  assert.deepEqual([idle.action, idle.memory.failedTicks], [null, 0]);
  for (const suiteHead of [null, 'main']) {
    const { action, memory: after } = tick({ now: DUE, suiteHead, memory: memory({ failedTicks: 2 }) });
    assert.deepEqual([action, after.failedTicks, after.current], [null, 3, null]);
  }
});

test('an outage of GitHub for 30 minutes in the middle of a round sends nothing', () => {
  const { input } = finished();
  let state = input.memory;
  for (const minutes of [0, 15]) {
    const { action, memory: after } = decide({ ...input, now: at(input.now, minutes), memory: state, runs: null, jobs: null, status: null, suiteHead: null });
    assert.equal(action, null);
    state = after;
  }
  assert.deepEqual(decide({ ...input, now: at(input.now, 30), memory: state }).action, { type: 'mail', kind: 'result', round: 11 });
});
