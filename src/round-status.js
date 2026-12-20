// status.json of the private repository: what a session may know about the live rounds (docs/architecture.md, A11). Only states,
// prices and names of services from closed lists, so no text about a bug can get through.
import { summaryProblems } from './public-summary.js';
import { isFinal } from './verdict.js';

const isPrice = (value) => Number.isFinite(value) && value >= 0;

// text: output of `git log --format='day %cs' --name-only`, the newest commit first. Returns { path: day of its last change }.
export function daysOf(text) {
  const days = {};
  let day = null;
  for (const line of text.split(/\r?\n/).filter(Boolean)) {
    const found = line.match(/^day (\d{4}-\d{2}-\d{2})$/);
    if (found) [, day] = found;
    else if (day === null) throw new Error('the list of days does not begin with a day');
    else days[line] ??= day;
  }
  return days;
}

// rounds: [{ round, prepared, verdict, summary }] of the live rounds, null for a missing file. paid: [{ path, costUsd }] of every
// file with a price, also of rehearsals and trials of the models. days: see daysOf. month: YYYY-MM. models: config/models.json.
// A price counts whole in the month of the last change of its file. The errors never repeat a value, because they may be logged.
export function buildStatus({ rounds, paid, days, month, models, areas }) {
  const counted = paid.map(({ path, costUsd }) => {
    if (!isPrice(costUsd)) throw new Error('a stored price is not a number from 0');
    if (!Object.hasOwn(days, path)) throw new Error('a file with a price has no day');
    return { day: days[path], costUsd };
  });
  const inMonth = counted.filter(({ day }) => day.startsWith(`${month}-`));
  return {
    month: { month, costUsd: inMonth.reduce((sum, { costUsd }) => sum + costUsd, 0) },
    rounds: [...rounds].sort((a, b) => a.round - b.round).map((round) => statusOf(round, { models, areas })),
  };
}

// state: from the summary, null without one. tested: the tests began, so the round must not run again (R8).
function statusOf({ round, prepared, verdict, summary }, { models, areas }) {
  if (summary !== null && (summaryProblems(summary, { areas }).length > 0 || summary.round !== round)) throw new Error('a stored summary is not valid');
  if (prepared !== null && !isPrice(prepared.costUsd)) throw new Error('a stored price is not a number from 0');
  return {
    round,
    state: summary?.state ?? null,
    tested: verdict !== null && isFinal(verdict.state),
    costUsd: prepared?.costUsd ?? null,
    failedKeys: prepared === null ? [] : failedKeys(prepared, models),
  };
}

// The services whose key did not work, in the order of the models.
function failedKeys({ candidates, failures }, models) {
  const failed = [...candidates, ...failures].flatMap(({ skipped }) => skipped).filter(({ reason }) => reason === 'config_error').map(({ model }) => model);
  return [...new Set(models.filter(({ id }) => failed.includes(id)).map(({ route }) => route))];
}
