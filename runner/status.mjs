// After every round: writes status.json, the only file about live rounds a session may read (A11), and for each valid round the
// text to copy to an AI (src/review-prompt.js). Everything is made again from the stored files, so older rounds get it too.
// It only reads the records of rounds and runs no code of the app.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import allAreas from '../config/areas.json' with { type: 'json' };
import models from '../config/models.json' with { type: 'json' };
import { reviewPrompt } from '../src/review-prompt.js';
import { buildStatus, daysOf } from '../src/round-status.js';
import { NUMBER } from '../src/round-inputs.js';
import { guard, logStep } from './log.mjs';

const REVIEWED = ['caught', 'not_caught'];

// A missing file is null, a damaged one is an error.
const readJson = (file) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null);
const numbersIn = (folder) =>
  existsSync(folder) ? readdirSync(folder, { withFileTypes: true }).filter((entry) => entry.isDirectory() && NUMBER.test(entry.name)).map(({ name }) => name) : [];

// runs: the private repository, days: the text for daysOf, month: YYYY-MM. Returns the exit code.
export function writeStatus({ runs, days, month }) {
  const paid = [['rounds', 'prepared.json'], ['rehearsals', 'prepared.json'], ['model-trials', 'mutants.json']].flatMap(([folder, name]) =>
    numbersIn(join(runs, folder)).map((id) => `${folder}/${id}/${name}`).filter((path) => existsSync(join(runs, path)))
      .map((path) => ({ path, costUsd: readJson(join(runs, path)).costUsd })));
  const rounds = numbersIn(join(runs, 'rounds')).map((id) => ({
    round: Number(id),
    prepared: readJson(join(runs, 'rounds', id, 'prepared.json')),
    verdict: readJson(join(runs, 'rounds', id, 'verdict.json')),
    summary: readJson(join(runs, 'summaries', `${id}.json`)),
  }));
  const status = buildStatus({ rounds, paid, days: daysOf(days), month, models, areas: allAreas.map(({ id }) => id) });
  writeFileSync(join(runs, 'status.json'), `${JSON.stringify(status, null, 2)}\n`);

  const valid = rounds.filter(({ summary }) => REVIEWED.includes(summary?.state));
  for (const { round, prepared, verdict } of valid) {
    const folder = join(runs, 'rounds', String(round));
    const { bug } = readJson(join(folder, 'round.json'));
    writeFileSync(join(folder, 'review-prompt.txt'), reviewPrompt({
      round, verdict,
      rationale: readFileSync(join(folder, 'rationale.md'), 'utf8'),
      mutant: prepared.candidates.find(({ number }) => number === bug.number).mutant,
      baseline: readJson(join(folder, 'baseline-record.json')).tests,
      mutantRun: readJson(join(folder, 'mutant-record.json')).tests,
    }));
  }
  logStep('status', 'ok', { rounds: rounds.length, prompts: valid.length });
  return 0;
}

if (import.meta.main) {
  const { RUNS_DIR, DAYS_FILE, ERROR_FILE } = process.env;
  mkdirSync(dirname(ERROR_FILE), { recursive: true });
  process.exitCode = await guard(
    () => writeStatus({ runs: RUNS_DIR, days: readFileSync(DAYS_FILE, 'utf8'), month: new Date().toISOString().slice(0, 7) }),
    ERROR_FILE,
  );
}
