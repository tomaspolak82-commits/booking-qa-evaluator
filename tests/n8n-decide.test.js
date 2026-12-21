// The course of rounds in one tick of n8n: plan, numbers, repeating, mail and page (spec P1, P7, P8, R8). Stops and limits are in
// n8n-decide-stops.test.js. Time is simulated.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DUE, NEWER_SUITE, NO_TESTS, START_11, SUITE, at, base, context, decide, entry, finished, jobsOf, memory, outage, r10, run, source, statusOf, statusRun, tick } from './fixtures/n8n-tick.mjs';

test('the file fits in a Code node and takes the time only from the input', () => {
  for (const bad of [/^\s*(import|export)\b/m, /\brequire\s*\(/, /Date\.now/, /new Date\(\s*\)/, /\bfetch\s*\(/, /console\./, /\$\w*\(/]) assert.doesNotMatch(source, bad);
});

test('the tick does not change its input', () => {
  const { input } = finished();
  const before = structuredClone(input);
  context.decide(input);
  assert.deepEqual(input, before);
});

// --- Plan --------------------------------------------------------------------

test('the next round is due three calendar days later at 3:00 in Prague, also after a round in the afternoon', () => {
  assert.equal(tick({ now: '2027-01-14T01:59:00Z' }).action, null);
  const { action, memory: after } = tick({ now: '2027-01-14T02:00:00Z' });
  assert.deepEqual(action, START_11);
  assert.deepEqual([after.current.round, after.current.attempt, after.current.suiteCommit, after.current.runId], [11, 1, SUITE, null]);
});

test('3:00 is the time in Prague before and after both changes of the clock', () => {
  const due = (last, now) => {
    const r = run('Round 10 (live), attempt 1', last);
    return tick({ now, runs: [statusRun(r), r], jobs: jobsOf(r), status: statusOf([entry(10, 'caught')], now.slice(0, 7)) }).action !== null;
  };
  // 28 March 2027 the clock goes from 2:00 to 3:00, 31 October 2027 from 3:00 back to 2:00.
  assert.deepEqual([due('2027-03-25T02:00:00Z', '2027-03-28T00:59:00Z'), due('2027-03-25T02:00:00Z', '2027-03-28T01:00:00Z')], [false, true]);
  assert.deepEqual([due('2027-10-28T01:00:00Z', '2027-10-31T01:59:00Z'), due('2027-10-28T01:00:00Z', '2027-10-31T02:00:00Z')], [false, true]);
});

test('after an outage of n8n the first tick starts the round, at any hour', () => {
  assert.deepEqual(tick({ now: '2027-01-16T15:20:00Z' }).action, START_11);
});

// --- Number of the round ------------------------------------------------------

test('the number is one above the highest in the status and in the names of the runs, also without the memory', () => {
  assert.equal(tick({ now: DUE, memory: null }).action.round, 11);
  assert.equal(tick({ now: DUE, status: statusOf([entry(12, 'caught'), entry(10, 'caught')]) }).action.round, 13);
  const r14 = run('Round 14 (live), attempt 1', '2027-01-10T02:00:00Z');
  assert.equal(tick({ now: DUE, memory: null, runs: [statusRun(r14), r14], jobs: jobsOf(r14) }).action.round, 15);
  const trial = run('Round 40 (trial), attempt 1', '2027-01-11T15:00:00Z');
  assert.equal(tick({ now: DUE, runs: [statusRun(trial), trial, r10], jobs: jobsOf(trial) }).action.round, 11);
});

test('without the memory an old finished round is not announced again', () => {
  const { action, memory: after } = tick({ memory: null });
  assert.equal(action, null);
  assert.deepEqual([after.mailed, after.published, after.stopped, after.failedTicks], [10, 10, null, 0]);
});

test('a round that is running when the memory is lost is still announced', () => {
  const active = run('Round 11 (live), attempt 1', DUE, null);
  const first = tick({ now: at(DUE, 10), memory: null, runs: [active, statusRun(r10), r10], jobs: null });
  assert.deepEqual([first.action, first.memory.mailed], [null, 10]);
  assert.deepEqual(decide(finished({ memory: first.memory }).input).action, { type: 'mail', kind: 'result', round: 11 });
});

// --- One round at a time --------------------------------------------------------

test('nothing starts while another round or a trial of the models runs or waits', () => {
  for (const title of ['Round 11 (live), attempt 1', 'Round 6 (trial), attempt 1', 'Round 4 (rehearsal), attempt 1', 'Model trial 2']) {
    for (const status of ['in_progress', 'queued', 'waiting']) {
      const other = run(title, at(DUE, -20), null, { status });
      assert.equal(tick({ now: DUE, runs: [other, statusRun(r10), r10] }).action, null, `${title} ${status}`);
    }
  }
});

test('two ticks in a row start the round once, also when the list of runs is late', () => {
  const first = tick({ now: DUE });
  assert.deepEqual(first.action, START_11);
  assert.equal(tick({ now: at(DUE, 15), memory: first.memory }).action, null);
  const active = run('Round 11 (live), attempt 1', at(DUE, 1), null);
  assert.equal(tick({ now: at(DUE, 15), memory: first.memory, runs: [active, statusRun(r10), r10] }).action, null);
});

test('a start that GitHub never took is tried again as the next attempt', () => {
  const first = tick({ now: DUE });
  assert.deepEqual(tick({ now: at(DUE, 45), memory: first.memory, suiteHead: NEWER_SUITE }).action, { ...START_11, attempt: 2 });
});

test('the button starts a round at once and only once', () => {
  const first = tick({ memory: memory({ request: 'live' }) });
  assert.deepEqual([first.action, first.memory.request], [START_11, null]);
  const active = run('Round 11 (live), attempt 1', base().now, null);
  // The second click came after the start.
  const second = tick({ now: at(base().now, 15), memory: { ...first.memory, request: 'live' }, runs: [active, statusRun(r10), r10] });
  assert.deepEqual([second.action, second.memory.request], [null, null]);
});

test('the button waits for a run of another kind', () => {
  const other = run('Model trial 2', at(base().now, -5), null);
  const waiting = tick({ memory: memory({ request: 'live' }), runs: [other, statusRun(r10), r10] });
  assert.deepEqual([waiting.action, waiting.memory.request], [null, 'live']);
});

// --- Trial round ----------------------------------------------------------------

test('a trial round has its own numbers, one mail and never gets to the page', () => {
  const old = run('Round 5, attempt 1', '2027-01-05T09:00:00Z');
  const first = tick({ memory: memory({ request: 'trial' }), runs: [statusRun(r10), r10, statusRun(old), old] });
  assert.deepEqual(first.action, { type: 'start', mode: 'trial', round: 6, attempt: 1, suiteCommit: SUITE });
  const r6 = run('Round 6 (trial), attempt 1', base().now);
  const input = {
    now: at(r6.updatedAt, 5), memory: first.memory, runs: [statusRun(r6), r6, statusRun(r10), r10], jobs: jobsOf(r6, { keep: 'skipped' }),
    trial: { round: 6, state: 'caught' },
  };
  const second = tick(input);
  assert.deepEqual(second.action, { type: 'mail', kind: 'result', round: 6 });
  assert.deepEqual([second.memory.mailed, second.memory.published, second.memory.current], [10, 10, null]);
  assert.equal(tick({ ...input, memory: second.memory }).action, null);
});

test('a trial round does not take a number whose run is no longer in the list', () => {
  const filler = Array.from({ length: 98 }, (_, i) => run('Trial score 1', at('2026-12-20T10:00:00Z', -i), 0));
  const { action } = tick({ memory: memory({ request: 'trial' }), runs: [statusRun(r10), r10, ...filler] });
  assert.deepEqual([action.mode, action.round], ['trial', 20270112]);
});

test('a trial whose tests ran and whose summary is missing or of another round is not repeated', () => {
  const r6 = run('Round 6 (trial), attempt 1', base().now);
  const { memory: started } = tick({ memory: memory({ request: 'trial' }), runs: [statusRun(r10), r10, run('Round 5, attempt 1', '2027-01-05T09:00:00Z')] });
  for (const trial of [null, { round: 5, state: 'caught' }]) {
    const { action } = tick({ now: at(r6.updatedAt, 5), memory: started, runs: [r6, statusRun(r10), r10], jobs: jobsOf(r6), trial });
    assert.deepEqual(action, { type: 'mail', kind: 'environment', round: 6 });
  }
});

// --- Repeating ------------------------------------------------------------------

test('an outage is repeated after 15, 30 and 45 minutes with the same number and commit', () => {
  let failure = outage();
  const first = failure.r11.updatedAt;
  let state = failure.input.memory;
  for (const [i, pause] of [15, 30, 45].entries()) {
    const early = decide({ ...failure.input, now: at(failure.r11.updatedAt, pause - 1), memory: state });
    assert.equal(early.action, null);
    assert.equal(early.memory.current.firstFailureAt, first);
    const now = at(failure.r11.updatedAt, pause);
    const again = decide({ ...failure.input, now, memory: early.memory });
    assert.deepEqual(again.action, { ...START_11, attempt: i + 2 });
    state = again.memory;
    failure = outage({ attempt: i + 2, start: now, minutes: 2 });
  }
});

test('after two hours one mail comes and the next round has a new number', () => {
  const { input, r11 } = outage({ attempt: 4, minutes: 2, current: { firstFailureAt: at(DUE, -119), retries: 3 } });
  const { action, memory: after } = decide({ ...input, now: at(r11.updatedAt, 1) });
  assert.deepEqual(action, { type: 'mail', kind: 'environment', round: 11 });
  assert.deepEqual([after.mailed, after.current, after.stopped], [11, null, null]);
  assert.equal(decide({ ...input, now: at(r11.updatedAt, 16), memory: { ...after, published: 11 } }).action, null);
  const next = decide({ ...input, now: '2027-01-17T02:05:00Z', memory: { ...after, published: 11 } });
  assert.deepEqual([next.action.round, next.action.attempt, next.action.suiteCommit], [12, 1, NEWER_SUITE]);
});

test('the last tick within the two hours tries once more without the whole pause', () => {
  // The run ends 97 minutes after the first failure, the pause of 45 minutes would end after the limit.
  const { input, r11 } = outage({ attempt: 4, minutes: 2, current: { firstFailureAt: at(DUE, -95), retries: 3 } });
  assert.equal(decide({ ...input, now: at(r11.updatedAt, 2) }).action, null);
  assert.deepEqual(decide({ ...input, now: at(r11.updatedAt, 10) }).action, { ...START_11, attempt: 5 });
});

test('a preparation that failed before any record is repeated', () => {
  const start = finished({ unknown: true, conclusion: 'failure', jobs: { start: 'failure', keep: 'skipped', ...NO_TESTS } });
  assert.equal(decide({ ...start.input, now: at(start.r11.updatedAt, 15) }).action.attempt, 2);
  const measure = finished({ state: null, conclusion: 'failure', jobs: { measure: 'failure' } });
  assert.equal(decide({ ...measure.input, now: at(measure.r11.updatedAt, 15) }).action.attempt, 2);
});

test('tests that may have run are never repeated', () => {
  const cases = {
    'record failed': { state: null, jobs: { record: 'failure' } },
    'record missing': { state: null, jobs: { measure: 'failure', record: undefined } },
    'record skipped': { state: null, jobs: { measure: 'failure', record: 'skipped' } },
    'measure missing': { state: null, jobs: { measure: undefined } },
    'the tests began': { state: null, change: { tested: true } },
    'the jobs and the status disagree': { state: null, jobs: NO_TESTS, change: { tested: true } },
    'tested is not known': { state: null, change: { tested: undefined } },
    'the record is stored but the status does not know the round': { unknown: true },
    'an outage with tests': { state: 'api_unavailable', jobs: { record: 'failure' } },
    'the environment failed in the tests': { state: 'infra_fail' },
  };
  for (const [name, change] of Object.entries(cases)) {
    const { input, r11 } = finished({ conclusion: 'failure', ...change });
    const { action, memory: after } = decide({ ...input, now: at(r11.updatedAt, 20) });
    assert.deepEqual(action, { type: 'mail', kind: 'environment', round: 11 }, name);
    for (let minutes = 35; minutes < 300; minutes += 15) {
      assert.notEqual(decide({ ...input, now: at(r11.updatedAt, minutes), memory: after }).action?.type, 'start', name);
    }
  }
});

test('a failed test is never repeated and has its own mail', () => {
  const { action, memory: after } = decide(finished({ state: 'baseline_test_fail' }).input);
  assert.deepEqual([action, after.stopped, after.current], [{ type: 'mail', kind: 'test_failure', round: 11 }, null, null]);
});

test('a round started by hand is announced but not repeated, its commit is not known', () => {
  const { input, r11 } = outage({ memory: memory() });
  assert.deepEqual(decide({ ...input, now: at(r11.updatedAt, 20) }).action, { type: 'mail', kind: 'environment', round: 11 });
});

// --- Status, mail and page --------------------------------------------------------------

test('the result waits for the next run of Status, after an hour a mail comes and nothing is repeated', () => {
  const { input, r11 } = finished();
  for (const status of [[], [statusRun(r11, { status: 'in_progress', conclusion: null })], [statusRun(r11, { conclusion: 'failure' })]]) {
    // status.json still says what the attempt before left there.
    const stale = { ...input, runs: [...status, r11, statusRun(r10), r10], status: statusOf([entry(10, 'caught'), entry(11, 'api_unavailable')]) };
    assert.equal(decide({ ...stale, now: at(r11.updatedAt, 59) }).action, null);
    const { action, memory: after } = decide({ ...stale, now: at(r11.updatedAt, 61) });
    assert.deepEqual(action, { type: 'mail', kind: 'environment', round: 11 });
    assert.equal(decide({ ...stale, now: at(r11.updatedAt, 76), memory: after }).action, null);
  }
});

test('the result is mailed once and written to the page until it works', () => {
  for (const state of ['caught', 'not_caught']) {
    const { input } = finished({ state });
    const first = decide(input);
    assert.deepEqual(first.action, { type: 'mail', kind: 'result', round: 11 });
    let after = first.memory;
    for (const minutes of [15, 30, 45]) {
      const again = decide({ ...input, now: at(input.now, minutes), memory: after });
      assert.deepEqual(again.action, { type: 'publish', round: 11 });
      after = again.memory;
    }
    assert.equal(decide({ ...input, now: at(input.now, 60), memory: { ...after, published: 11 } }).action, null);
  }
});

test('a page that does not take the row does not hold the next round', () => {
  const { input } = finished();
  const { memory: after } = decide(input);
  assert.deepEqual(decide({ ...input, now: '2027-01-17T02:05:00Z', memory: after }).action, { ...START_11, round: 12, suiteCommit: NEWER_SUITE });
});

test('a wrong key of one service is told once and stops nothing', () => {
  const { input } = finished({ change: { failedKeys: ['gemini'] } });
  const after = { ...decide(input).memory, published: 11 };
  const second = decide({ ...input, now: at(input.now, 15), memory: after });
  assert.deepEqual([second.action, second.memory.stopped], [{ type: 'mail', kind: 'key', round: 11 }, null]);
  assert.equal(decide({ ...input, now: at(input.now, 30), memory: second.memory }).action, null);
  assert.equal(decide({ ...input, now: at(input.now, 30), memory: null }).action, null);
});

test('no text from GitHub gets to the action', () => {
  const marker = 'SECRET-OF-THE-TEST-7a';
  const { input } = finished({ change: { note: marker }, trial: { note: marker } });
  assert.ok(!JSON.stringify(decide({ ...input, status: { ...input.status, note: marker } })).includes(marker));
});
