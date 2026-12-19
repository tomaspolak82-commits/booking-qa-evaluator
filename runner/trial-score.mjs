// Counts the result of a stored trial of the models from the numbers a person accepted. It only reads, and logs only
// counts and the price of each main model, named by its order in config/models.json: the session must not see the bugs (A11).
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import models from '../config/models.json' with { type: 'json' };
import { acceptedNumbers, trialScore } from '../src/trial-score.js';
import { guard, logStep, rounded } from './log.mjs';

if (import.meta.main) {
  const { ACCEPTED, MUTANTS_FILE, ERROR_FILE } = process.env;
  mkdirSync(dirname(ERROR_FILE), { recursive: true });
  process.exitCode = await guard(() => {
    const { attempts } = JSON.parse(readFileSync(MUTANTS_FILE, 'utf8'));
    const main = models.filter(({ backup }) => !backup).map(({ id }) => id);
    for (const { model, costUsd, ...counts } of trialScore({ attempts, models: main, accepted: acceptedNumbers(ACCEPTED) })) {
      logStep('score', 'ok', { model: models.findIndex(({ id }) => id === model) + 1, ...counts, cost: rounded(costUsd) });
    }
    return 0;
  }, ERROR_FILE);
}
