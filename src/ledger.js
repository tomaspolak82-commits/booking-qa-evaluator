// The list of all the bugs ever made, ledger.json of the private repository (rules R5, R10, R14, R20).
// { bugs: [{ origin, round, number, area, fingerprint, rationale, madeBy, used }] } in the order they were made. `round` is the
// number of the round or of the trial, `number` the one of the bug in it; with the origin they name one bug.
const ORIGINS = ['live', 'rehearsal', 'model-trial'];

const isNumber = (value) => Number.isInteger(value) && value >= 1;
const isText = (value) => typeof value === 'string' && value !== '';
const isBug = (bug) =>
  ORIGINS.includes(bug?.origin) && isNumber(bug.round) && isNumber(bug.number) && isText(bug.area) && isText(bug.fingerprint) &&
  isText(bug.madeBy?.family) && typeof bug.used === 'boolean';

// The ledger a round starts with, also with the bugs of all the trials of models, or null when it cannot be trusted: the
// round would then use an old bug again. ledger: undefined when the file is missing, null when it is not JSON. Missing is
// right only before the first bug of the first rehearsal, and some trial of the models must be there by then.
export function startingLedger({ ledger, trials, round, prepared }) {
  if (ledger === undefined) {
    const first = round.mode === 'rehearsal' && round.roundId === 1 && !prepared?.candidates.length && trials.length > 0;
    return first ? withBugs({ bugs: [] }, trialBugs(trials)) : null;
  }
  if (!Array.isArray(ledger?.bugs) || !ledger.bugs.every(isBug)) return null;
  // Bugs of this round without its prepared.json: new ones would get their numbers and replace them.
  const known = (prepared?.candidates ?? []).map(({ number }) => number);
  const lost = ledger.bugs.some((bug) => bug.origin === round.mode && bug.round === round.roundId && !known.includes(bug.number));
  return lost ? null : withBugs(ledger, trialBugs(trials));
}

// Adds the bugs; one that is already there is replaced at its place, and once used it stays used.
export function withBugs(ledger, added) {
  const keyOf = ({ origin, round, number }) => `${origin} ${round} ${number}`;
  const bugs = new Map(ledger.bugs.map((bug) => [keyOf(bug), bug]));
  for (const bug of added) bugs.set(keyOf(bug), { ...bug, used: bug.used || bugs.get(keyOf(bug))?.used === true });
  return { bugs: [...bugs.values()] };
}

// Without a fingerprint the bug cannot be put into the app, so nobody can use it again.
const bugsOf = (origin, round, made) =>
  made
    .filter(({ fingerprint }) => fingerprint !== null)
    .map(({ number, area, fingerprint, mutant, madeBy }) => ({ origin, round, number, area, fingerprint, rationale: mutant.rationale, madeBy, used: false }));

// trials: the stored mutants.json of the trials of models.
export const trialBugs = (trials) =>
  trials.flatMap(({ trial, attempts }) => bugsOf('model-trial', trial, attempts.map((attempt) => ({ ...attempt, number: attempt.id }))));

// prepared: prepared.json of a round (runner/prepare-bug.mjs).
export const roundBugs = ({ mode, roundId, area, candidates }) => bugsOf(mode, roundId, candidates.map((candidate) => ({ ...candidate, area })));

// The ledger with one bug of a round marked as used, or null when it is damaged or does not have the bug.
export function withUsed(ledger, { mode, roundId }, number) {
  if (!Array.isArray(ledger?.bugs) || !ledger.bugs.every(isBug)) return null;
  const at = ledger.bugs.findIndex((bug) => bug.origin === mode && bug.round === roundId && bug.number === number);
  return at === -1 ? null : { bugs: ledger.bugs.with(at, { ...ledger.bugs[at], used: true }) };
}

export const usedIn = ({ bugs }) => bugs.map(({ fingerprint }) => fingerprint);
export const earlierIn = ({ bugs }, areaId) =>
  bugs.filter(({ area }) => area === areaId).map(({ fingerprint, rationale }) => ({ fingerprint, rationale }));

// What pickArea and pickModel take.
export const historyOf = ({ bugs }) =>
  bugs.filter(({ origin, used }) => origin === 'live' && used).map(({ area, madeBy }) => ({ area, family: madeBy.family }));
