// The first job of a round: checks the inputs, ends a round that already has a result, reads the commit of the app.
// It may read the private repository, so it runs no code of the suite or the app (docs/architecture.md, A8).
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { FOLDERS, appCommitOf, checkInputs } from '../src/round-inputs.js';
import { isFinal } from '../src/verdict.js';
import { guard, logStep } from './log.mjs';

// paths: { suite, runs }, both only read. outputFile: file with the outputs of the step. Without outputs the job measure
// does not start. run_attempt goes there too: "Re-run failed jobs" repeats measure without this check, and the
// condition of measure in round.yml then no longer fits. generate=yes: the models make the bug. Returns the exit code.
export function startRound({ inputs, paths, runAttempt, outputFile }) {
  const { roundId, mode } = checkInputs(inputs);
  if (!/^[1-9]\d*$/.test(runAttempt)) throw new Error('invalid number of the run attempt');
  const earlier = join(paths.runs, FOLDERS[mode], String(roundId), 'verdict.json');
  if (existsSync(earlier) && isFinal(JSON.parse(readFileSync(earlier, 'utf8')).state)) {
    logStep('round', 'skipped');
    return 0;
  }
  const appCommit = appCommitOf(readFileSync(join(paths.suite, 'scripts', 'lib', 'config.mjs'), 'utf8'));
  appendFileSync(outputFile, `run_attempt=${runAttempt}\napp_commit=${appCommit}\n${mode === 'trial' ? '' : 'generate=yes\n'}`);
  logStep('start', 'ok');
  return 0;
}

if (import.meta.main) {
  const { ROUND_ID, ATTEMPT, SUITE_COMMIT, MODE, SUITE_DIR, RUNS_DIR, GITHUB_RUN_ATTEMPT, GITHUB_OUTPUT, ERROR_FILE } = process.env;
  mkdirSync(dirname(ERROR_FILE), { recursive: true });
  process.exitCode = await guard(
    () =>
      startRound({
        inputs: { roundId: ROUND_ID, attempt: ATTEMPT, suiteCommit: SUITE_COMMIT, mode: MODE },
        paths: { suite: SUITE_DIR, runs: RUNS_DIR },
        runAttempt: GITHUB_RUN_ATTEMPT,
        outputFile: GITHUB_OUTPUT,
      }),
    ERROR_FILE,
  );
}
