// Reading of the app and of the private repository, shared by the jobs that run no code of the app.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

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

// prepared.json of a round, null when there is none. A damaged one is an error: it says what was already paid.
export function readPrepared(file) {
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
}
