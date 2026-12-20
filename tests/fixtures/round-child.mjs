// Runs one round of runner/round.mjs with a fake exec, so a test can read everything the process prints.
// Arguments: root folder, JSON with { roundId, attempt, mode, suiteCommit, fail, baseline, mutant, suiteDate, clean, bugs }.
// clean and bugs (a list, by the number of the bug): how the check of the app before the tests ends, 'ok' when left out,
// 'build_fail', 'build_timeout', 'build_missing' (the program did not start), 'start_fail' or 'start_timeout'.
// baseline and mutant: { status, tests, reportErrors } written as the suite writes them, 'nothing' (no files),
// 'broken' (result.json is not JSON), 'timeout' (exec stopped it) or 'killed' (the whole process ends in the middle). fail: text of the preparation command that ends with code 1.
// Every call of exec is appended to <root>/calls.jsonl.
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runRound } from '../../runner/round.mjs';

const [root, json] = process.argv.slice(2);
const plan = JSON.parse(json);
const paths = { suite: join(root, 'suite'), out: join(root, 'out'), candidates: join(root, 'candidates.json') };
const reports = join(paths.suite, 'reports');
const MARKER = 'QA-TRIAL-MARKER-5c1e';
let runs = 0;
let up = false;

// The number of the bug that is in the app now, 0 for the clean app.
function bugInApp() {
  const app = readFileSync(join(paths.suite, 'app_src/src/texts/cs.ts'), 'utf8');
  return app.includes(MARKER) ? Number(app.match(/BUG-(\d)/)?.[1] ?? 1) : 0;
}

// The check of the app before the tests: next build and next start.
function next(command, signal) {
  const bug = bugInApp();
  const planned = (bug === 0 ? plan.clean : plan.bugs?.[bug - 1]) ?? 'ok';
  if (command === 'build') {
    return { build_fail: { code: 1 }, build_timeout: { code: null, error: 'timeout' }, build_missing: { code: null, error: 'ENOENT' } }[planned] ?? { code: 0 };
  }
  if (planned === 'start_fail') return { code: 1 };
  if (planned === 'start_timeout') return { code: null, error: 'timeout' };
  up = true;
  return new Promise((resolve) => {
    signal.addEventListener('abort', () => {
      up = false;
      resolve({ code: null, error: 'stopped' });
    });
  });
}

async function exec(command, args, { cwd, env, logFile, timeoutMs, signal }) {
  const line = [command, ...args].join(' ');
  appendFileSync(
    join(root, 'calls.jsonl'),
    `${JSON.stringify({ line, cwd, dirty: env?.QA_ALLOW_DIRTY_APP ?? null, password: env?.PGPASSWORD ?? null, bug: bugInApp(), timeoutMs: timeoutMs ?? null })}\n`,
  );
  if (line.startsWith('git log')) {
    writeFileSync(logFile, `${plan.suiteDate ?? '2026-12-18'}\n`);
    return { code: 0, durationMs: 1 };
  }
  appendFileSync(logFile, `${line} ${MARKER}\n`);
  if (line.includes('dist/bin/next')) return { durationMs: 1, ...(await next(args[1], signal)) };
  if (!line.includes('scripts/ci-run.mjs')) return { code: plan.fail && line.includes(plan.fail) ? 1 : 0, durationMs: 1 };

  runs += 1;
  const run = runs === 1 ? plan.baseline : plan.mutant;
  // The second run must see the bug in the app, the first one must not.
  if (bugInApp() > 0 !== (runs === 2)) throw new Error('the app is in a wrong state');
  // The suite keeps the output of the build only here.
  mkdirSync(join(reports, 'runs', `run-${runs}`), { recursive: true });
  writeFileSync(join(reports, 'runs', `run-${runs}`, 'build.log'), `build ${runs}\n`);
  if (run === 'killed') process.exit(9);
  if (run === 'timeout') return { code: null, error: 'timeout', durationMs: 1 };
  if (run === 'nothing') return { code: 1, durationMs: 1 };
  if (run === 'broken') {
    writeFileSync(join(reports, 'result.json'), `not json ${MARKER}`);
    return { code: 1, durationMs: 1 };
  }
  writeFileSync(join(reports, 'result.json'), JSON.stringify({ status: run.status, message: MARKER }));
  if (run.tests) {
    writeFileSync(
      join(reports, 'last-run.json'),
      JSON.stringify({ tests: run.tests, summary: { reportErrors: run.reportErrors ?? [] } }),
    );
  }
  return { code: run.status === 'ok' ? 0 : 1, durationMs: 1 };
}

let clock = Date.parse('2026-12-19T23:50:00Z');
const now = () => {
  const value = clock;
  clock += 14.26 * 60_000;
  return value;
};

process.exitCode = await runRound({
  inputs: { roundId: plan.roundId ?? '1', attempt: plan.attempt ?? '1', suiteCommit: plan.suiteCommit ?? 'a'.repeat(40), mode: plan.mode ?? 'trial' },
  paths,
  exec,
  isUp: async () => up,
  wait: () => new Promise((resolve) => setImmediate(resolve)),
  now,
});
