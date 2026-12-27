// Copies the record of a round from the artifact of the job measure to the private repository (job record).
// measure runs code of the suite and the app, which may have changed the artifact: only known files are copied, and the
// verdict, the summary and the used bug are checked again (docs/architecture.md, A4).
import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import allAreas from '../config/areas.json' with { type: 'json' };
import limits from '../config/limits.json' with { type: 'json' };
import { roundBugs, withUsed } from '../src/ledger.js';
import { summaryProblems } from '../src/public-summary.js';
import { roundRationale } from '../src/rationales.js';
import { bugsProblems, withFailed } from '../src/round-bugs.js';
import { COMMIT, FOLDERS, checkInputs } from '../src/round-inputs.js';
import { UNFINISHED_ROUND, verdictProblems } from '../src/verdict.js';
import { guard, logStep } from './log.mjs';
import { readLedger, readPrepared } from './read.mjs';

const KNOWN = [
  /^error\.log$/,
  /^attempts\/[1-9]\d{0,8}\.json$/,
  /^(baseline|mutant)-(record|result)\.json$/,
  /^logs\/(setup|suite-date|error|app-check|baseline|mutant|baseline-build|mutant-build)\.log$/,
];
// Not copied, but checked and written again.
const CHECKED = ['verdict.json', 'summary.json', 'bugs.json'];
// Any of these files means that the tests began.
const STARTED = /^((verdict|summary)\.json|(baseline|mutant)-(record|result)\.json|logs\/(baseline|mutant)\.log)$/;

// What a trial round has instead of prepared.json: one public bug, always number 1.
const TRIAL = { area: 'trial', costUsd: 0, attemptsUsed: limits.attempts, candidates: [{ number: 1, state: 'confirmed' }] };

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

// inputs: as of round.mjs, from = folder of the artifact, runs = the private repository. Returns the exit code: 1 when something
// was refused or the ledger could not be changed.
export function storeRecord({ inputs, evaluatorCommit, from, runs }) {
  const { roundId, attempt, suiteCommit, mode } = checkInputs(inputs);
  if (!COMMIT.test(evaluatorCommit)) throw new Error('invalid commit of the evaluator');
  const to = join(runs, FOLDERS[mode], String(roundId));
  // This job repeated later still has its old artifact; a result stored in the meantime must stay.
  if (existsSync(join(to, 'verdict.json'))) {
    logStep('round', 'finished');
    return 0;
  }

  const all = listFiles(from);
  const isFile = (name) => lstatSync(join(from, name)).isFile();
  const known = all.filter((name) => KNOWN.some((pattern) => pattern.test(name)) && isFile(name));
  const refused = all.filter((name) => !known.includes(name) && !CHECKED.includes(name));
  for (const name of known) {
    mkdirSync(dirname(join(to, name)), { recursive: true });
    copyFileSync(join(from, name), join(to, name));
  }
  const write = (file, value) => {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
  };
  const read = (name) => (all.includes(name) && isFile(name) ? readJson(join(from, name)) : undefined);

  // Only a round that began its tests or ended without them for good has a verdict. A round that began them must have one stored
  // even when its result is damaged or missing: without a verdict it would run again and repeat the tests (R8).
  const started = all.some((name) => STARTED.test(name));
  const prepared = mode === 'trial' ? TRIAL : readPrepared(join(to, 'prepared.json'));
  const bugs = read('bugs.json');
  const verdict = read('verdict.json');
  const summary = read('summary.json');
  const problems = [];
  if (started) {
    const areas = mode === 'trial' ? [TRIAL.area] : allAreas.map(({ id }) => id);
    problems.push(...verdictProblems(verdict), ...summaryProblems(summary ?? null, { areas }));
    const fits = problems.length > 0 || (summary.state === verdict.state && summary.round === roundId && summary.suiteCommit === suiteCommit &&
      summary.area === prepared?.area && summary.costUsd === prepared?.costUsd);
    if (!fits) problems.push('the summary does not fit the round');
  }
  // A preparation that failed early has no bugs.json yet.
  if (started || all.includes('bugs.json')) {
    if (prepared === null) problems.push('the bugs of the round are not stored');
    else if (problems.length === 0) {
      const confirmed = prepared.candidates.filter(({ state }) => state === 'confirmed').map(({ number }) => number);
      const attemptsLeft = prepared.attemptsUsed < limits.attempts;
      problems.push(...bugsProblems(bugs, { confirmed, attemptsLeft, state: started ? verdict.state : null }));
    }
  }
  const valid = problems.length === 0;

  if (mode !== 'trial' && valid && bugs?.failed.length > 0) write(join(to, 'prepared.json'), withFailed(prepared, bugs.failed));
  const used = valid ? (bugs?.used ?? null) : null;
  let ledger = null;
  if (mode !== 'trial' && used !== null) {
    ledger = withUsed(readLedger(runs), { mode, roundId }, used);
    if (ledger !== null) write(join(runs, 'ledger.json'), ledger);
  }
  const ledgerOk = mode === 'trial' || used === null || ledger !== null;

  if (started) {
    const final = valid ? verdict : UNFINISHED_ROUND;
    write(join(to, 'round.json'), {
      mode, round: roundId, attempt, suiteCommit, evaluatorCommit, state: final.state, costUsd: prepared?.costUsd ?? null, bug: bugOf({ mode, roundId, prepared, used }),
    });
    if (mode !== 'trial' && used !== null) {
      const { rationale } = prepared.candidates.find(({ number }) => number === used).mutant;
      writeFileSync(join(to, 'rationale.md'), roundRationale({ round: roundId, area: prepared.area, rationale, areas: allAreas }));
    }
    // The folder summaries is for live rounds; a trial or a rehearsal is not a round of the measurement.
    if (valid) write(mode === 'live' ? join(runs, 'summaries', `${roundId}.json`) : join(to, 'summary.json'), summary);
    write(join(to, 'verdict.json'), final);
  }
  const ok = valid && refused.length === 0 && ledgerOk;
  logStep('record', ok ? 'ok' : ledgerOk ? 'refused' : 'no_ledger', { files: known.length, refused: refused.length, problems: problems.length });
  return ok ? 0 : 1;
}

// The used bug for round.json, with the model that made it; the rest is in prepared.json.
function bugOf({ mode, roundId, prepared, used }) {
  if (used === null) return null;
  if (mode === 'trial') return { number: used };
  const { number, area, fingerprint, madeBy } = roundBugs({ ...prepared, mode, roundId }).find((bug) => bug.number === used);
  return { number, area, fingerprint, madeBy };
}

if (import.meta.main) {
  const { ROUND_ID, ATTEMPT, SUITE_COMMIT, EVALUATOR_COMMIT, MODE, FROM_DIR, RUNS_DIR, ERROR_FILE } = process.env;
  mkdirSync(dirname(ERROR_FILE), { recursive: true });
  process.exitCode = await guard(() => {
    if (!existsSync(FROM_DIR)) throw new Error('the artifact is missing');
    return storeRecord({
      inputs: { roundId: ROUND_ID, attempt: ATTEMPT, suiteCommit: SUITE_COMMIT, mode: MODE },
      evaluatorCommit: EVALUATOR_COMMIT,
      from: FROM_DIR,
      runs: RUNS_DIR,
    });
  }, ERROR_FILE);
}
