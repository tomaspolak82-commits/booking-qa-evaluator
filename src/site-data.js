// The rows of site/data/rounds.json (docs/plans/results-page/plan.md, "Data"): made from status.json and the list of runs,
// the two things a session may read about live rounds (A11). Every value has a fixed format, so no text about a bug gets
// through; a round whose data do not fit stops the whole update instead of being filled in.
import { STATES } from './verdict.js';
import { PREPARATION_STATES } from './public-summary.js';

const ALLOWED_STATES = [...STATES, ...PREPARATION_STATES];
export const LIVE_RUN = /^Round (\d+) \(live\), attempt (\d+)$/;

// The review of a round: two yes/no answers of a person (docs/live-rounds.md, "Posouzení platných kol"), set by hand like `disputed`,
// or { by: 'ai', confirmed } from status.json (spec P13). Only these forms, in a fixed order, so no words about the bug can ride along.
function checkedReview(round, state, review) {
  const fields = review !== null && typeof review === 'object' ? Object.keys(review).sort().join() : '';
  const { realistic, agrees, by, confirmed } = review ?? {};
  const isPerson = fields === 'agrees,realistic' && typeof realistic === 'boolean' && typeof agrees === 'boolean';
  const isAi = fields === 'by,confirmed' && by === 'ai' && typeof confirmed === 'boolean';
  if (!isPerson && !isAi) throw new Error(`round ${round}: the review must be two yes/no answers of a person or one of an AI`);
  if (state !== 'caught' && state !== 'not_caught') throw new Error(`round ${round}: a round in state ${state} has no result to review`);
  return isPerson ? { realistic, agrees } : { by, confirmed };
}

// The review for the page, null without one. onPage: the review there now, given: the one from status.json. An AI never replaces
// a person, and its own review on the page is final like a result: only a person may change it.
function reviewFor(round, state, onPage, given) {
  const shown = onPage === undefined ? null : checkedReview(round, state, onPage);
  if (shown !== null && shown.by !== 'ai') return shown;
  const review = given === null ? null : checkedReview(round, state, given);
  if (shown !== null && review?.confirmed !== shown.confirmed) throw new Error(`round ${round}: its review on the page would change`);
  return review;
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

function timesOf(round, { startedAt, updatedAt }) {
  const minutes = Math.round((new Date(updatedAt) - new Date(startedAt)) / 60_000);
  if (!Number.isFinite(minutes) || minutes < 0) throw new Error(`round ${round}: the run has no valid times`);
  return { date: pragueDay(startedAt), minutes };
}

// status: the parsed status.json. runs: [{ displayTitle, conclusion, startedAt, updatedAt }] of the private repository.
// previous: the rows on the page now. `disputed` and the review by a person are taken from them, both are set by hand; the date and the minutes
// only for a round whose run is no longer in the list (the last 100 are read).
// Returns { rows, waiting }: waiting are the rounds without a result yet. A round with a wrong setup is in neither (spec, section 5, item 16).
export function siteRows({ status, runs, previous = [] }) {
  if (!Array.isArray(status?.rounds)) throw new Error('status.json has no list of rounds');
  // A mark in another form would be lost without a word and the round would stay in the score (R3).
  if (previous.some((row) => Object.hasOwn(row, 'disputed') && row.disputed !== true)) throw new Error('disputed may only be true');
  const disputed = new Set(previous.filter((row) => row.disputed === true).map((row) => row.round));
  const reviews = new Map(previous.filter((row) => Object.hasOwn(row, 'review')).map((row) => [row.round, row.review]));
  const onPage = new Map(previous.map((row) => [row.round, row]));
  const rows = [];
  const waiting = [];
  for (const { round, state: stored, tested, costUsd, review: given = null } of status.rounds) {
    if (!Number.isInteger(round) || round < 1) throw new Error('a round in status.json has no valid number');
    // The tests began, so the round never runs again (R8) and no result will come.
    const state = stored === null && tested === true ? 'infra_fail' : stored;
    if (state === 'config_error') continue;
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
    const { date, minutes } = attempts.length > 0 ? timesOf(round, attempts[0].run) : onPage.get(round) ?? {};
    if (date === undefined) throw new Error(`round ${round}: no finished run of it in the list of runs`);
    const row = { round, date, state, costUsd: Math.round(costUsd * 1e6) / 1e6, minutes };
    if (disputed.has(round)) row.disputed = true;
    const review = reviewFor(round, state, reviews.get(round), given);
    if (review !== null) row.review = review;
    rows.push(row);
  }
  rows.sort((a, b) => a.round - b.round);
  return { rows, waiting };
}

// One round per line, as the file was written by hand.
const line = (row) => `{ ${Object.entries(row).map(([key, value]) => `${JSON.stringify(key)}: ${JSON.stringify(value)}`).join(', ')} }`;
export const siteFile = (rows) => `{\n  "rounds": [\n${rows.map((row) => `    ${line(row)}`).join(',\n')}\n  ]\n}\n`;

// The input of publish-rounds.yml: only these fields, so that nothing else can come from the private repository (R4).
const isTime = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/.test(value) && !Number.isNaN(Date.parse(value));
const INPUT = {
  rounds: {
    round: ROW.round,
    state: (value) => value === null || ALLOWED_STATES.includes(value),
    tested: (value) => typeof value === 'boolean',
    costUsd: (value) => value === null || isAmount(value), // null: nothing was paid or stored yet
    // null: no AI has reviewed the round. A review by a person is only written by hand in this repository.
    review: (value, { round, state }) => value === null || (value?.by === 'ai' && Boolean(checkedReview(round, state, value))),
  },
  runs: {
    displayTitle: (value) => typeof value === 'string' && LIVE_RUN.test(value),
    conclusion: (value) => value === null || (typeof value === 'string' && /^[a-z_]*$/.test(value)),
    startedAt: isTime,
    updatedAt: isTime,
  },
};
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const hasOnly = (value, fields) => isObject(value) && Object.keys(value).sort().join() === [...fields].sort().join();

function checkInput(data) {
  if (!hasOnly(data, Object.keys(INPUT))) throw new Error('the input must have only rounds and runs');
  for (const [list, fields] of Object.entries(INPUT)) {
    if (!Array.isArray(data[list])) throw new Error(`${list} is not a list`);
    data[list].forEach((item, i) => {
      if (!hasOnly(item, Object.keys(fields))) throw new Error(`${list} ${i + 1}: other fields than expected`);
      for (const [field, isValid] of Object.entries(fields)) if (!isValid(item[field], item)) throw new Error(`${list} ${i + 1}: ${field} does not have an allowed value`);
    });
  }
  if (new Set(data.rounds.map(({ round }) => round)).size !== data.rounds.length) throw new Error('a round is in the input twice');
}

// The rows to publish from the input { rounds, runs } and from the rows on the page. A round on the page never disappears and
// its result never changes; such a change is made by a person.
export function publishedRows({ data, previous }) {
  checkInput(data);
  // GitHub gives null for a run that has not ended.
  const runs = data.runs.map((run) => ({ ...run, conclusion: run.conclusion ?? '' }));
  const { rows } = siteRows({ status: data, runs, previous });
  const states = new Map(rows.map(({ round, state }) => [round, state]));
  for (const { round, state } of previous) {
    if (!states.has(round)) throw new Error(`round ${round}: it is on the page and would disappear`);
    if (['caught', 'not_caught'].includes(state) && states.get(round) !== state) throw new Error(`round ${round}: its result on the page would change`);
  }
  checkSiteData({ rounds: rows });
  return rows;
}

// Whole days in Prague from the day of the last round on the page to now, for the check from outside (watchdog.yml).
export function daysSinceLastRound(rows, now) {
  if (rows.length === 0) throw new Error('there is no round on the page');
  const last = Math.max(...rows.map(({ date }) => Date.parse(date)));
  const days = (Date.parse(pragueDay(now)) - last) / 86_400_000;
  if (!Number.isInteger(days) || days < 0) throw new Error('the last round is in the future or has no day');
  return days;
}
