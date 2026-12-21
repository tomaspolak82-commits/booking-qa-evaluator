// What one tick of n8n does (docs/architecture.md, "n8n"; spec P1, P7, P8, P12, R7, R8, R13, R18): at most one action, decided from
// the state on GitHub. The memory keeps only what GitHub does not know, so its loss repeats no test and no mail about an old round.
// This is the whole text of a Code node: no modules, and the time comes only from `now`.
//
// now: ISO time. Data that could not be read are null, never an empty list.
// runs: the last 100 runs of the private repository { id, title, status, conclusion, createdAt, startedAt, updatedAt }.
// jobs: jobs of the newest run called Round { runId, name, conclusion }; needed only when that run has finished.
// status: status.json. suiteHead: the commit of main of booking-qa-suite. trial: summary of the trial round in memory.current.
//
// memory: { stopped, request, current, mailed, published, failedTicks, checked, keys }
//   stopped    null or the reason: setup, budget, leak, silent, invalid. Only the button starts anything after it.
//   request    null, 'live' or 'trial': the button writes it, the tick takes it.
//   current    the round started by the tick: { mode, round, attempt, suiteCommit, runId, startedAt, firstFailureAt, retries, halted }
//   mailed     the last live round whose end is settled.  published: the last live round on the page.
//   checked    id of the last run whose log-check was read.  keys: services whose wrong key was already told.
// The workflow saves the memory before it does the action, so a mail is never sent twice. Two values it writes itself, after a
// success: current.runId after a start and published after a publish. That is why a publish is asked for again until it works.
const MINUTE = 60_000;
const LIMITS = {
  usd: 5, minutes: 1000, reserveUsd: 2, reserveMinutes: 250, // a month, and what one attempt may use
  roundingMinutes: 6, // GitHub rounds every job up; added to every run
  runs: 100, // a full page: older runs may be missing
  pauses: [15, 30, 45], retryMinutes: 120, tickMinutes: 15,
  silentMinutes: 300, statusMinutes: 60, unseenMinutes: 30, failedTicks: 8, days: 3, hour: 3, invalid: 3,
};
const ROUND = /^Round (\d+)(?: \((trial|rehearsal|live)\))?, attempt (\d+)$/;
const RESULT_KINDS = {
  caught: 'result', not_caught: 'result', invalid: 'result', infra_fail: 'environment',
  baseline_test_fail: 'test_failure', baseline_build_fail: 'environment',
};
const PREPARATION_STATES = ['api_unavailable', 'config_error', 'budget_stop'];

function decide({ now, memory, runs, jobs, status, suiteHead, trial }) {
  const time = new Date(now).getTime();
  if (Number.isNaN(time)) throw new Error('now is not a time');
  const since = (iso) => (time - Date.parse(iso)) / MINUTE;
  const m = { stopped: null, request: null, current: null, mailed: null, published: null, failedTicks: 0, checked: null, keys: null, ...memory };
  if (m.current) m.current = { ...m.current };
  const end = (action = null) => ({ action, memory: m });
  const mail = (kind, round) => end({ type: 'mail', kind, round });
  // One mail at the eighth failed tick in a row, two hours (P7).
  const failedTick = () => {
    m.failedTicks += 1;
    return m.failedTicks === LIMITS.failedTicks ? mail('environment', null) : end();
  };

  if (!validRuns(runs) || !validStatus(status)) return failedTick();
  const all = runs.map(withRound).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const rounds = all.filter(({ round }) => round !== null);
  const live = rounds.filter(({ mode }) => mode === 'live');
  const newest = rounds[0] ?? null;
  const newestJobs = Array.isArray(jobs) ? jobs.filter(({ runId }) => runId === newest?.id) : [];
  // An empty list counts only as an answer when it is one: jobs of another run mean that the data do not fit together.
  if (newest && isDone(newest) && (!Array.isArray(jobs) || newestJobs.length !== jobs.length)) return failedTick();
  const active = all.filter((run) => !isDone(run) && (run.round !== null || isModelTrial(run)));
  const lastStatus = all.find((run) => run.title === 'Status' && isDone(run) && run.conclusion === 'success') ?? null;
  const statusRuns = all.some((run) => run.title === 'Status' && !isDone(run));
  // GitHub starts Status right after a round; the minute covers a time of the end that GitHub writes later.
  const countedBy = (run) => lastStatus !== null && Date.parse(lastStatus.createdAt) >= Date.parse(run.updatedAt) - MINUTE;
  const entryOf = (round) => status.rounds.find((entry) => entry.round === round) ?? null;

  // Lost or new memory: rounds that have ended are old, one that still runs will be announced.
  m.mailed ??= Math.max(0, ...status.rounds.map(({ round }) => round).filter((n) => !live.some((run) => run.round === n && !isDone(run))), ...live.filter(isDone).map(({ round }) => round));
  m.published ??= m.mailed;
  m.keys ??= entryOf(m.mailed)?.failedKeys ?? [];

  const settle = (mode, round) => {
    if (mode === 'live') m.mailed = Math.max(m.mailed, round);
    if (m.current?.mode === mode && m.current.round === round) m.current = null;
  };
  const stop = (reason, round) => {
    m.stopped = reason;
    m.request = null;
    return mail(reason, round);
  };

  // A run that does not end. After the button it is told again, because it would hold every next round.
  const silent = active.find((run) => since(run.startedAt) > LIMITS.silentMinutes);
  if (silent && (m.stopped === null || m.request !== null)) {
    settle(silent.mode, silent.round);
    m.failedTicks = 0;
    return stop('silent', silent.round);
  }

  // The logs come before the result: a text of a bug in them stops everything (R4), whoever started the round.
  const logCheck = conclusionOf(newestJobs, 'log-check');
  if (newest && isDone(newest) && m.checked !== newest.id) {
    m.checked = newest.id;
    if (logCheck === 'failure' || logCheck === 'timed_out') {
      settle(newest.mode, newest.round);
      m.failedTicks = 0;
      return stop('leak', newest.round);
    }
  }

  if (m.request !== null) {
    m.stopped = null;
    // A click during a round of the same kind asks for what is already going on.
    const going = active.some(({ mode }) => mode === m.request) || (m.current?.mode === m.request && !m.current.halted && !isPaused());
    if (going) m.request = null;
  }
  // The halted round goes on only with a click for the same kind, otherwise its number is over.
  if (m.current?.halted && m.stopped === null && m.request !== m.current.mode) settle(m.current.mode, m.current.round);

  const result = settleRound();
  if (result) return result;

  // A key of one service: the round went another way, so nothing stops (R18). Not during a round: the keys of a halted one are told.
  if (m.current === null) {
    const failedKeys = entryOf(m.mailed)?.failedKeys ?? [];
    const newKey = failedKeys.some((key) => !m.keys.includes(key));
    m.keys = [...failedKeys];
    if (newKey) return done(mail('key', m.mailed));
  }

  const mode = m.request ?? 'live';
  if (m.stopped === null && m.current === null && active.length === 0 && !statusRuns && !pendingLive() && (m.request !== null || isDue())) {
    if (!isCommit(suiteHead)) return failedTick();
    const started = start({ mode, round: nextNumber(mode), attempt: 1, suiteCommit: suiteHead, firstFailureAt: null, retries: 0 }, null);
    if (started) return started;
  }
  if (isForPage()) return done(end({ type: 'publish', round: m.mailed }));
  return done(end());

  function done(value) {
    m.failedTicks = 0;
    return value;
  }

  function pendingLive() {
    return live.find(({ round }) => round > m.mailed) ?? null;
  }

  function runOfCurrent() {
    const { mode, round, attempt, runId } = m.current;
    return rounds.find((run) => (runId !== null && run.id === runId) || (run.mode === mode && run.round === round && run.attempt === attempt)) ?? null;
  }

  function isPaused() {
    const run = runOfCurrent();
    return m.current.firstFailureAt !== null && run !== null && isDone(run) && run.updatedAt >= m.current.firstFailureAt;
  }

  // The end of the round that is on: a mail, another attempt, or null when there is nothing to do yet.
  function settleRound() {
    const { current } = m;
    const run = current ? runOfCurrent() : pendingLive();
    if (current && !run) {
      // GitHub did not take the start, or its list is late.
      if (since(current.startedAt) < LIMITS.unseenMinutes) return null;
      return repeat(current, new Date(Date.parse(current.startedAt) + LIMITS.unseenMinutes * MINUTE).toISOString());
    }
    if (!run || !isDone(run)) return null;
    const { round } = run;
    const finish = (kind) => {
      settle(run.mode, round);
      return done(mail(kind, round));
    };
    // Without a green log-check of this very run nothing is known about its logs, so its result is not taken.
    if (run !== newest || logCheck !== 'success') return finish('environment');
    if (run.mode === 'live' && !countedBy(run)) return since(run.updatedAt) < LIMITS.statusMinutes ? null : finish('environment');

    const entry = run.mode === 'live' ? entryOf(round) : trialEntry(round);
    const state = entry?.state ?? null;
    if (state === 'config_error') {
      if (!current) {
        settle(run.mode, round);
        return done(stop('setup', round));
      }
      if (current.halted) return resume(current);
      current.halted = true;
      // Said by this mail already.
      m.keys = [...(entry.failedKeys ?? [])];
      return done(stop('setup', round));
    }
    if (state === 'budget_stop') return finish('budget');
    if (Object.hasOwn(RESULT_KINDS, state ?? '')) {
      if (run.mode === 'live' && state === 'invalid' && invalidInRow(round) % LIMITS.invalid === 0) {
        m.stopped = 'invalid';
        m.request = null;
      }
      return finish(RESULT_KINDS[state]);
    }
    // No result: the state is api_unavailable or there is none.
    if (!current || !testsDidNotRun(entry)) return finish('environment');
    return repeat(current, run.updatedAt);
  }

  function trialEntry(round) {
    return trial !== null && typeof trial === 'object' && trial.round === round ? trial : null;
  }

  // R8: another attempt only when the jobs and the status both say that no test ran. A missing value is not a yes.
  function testsDidNotRun(entry) {
    const measure = conclusionOf(newestJobs, 'measure');
    if (measure === null || entry?.tested === true) return false;
    if (measure === 'skipped') return true;
    return conclusionOf(newestJobs, 'record') === 'success' && entry?.tested === false;
  }

  function repeat(current, failedAt) {
    if (current.halted) return resume(current);
    current.firstFailureAt ??= failedAt;
    const left = LIMITS.retryMinutes - since(current.firstFailureAt);
    if (left < 0) {
      settle(current.mode, current.round);
      return done(mail('environment', current.round));
    }
    const pause = LIMITS.pauses[Math.min(current.retries, LIMITS.pauses.length - 1)];
    // The last tick within the two hours does not wait for the pause: an outage shorter than that must not end the round (P7).
    if (since(failedAt) < pause && left >= LIMITS.tickMinutes && m.request !== current.mode) return null;
    return nextAttempt(current);
  }

  // After a stop only the button goes on, with the same number and commit and with new two hours.
  function resume(current) {
    if (m.stopped !== null) return null;
    return nextAttempt({ ...current, firstFailureAt: null, retries: -1 });
  }

  function nextAttempt(current) {
    if (active.length > 0) return null;
    return start({ ...current, attempt: current.attempt + 1, retries: current.retries + 1 }, current.round);
  }

  // Null when the spending is not known yet and the answer is on its way.
  function start({ mode, round, attempt, suiteCommit, firstFailureAt, retries }, mailRound) {
    const answer = budget();
    if (answer === 'wait') return null;
    if (answer === 'over') {
      if (m.current) m.current.halted = true;
      return done(stop('budget', mailRound));
    }
    m.request = null;
    m.current = { mode, round, attempt, suiteCommit, runId: null, startedAt: new Date(time).toISOString(), firstFailureAt, retries, halted: false };
    return done(end({ type: 'start', mode, round, attempt, suiteCommit }));
  }

  // R7: ok, over or wait. What is not known counts as over, never as zero. The month is in UTC, as in status.json.
  function budget() {
    if (statusRuns) return 'wait';
    const month = new Date(time).toISOString().slice(0, 7);
    if (runs.length >= LIMITS.runs && all.at(-1).createdAt.slice(0, 7) >= month) return 'over';
    const inMonth = all.filter((run) => run.updatedAt.slice(0, 7) >= month);
    const minutes = inMonth.reduce((sum, run) => sum + Math.ceil((Date.parse(run.updatedAt) - Date.parse(run.startedAt)) / MINUTE) + LIMITS.roundingMinutes, 0);
    const notCounted = inMonth.filter((run) => (run.round !== null || isModelTrial(run)) && !countedBy(run));
    if (notCounted.length > 0) return notCounted.some((run) => since(run.updatedAt) < LIMITS.statusMinutes) ? 'wait' : 'over';
    // status.json is written only after a round. When it is of an older month, all paid runs are older too, so this month has cost nothing.
    const paid = inMonth.some((run) => run.round !== null || isModelTrial(run));
    if (status.month.month !== month && paid) return 'over';
    const usd = status.month.month === month ? status.month.costUsd : 0;
    return usd + LIMITS.reserveUsd <= LIMITS.usd && minutes + LIMITS.reserveMinutes <= LIMITS.minutes ? 'ok' : 'over';
  }

  function isDue() {
    if (live.length === 0) return true;
    const [last, today] = [prague(live[0].createdAt), prague(time)];
    const days = today.day - last.day;
    return days > LIMITS.days || (days === LIMITS.days && today.hour >= LIMITS.hour);
  }

  // Trial rounds before 2026-12-20 have no mode in the name. status.json does not know trials, so when a full list has none, an old
  // one may be missing; a used number would bring its old result. The day as a number (20270112) is above every earlier one.
  function nextNumber(mode) {
    const used = rounds.filter((run) => run.mode === mode || (mode === 'trial' && run.mode === null)).map(({ round }) => round);
    if (mode === 'trial' && used.length === 0 && runs.length >= LIMITS.runs) return Number(new Date(time).toISOString().slice(0, 10).replaceAll('-', ''));
    return Math.max(0, ...used, ...(mode === 'live' ? [m.mailed, ...status.rounds.map(({ round }) => round)] : [])) + 1;
  }

  function invalidInRow(round) {
    let count = 0;
    while (entryOf(round - count)?.state === 'invalid') count += 1;
    return count;
  }

  // The last settled round, when it ended with something to show. A wrong setup is not on the page (spec, section 5, item 16).
  function isForPage() {
    if (m.published >= m.mailed || m.stopped === 'leak') return false;
    const run = live.find(({ round }) => round === m.mailed);
    const entry = entryOf(m.mailed);
    if (!run || !isDone(run) || !countedBy(run) || !entry || entry.state === 'config_error') return false;
    if (entry.state === null && entry.tested !== true) return false;
    // A red log-check gets here only after the button, so a person has seen it.
    return run !== newest || ['success', 'failure', 'timed_out'].includes(logCheck);
  }
}

function isDone({ status }) {
  return status === 'completed';
}

function isModelTrial({ title }) {
  return /^Model trial\b/.test(title);
}

function isCommit(value) {
  return typeof value === 'string' && /^[0-9a-f]{40}$/.test(value);
}

function withRound(run) {
  const found = ROUND.exec(run.title);
  return { ...run, round: found ? Number(found[1]) : null, mode: found?.[2] ?? null, attempt: found ? Number(found[3]) : null };
}

// A job of a called workflow is named "round / measure".
function conclusionOf(jobs, name) {
  return jobs.find((job) => job.name.split(' / ').at(-1) === name)?.conclusion ?? null;
}

// The number of the day and the hour in Prague.
function prague(value) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Prague', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', hourCycle: 'h23' }).formatToParts(new Date(value));
  const { year, month, day, hour } = Object.fromEntries(parts.map((part) => [part.type, Number(part.value)]));
  return { day: Date.UTC(year, month - 1, day) / (24 * 60 * MINUTE), hour };
}

function validRuns(runs) {
  const isTime = (value) => typeof value === 'string' && !Number.isNaN(Date.parse(value));
  return Array.isArray(runs) && runs.every((run) => typeof run?.title === 'string' && typeof run.status === 'string' && [run.createdAt, run.startedAt, run.updatedAt].every(isTime));
}

function validStatus(status) {
  const isPrice = (value) => Number.isFinite(value) && value >= 0;
  return /^\d{4}-\d{2}$/.test(status?.month?.month) && isPrice(status.month.costUsd) && Array.isArray(status.rounds) &&
    status.rounds.every((entry) => Number.isInteger(entry?.round) && Array.isArray(entry.failedKeys) &&
      (entry.state === null || Object.hasOwn(RESULT_KINDS, entry.state) || PREPARATION_STATES.includes(entry.state)));
}
