// Reading of the app and of the private repository, shared by the jobs that run no code of the app.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { NUMBER } from '../src/round-inputs.js';

// The files of the areas as { path: text }. A missing file is left out; areaProblems reports it.
export function readSources(app, areas) {
  const files = new Set(areas.flatMap(({ parts }) => parts.map(({ file }) => file)));
  return Object.fromEntries([...files].filter((file) => existsSync(join(app, file))).map((file) => [file, readFileSync(join(app, file), 'utf8')]));
}

// The stored trials of the models. One that cannot be read is an error, its bugs would be used again.
export function readTrials(runs) {
  const folder = join(runs, 'model-trials');
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map(({ name }) => JSON.parse(readFileSync(join(folder, name, 'mutants.json'), 'utf8')));
}

// The ledger: undefined when the file is missing, null when it is not JSON (src/ledger.js, startingLedger).
export function readLedger(runs) {
  const file = join(runs, 'ledger.json');
  if (!existsSync(file)) return undefined;
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    if (error instanceof SyntaxError) return null;
    throw error;
  }
}

// A missing file is null, a damaged one is an error.
export const readJson = (file) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null);

// prepared.json of a round, null when there is none. A damaged one is an error: it says what was already paid.
export const readPrepared = readJson;

// The folders named by a number.
export const numbersIn = (folder) =>
  existsSync(folder) ? readdirSync(folder, { withFileTypes: true }).filter((entry) => entry.isDirectory() && NUMBER.test(entry.name)).map(({ name }) => name) : [];

// The live rounds from the oldest one, null for a missing file: [{ round, prepared, verdict, summary, review }].
export function readRounds(runs) {
  return numbersIn(join(runs, 'rounds')).map(Number).sort((a, b) => a - b).map((round) => {
    const of = (name) => readJson(join(runs, 'rounds', String(round), name));
    return {
      round, prepared: of('prepared.json'), verdict: of('verdict.json'), summary: readJson(join(runs, 'summaries', `${round}.json`)), review: of('review.json'),
    };
  });
}

// What evidenceText needs about a valid round (src/review-prompt.js), and the used bug with the models that made and checked it.
export function readEvidence(runs, { round, prepared, verdict }) {
  const folder = join(runs, 'rounds', String(round));
  const { bug } = readJson(join(folder, 'round.json'));
  const used = prepared.candidates.find(({ number }) => number === bug.number);
  return {
    used,
    evidence: {
      verdict,
      rationale: readFileSync(join(folder, 'rationale.md'), 'utf8'),
      mutant: used.mutant,
      baseline: readJson(join(folder, 'baseline-record.json')).tests,
      mutantRun: readJson(join(folder, 'mutant-record.json')).tests,
    },
  };
}
