// Stores the bugs of a round in the private repository before its tests begin (job keep): prepared.json of the round, the
// ledger, and a summary when the round has no bug. The state comes from the job start, which runs no code of the app.
import { mkdirSync, readFileSync, rmSync, existsSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import areas from '../config/areas.json' with { type: 'json' };
import { roundBugs, startingLedger, withBugs } from '../src/ledger.js';
import { PREPARATION_STATES, buildSummary, summaryProblems } from '../src/public-summary.js';
import { FOLDERS, checkInputs } from '../src/round-inputs.js';
import { guard, logStep } from './log.mjs';
import { readLedger, readPrepared, readTrials } from './read.mjs';

// runs: the private repository. Returns the exit code; after any other than 0 the job measure does not start.
export function keepRound({ inputs, prepared, runs, today }) {
  const { roundId, suiteCommit, mode } = checkInputs(inputs);
  if (mode === 'trial') throw new Error('a trial round makes no bugs');
  if (prepared.mode !== mode || prepared.roundId !== roundId || prepared.suiteCommit !== suiteCommit) throw new Error('the state is of another round');

  // "Re-run" of this job still has its old artifact.
  const folder = join(runs, FOLDERS[mode], String(roundId));
  if (existsSync(join(folder, 'verdict.json'))) {
    logStep('round', 'finished');
    return 1;
  }
  const stored = readPrepared(join(folder, 'prepared.json'));
  const older = stored !== null &&
    (prepared.calls < stored.calls || prepared.costUsd < stored.costUsd || prepared.candidates.length < stored.candidates.length);
  if (older) {
    logStep('keep', 'older');
    return 1;
  }

  const write = (file, value) => {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
  };
  // The bugs belong to the suite they were made for: an attempt with another one ends as a config_error and changes nothing of them.
  const otherSuite = stored !== null && stored.suiteCommit !== suiteCommit;
  if (otherSuite && prepared.state !== 'config_error') throw new Error('the bugs are of another version of the suite');
  if (!otherSuite) write(join(folder, 'prepared.json'), prepared);

  // The folder summaries is for live rounds; a rehearsal is not a round of the measurement. A summary of an earlier outage must not stay
  // when the round goes on.
  const summaryFile = mode === 'live' ? join(runs, 'summaries', `${roundId}.json`) : join(folder, 'summary.json');
  if (PREPARATION_STATES.includes(prepared.state)) write(summaryFile, summaryOf(prepared, today));
  else rmSync(summaryFile, { force: true });

  // The same question as before the bugs were made, so `prepared` is the state from before: a ledger that is missing now was
  // missing then. Without the ledger the round is already a config_error; a new one would hide that the old bugs are lost.
  const ledger = startingLedger({ ledger: readLedger(runs), trials: readTrials(runs), round: prepared, prepared: stored });
  const bugs = roundBugs(prepared);
  if (ledger !== null) write(join(runs, 'ledger.json'), withBugs(ledger, bugs));
  logStep('keep', ledger === null ? 'no_ledger' : 'ok', { bugs: bugs.length });
  return ledger === null ? 1 : 0;
}

function summaryOf({ roundId, area, suiteCommit, state, costUsd, minutes }, date) {
  const whole = buildSummary({ round: roundId, date, area: area ?? undefined, suiteCommit, state, costUsd, minutes: Math.round(minutes * 10) / 10 });
  const summary = JSON.parse(JSON.stringify(whole)); // without the fields that are undefined
  const problems = summaryProblems(summary, { areas: areas.map(({ id }) => id) });
  if (problems.length > 0) throw new Error(problems.join('\n'));
  return summary;
}

if (import.meta.main) {
  const { ROUND_ID, ATTEMPT, SUITE_COMMIT, MODE, PREPARED_FILE, RUNS_DIR, ERROR_FILE } = process.env;
  mkdirSync(dirname(ERROR_FILE), { recursive: true });
  process.exitCode = await guard(
    () =>
      keepRound({
        inputs: { roundId: ROUND_ID, attempt: ATTEMPT, suiteCommit: SUITE_COMMIT, mode: MODE },
        prepared: JSON.parse(readFileSync(PREPARED_FILE, 'utf8')),
        runs: RUNS_DIR,
        today: new Date().toISOString().slice(0, 10),
      }),
    ERROR_FILE,
  );
}
