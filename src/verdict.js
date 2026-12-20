// State of a round, decided from the results of its two runs (docs/architecture.md, "Stavy kola"; spec P5, P6, R1, R2).

export const STATES = ['caught', 'not_caught', 'invalid', 'infra_fail', 'baseline_test_fail', 'baseline_build_fail'];

// Run states of the suite (booking-qa-suite, scripts/lib/ci-result.mjs).
const RUN_STATUSES = ['ok', 'known_bug', 'test_fail', 'build_fail', 'infra_fail'];
const GREEN = ['ok', 'known_bug'];

// Test states of Playwright, plus the suite's 'not run'.
const TEST_STATUSES = ['passed', 'failed', 'timedOut', 'skipped', 'interrupted', 'not run'];
// skipped: the suite forbids test.skip, so it only means a test Playwright did not start, e.g. after a crash.
const UNFINISHED = ['interrupted', 'not run', 'skipped'];
const FAILED = ['failed', 'timedOut'];

// The suite reports an app that builds but does not start as infra_fail with no tests; only Playwright's message tells
// it apart from a broken environment. A port that is already used has another message and stays infra_fail.
const SERVER_DID_NOT_START = /(Process from|Timed out waiting \d+ms from) config\.webServer/;

// Failures of the environment that the suite reports as failed tests: a crash of Playwright's own test process, a
// database that refused or dropped the connection (library pg), a browser that did not start or crashed while it
// opened an empty page. They say nothing about the app; a crash on a page of the app may be its fault, so it stays a
// failure of the test. So do other errors of pg, such as a violated constraint. Only the start of the message counts,
// because a text of the app may be inside it.
const ENVIRONMENT_FAILURE = new RegExp(
  '^(' +
    [
      'Error: worker process exited unexpectedly',
      'error: password authentication failed for user ',
      'error: terminating connection due to administrator command',
      '(Timeout)?Error: browserType\\.launch: ',
      'Error: browserContext\\.newPage: Target crashed',
    ].join('|') +
    ')',
);

function brokenByEnvironment(run) {
  return run.tests.some((t) => FAILED.includes(t.status) && ENVIRONMENT_FAILURE.test(t.error?.message ?? ''));
}

// Result of a round that began its tests and could not finish them.
export const UNFINISHED_ROUND = { state: 'infra_fail', caughtBy: [] };

// Only a green clean run allows the run with the bug (R1).
export function isGreen(status) {
  return GREEN.includes(status);
}

export function isFinal(state) {
  return STATES.includes(state);
}

// Problems of a stored verdict, empty when it is valid. The texts never repeat a value, because they may be logged.
export function verdictProblems(verdict) {
  if (verdict === null || typeof verdict !== 'object' || Array.isArray(verdict)) return ['verdict is not an object'];
  const problems = [];
  if (Object.keys(verdict).sort().join() !== 'caughtBy,state') problems.push('verdict must have only state and caughtBy');
  if (!STATES.includes(verdict.state)) problems.push('state is not a state of a round');
  const { caughtBy } = verdict;
  if (!Array.isArray(caughtBy) || caughtBy.some((id) => typeof id !== 'string')) problems.push('caughtBy is not a list of texts');
  else if ((verdict.state === 'caught') !== caughtBy.length > 0) problems.push('caughtBy does not fit the state');
  return problems;
}

function checkRun(name, run) {
  if (run === null) return;
  if (!RUN_STATUSES.includes(run?.status)) throw new TypeError(`${name}: unknown run status`);
  if (!Array.isArray(run.tests)) throw new TypeError(`${name}: tests must be an array`);
  if (!Array.isArray(run.reportErrors)) throw new TypeError(`${name}: reportErrors must be an array`);
  for (const test of run.tests) {
    const valid =
      typeof test.id === 'string' && TEST_STATUSES.includes(test.status) && TEST_STATUSES.includes(test.expectedStatus);
    if (!valid) throw new TypeError(`${name}: a test has an invalid id, status or expectedStatus`);
  }
  const ids = run.tests.map((test) => test.id);
  if (ids.includes('') || new Set(ids).size !== ids.length) throw new TypeError(`${name}: test ids must be unique`);
  if (isGreen(run.status) && run.tests.length === 0) throw new TypeError(`${name}: a green run has no tests`);
}

// baseline: run on the clean app, mutant: run on the app with the bug; null when the run did not happen.
// A run is { status, tests, reportErrors }: status from result.json, tests and summary.reportErrors from record.json
// of the suite (both arrays empty when the suite wrote no record). error.message of a test is read when it has one.
// Returns { state, caughtBy }, caughtBy = sorted ids of the tests that passed on the clean app and failed on the bug.
export function roundVerdict({ baseline, mutant }) {
  checkRun('baseline', baseline);
  checkRun('mutant', mutant);
  const without = (state) => ({ state, caughtBy: [] });

  if (baseline === null || baseline.status === 'infra_fail') return without('infra_fail');
  if (baseline.status === 'build_fail') return without('baseline_build_fail');
  if (baseline.status === 'test_fail') {
    return without(brokenByEnvironment(baseline) ? 'infra_fail' : 'baseline_test_fail');
  }

  if (mutant === null) return without('infra_fail');
  if (mutant.status === 'build_fail') return without('invalid');
  if (mutant.status === 'infra_fail') {
    return without(mutant.reportErrors.some((e) => SERVER_DID_NOT_START.test(e)) ? 'invalid' : 'infra_fail');
  }

  const statusOnMutant = new Map(mutant.tests.map((t) => [t.id, t.status]));
  const incomplete = baseline.tests.some(
    ({ id }) => !statusOnMutant.has(id) || UNFINISHED.includes(statusOnMutant.get(id)),
  );
  // A test that only the run with the bug has means the two runs are not comparable.
  const idsOnBaseline = new Set(baseline.tests.map((t) => t.id));
  const extra = mutant.tests.some(({ id }) => !idsOnBaseline.has(id));
  if (incomplete || extra || brokenByEnvironment(mutant)) return without('infra_fail');

  const caughtBy = baseline.tests
    .filter((t) => t.status === 'passed' && t.expectedStatus === 'passed' && FAILED.includes(statusOnMutant.get(t.id)))
    .map((t) => t.id)
    .sort();
  return { state: caughtBy.length > 0 ? 'caught' : 'not_caught', caughtBy };
}
