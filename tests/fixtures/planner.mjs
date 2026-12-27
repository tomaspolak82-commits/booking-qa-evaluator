// Simulated GitHub and time for the tests of the planner.
import { planRound } from '../../src/plan-round.js';

export const SUITE = 'a'.repeat(40);
export const NEWER_SUITE = 'b'.repeat(40);
const MINUTE = 60_000;
export const at = (iso, minutes = 0) => new Date(Date.parse(iso) + minutes * MINUTE).toISOString();

let lastId = 1000;
// A finished run by default; minutes: null = still active.
export const run = (title, createdAt, minutes = 18, change = {}) => ({
  id: (lastId += 1), title, createdAt, startedAt: createdAt,
  status: minutes === null ? 'in_progress' : 'completed', conclusion: minutes === null ? null : 'success',
  updatedAt: at(createdAt, minutes ?? 0), ...change,
});
// undefined = the job is not in the list.
export const jobsOf = ({ id }, change = {}) =>
  Object.entries({ start: 'success', keep: 'success', measure: 'success', record: 'success', 'log-check': 'success', ...change })
    .filter(([, conclusion]) => conclusion !== undefined)
    .map(([name, conclusion]) => ({ runId: id, name: `round / ${name}`, conclusion }));
export const NO_TESTS = { measure: 'skipped', record: 'skipped' };

const NOT_TESTED = ['api_unavailable', 'config_error', 'budget_stop', null];
export const entry = (round, state, change = {}) =>
  ({ round, state, tested: !NOT_TESTED.includes(state), costUsd: 0.1, suiteCommit: SUITE, failedKeys: [], review: null, ...change });
export const statusOf = (rounds, { writtenAt, month = '2027-01', costUsd = 0.5 }) => ({ writtenAt, month: { month, costUsd }, rounds });

// Round 10 began by hand on Monday 2027-01-11 at 14:00 in Prague and everything about it is done.
export const r10 = run('Round 10 (live), attempt 1', '2027-01-11T13:00:00Z');
export const DUE = '2027-01-14T02:17:00Z'; // Thursday 3:17 in Prague, the first check of the night
export const base = () => ({
  now: DUE, runs: [r10], jobs: jobsOf(r10), status: statusOf([entry(10, 'caught')], { writtenAt: at(r10.updatedAt, 1) }), suiteHead: NEWER_SUITE,
});
export const plan = (change = {}) => planRound({ ...base(), ...change });
export const start = (round, attempt = 1, suiteCommit = NEWER_SUITE) => ({ action: 'start', round, attempt, suiteCommit, reason: null });
export const no = (action, reason) => ({ action, round: null, attempt: null, suiteCommit: null, reason });

// The second check of the night, two hours after the first one started round 11, which has finished.
export function finished({ state = 'caught', unknown = false, jobs = {}, attempt = 1, change = {}, ...rest } = {}) {
  const r11 = run(`Round 11 (live), attempt ${attempt}`, at(DUE, 1));
  return {
    ...base(), now: at(DUE, 120), runs: [r11, r10], jobs: jobsOf(r11, jobs),
    status: statusOf([entry(10, 'caught'), ...(unknown ? [] : [entry(11, state, change)])], { writtenAt: at(r11.updatedAt, 1) }), ...rest,
  };
}
export const outage = (change = {}) => finished({ state: 'api_unavailable', jobs: NO_TESTS, ...change });
