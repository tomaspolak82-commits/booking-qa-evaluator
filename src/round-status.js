// status.json of the private repository: what a session may know about the live rounds (docs/architecture.md, A11). Only states,
// prices and names of services from closed lists, so no text about a bug can get through.
import { isConfirmed } from './ai-review.js';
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

// rounds: [{ round, prepared, verdict, summary, review }] of the live rounds, null for a missing file; the reviews are checked by
// withReviews (src/ai-review.js). paid: [{ path, costUsd }] of every
// file with a price, also of reviews, rehearsals and trials of the models. days: see daysOf. models: config/models.json.
// writtenAt: ISO time of the start of this run; a round that ended later is not in the status yet (src/plan-round.js).
// A price counts whole in the month of the last change of its file. The errors never repeat a value, because they may be logged.
export function buildStatus({ rounds, paid, days, writtenAt, models, areas }) {
  const month = writtenAt.slice(0, 7);
  const counted = paid.map(({ path, costUsd }) => {
    if (!isPrice(costUsd)) throw new Error('a stored price is not a number from 0');
    if (!Object.hasOwn(days, path)) throw new Error('a file with a price has no day');
    return { day: days[path], costUsd };
  });
  const inMonth = counted.filter(({ day }) => day.startsWith(`${month}-`));
  return {
    writtenAt,
    month: { month, costUsd: inMonth.reduce((sum, { costUsd }) => sum + costUsd, 0) },
    rounds: [...rounds].sort((a, b) => a.round - b.round).map((round) => statusOf(round, { models, areas })),
  };
}

// state: from the summary, null without one. tested: the tests began, so the round must not run again (R8). suiteCommit: another attempt
// must have the same one. review: only whether the AI confirmed the round, null while no AI has reviewed it.
function statusOf({ round, prepared, verdict, summary, review }, { models, areas }) {
  if (summary !== null && (summaryProblems(summary, { areas }).length > 0 || summary.round !== round)) throw new Error('a stored summary is not valid');
  if (prepared !== null && !/^[0-9a-f]{40}$/.test(prepared.suiteCommit)) throw new Error('a stored commit is not a commit');
  if (prepared !== null && !isPrice(prepared.costUsd)) throw new Error('a stored price is not a number from 0');
  return {
    round,
    state: summary?.state ?? null,
    tested: verdict !== null && isFinal(verdict.state),
    costUsd: prepared?.costUsd ?? null,
    suiteCommit: prepared?.suiteCommit ?? null,
    failedKeys: prepared === null ? [] : failedKeys(prepared, models),
    review: review?.review ? { by: 'ai', confirmed: isConfirmed(review.review) } : null,
  };
}

// The services whose key did not work, in the order of the models.
function failedKeys({ candidates, failures }, models) {
  const failed = [...candidates, ...failures].flatMap(({ skipped }) => skipped).filter(({ reason }) => reason === 'config_error').map(({ model }) => model);
  return [...new Set(models.filter(({ id }) => failed.includes(id)).map(({ route }) => route))];
}
