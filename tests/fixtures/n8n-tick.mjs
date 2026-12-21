// Simulated GitHub and time for the tests of n8n/code/decide.js.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

export const source = readFileSync(new URL('../../n8n/code/decide.js', import.meta.url), 'utf8');
// Loaded the way the Code node has it: plain text, no modules.
export const context = vm.createContext({});
vm.runInContext(source, context);
// The clone gives the result the prototypes of this realm.
export const decide = (input) => structuredClone(context.decide(structuredClone(input)));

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
// The run of Status that GitHub starts two seconds after a round.
export const statusRun = (after, change = {}) => run('Status', new Date(Date.parse(after.updatedAt) + 2000).toISOString(), 1, change);
// undefined = the job is not in the list.
export const jobsOf = ({ id }, change = {}) =>
  Object.entries({ start: 'success', keep: 'success', measure: 'success', record: 'success', 'log-check': 'success', ...change })
    .filter(([, conclusion]) => conclusion !== undefined)
    .map(([name, conclusion]) => ({ runId: id, name: `round / ${name}`, conclusion }));
export const NO_TESTS = { measure: 'skipped', record: 'skipped' };

const NOT_TESTED = ['api_unavailable', 'config_error', 'budget_stop', null];
export const entry = (round, state, change = {}) => ({ round, state, tested: !NOT_TESTED.includes(state), costUsd: 0.1, failedKeys: [], ...change });
export const statusOf = (rounds, month = '2027-01', costUsd = 0.5) => ({ month: { month, costUsd }, rounds });
export const memory = (change = {}) => ({ stopped: null, request: null, current: null, mailed: 10, published: 10, failedTicks: 0, ...change });

// Round 10 began by hand on Monday 2027-01-11 at 14:00 in Prague and everything about it is done.
export const r10 = run('Round 10 (live), attempt 1', '2027-01-11T13:00:00Z');
export const base = () => ({
  now: '2027-01-12T10:00:00Z', memory: memory(), runs: [statusRun(r10), r10], jobs: jobsOf(r10),
  status: statusOf([entry(10, 'caught')]), suiteHead: SUITE, trial: null,
});
export const tick = (change = {}) => decide({ ...base(), ...change });
export const DUE = '2027-01-14T02:05:00Z'; // Thursday 3:05 in Prague
export const START_11 = { type: 'start', mode: 'live', round: 11, attempt: 1, suiteCommit: SUITE };

// Round 11 that the tick started and that has already finished. state: undefined = status.json does not know the round.
export function finished({ state = 'caught', unknown = false, conclusion = 'success', jobs = {}, attempt = 1, start = DUE, minutes = 18, current = {}, change = {}, ...rest } = {}) {
  const r11 = run(`Round 11 (live), attempt ${attempt}`, start, minutes, { conclusion });
  const input = {
    ...base(), now: at(r11.updatedAt, 5), runs: [statusRun(r11), r11, statusRun(r10), r10], jobs: jobsOf(r11, jobs),
    status: statusOf([entry(10, 'caught'), ...(unknown ? [] : [entry(11, state, change)])]),
    memory: memory({ current: { mode: 'live', round: 11, attempt, suiteCommit: SUITE, runId: r11.id, startedAt: start, firstFailureAt: null, retries: 0, halted: false, ...current } }),
    suiteHead: NEWER_SUITE, ...rest,
  };
  return { r11, input };
}
export const outage = (change = {}) => finished({ state: 'api_unavailable', conclusion: 'failure', jobs: NO_TESTS, ...change });
