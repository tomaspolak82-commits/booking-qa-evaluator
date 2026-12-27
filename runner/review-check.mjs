// Tries every model with the role review on invented rounds (config/review-cases.json), once a month and after a change of the models:
// a reviewer that agrees with everything would be worth nothing. Nothing is stored and the log has only counts and prices.
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import limits from '../config/limits.json' with { type: 'json' };
import models from '../config/models.json' with { type: 'json' };
import examples from '../config/review-cases.json' with { type: 'json' };
import { isConfirmed } from '../src/ai-review.js';
import { secretsFromEnv } from './generate.mjs';
import { guard, logStep, rounded } from './log.mjs';
import { askReview } from './review.mjs';

const RIGHT = 'right';
// Of the three right rounds. One doubt is no failure, the round would only get a label.
const LEAST_CONFIRMED = 2;

// The records of an invented round: all the tests pass without the bug, those in `failed` fail with it.
export function caseEvidence({ mutant, rationale, failed }, tests) {
  const caughtBy = Object.keys(failed);
  const run = (messages) => tests.map(({ id, title }) =>
    (Object.hasOwn(messages, id) ? { id, title, status: 'failed', error: { message: messages[id] } } : { id, title, status: 'passed', error: null }));
  return { rationale, mutant, verdict: { state: caughtBy.length > 0 ? 'caught' : 'not_caught', caughtBy }, baseline: run({}), mutantRun: run(failed) };
}

// A model passes when it answers every case, confirms no wrong one and at least two of the right ones. Logs one line for each model
// (its number in config/models.json, how many wrong and right cases it confirmed) and a sum. Returns the exit code.
export async function checkReviewers({ models, examples, limits, keys, fetch, log }) {
  const reviewers = models.filter(({ roles }) => roles.includes('review'));
  const results = await Promise.all(reviewers.map((model) => tryModel({ model, examples, limits, keys, fetch })));
  for (const [i, { passed, ...numbers }] of results.entries()) {
    log('reviewer', passed ? 'passed' : 'failed', { model: models.indexOf(reviewers[i]) + 1, ...numbers, cost: rounded(numbers.cost) });
  }
  const passed = results.filter((result) => result.passed).length;
  const ok = passed > 0 && passed === results.length;
  log('review-check', ok ? 'done' : 'failed', { models: results.length, passed, cost: rounded(results.reduce((sum, { cost }) => sum + cost, 0)) });
  return ok ? 0 : 1;
}

async function tryModel({ model, examples: { area, sources, tests, cases }, limits, keys, fetch }) {
  const count = { wrong: 0, right: 0, unanswered: 0, cost: 0 };
  let callsLeft = limits.reviewCalls;
  for (const item of cases) {
    const { review, costUsd, calls } = await askReview({
      reviewers: [model], area, sources, evidence: caseEvidence(item, tests), limits, keys, fetch, budgetUsd: limits.reviewUsd - count.cost, callsLeft,
    });
    count.cost += costUsd;
    callsLeft -= calls;
    if (review === null) count.unanswered += 1;
    else if (isConfirmed(review)) count[item.kind === RIGHT ? 'right' : 'wrong'] += 1;
  }
  return { ...count, passed: count.unanswered === 0 && count.wrong === 0 && count.right >= LEAST_CONFIRMED };
}

if (import.meta.main) {
  const { ERROR_FILE } = process.env;
  mkdirSync(dirname(ERROR_FILE), { recursive: true });
  process.exitCode = await guard(
    () => checkReviewers({ models, examples, limits, keys: secretsFromEnv(process.env).keys, fetch: globalThis.fetch, log: logStep }),
    ERROR_FILE,
  );
}
