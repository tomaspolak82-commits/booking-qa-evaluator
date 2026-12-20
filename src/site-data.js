// The rows of site/data/rounds.json (docs/plans/results-page/plan.md, "Data"): made from status.json and the list of runs,
// the two things a session may read about live rounds (A11). Every value has a fixed format, so no text about a bug gets
// through; a round whose data do not fit stops the whole update instead of being filled in.
import { STATES } from './verdict.js';
import { PREPARATION_STATES } from './public-summary.js';

const ALLOWED_STATES = [...STATES, ...PREPARATION_STATES];
const LIVE_RUN = /^Round (\d+) \(live\), attempt (\d+)$/;

// The day in Prague, the page shows it so.
const pragueDay = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Prague' }).format(new Date(iso));

// status: the parsed status.json. runs: [{ displayTitle, conclusion, startedAt, updatedAt }] of the private repository.
// previous: the rows on the page now; only `disputed` is taken from them, it is set by hand.
// Returns { rows, waiting }: waiting are the rounds without a result yet.
export function siteRows({ status, runs, previous = [] }) {
  if (!Array.isArray(status?.rounds)) throw new Error('status.json has no list of rounds');
  const disputed = new Set(previous.filter((row) => row.disputed === true).map((row) => row.round));
  const rows = [];
  const waiting = [];
  for (const { round, state, costUsd } of status.rounds) {
    if (!Number.isInteger(round) || round < 1) throw new Error('a round in status.json has no valid number');
    if (state === null) {
      waiting.push(round);
      continue;
    }
    if (!ALLOWED_STATES.includes(state)) throw new Error(`round ${round}: the state is not one of the known states`);
    if (!Number.isFinite(costUsd) || costUsd < 0) throw new Error(`round ${round}: the cost is not a number from 0`);
    // The last attempt that ran to its end gave the result.
    const attempts = runs
      .map((run) => ({ run, match: LIVE_RUN.exec(run.displayTitle) }))
      .filter(({ run, match }) => match && Number(match[1]) === round && run.conclusion !== 'cancelled' && run.conclusion !== '')
      .sort((a, b) => Number(b.match[2]) - Number(a.match[2]));
    if (attempts.length === 0) throw new Error(`round ${round}: no finished run of it in the list of runs`);
    const { startedAt, updatedAt } = attempts[0].run;
    const minutes = Math.round((new Date(updatedAt) - new Date(startedAt)) / 60_000);
    if (!Number.isFinite(minutes) || minutes < 0) throw new Error(`round ${round}: the run has no valid times`);
    const row = { round, date: pragueDay(startedAt), state, costUsd: Math.round(costUsd * 1e6) / 1e6, minutes };
    if (disputed.has(round)) row.disputed = true;
    rows.push(row);
  }
  rows.sort((a, b) => a.round - b.round);
  return { rows, waiting };
}

// One round per line, as the file was written by hand.
const line = (row) => `{ ${Object.entries(row).map(([key, value]) => `${JSON.stringify(key)}: ${JSON.stringify(value)}`).join(', ')} }`;
export const siteFile = (rows) => `{\n  "rounds": [\n${rows.map((row) => `    ${line(row)}`).join(',\n')}\n  ]\n}\n`;
