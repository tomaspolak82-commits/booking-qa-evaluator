// The measurement of one round in GitHub Actions (docs/architecture.md, "Kolo v Actions"): preparation, the first bug with which
// the app builds and starts, core tests on the clean app, the bug, core tests again, verdict. The bugs come from the job start; a
// trial round has the public one of config/trial-bug.json. Writes everything to the folder `out`; the job record stores it in the
// private repository. A round that already has a result does not get here (start.mjs).
import { randomBytes } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import allAreas from '../config/areas.json' with { type: 'json' };
import limits from '../config/limits.json' with { type: 'json' };
import trialBug from '../config/trial-bug.json' with { type: 'json' };
import { applyBug } from '../src/apply-bug.js';
import { buildSummary, summaryProblems } from '../src/public-summary.js';
import { checkInputs } from '../src/round-inputs.js';
import { UNFINISHED_ROUND, isGreen, roundVerdict } from '../src/verdict.js';
import { chooseBug, isUp } from './app-check.mjs';
import { run } from './exec.mjs';
import { guard, logStep } from './log.mjs';

// What candidates.json says (runner/prepare-bug.mjs, buildable), for a trial round: one bug and no attempt left.
const TRIAL = { area: 'trial', attemptsUsed: limits.attempts, costUsd: 0, minutes: 0, candidates: [{ number: 1, ...trialBug }] };

// A run over its limit is stopped. The core takes about 6 minutes; with a bug that breaks every page each of its 148
// tests may wait its whole 30 seconds, and such a bug must still end as caught. timeout-minutes of the job measure is
// the sum plus time for the preparation and the check of the bugs (tests/round.test.js).
export const LIMIT_MINUTES = { baseline: 20, mutant: 80 };

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const writeJson = (file, value) => writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);

// Prepares the suite, the app and the database with the scripts of the suite. Returns the name of the step that
// failed, or null. No test has run yet, so a failed preparation may be repeated.
async function prepare({ exec, suite, logs, databaseEnv, candidates }) {
  const app = join(suite, 'app_src');
  const retry = 'scripts/ci/retry.sh';
  const setupLog = join(logs, 'setup.log');
  const steps = [
    ['suite_install', 'bash', [retry, 'npm', 'ci'], { cwd: suite }],
    ['app_install', 'bash', [`../${retry}`, 'npm', 'ci'], { cwd: app }],
    ['browser', 'bash', [retry, 'node', 'node_modules/@playwright/test/cli.js', 'install', '--with-deps', 'chromium'], { cwd: suite }],
    ['database', 'bash', [retry, 'bash', 'scripts/ci/db-up.sh'], { cwd: suite, env: databaseEnv }],
    ['database_setup', 'bash', [retry, 'node', 'scripts/ci-setup-db.mjs'], { cwd: suite, env: databaseEnv }],
    // exec returns no output, so the date goes through its own log file.
    ['suite_date', 'git', ['log', '-1', '--format=%cs'], { cwd: suite, logFile: join(logs, 'suite-date.log') }],
  ];
  for (const [step, command, args, options] of steps) {
    const { code, durationMs } = await exec(command, args, { logFile: setupLog, ...options });
    logStep(step, code === 0 ? 'ok' : 'failed', { seconds: Math.round(durationMs / 1000) });
    if (code !== 0) return step;
  }
  try {
    for (const bug of candidates) applyBug(readFileSync(join(app, bug.file), 'utf8'), bug);
  } catch (error) {
    writeFileSync(setupLog, `${error.stack}\n`, { flag: 'a' });
    logStep('bug_text', 'failed');
    return 'bug_text';
  }
  return null;
}

// One run of the core tests, in the shape roundVerdict takes. Exit code 1 of the suite is a normal result.
async function runCore(name, { exec, suite, out, logs, env }) {
  const result = join(suite, 'reports', 'result.json');
  const record = join(suite, 'reports', 'last-run.json');
  // Left from the previous run they would be taken for results of this one.
  rmSync(result, { force: true });
  rmSync(record, { force: true });
  const runs = join(suite, 'reports', 'runs');
  const listRuns = () => (existsSync(runs) ? readdirSync(runs) : []);
  const before = listRuns();
  const { error, durationMs } = await exec('node', ['scripts/ci-run.mjs'], {
    cwd: suite,
    env,
    logFile: join(logs, `${name}.log`),
    timeoutMs: LIMIT_MINUTES[name] * 60_000,
  });
  // The suite writes the output of the build only to the folder of the run.
  for (const id of listRuns().filter((entry) => !before.includes(entry))) {
    const build = join(runs, id, 'build.log');
    if (existsSync(build)) copyFileSync(build, join(logs, `${name}-build.log`));
  }
  const seconds = Math.round(durationMs / 1000);
  if (existsSync(record)) copyFileSync(record, join(out, `${name}-record.json`));
  if (existsSync(result)) copyFileSync(result, join(out, `${name}-result.json`));
  if (error === 'timeout' || !existsSync(result)) {
    logStep(name, error === 'timeout' ? 'timeout' : 'no_result', { seconds });
    return { status: 'infra_fail', tests: [], reportErrors: [] };
  }
  const { status } = readJson(result);
  // The suite writes no record when the app does not build or the run could not start.
  const { tests, summary } = existsSync(record) ? readJson(record) : { tests: [], summary: { reportErrors: [] } };
  logStep(name, 'done', { tests: tests.length, seconds });
  return { status, tests, reportErrors: summary.reportErrors };
}

// bug: the one to measure, onUsed: called right before the tests run with it.
async function measure({ bug, onUsed, ...context }) {
  const { suite, databaseEnv } = context;
  const baseline = await runCore('baseline', { ...context, env: databaseEnv });
  if (!isGreen(baseline.status)) return roundVerdict({ baseline, mutant: null });
  const file = join(suite, 'app_src', bug.file);
  writeFileSync(file, applyBug(readFileSync(file, 'utf8'), bug));
  onUsed();
  const mutant = await runCore('mutant', { ...context, env: { ...databaseEnv, QA_ALLOW_DIRTY_APP: '1' } });
  return roundVerdict({ baseline, mutant });
}

// inputs: { roundId, attempt, suiteCommit, mode } as texts; paths: { suite, out, candidates }, the last is a file;
// exec: run of exec.mjs; isUp: see app-check.mjs; now: time in milliseconds. Returns the exit code.
export async function runRound({ inputs, paths, exec, isUp, wait, now }) {
  const { roundId, attempt, suiteCommit, mode } = checkInputs(inputs);
  const { suite, out } = paths;
  const { area, attemptsUsed, costUsd, minutes: minutesBefore, candidates } = mode === 'trial' ? TRIAL : readJson(paths.candidates);
  const areas = mode === 'trial' ? [TRIAL.area] : allAreas.map(({ id }) => id);
  const start = now();
  // The code of the app runs in this job: it must not find the other bugs there.
  if (mode !== 'trial') rmSync(paths.candidates);

  const logs = join(out, 'logs');
  mkdirSync(logs, { recursive: true });
  const databaseEnv = { ...process.env, PGPASSWORD: randomBytes(24).toString('hex') };
  const context = { exec, suite, out, logs, databaseEnv };

  // No test has run: the round has no result and may run again.
  const endWithoutResult = (step) => {
    mkdirSync(join(out, 'attempts'), { recursive: true });
    writeJson(join(out, 'attempts', `${attempt}.json`), { state: 'infra_fail', step });
    logStep('round', 'preparation_failed');
    return 1;
  };

  const failedStep = await prepare({ ...context, candidates });
  if (failedStep !== null) return endWithoutResult(failedStep);

  const suiteDate = readFileSync(join(logs, 'suite-date.log'), 'utf8').trim();
  const minutesSoFar = () => minutesBefore + (now() - start) / 60_000;
  // Writes summary.json, or leaves none when the summary does not pass the check (A4). Returns the problems.
  const writeSummary = (state, minutes) => {
    const file = join(out, 'summary.json');
    const summary = buildSummary({
      round: roundId,
      date: new Date(start).toISOString().slice(0, 10),
      area,
      suiteCommit,
      suiteDate,
      state,
      costUsd,
      minutes: Math.round(minutes * 10) / 10,
    });
    const problems = summaryProblems(summary, { areas });
    if (problems.length > 0) rmSync(file, { force: true });
    else writeJson(file, summary);
    return problems;
  };

  // Which bug was used and which ones failed (src/round-bugs.js).
  const bugs = { used: null, failed: [] };
  const saveBugs = (change) => writeJson(join(out, 'bugs.json'), Object.assign(bugs, change));
  saveBugs({});
  const serverEnv = {
    ...databaseEnv,
    DATABASE_URL: `postgres://postgres:${databaseEnv.PGPASSWORD}@127.0.0.1:5432/postgres`,
    ALTCHA_HMAC_KEY: randomBytes(32).toString('hex'),
  };
  const { bug, state, step } = await chooseBug({
    candidates, attemptsLeft: attemptsUsed < limits.attempts, app: join(suite, 'app_src'), env: databaseEnv, serverEnv,
    logFile: join(logs, 'app-check.log'), exec, isUp, wait, save: (failed) => saveBugs({ failed }),
  });
  if (step) return endWithoutResult(step);

  // From here on the round must end with a verdict and a summary, even after a crash: without a verdict it would run
  // again and repeat the tests (R8), without a summary the planner would not know that it ended. Both are written first for the
  // case that GitHub kills this process; the real ones replace them. The minutes are the most the round can still
  // take, so the budget never counts less than was spent. Problems of this summary come up again at the end.
  let measured = { state, caughtBy: [] };
  if (bug) {
    writeSummary(UNFINISHED_ROUND.state, minutesSoFar() + LIMIT_MINUTES.baseline + LIMIT_MINUTES.mutant);
    writeJson(join(out, 'verdict.json'), UNFINISHED_ROUND);
    const onUsed = () => saveBugs({ used: bug.number });
    measured = await guard(() => measure({ ...context, bug, onUsed }), join(logs, 'error.log'));
  }
  const crashed = measured === 1;
  let verdict = crashed ? UNFINISHED_ROUND : measured;

  const minutes = minutesSoFar();
  const problems = writeSummary(verdict.state, minutes);
  if (problems.length > 0) {
    writeFileSync(join(logs, 'error.log'), `${problems.join('\n')}\n`, { flag: 'a' });
    logStep('summary', 'invalid', { problems: problems.length });
    verdict = UNFINISHED_ROUND;
  }
  writeJson(join(out, 'verdict.json'), verdict);
  logStep('round', verdict.state, { minutes: Math.round(minutes * 10) / 10 });
  return crashed || problems.length > 0 ? 1 : 0;
}

if (import.meta.main) {
  const { ROUND_ID, ATTEMPT, SUITE_COMMIT, MODE, SUITE_DIR, OUT_DIR, CANDIDATES_FILE } = process.env;
  mkdirSync(OUT_DIR, { recursive: true });
  process.exitCode = await guard(
    () =>
      runRound({
        inputs: { roundId: ROUND_ID, attempt: ATTEMPT, suiteCommit: SUITE_COMMIT, mode: MODE },
        paths: { suite: SUITE_DIR, out: OUT_DIR, candidates: CANDIDATES_FILE },
        exec: run,
        isUp,
        wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
        now: Date.now,
      }),
    join(OUT_DIR, 'error.log'),
  );
}
