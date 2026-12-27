// When the planner starts a round, repeats it, waits and stops (spec P1, P7, P8, P12, R4, R7, R8, R18). Time is simulated.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import limits from '../config/limits.json' with { type: 'json' };
import { LIMITS, planRound } from '../src/plan-round.js';
import { DUE, NEWER_SUITE, NO_TESTS, SUITE, at, base, entry, finished, jobsOf, no, outage, plan, r10, run, start, statusOf } from './fixtures/planner.mjs';

const NEXT_DUE = '2027-01-17T02:17:00Z';

test('the planner does not change its input', () => {
  const input = finished();
  const before = structuredClone(input);
  planRound(input);
  assert.deepEqual(input, before);
});

// --- Plan --------------------------------------------------------------------

test('the next round is due three calendar days later at 3:00 in Prague, also after a round in the afternoon', () => {
  assert.deepEqual(plan({ now: '2027-01-14T01:59:00Z' }), no('wait', 'not due'));
  assert.deepEqual(plan({ now: '2027-01-14T02:00:00Z' }), start(11));
  assert.deepEqual(plan({ now: '2027-01-16T15:20:00Z' }), start(11));
});

test('3:00 is the time in Prague before and after both changes of the clock', () => {
  const due = (last, now) => {
    const r = run('Round 10 (live), attempt 1', last);
    const status = statusOf([entry(10, 'caught')], { writtenAt: at(r.updatedAt, 1), month: now.slice(0, 7) });
    return plan({ now, runs: [r], jobs: jobsOf(r), status }).action === 'start';
  };
  // 28 March 2027 the clock goes from 2:00 to 3:00, 31 October 2027 from 3:00 back to 2:00.
  assert.deepEqual([due('2027-03-25T02:00:00Z', '2027-03-28T00:59:00Z'), due('2027-03-25T02:00:00Z', '2027-03-28T01:00:00Z')], [false, true]);
  assert.deepEqual([due('2027-10-28T01:00:00Z', '2027-10-31T01:59:00Z'), due('2027-10-28T01:00:00Z', '2027-10-31T02:00:00Z')], [false, true]);
});

test('the number is one above the highest in the status and in the names of the live runs', () => {
  const status = statusOf([entry(12, 'caught'), entry(10, 'caught')], { writtenAt: at(r10.updatedAt, 1) });
  assert.deepEqual(plan({ status }), start(13));
  const r14 = run('Round 14 (live), attempt 1', '2027-01-10T02:00:00Z');
  assert.deepEqual(plan({ runs: [r14], jobs: jobsOf(r14) }), start(15));
  const trial = run('Round 40 (trial), attempt 1', '2027-01-11T09:00:00Z');
  assert.deepEqual(plan({ runs: [trial, r10] }), start(11));
});

test('nothing starts while a round, a trial of the models or the status runs or waits, not even by hand', () => {
  for (const title of ['Round 11 (live), attempt 1', 'Round 6 (trial), attempt 1', 'Round 4 (rehearsal), attempt 1', 'Model trial 2', 'Status']) {
    for (const status of ['in_progress', 'queued', 'waiting']) {
      const other = run(title, at(DUE, -20), null, { status });
      for (const manual of [false, true]) assert.deepEqual(plan({ runs: [other, r10], manual }), no('wait', 'running'), `${title} ${status}`);
    }
  }
});

test('two checks in a row start the round once', () => {
  assert.deepEqual(plan(), start(11));
  const active = run('Round 11 (live), attempt 1', at(DUE, 1), null);
  assert.deepEqual(plan({ now: at(DUE, 2), runs: [active, r10] }), no('wait', 'running'));
  assert.deepEqual(planRound(finished()), no('wait', 'not due'));
});

test('a person starts a round at once', () => {
  assert.deepEqual(plan({ now: at(r10.updatedAt, 30), manual: true }), start(11));
});

// --- Repeating ------------------------------------------------------------------

test('an outage before the tests is repeated at the next check with the same number and commit, three attempts in all', () => {
  assert.deepEqual(planRound(outage()), start(11, 2, SUITE));
  assert.deepEqual(planRound(outage({ attempt: 2 })), start(11, 3, SUITE));
  const third = outage({ attempt: 3 });
  assert.deepEqual(planRound(third), no('wait', 'not due'));
  assert.deepEqual(planRound({ ...third, now: NEXT_DUE }), start(12));
});

test('a preparation that failed before any record is repeated, with the commit of now when nothing was prepared', () => {
  assert.deepEqual(planRound(finished({ unknown: true, jobs: { start: 'failure', keep: 'skipped', ...NO_TESTS } })), start(11, 2, NEWER_SUITE));
  assert.deepEqual(planRound(finished({ state: null, jobs: { measure: 'failure' } })), start(11, 2, SUITE));
});

test('tests that may have run are never repeated, the next round has a new number', () => {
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
    'a test failed on the clean app': { state: 'baseline_test_fail' },
    'the round reached its own limit': { state: 'budget_stop', jobs: NO_TESTS },
    'the logs were not checked': { state: 'api_unavailable', jobs: { ...NO_TESTS, 'log-check': 'cancelled' } },
  };
  for (const [name, change] of Object.entries(cases)) {
    const input = finished(change);
    assert.deepEqual(planRound(input), no('wait', 'not due'), name);
    assert.deepEqual(planRound({ ...input, now: NEXT_DUE }), start(12), name);
    assert.deepEqual(planRound({ ...input, manual: true }), start(12), name);
  }
});

test('an outage is not repeated when another round ran after it, its jobs are not known', () => {
  const { runs, status } = outage();
  const trial = run('Round 6 (trial), attempt 1', at(DUE, 30));
  const input = { now: at(DUE, 120), runs: [trial, ...runs], jobs: jobsOf(trial), status: { ...status, writtenAt: at(trial.updatedAt, 1) } };
  assert.deepEqual(plan(input), no('wait', 'not due'));
});

test('a run cancelled before its first job holds nothing', () => {
  assert.deepEqual(planRound({ ...finished({ unknown: true }), jobs: [], now: NEXT_DUE }), start(12));
});

// --- Stops ------------------------------------------------------------------------

test('a red check of the logs, a wrong setup and three invalid rounds stop the plan until a person starts a round', () => {
  const invalid = finished();
  invalid.status.rounds = [entry(9, 'invalid'), entry(10, 'invalid'), entry(11, 'invalid')];
  const stops = {
    leak: finished({ jobs: { 'log-check': 'failure' } }),
    setup: finished({ state: 'config_error', jobs: NO_TESTS }),
    invalid,
  };
  for (const [reason, input] of Object.entries(stops)) {
    assert.deepEqual(planRound(input), no('stop', reason));
    assert.deepEqual(planRound({ ...input, now: NEXT_DUE }), no('stop', reason));
    assert.deepEqual(planRound({ ...input, manual: true }), start(12), reason);
  }
});

test('the check of the logs matters after a round of any kind', () => {
  for (const [title, conclusion] of [['Round 7 (trial), attempt 1', 'failure'], ['Round 4 (rehearsal), attempt 1', 'timed_out']]) {
    const other = run(title, at(r10.updatedAt, 60));
    assert.deepEqual(plan({ runs: [other, r10], jobs: jobsOf(other, { 'log-check': conclusion }) }), no('stop', 'leak'));
  }
});

test('only every third invalid round in a row stops the plan', () => {
  const isStopped = (states) => {
    const input = finished();
    input.status.rounds = states.map((state, i) => entry(12 - states.length + i, state));
    return planRound(input).reason === 'invalid';
  };
  assert.equal(isStopped(['caught', 'invalid', 'invalid']), false);
  assert.equal(isStopped(['invalid', 'caught', 'invalid']), false);
  assert.equal(isStopped(['caught', 'invalid', 'invalid', 'invalid']), true);
  // After a person started the fourth one a new row begins.
  assert.equal(isStopped(['invalid', 'invalid', 'invalid', 'invalid']), false);
});

test('a run longer than five hours stops the plan, also for a person, who has to cancel it first', () => {
  const active = run('Round 11 (live), attempt 1', DUE, null);
  assert.deepEqual(plan({ now: at(DUE, 300), runs: [active, r10] }), no('wait', 'running'));
  for (const manual of [false, true]) assert.deepEqual(plan({ now: at(DUE, 301), runs: [active, r10], manual }), no('stop', 'silent'));
});

// --- Budget (R7, P12) -----------------------------------------------------------------

const spent = (costUsd, month) => statusOf([entry(10, 'caught')], { writtenAt: at(r10.updatedAt, 1), costUsd, month });

test('the limits in the file are the limits of the project', () => {
  assert.deepEqual([LIMITS.usd, LIMITS.minutes, LIMITS.reserveUsd], [limits.budgetUsd, limits.minutes, limits.roundUsd]);
});

test('a round that could pass the limit of money does not start, not even by hand or as another attempt', () => {
  assert.deepEqual(plan({ status: spent(3) }), start(11));
  for (const manual of [false, true]) assert.deepEqual(plan({ status: spent(3.01), manual }), no('wait', 'budget'));
  const again = outage();
  again.status.month.costUsd = 3.5;
  assert.deepEqual(planRound(again), no('wait', 'budget'));
});

test('a round that could pass the limit of minutes does not start', () => {
  // Round 10 counts 18 + 6 minutes and the reserve is 250, so 726 are left.
  const other = (minutes) => [r10, run('Trial score 1', '2027-01-05T10:00:00Z', minutes)];
  assert.deepEqual(plan({ runs: other(720) }), start(11));
  assert.deepEqual(plan({ runs: other(720.1) }), no('wait', 'budget'));
  assert.deepEqual(plan({ runs: [r10, run('Trial score 1', '2026-12-30T10:00:00Z', 900)] }), start(11));
});

test('a whole month of rounds and checks of the planner fits in the limit of minutes', () => {
  const runs = Array.from({ length: 30 }, (_, i) => [3, 5].map((hour) => run('Plan round', `2027-01-${String(i + 1).padStart(2, '0')}T0${hour}:17:00Z`, 0.5))).flat();
  for (let day = 1; day <= 28; day += 3) {
    const round = run(`Round ${day} (live), attempt 1`, `2027-01-${String(day).padStart(2, '0')}T03:18:00Z`, 20);
    runs.push(round, run('Status', at(round.updatedAt, 0.1), 2));
  }
  const newest = runs.filter(({ title }) => title.startsWith('Round 28'))[0];
  const status = statusOf([entry(28, 'caught')], { writtenAt: at(newest.updatedAt, 1) });
  assert.deepEqual(plan({ now: '2027-01-31T03:17:00Z', runs, jobs: jobsOf(newest), status }), start(29));
});

test('spending that is not known yet starts nothing', () => {
  const input = finished();
  for (const writtenAt of [undefined, at(r10.updatedAt, 1)]) {
    for (const manual of [false, true]) {
      assert.deepEqual(planRound({ ...input, now: NEXT_DUE, manual, status: { ...input.status, writtenAt } }), no('wait', 'no status'));
    }
  }
  const trial = run('Model trial 2', at(r10.updatedAt, 60));
  assert.deepEqual(plan({ runs: [trial, r10] }), no('wait', 'no status'));
});

test('on the first day of a month the spending of the last month does not count', () => {
  const old = run('Round 10 (live), attempt 1', '2026-12-29T13:00:00Z');
  const status = statusOf([entry(10, 'caught')], { writtenAt: at(old.updatedAt, 1), month: '2026-12', costUsd: 4.9 });
  const input = { runs: [old], jobs: jobsOf(old), status };
  assert.deepEqual(plan({ ...input, now: '2027-01-01T02:17:00Z' }), start(11));
  const same = run('Round 10 (live), attempt 1', '2026-12-28T13:00:00Z');
  assert.deepEqual(plan({ ...input, runs: [same], jobs: jobsOf(same), now: '2026-12-31T02:17:00Z' }), no('wait', 'budget'));
});

// --- Missing data --------------------------------------------------------------------

test('data that are missing or do not fit together start nothing', () => {
  const { status } = base();
  for (const change of [
    { runs: null }, { runs: [] }, { runs: [{ ...r10, updatedAt: null }] }, { jobs: null }, { jobs: jobsOf({ id: 1 }) },
    { status: null }, { status: { ...status, month: { month: '2027-01', costUsd: null } } }, { status: { ...status, rounds: [entry(10, 'something')] } },
    { suiteHead: null }, { suiteHead: 'main' },
  ]) {
    assert.deepEqual(plan(change), no('wait', 'no data'), JSON.stringify(change));
  }
  assert.throws(() => plan({ now: 'today' }));
});
