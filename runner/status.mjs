// After every round: stores the new reviews of the AI (runner/review.mjs) and writes status.json, the only file about live rounds a session
// may read (A11), and for each valid round the text to copy to an AI (src/review-prompt.js). Everything is made again from the
// stored files, so older rounds get it too. It only reads the records of rounds and runs no code of the app.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import allAreas from '../config/areas.json' with { type: 'json' };
import models from '../config/models.json' with { type: 'json' };
import { isValidState, withReviews } from '../src/ai-review.js';
import { reviewPrompt } from '../src/review-prompt.js';
import { buildStatus, daysOf } from '../src/round-status.js';
import { guard, logStep } from './log.mjs';
import { numbersIn, readEvidence, readJson, readRounds } from './read.mjs';

const reviewPath = (round) => `rounds/${round}/review.json`;

// runs: the private repository, days: the text for daysOf, reviews: the new ones, now: ISO time. Returns the exit code.
export function writeStatus({ runs, days, reviews, now }) {
  const rounds = withReviews(readRounds(runs), reviews);
  const paid = [['rounds', 'prepared.json'], ['rehearsals', 'prepared.json'], ['model-trials', 'mutants.json']].flatMap(([folder, name]) =>
    numbersIn(join(runs, folder)).map((id) => `${folder}/${id}/${name}`).filter((path) => existsSync(join(runs, path)))
      .map((path) => ({ path, costUsd: readJson(join(runs, path)).costUsd })));
  const reviewed = rounds.filter(({ review }) => review !== null).map(({ round, review }) => ({ path: reviewPath(round), costUsd: review.costUsd }));
  // A review written now has no commit yet, so its day is today.
  const fresh = rounds.filter(({ changed }) => changed);
  const today = Object.fromEntries(fresh.map(({ round }) => [reviewPath(round), now.slice(0, 10)]));
  const status = buildStatus({
    rounds, paid: [...paid, ...reviewed], days: { ...daysOf(days), ...today }, writtenAt: now, models, areas: allAreas.map(({ id }) => id),
  });

  const write = (path, value) => writeFileSync(join(runs, path), `${JSON.stringify(value, null, 2)}\n`);
  for (const { round, review } of fresh) write(reviewPath(round), review);
  write('status.json', status);

  const valid = rounds.filter(({ summary }) => isValidState(summary?.state));
  for (const item of valid) {
    const { evidence } = readEvidence(runs, item);
    writeFileSync(join(runs, 'rounds', String(item.round), 'review-prompt.txt'), reviewPrompt({ round: item.round, ...evidence }));
  }
  logStep('status', 'ok', { rounds: rounds.length, prompts: valid.length, reviews: fresh.length });
  return 0;
}

if (import.meta.main) {
  // REVIEWS: empty when no reviews were uploaded.
  const { RUNS_DIR, DAYS_FILE, REVIEWS, REVIEWS_FILE, ERROR_FILE } = process.env;
  mkdirSync(dirname(ERROR_FILE), { recursive: true });
  process.exitCode = await guard(
    () => writeStatus({
      runs: RUNS_DIR, days: readFileSync(DAYS_FILE, 'utf8'), reviews: REVIEWS ? JSON.parse(readFileSync(REVIEWS_FILE, 'utf8')) : [], now: new Date().toISOString(),
    }),
    ERROR_FILE,
  );
}
