// Looks for the bugs, their rationales, the reviews and the key in the logs of the jobs that work with the reviews, and logs only a count.
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { FIRST_AI_REVIEW } from '../src/ai-review.js';
import { checkRun, linesToFind, thisRun } from './log-check.mjs';
import { guard } from './log.mjs';
import { readRounds } from './read.mjs';

const JOBS = ['review', 'status'];

// rounds: see readRounds, reviews: the new ones, which may not be stored yet, hidden: the key.
export const reviewTexts = ({ rounds, reviews, hidden }) => linesToFind([
  hidden,
  rounds.filter(({ round }) => round >= FIRST_AI_REVIEW).map(({ prepared, review }) =>
    [(prepared?.candidates ?? []).map(({ mutant, checkReason }) => [mutant, checkReason]), review?.review?.reason]),
  reviews.map(({ review }) => review?.reason),
]);

if (import.meta.main) {
  // A neutral name: the names of the secrets belong to generate.mjs (A3). REVIEWS: empty when no reviews were uploaded.
  const { HIDDEN_1, RUNS_DIR, REVIEWS, REVIEWS_FILE, ERROR_FILE } = process.env;
  mkdirSync(dirname(ERROR_FILE), { recursive: true });
  process.exitCode = await guard(() => {
    const reviews = REVIEWS ? JSON.parse(readFileSync(REVIEWS_FILE, 'utf8')) : [];
    const texts = reviewTexts({ rounds: readRounds(RUNS_DIR), reviews, hidden: HIDDEN_1 });
    return checkRun({ ...thisRun(process.env), names: JOBS, required: JOBS, texts });
  }, ERROR_FILE);
}
