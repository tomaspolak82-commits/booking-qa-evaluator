// Inputs of a round, checked before anything runs. The errors never repeat a value, because they may be logged.

export const NUMBER = /^[1-9]\d{0,8}$/;
export const COMMIT = /^[0-9a-f]{40}$/;
// The modes of a round and the folder of the private repository for each. trial: the public bug of config/trial-bug.json,
// rehearsal: the whole way with a generated bug, which counts nowhere, live: a round of the measurement.
export const FOLDERS = { trial: 'trials', rehearsal: 'rehearsals', live: 'rounds' };
const APP_COMMIT = /^export const APP_COMMIT = '([^']*)';\r?$/gm;

// All inputs are texts. Returns { roundId, attempt, suiteCommit, mode } with numbers, or throws.
export function checkInputs({ roundId, attempt, suiteCommit, mode }) {
  if (!NUMBER.test(roundId)) throw new Error('invalid input: roundId must be a whole number from 1');
  if (!NUMBER.test(attempt)) throw new Error('invalid input: attempt must be a whole number from 1');
  if (!COMMIT.test(suiteCommit)) throw new Error('invalid input: suiteCommit must be 40 characters 0-9a-f');
  if (!Object.hasOwn(FOLDERS, mode)) throw new Error('invalid input: mode must be trial, rehearsal or live');
  return { roundId: Number(roundId), attempt: Number(attempt), suiteCommit, mode };
}

// Commit of the app from the text of the suite's scripts/lib/config.mjs. Read, never run: the job that needs it has a
// token for the private repository.
export function appCommitOf(configText) {
  const found = [...configText.matchAll(APP_COMMIT)].map((match) => match[1]);
  if (found.length !== 1) throw new Error('APP_COMMIT must be in the configuration of the suite exactly once');
  if (!COMMIT.test(found[0])) throw new Error('APP_COMMIT must be 40 characters 0-9a-f');
  return found[0];
}
