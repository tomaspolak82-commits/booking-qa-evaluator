// Copies the record of a round from the artifact of the job measure to the private repository (job record).
// measure runs code of the suite and the app, which may have changed the artifact: only known files are copied, and the
// verdict and the summary are checked again (docs/architecture.md, A4).
import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { summaryProblems } from '../src/public-summary.js';
import { UNFINISHED_ROUND, verdictProblems } from '../src/verdict.js';
import { guard, logStep } from './log.mjs';

const KNOWN = [
  /^error\.log$/,
  /^attempts\/[1-9]\d{0,8}\.json$/,
  /^(baseline|mutant)-(record|result)\.json$/,
  /^logs\/(setup|suite-date|error|baseline|mutant|baseline-build|mutant-build)\.log$/,
];

// Every file and link under the folder, as paths with /.
function listFiles(folder, prefix = '') {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? listFiles(join(folder, entry.name), `${prefix}${entry.name}/`) : [`${prefix}${entry.name}`],
  );
}

function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    // Not JSON is a problem the checks report; any other failure ends the job.
    if (error instanceof SyntaxError) return undefined;
    throw error;
  }
}

// from = folder of the artifact, to = folder of the round. Returns the exit code: 1 when something was refused.
export function storeRecord({ from, to, roundId, suiteCommit }) {
  const all = listFiles(from);
  const isFile = (name) => lstatSync(join(from, name)).isFile();
  const known = all.filter((name) => KNOWN.some((pattern) => pattern.test(name)) && isFile(name));
  const refused = all.filter((name) => !known.includes(name) && !['verdict.json', 'summary.json'].includes(name));
  for (const name of known) {
    mkdirSync(dirname(join(to, name)), { recursive: true });
    copyFileSync(join(from, name), join(to, name));
  }

  // Only a round that began its tests has a verdict. Its result must be stored even when it is damaged: without
  // a verdict the round would run again and repeat the tests (R8).
  let problems = 0;
  const started = all.includes('verdict.json') || all.includes('summary.json');
  if (started) {
    const read = (name) => (all.includes(name) && isFile(name) ? readJson(join(from, name)) : undefined);
    const verdict = read('verdict.json');
    const summary = read('summary.json');
    problems = verdictProblems(verdict).length + summaryProblems(summary ?? null, { areas: ['trial'] }).length;
    if (problems === 0) {
      const fits = summary.state === verdict.state && summary.round === roundId && summary.suiteCommit === suiteCommit;
      if (!fits) problems = 1;
    }
    mkdirSync(to, { recursive: true });
    const write = (name, value) => writeFileSync(join(to, name), `${JSON.stringify(value, null, 2)}\n`);
    write('verdict.json', problems === 0 ? verdict : UNFINISHED_ROUND);
    if (problems === 0) write('summary.json', summary);
  }
  const ok = problems === 0 && refused.length === 0;
  logStep('record', ok ? 'ok' : 'refused', { files: known.length, refused: refused.length, problems });
  return ok ? 0 : 1;
}

if (import.meta.main) {
  const { ROUND_ID, SUITE_COMMIT, FROM_DIR, TO_DIR, ERROR_FILE } = process.env;
  mkdirSync(dirname(ERROR_FILE), { recursive: true });
  process.exitCode = await guard(() => {
    if (!existsSync(FROM_DIR)) throw new Error('the artifact is missing');
    return storeRecord({ from: FROM_DIR, to: TO_DIR, roundId: Number(ROUND_ID), suiteCommit: SUITE_COMMIT });
  }, ERROR_FILE);
}
