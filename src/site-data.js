// The rows of site/data/rounds.json (docs/plans/results-page/plan.md, "Data"): made from status.json and the list of runs,
// the two things a session may read about live rounds (A11). Every value has a fixed format, so no text about a bug gets
// through; a round whose data do not fit stops the whole update instead of being filled in.
import { STATES } from './verdict.js';
import { PREPARATION_STATES } from './public-summary.js';

const ALLOWED_STATES = [...STATES, ...PREPARATION_STATES];
const LIVE_RUN = /^Round (\d+) \(live\), attempt (\d+)$/;

// The review of a round by a person (docs/live-rounds.md, "Posouzení platných kol"), set by hand like `disputed`:
// only two yes/no answers, in a fixed order, so no words about the bug can ride along.
function checkedReview(round, state, review) {
  const answers = review !== null && typeof review === 'object' ? Object.keys(review).sort() : [];
  if (answers.join() !== 'agrees,realistic' || typeof review.realistic !== 'boolean' || typeof review.agrees !== 'boolean') {
    throw new Error(`round ${round}: the review must be two yes/no answers, realistic and agrees`);
  }
  if (state !== 'caught' && state !== 'not_caught') throw new Error(`round ${round}: a round in state ${state} has no result to review`);
  return { realistic: review.realistic, agrees: review.agrees };
}

// Every field that may be on the page and the only values it may have, so that no words about a bug can be written by hand.
const isAmount = (value) => Number.isFinite(value) && value >= 0;
const isDay = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
const ROW = {
  round: (value) => Number.isInteger(value) && value >= 1,
  date: isDay,
  suiteCommit: (value) => typeof value === 'string' && /^[0-9a-f]{40}$/.test(value),
  suiteDate: isDay,
  state: (value) => ALLOWED_STATES.includes(value),
  costUsd: isAmount,
  minutes: isAmount,
  disputed: (value) => value === true,
  review: (value, { round, state }) => Boolean(checkedReview(round, state, value)),
};
const REQUIRED = ['round', 'date', 'state', 'costUsd', 'minutes'];

// Throws when rounds.json has anything else than the public data. The message never repeats a value: it is printed to the log.
export function checkSiteData(data) {
  if (Object.keys(data).join() !== 'rounds' || !Array.isArray(data.rounds)) throw new Error('rounds.json may have only the list of rounds');
  data.rounds.forEach((row, i) => {
    const fields = Object.keys(row);
    if (fields.some((field) => !Object.hasOwn(ROW, field))) throw new Error(`row ${i + 1}: a field that is not public`);
    for (const field of REQUIRED) if (!fields.includes(field)) throw new Error(`row ${i + 1}: ${field} is missing`);
    for (const field of fields) if (!ROW[field](row[field], row)) throw new Error(`row ${i + 1}: ${field} does not have an allowed value`);
  });
}

// The day in Prague, the page shows it so.
const pragueDay = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Prague' }).format(new Date(iso));

// status: the parsed status.json. runs: [{ displayTitle, conclusion, startedAt, updatedAt }] of the private repository.
// previous: the rows on the page now; only `disputed` and `review` are taken from them, both are set by hand.
// Returns { rows, waiting }: waiting are the rounds without a result yet.
export function siteRows({ status, runs, previous = [] }) {
  if (!Array.isArray(status?.rounds)) throw new Error('status.json has no list of rounds');
  // A mark in another form would be lost without a word and the round would stay in the score (R3).
  if (previous.some((row) => Object.hasOwn(row, 'disputed') && row.disputed !== true)) throw new Error('disputed may only be true');
  const disputed = new Set(previous.filter((row) => row.disputed === true).map((row) => row.round));
  const reviews = new Map(previous.filter((row) => Object.hasOwn(row, 'review')).map((row) => [row.round, row.review]));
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
    if (reviews.has(round)) row.review = checkedReview(round, state, reviews.get(round));
    rows.push(row);
  }
  rows.sort((a, b) => a.round - b.round);
  return { rows, waiting };
}

// One round per line, as the file was written by hand.
const line = (row) => `{ ${Object.entries(row).map(([key, value]) => `${JSON.stringify(key)}: ${JSON.stringify(value)}`).join(', ')} }`;
export const siteFile = (rows) => `{\n  "rounds": [\n${rows.map((row) => `    ${line(row)}`).join(',\n')}\n  ]\n}\n`;
