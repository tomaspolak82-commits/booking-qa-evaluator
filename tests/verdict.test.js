// State of a round (spec P5, P6, R1, R2).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STATES, isFinal, isGreen, roundVerdict } from '../src/verdict.js';

const t = (id, status, expectedStatus = 'passed') => ({ id, status, expectedStatus });
const run = (status, tests = [], reportErrors = []) => ({ status, tests, reportErrors });

const green = run('ok', [t('a', 'passed'), t('b', 'passed')]);
const mutantFail = run('test_fail', [t('a', 'failed'), t('b', 'passed')]);
// Texts printed by Playwright 'webServer' (checked by running it, 2026-12-19).
const SERVER_CRASH = 'Error: Process from config.webServer was not able to start. Exit code: 1';
const SERVER_TIMEOUT = 'Error: Timed out waiting 60000ms from config.webServer.';
const PORT_USED =
  'Error: http://127.0.0.1:3000/api/health is already used, make sure that nothing is running on the port/url or set reuseExistingServer:true in config.webServer.';

test('round-without-green-baseline-has-no-verdict', () => {
  const cases = [
    [run('test_fail', [t('a', 'failed'), t('b', 'passed')]), 'baseline_test_fail'],
    [run('build_fail'), 'baseline_build_fail'],
    [run('infra_fail'), 'infra_fail'],
    [run('infra_fail', [], [SERVER_CRASH]), 'infra_fail'],
    [null, 'infra_fail'],
  ];
  for (const [baseline, state] of cases) {
    for (const mutant of [mutantFail, green, null]) {
      assert.deepEqual(roundVerdict({ baseline, mutant }), { state, caughtBy: [] });
    }
  }
});

test('verdict-caught-requires-pass-then-fail', () => {
  const baseline = run('known_bug', [t('a', 'passed'), t('b', 'failed'), t('c', 'failed', 'failed'), t('d', 'passed')]);
  const verdict = (a, b, c, d) =>
    roundVerdict({ baseline, mutant: run('test_fail', [t('a', a), t('b', b), t('c', c, 'failed'), t('d', d)]) });

  assert.deepEqual(verdict('passed', 'failed', 'failed', 'passed'), { state: 'not_caught', caughtBy: [] });
  assert.deepEqual(verdict('failed', 'failed', 'failed', 'passed'), { state: 'caught', caughtBy: ['a'] });
  assert.deepEqual(verdict('timedOut', 'failed', 'failed', 'passed'), { state: 'caught', caughtBy: ['a'] });

  // A test the suite expects to fail does not count, even when it passed on the clean copy.
  assert.deepEqual(
    roundVerdict({
      baseline: run('known_bug', [t('a', 'passed', 'failed')]),
      mutant: run('test_fail', [t('a', 'failed', 'failed')]),
    }),
    { state: 'not_caught', caughtBy: [] },
  );
});

test('caughtBy is sorted and has every test that went from passed to failed', () => {
  const baseline = run('ok', [t('c', 'passed'), t('a', 'passed'), t('b', 'passed')]);
  const mutant = run('test_fail', [t('c', 'failed'), t('b', 'passed'), t('a', 'timedOut')]);
  assert.deepEqual(roundVerdict({ baseline, mutant }), { state: 'caught', caughtBy: ['a', 'c'] });
});

test('a known_bug clean run is green and gives a verdict', () => {
  const baseline = run('known_bug', [t('a', 'passed'), t('b', 'failed')]);
  const mutant = run('known_bug', [t('a', 'passed'), t('b', 'failed')]);
  assert.equal(roundVerdict({ baseline, mutant }).state, 'not_caught');
});

test('only ok and known_bug allow the run with the bug', () => {
  const statuses = ['ok', 'known_bug', 'test_fail', 'build_fail', 'infra_fail', undefined];
  assert.deepEqual(statuses.filter(isGreen), ['ok', 'known_bug']);
});

test('a test that is only in the run with the bug is infra_fail, the two runs are not comparable', () => {
  for (const status of ['passed', 'failed']) {
    for (const a of ['passed', 'failed']) {
      const mutant = run('test_fail', [t('a', a), t('b', 'passed'), t('c', status)]);
      assert.deepEqual(roundVerdict({ baseline: green, mutant }), { state: 'infra_fail', caughtBy: [] });
    }
  }
});

test('an interrupted mutant run is infra_fail, even when another test failed', () => {
  const mutants = [
    run('test_fail', [t('a', 'failed')]),
    run('test_fail', [t('a', 'failed'), t('b', 'interrupted')]),
    run('test_fail', [t('a', 'failed'), t('b', 'not run')]),
    // Playwright reports a test it never started after a crash as skipped.
    run('test_fail', [t('a', 'failed'), t('b', 'skipped')]),
    run('test_fail', []),
  ];
  for (const mutant of mutants) {
    assert.deepEqual(roundVerdict({ baseline: green, mutant }), { state: 'infra_fail', caughtBy: [] });
  }
});

// Texts seen in runs of the suite on the clean app (2026-12-11, 2026-12-14 and 2026-12-16, Playwright 1.65.2); the
// timeout of the launch comes from a trial run of the same Playwright with a limit of 1 ms.
const ENVIRONMENT_FAILURES = [
  'Error: worker process exited unexpectedly (code=3221225794, signal=null)',
  'error: password authentication failed for user "massage_app"',
  'error: terminating connection due to administrator command',
  'Error: browserType.launch: Target page, context or browser has been closed',
  'TimeoutError: browserType.launch: Timeout 180000ms exceeded.',
  'Error: browserContext.newPage: Target crashed ',
];
// Failures a bug in the app can cause. The last two carry the text of a broken environment inside the message.
const TEST_FAILURES = [
  'Error: expect(received).toBe(expected)',
  'error: new row for relation "audit_log" violates check constraint "audit_log_client_values_known"',
  'Error: page.goto: Target crashed ',
  'Error: expect(received).toBe(expected)\n\nReceived: "error: password authentication failed for user"',
  'Error: expect(received).toBe(expected)\n\nReceived: "worker process exited unexpectedly"',
];
const failedWith = (error) => run('test_fail', [{ ...t('a', 'failed'), error }, t('b', 'passed')]);

test('a crashed test process, a lost database or a browser that did not start is infra_fail, not a caught bug', () => {
  const state = (error) => roundVerdict({ baseline: green, mutant: failedWith(error) }).state;
  for (const message of ENVIRONMENT_FAILURES) assert.equal(state({ message, location: null }), 'infra_fail', message);
  for (const message of TEST_FAILURES) assert.equal(state({ message, location: null }), 'caught', message);
  assert.equal(state(null), 'caught');
});

test('a clean run broken by the environment is infra_fail, not a failure of the suite', () => {
  const state = (error) => roundVerdict({ baseline: failedWith(error), mutant: null }).state;
  for (const message of ENVIRONMENT_FAILURES) assert.equal(state({ message, location: null }), 'infra_fail', message);
  for (const message of TEST_FAILURES) assert.equal(state({ message, location: null }), 'baseline_test_fail', message);
  assert.equal(state(null), 'baseline_test_fail');
});

test('a bug that stops the app from starting is invalid, other failures of the environment are not', () => {
  const state = (errors) => roundVerdict({ baseline: green, mutant: run('infra_fail', [], errors) }).state;
  assert.equal(state([SERVER_CRASH]), 'invalid');
  assert.equal(state([SERVER_TIMEOUT]), 'invalid');
  assert.equal(state([PORT_USED]), 'infra_fail');
  assert.equal(state(['Playwright did not start: ENOENT']), 'infra_fail');
  assert.equal(state([]), 'infra_fail');
});

test('every state can be reached and is final', () => {
  const rounds = [
    { baseline: green, mutant: mutantFail },
    { baseline: green, mutant: green },
    { baseline: green, mutant: run('build_fail') },
    { baseline: green, mutant: null },
    { baseline: mutantFail, mutant: null },
    { baseline: run('build_fail'), mutant: null },
  ];
  assert.deepEqual(rounds.map((r) => roundVerdict(r).state), STATES);
  assert.ok(STATES.every(isFinal));
  for (const other of ['api_unavailable', 'running', '', undefined]) assert.equal(isFinal(other), false);
});

test('malformed runs throw instead of giving a verdict', () => {
  const bad = [
    { baseline: undefined, mutant: green },
    { baseline: green, mutant: undefined },
    { baseline: run('passed', green.tests), mutant: green },
    { baseline: run('ok', []), mutant: green },
    { baseline: { status: 'ok', tests: green.tests }, mutant: green },
    { baseline: green, mutant: { status: 'test_fail', reportErrors: [] } },
    { baseline: green, mutant: run('test_fail', [t('a', 'broken'), t('b', 'passed')]) },
    { baseline: run('ok', [{ id: 'a', status: 'passed' }]), mutant: green },
    // Two results of one test: the verdict would depend on their order.
    { baseline: green, mutant: run('test_fail', [...mutantFail.tests, t('a', 'passed')]) },
    { baseline: green, mutant: run('test_fail', [t('a', 'passed'), ...mutantFail.tests]) },
    { baseline: run('ok', [...green.tests, t('a', 'passed')]), mutant: mutantFail },
    { baseline: run('ok', [t('', 'passed')]), mutant: run('ok', [t('', 'passed')]) },
  ];
  for (const round of bad) assert.throws(() => roundVerdict(round), TypeError);
});
