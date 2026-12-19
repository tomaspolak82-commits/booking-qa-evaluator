// Looks for the bugs, the rationales, the prompt and the keys in the logs of a trial of the models and logs only a count.
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { checkRun, thisRun } from './log-check.mjs';
import { guard } from './log.mjs';

// A shorter line, such as a bracket, is in every log.
const MIN_LENGTH = 12;

const textsIn = (value) => {
  if (typeof value === 'string') return [value];
  return typeof value === 'object' && value !== null ? Object.values(value).flatMap(textsIn) : [];
};

// A log puts a time before every line, so each line of a text is looked for alone, also the way JSON writes it.
export function linesToFind(values) {
  const lines = textsIn(values).flatMap((text) => text.split(/\r?\n/)).map((line) => line.trim()).filter((line) => line.length >= MIN_LENGTH);
  return [...new Set(lines.flatMap((line) => [line, JSON.stringify(line).slice(1, -1)]))];
}

if (import.meta.main) {
  // Neutral names: the names of the secrets belong to generate.mjs (A3).
  const { HIDDEN_1, HIDDEN_2, HIDDEN_3, ATTEMPTS_FILE, ERROR_FILE } = process.env;
  mkdirSync(dirname(ERROR_FILE), { recursive: true });
  process.exitCode = await guard(() => {
    // No file when the trial ended before its first attempt.
    const attempts = existsSync(ATTEMPTS_FILE) ? JSON.parse(readFileSync(ATTEMPTS_FILE, 'utf8')).attempts : [];
    const texts = linesToFind([HIDDEN_1, HIDDEN_2, HIDDEN_3, attempts.map(({ mutant }) => mutant)]);
    return checkRun({ ...thisRun(process.env), names: ['generate', 'build', 'record'], required: 'generate', texts });
  }, ERROR_FILE);
}
