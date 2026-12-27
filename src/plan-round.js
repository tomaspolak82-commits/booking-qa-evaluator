// What one check of the planner does (docs/architecture.md, "Plánovač"; spec P1, P7, P8, P12, R7, R8, R18): starts at most one round,
// waits, or stops the plan. It has no memory: everything comes from the runs on GitHub and from status.json.
import { PREPARATION_STATES } from './public-summary.js';
import { STATES } from './verdict.js';

const MINUTE = 60_000;
export const LIMITS = {
  usd: 5, minutes: 1000, reserveUsd: 2, reserveMinutes: 250, // a month, and what one attempt may use
  attempts: 3, silentMinutes: 300, days: 3, hour: 3, invalid: 3,
};
// GitHub rounds every job up, so a run may cost more than its length: one minute for every job but the first. Other runs count as a round.
const ROUNDING = { 'Plan round': 0, Status: 3 };
const ROUND_ROUNDING = 6;

const ROUND = /^Round (\d+)(?: \((trial|rehearsal|live)\))?, attempt (\d+)$/;
const isDone = ({ status }) => status === 'completed';
const isPaid = ({ title }) => ROUND.test(title) || /^Model trial\b/.test(title);
const newestFirst = (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt);

// The newest run of a round of any kind; its jobs belong to the input of planRound.
export const newestRound = (runs) => runs.filter(({ title }) => ROUND.test(title)).sort(newestFirst)[0] ?? null;

// A job of a called workflow is named "round / measure". Null: the job is not in the list or has not ended.
export const conclusionOf = (jobs, name) => jobs.find((job) => job.name.split(' / ').at(-1) === name)?.conclusion ?? null;

// now: ISO time. manual: a person started the check. Data that could not be read are null, never an empty list.
// runs: all runs of the private repository at least from the beginning of the month { id, title, status, createdAt, startedAt, updatedAt }.
// jobs: jobs of newestRound(runs) { runId, name, conclusion }, needed only when it has finished. status: status.json.
// suiteHead: the commit of main of booking-qa-suite.
// Returns { action: 'start' | 'wait' | 'stop', round, attempt, suiteCommit, reason }; reason is null for a start, the other three for the rest.
export function planRound({ now, runs, jobs, status, suiteHead, manual = false }) {
  const time = Date.parse(now);
  if (Number.isNaN(time)) throw new Error('now is not a time');
  if (!validRuns(runs) || !validStatus(status)) return result('wait', 'no data');

  const newest = newestRound(runs);
  const active = runs.filter((run) => !isDone(run) && (isPaid(run) || run.title === 'Status'));
  // It would hold every next round, so a person has to end it first.
  if (active.some((run) => isPaid(run) && time - Date.parse(run.startedAt) > LIMITS.silentMinutes * MINUTE)) return result('stop', 'silent');
  if (active.length > 0) return result('wait', 'running');

  if (newest && (!Array.isArray(jobs) || jobs.some(({ runId }) => runId !== newest.id))) return result('wait', 'no data');
  const logCheck = newest && conclusionOf(jobs, 'log-check');
  if (!manual && ['failure', 'timed_out'].includes(logCheck)) return result('stop', 'leak');

  // What is not in status.json yet is not known: neither the result nor the price. The minute covers a time of the end that GitHub writes later.
  const month = new Date(time).toISOString().slice(0, 7);
  const paid = runs.filter(isPaid);
  if (paid.some((run) => !(Date.parse(status.writtenAt) >= Date.parse(run.updatedAt) - MINUTE))) return result('wait', 'no status');

  const live = runs.map(withRound).filter(({ mode }) => mode === 'live').sort(newestFirst);
  const last = live[0] ?? null;
  const entryOf = (round) => status.rounds.find((entry) => entry.round === round) ?? null;
  const entry = last && entryOf(last.round);
  if (!manual && entry?.state === 'config_error') return result('stop', 'setup');
  if (!manual && last && isInvalidRow(last.round)) return result('stop', 'invalid');

  const repeats = canRepeat();
  if (!repeats && !manual && !isDue()) return result('wait', 'not due');
  if (!fitsBudget()) return result('wait', 'budget');
  // Another attempt with another commit would be a wrong setup; without a stored commit nothing was prepared yet.
  const suiteCommit = (repeats ? entry?.suiteCommit : null) ?? suiteHead;
  if (!isCommit(suiteCommit)) return result('wait', 'no data');
  if (repeats) return { action: 'start', round: last.round, attempt: last.attempt + 1, suiteCommit, reason: null };
  const round = Math.max(0, ...live.map((run) => run.round), ...status.rounds.map((known) => known.round)) + 1;
  return { action: 'start', round, attempt: 1, suiteCommit, reason: null };

  // R8: only when the jobs and the status both say that no test ran. A missing value is not a yes. Only the newest round has its jobs here.
  function canRepeat() {
    if (!last || last.id !== newest.id || last.attempt >= LIMITS.attempts || logCheck !== 'success') return false;
    if (![null, 'api_unavailable'].includes(entry?.state ?? null) || entry?.tested === true) return false;
    const measure = conclusionOf(jobs, 'measure');
    return measure === 'skipped' || (measure !== null && conclusionOf(jobs, 'record') === 'success' && entry?.tested === false);
  }

  // Only the third, the sixth... in a row: after a person started the plan again, a new row begins.
  function isInvalidRow(round) {
    let count = 0;
    while (entryOf(round - count)?.state === 'invalid') count += 1;
    return count > 0 && count % LIMITS.invalid === 0;
  }

  function isDue() {
    if (!last) return true;
    const [before, today] = [prague(last.createdAt), prague(time)];
    const days = today.day - before.day;
    return days > LIMITS.days || (days === LIMITS.days && today.hour >= LIMITS.hour);
  }

  // R7. The month is in UTC, as in status.json. When status.json is of an older month, all paid runs are older too (checked above), so
  // this month has cost nothing.
  function fitsBudget() {
    const inMonth = runs.filter((run) => run.updatedAt.slice(0, 7) >= month);
    const minutes = inMonth.reduce((sum, run) =>
      sum + Math.ceil((Date.parse(run.updatedAt) - Date.parse(run.startedAt)) / MINUTE) + (ROUNDING[run.title] ?? ROUND_ROUNDING), 0);
    if (status.month.month !== month && inMonth.some(isPaid)) return false;
    const usd = status.month.month === month ? status.month.costUsd : 0;
    return usd + LIMITS.reserveUsd <= LIMITS.usd && minutes + LIMITS.reserveMinutes <= LIMITS.minutes;
  }
}

const result = (action, reason) => ({ action, round: null, attempt: null, suiteCommit: null, reason });

const isCommit = (value) => typeof value === 'string' && /^[0-9a-f]{40}$/.test(value);

function withRound(run) {
  const found = ROUND.exec(run.title);
  return { ...run, round: found ? Number(found[1]) : null, mode: found?.[2] ?? null, attempt: found ? Number(found[3]) : null };
}

// The number of the day and the hour in Prague.
function prague(value) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Prague', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', hourCycle: 'h23' }).formatToParts(new Date(value));
  const { year, month, day, hour } = Object.fromEntries(parts.map((part) => [part.type, Number(part.value)]));
  return { day: Date.UTC(year, month - 1, day) / (24 * 60 * MINUTE), hour };
}

function validRuns(runs) {
  const isTime = (value) => typeof value === 'string' && !Number.isNaN(Date.parse(value));
  // The run of the planner itself is always there, so an empty list is a wrong answer.
  return Array.isArray(runs) && runs.length > 0 && runs.every((run) => typeof run?.title === 'string' && typeof run.status === 'string' && [run.createdAt, run.startedAt, run.updatedAt].every(isTime));
}

function validStatus(status) {
  const isPrice = (value) => Number.isFinite(value) && value >= 0;
  return /^\d{4}-\d{2}$/.test(status?.month?.month) && isPrice(status.month.costUsd) && Array.isArray(status.rounds) &&
    status.rounds.every((entry) => Number.isInteger(entry?.round) && (entry.state === null || [...STATES, ...PREPARATION_STATES].includes(entry.state)));
}
