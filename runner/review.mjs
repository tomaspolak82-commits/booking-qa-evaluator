// The review of the finished rounds by an independent AI (docs/architecture.md, "Posudek AI"): the first job of status.yml. It only reads
// the records and the files of the app as text; status.mjs stores what it writes to REVIEWS_FILE.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import areas from '../config/areas.json' with { type: 'json' };
import limits from '../config/limits.json' with { type: 'json' };
import models from '../config/models.json' with { type: 'json' };
import { REVIEW, awaitsReview, isReview, reviewRequest, reviewersFor } from '../src/ai-review.js';
import { appCommitOf } from '../src/round-inputs.js';
import { ApiError, askInTurn, secretsFromEnv } from './generate.mjs';
import { github } from './github.mjs';
import { guard, logStep, rounded } from './log.mjs';
import { readEvidence, readRounds } from './read.mjs';

const SUITE = 'tomaspolak82-commits/booking-qa-suite';
const APP = 'tomaspolak82-commits/massage-booking';

// reviewers: the models that may be asked, in this order; for a review each thinks as much as its reviewEffort says.
// Returns { review, state, costUsd, calls }: state is 'answered', or the kind of the failure with the review null.
export async function askReview({ reviewers, area, sources, evidence, limits, ...request }) {
  const { system, user } = reviewRequest({ area, sources, evidence });
  try {
    const { value, by, costUsd, calls } = await askInTurn({
      ...request, limits, models: reviewers.map((model) => ({ ...model, effort: model.reviewEffort })),
      skipped: [], closed: new Set(), role: 'review', schema: REVIEW, maxTokens: limits.reviewTokens,
      readable: isReview, system, user,
    });
    return { review: { reviewedBy: by, ...value }, state: 'answered', costUsd, calls };
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    return { review: null, state: error.kind, costUsd: error.costUsd, calls: error.calls };
  }
}

// Reviews the rounds that have no review yet, the oldest first, until the limits of one run. A round that cannot be read does not stop the
// others. runs: the private repository, hub: see github.mjs, save: gets [{ round, costUsd, review }] at the start and after every
// round, so that what was paid for is kept also after a crash.
// Returns the exit code. An outage is 0, the next run asks again. 1: a damaged round or a wrong setup, and a limit that let no round
// through, because the next run would end in the same way.
export async function reviewRounds({ runs, areas, models, limits, keys, fetch, hub, save, errorFile, log }) {
  const reviews = [];
  save(reviews);
  const waiting = readRounds(runs).filter(awaitsReview);
  let budgetUsd = limits.reviewUsd;
  let callsLeft = limits.reviewCalls;
  let stopped = false;
  let failed = 0;

  for (const item of waiting) {
    const { round, prepared } = item;
    failed += await guard(async () => {
      const { used, evidence } = readEvidence(runs, item);
      const reviewers = reviewersFor(models, [used.madeBy.family, used.checkedBy.family]);
      const area = areas.find(({ id }) => id === prepared.area);
      if (!area) throw new Error('the area of the round is not in the list');
      const sources = await sourcesAt({ hub, area, suiteCommit: prepared.suiteCommit });
      const { review, state, costUsd, calls } = await askReview({ reviewers, area, sources, evidence, limits, keys, fetch, budgetUsd, callsLeft });
      budgetUsd -= costUsd;
      callsLeft -= calls;
      if (calls > 0) {
        reviews.push({ round, costUsd, review });
        save(reviews);
      }
      log('review', state, { round, calls, cost: rounded(costUsd) });
      if (state === 'budget_stop') stopped = true;
      return state === 'config_error' ? 1 : 0;
    }, errorFile);
  }
  const answered = reviews.filter(({ review }) => review !== null).length;
  log('reviews', 'done', { waiting: waiting.length, answered, failed });
  return failed > 0 || (stopped && answered === 0) ? 1 : 0;
}

// The files of the area as they were when the round ran.
async function sourcesAt({ hub, area, suiteCommit }) {
  const appCommit = appCommitOf(await hub.file(SUITE, 'scripts/lib/config.mjs', suiteCommit));
  return Object.fromEntries(await Promise.all(area.parts.map(async ({ file }) => [file, await hub.file(APP, file, appCommit)])));
}

if (import.meta.main) {
  const { RUNS_DIR, REVIEWS_FILE, GITHUB_API_URL, GITHUB_TOKEN, ERROR_FILE } = process.env;
  const { fetch } = globalThis;
  for (const file of [REVIEWS_FILE, ERROR_FILE]) mkdirSync(dirname(file), { recursive: true });
  process.exitCode = await guard(
    () =>
      reviewRounds({
        runs: RUNS_DIR, areas, models, limits, fetch,
        keys: secretsFromEnv(process.env).keys,
        hub: github({ api: GITHUB_API_URL, token: GITHUB_TOKEN, fetch }),
        save: (reviews) => writeFileSync(REVIEWS_FILE, `${JSON.stringify(reviews, null, 2)}\n`),
        errorFile: ERROR_FILE,
        log: logStep,
      }),
    ERROR_FILE,
  );
}
