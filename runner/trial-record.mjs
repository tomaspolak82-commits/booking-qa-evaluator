// Stores a trial of the models in the private repository (job record): mutants.json with everything and rationales.md for
// a person. The attempts come from the job with the keys; builds.json comes from the job that ran code of the app, so only
// true or false for a known attempt is taken from it.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import areas from '../config/areas.json' with { type: 'json' };
import { rationalesPage } from '../src/rationales.js';
import { checkTrialInputs } from '../src/trial-inputs.js';
import { guard, logStep } from './log.mjs';

// builds: the parsed builds.json, undefined when there is none. Returns { attempts, refused }: every attempt that had no
// problem and was not built gets build_failed, or not_built when nobody knows; refused counts the entries not taken.
export function withBuilds(attempts, builds) {
  const list = Array.isArray(builds) ? builds : [];
  const waiting = attempts.filter(({ problems }) => problems.length === 0).map(({ id }) => id);
  const known = new Map();
  for (const entry of list) {
    if (waiting.includes(entry?.id) && typeof entry.built === 'boolean' && !known.has(entry.id)) known.set(entry.id, entry.built);
  }
  const refused = builds === undefined || Array.isArray(builds) ? list.length - known.size : 1;
  const problemsOf = ({ id, problems }) => {
    if (!waiting.includes(id) || known.get(id) === true) return problems;
    return [known.has(id) ? 'build_failed' : 'not_built'];
  };
  return { attempts: attempts.map((attempt) => ({ ...attempt, problems: problemsOf(attempt) })), refused };
}

// to: the folder of the trial, which must not exist. Returns the exit code.
export function storeTrial({ inputs, appCommit, state, builds, to, random }) {
  const { trialId, suiteCommit, evaluatorCommit } = checkTrialInputs(inputs);
  const { attempts, refused } = withBuilds(state.attempts, builds);
  const { text, numbers } = rationalesPage({ attempts, areas, random });
  const record = {
    trial: trialId, suiteCommit, appCommit, evaluatorCommit, costUsd: state.costUsd,
    attempts: attempts.map((attempt) => ({ ...attempt, number: numbers[attempt.id] ?? null })),
  };
  mkdirSync(dirname(to), { recursive: true });
  mkdirSync(to); // fails when the trial is already stored
  writeFileSync(join(to, 'mutants.json'), `${JSON.stringify(record, null, 2)}\n`);
  writeFileSync(join(to, 'rationales.md'), text);
  logStep('record', refused === 0 ? 'ok' : 'refused', { attempts: attempts.length, usable: Object.keys(numbers).length, refused });
  return refused === 0 ? 0 : 1;
}

// undefined without the file, null when it is not JSON (then it is refused).
function readBuilds(file) {
  if (!existsSync(file)) return undefined;
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    if (error instanceof SyntaxError) return null;
    throw error;
  }
}

if (import.meta.main) {
  const { TRIAL_ID, SUITE_COMMIT, EVALUATOR_COMMIT, APP_COMMIT, ATTEMPTS_FILE, BUILDS_FILE, TO_DIR, ERROR_FILE } = process.env;
  mkdirSync(dirname(ERROR_FILE), { recursive: true });
  process.exitCode = await guard(
    () =>
      storeTrial({
        inputs: { trialId: TRIAL_ID, suiteCommit: SUITE_COMMIT, evaluatorCommit: EVALUATOR_COMMIT },
        appCommit: APP_COMMIT,
        state: JSON.parse(readFileSync(ATTEMPTS_FILE, 'utf8')),
        builds: readBuilds(BUILDS_FILE),
        to: TO_DIR,
        random: Math.random,
      }),
    ERROR_FILE,
  );
}
