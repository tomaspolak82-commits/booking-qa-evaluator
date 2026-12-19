// The first step of a trial of the models: checks the inputs, refuses a trial that is already stored, reads the commit of
// the app. Runs next to the private repository, so it runs no code of the suite or the app (docs/architecture.md, A8).
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { appCommitOf } from '../src/round-inputs.js';
import { checkTrialInputs } from '../src/trial-inputs.js';
import { guard, logStep } from './log.mjs';

if (import.meta.main) {
  const { TRIAL_ID, SUITE_COMMIT, EVALUATOR_COMMIT, SUITE_DIR, RUNS_DIR, GITHUB_OUTPUT, ERROR_FILE } = process.env;
  mkdirSync(dirname(ERROR_FILE), { recursive: true });
  process.exitCode = await guard(() => {
    const { trialId } = checkTrialInputs({ trialId: TRIAL_ID, suiteCommit: SUITE_COMMIT, evaluatorCommit: EVALUATOR_COMMIT });
    // Also "Re-run all jobs" of a stored trial: it would pay for new bugs that could not be stored.
    if (existsSync(join(RUNS_DIR, 'model-trials', String(trialId)))) {
      logStep('trial', 'already_stored');
      return 1;
    }
    const appCommit = appCommitOf(readFileSync(join(SUITE_DIR, 'scripts', 'lib', 'config.mjs'), 'utf8'));
    appendFileSync(GITHUB_OUTPUT, `app_commit=${appCommit}\n`);
    logStep('start', 'ok');
    return 0;
  }, ERROR_FILE);
}
