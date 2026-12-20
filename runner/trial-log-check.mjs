// Looks for the bugs, the rationales, the prompt and the keys in the logs of a trial of the models and logs only a count.
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { checkRun, linesToFind, thisRun } from './log-check.mjs';
import { guard } from './log.mjs';

if (import.meta.main) {
  // Neutral names: the names of the secrets belong to generate.mjs (A3).
  const { HIDDEN_1, HIDDEN_2, HIDDEN_3, ATTEMPTS_FILE, ERROR_FILE } = process.env;
  mkdirSync(dirname(ERROR_FILE), { recursive: true });
  process.exitCode = await guard(() => {
    // No file when the trial ended before its first attempt.
    const attempts = existsSync(ATTEMPTS_FILE) ? JSON.parse(readFileSync(ATTEMPTS_FILE, 'utf8')).attempts : [];
    const texts = linesToFind([HIDDEN_1, HIDDEN_2, HIDDEN_3, attempts.map(({ mutant, checkReason }) => [mutant, checkReason])]);
    return checkRun({ ...thisRun(process.env), names: ['generate', 'build', 'record'], required: ['generate'], texts });
  }, ERROR_FILE);
}
