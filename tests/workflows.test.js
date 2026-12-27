// Architecture rule A8: workflows have the smallest permissions and write only to the private repository.
// Each check (tests/fixtures/workflow-checks.mjs) has a test on the real files and tests with a planted violation.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import limits from '../config/limits.json' with { type: 'json' };
import {
  PUBLIC, PRIVATE, OWNER, EVALUATOR, checkPermissions, checkCheckouts, PUSH, checkPushes, checkPin, checkMeasureIsolated, checkStart,
  checkKeep, TRIAL, CHECK, REVIEW_CHECK, SCORE, jobNamed, WITH_SECRETS, checkSecrets, checkTrialGenerate, checkTrialBuild, KEEP_TRIAL,
  checkTrialRecord, checkModelCheck, checkScore, STATUS, checkStatus, checkRecord, checkScripts, checkActions, checkTrigger,
  PUBLISH, checkPublish, WATCHDOG, checkWatchdog, PLAN, checkPlan,
} from './fixtures/workflow-checks.mjs';
import { linesOf, under, block, jobsOf, stepsOf, valueOf } from './fixtures/workflow-yaml.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

// --- Real files ---------------------------------------------------------------

const files = [PUBLIC, PRIVATE].flatMap((folder) =>
  readdirSync(join(ROOT, folder)).map((name) => ({
    path: folder + name,
    text: readFileSync(join(ROOT, folder, name), 'utf8').replaceAll('\r\n', '\n'),
  })),
);
const called = files.find((f) => f.path === `${PUBLIC}round.yml`);
const caller = files.find((f) => f.path === `${PRIVATE}round.yml`);
const trial = files.find((f) => f.path === TRIAL);
const trialCaller = files.find((f) => f.path === `${PRIVATE}model-trial.yml`);
const check = files.find((f) => f.path === CHECK);
const reviewCheck = files.find((f) => f.path === REVIEW_CHECK);
const reviewCheckCaller = files.find((f) => f.path === `${PRIVATE}review-check.yml`);
const score = files.find((f) => f.path === SCORE);
const status = files.find((f) => f.path === STATUS);
const statusCaller = files.find((f) => f.path === `${PRIVATE}status.yml`);
const publish = files.find((f) => f.path === PUBLISH);
const watchdog = files.find((f) => f.path === WATCHDOG);
const plan = files.find((f) => f.path === PLAN);
const planCaller = files.find((f) => f.path === `${PRIVATE}plan-round.yml`);
const pages = files.find((f) => f.path === `${PUBLIC}pages.yml`);
const ci = files.find((f) => f.path === `${PUBLIC}ci.yml`);

test('the round workflows are read the way the checks expect', () => {
  assert.deepEqual(jobsOf(called.text).map((j) => [j.name, stepsOf(j).length]), [['start', 11], ['keep', 6], ['measure', 7], ['record', 6], ['log-check', 5]]);
  assert.deepEqual(jobsOf(caller.text).map((j) => j.name), ['round']);
  assert.deepEqual(jobsOf(trial.text).map((j) => [j.name, stepsOf(j).length]), [['generate', 10], ['build', 7], ['record', 7], ['log-check', 5]]);
  assert.deepEqual(jobsOf(trialCaller.text).map((j) => j.name), ['trial']);
  assert.deepEqual(jobsOf(check.text).map((j) => [j.name, stepsOf(j).length]), [['check', 5]]);
  assert.deepEqual(jobsOf(reviewCheck.text).map((j) => [j.name, stepsOf(j).length]), [['check', 5]]);
  assert.deepEqual(jobsOf(score.text).map((j) => [j.name, stepsOf(j).length]), [['score', 5]]);
  assert.deepEqual(jobsOf(status.text).map((j) => [j.name, stepsOf(j).length]), [['review', 7], ['status', 6], ['log-check', 6], ['publish', 4]]);
  assert.deepEqual(jobsOf(plan.text).map((j) => [j.name, stepsOf(j).length]), [['plan', 5]]);
  assert.deepEqual(jobsOf(publish.text).map((j) => [j.name, stepsOf(j).length]), [['publish', 7]]);
  assert.deepEqual(jobsOf(watchdog.text).map((j) => [j.name, stepsOf(j).length]), [['watchdog', 4]]);
});

test('no-write-access-to-other-repos', () => {
  for (const check of [checkPermissions, checkCheckouts, checkPushes]) assert.deepEqual(files.flatMap(check), []);
});

test('the caller passes the commit it is pinned to', () => assert.deepEqual(files.flatMap(checkPin), []));
test('each caller passes exactly the inputs and the secrets the called workflow takes', () => {
  const names = (lines) => lines.filter((line) => line.indent === lines[0].indent).map((line) => line.text.split(':')[0]);
  for (const file of files.filter((f) => f.path.startsWith(PRIVATE))) {
    const target = files.find((f) => f.path === file.path.replace(PRIVATE, PUBLIC));
    const [job] = jobsOf(file.text);
    const { lines } = block(block(linesOf(target.text), 'on').lines, 'workflow_call');
    for (const [passed, taken] of [['with', 'inputs'], ['secrets', 'secrets']]) {
      assert.deepEqual(names(block(job.lines, passed)?.lines ?? []), names(block(lines, taken)?.lines ?? []), `${file.path} ${passed}`);
    }
  }
});
test('the name of a run says its round, mode and attempt, so that rounds of two modes are not mixed up', () => {
  const name = caller.text.match(/^run-name: (.*)$/m)[1];
  for (const input of ['round_id', 'mode', 'attempt']) assert.ok(name.includes(`\${{ inputs.${input} }}`), input);
});
test('a round can be started in all three modes and the default one counts nowhere', () => {
  const lines = linesOf(caller.text);
  const options = under(lines, lines.findIndex((line) => line.text === 'options:'));
  assert.deepEqual(options.map((line) => line.text), ['trial', 'rehearsal', 'live']);
});
test('the measuring job cannot see the private repository', () => assert.deepEqual(files.flatMap(checkMeasureIsolated), []));
test('the job start sees only its round and the earlier bugs and runs only its scripts', () => assert.deepEqual(files.flatMap(checkStart), []));
test('the bugs are stored before the tests by a job without code of the app', () => assert.deepEqual(files.flatMap(checkKeep), []));
test('the job start has time for the longest attempts of a round', () => {
  const text = jobNamed(called.text, 'start').lines;
  const [job, step] = text.filter((line) => line.text.startsWith('timeout-minutes:')).map((line) => Number(line.text.split(': ')[1]));
  // 3 models can make a bug and at most 3 of another family check it (tests/round-budget.test.js).
  assert.ok(step * 60_000 > limits.attempts * 6 * limits.timeoutMs && job > step);
});
test('the secrets are only in the steps that need them', () => assert.deepEqual(files.flatMap(checkSecrets), []));
test('the job with the keys runs no code of the app', () => assert.deepEqual(files.flatMap(checkTrialGenerate), []));
test('the bugs are built in a job without permissions', () => assert.deepEqual(files.flatMap(checkTrialBuild), []));
test('a trial is stored by a job without code of the app and never replaced', () => assert.deepEqual(files.flatMap(checkTrialRecord), []));
test('the two checks of the models see nothing but their script', () => assert.deepEqual(files.flatMap(checkModelCheck), []));
test('the score reads only one stored trial', () => assert.deepEqual(files.flatMap(checkScore), []));
test('the status is made by one script and stores only its files', () => assert.deepEqual(files.flatMap(checkStatus), []));
test('the reviews have time for the longest calls and the paid ones are uploaded', () => {
  const [job, step] = jobNamed(status.text, 'review').lines.filter((line) => line.text.startsWith('timeout-minutes:')).map((line) => Number(line.text.split(': ')[1]));
  assert.ok(step * 60_000 > limits.reviewCalls * limits.timeoutMs && job > step);
});
test('the reviewers are tried once a month and by hand', () => {
  const { lines } = block(linesOf(reviewCheckCaller.text), 'on');
  assert.deepEqual(lines.map((line) => line.text), ['schedule:', "cron: '47 5 2 * *'", 'workflow_dispatch:']);
});
test('the status is made after every round, also a failed one', () => {
  const { lines } = block(linesOf(statusCaller.text), 'on');
  assert.deepEqual(lines.map((line) => line.text), ['workflow_run:', 'workflows: [Round]', 'types: [completed]', 'workflow_dispatch:']);
  assert.equal(caller.text.match(/^name: (.*)$/m)[1], 'Round');
  assert.equal(valueOf(jobNamed(statusCaller.text, 'status').lines, 'if'), undefined);
});
test('the planner runs only its script, twice a night after 3:00 in Prague or by hand, one check at a time', () => {
  assert.deepEqual(files.flatMap(checkPlan), []);
  const text = (key) => block(linesOf(planCaller.text), key).lines.map((line) => line.text);
  assert.deepEqual(text('on'), ['schedule:', "cron: '17 2,4 * * *'", 'workflow_dispatch:']);
  assert.deepEqual(text('concurrency'), ['group: plan-round', 'cancel-in-progress: false']);
  // The limits of planRound for a run are found by this name.
  assert.equal(planCaller.text.match(/^name: (.*)$/m)[1], 'Plan round');
});
test('the rounds on the page are written only by their script, after the tests', () => assert.deepEqual(files.flatMap(checkPublish), []));
test('the check from outside runs only its script, on Monday and Thursday', () => {
  assert.deepEqual(files.flatMap(checkWatchdog), []);
  assert.ok(block(linesOf(watchdog.text), 'on').lines.some((line) => line.text === "cron: '23 6 * * 1,4'"));
});
test('the page is published after the rounds were stored, and not after a failure', () => {
  const { lines } = block(block(linesOf(pages.text), 'on').lines, 'workflow_run');
  assert.deepEqual(lines.map((line) => line.text), ['workflows: [Publish rounds]', 'types: [completed]']);
  assert.equal(publish.text.match(/^name: (.*)$/m)[1], 'Publish rounds');
  assert.equal(valueOf(jobNamed(pages.text, 'deploy').lines, 'if'), "github.event_name != 'workflow_run' || github.event.workflow_run.conclusion == 'success'");
});
test('actions are only the known ones at a full commit', () => assert.deepEqual(files.flatMap(checkActions), []));
test('a round is stored only by store.mjs and its logs are always checked', () => assert.deepEqual(files.flatMap(checkRecord), []));
test('the check of the logs knows which jobs ran and whether the models were asked', () => {
  const env = jobNamed(called.text, 'log-check').lines.map((line) => line.text);
  for (const name of ['keep', 'measure', 'record']) assert.ok(env.includes(`${name.toUpperCase()}_RESULT: \${{ needs.${name}.result }}`), name);
  assert.ok(env.includes('GENERATE: ${{ needs.start.outputs.generate }}'));
  assert.ok(jobNamed(called.text, 'start').lines.some((line) => line.text === 'generate: ${{ steps.start.outputs.generate }}'));
});
test('the measurement ends before its job, so that the record is uploaded', () => {
  const [job, step] = jobNamed(called.text, 'measure').lines.filter((line) => line.text.startsWith('timeout-minutes:')).map((line) => Number(line.text.split(': ')[1]));
  assert.ok(step < job);
});
test('inputs never get into the text of a script', () => assert.deepEqual(files.flatMap(checkScripts), []));
test('shared workflows start only by workflow_call', () => assert.deepEqual(files.flatMap(checkTrigger), []));

test('the tests of this repository run on every push and pull request', () => {
  const { lines } = block(linesOf(ci.text), 'on');
  assert.deepEqual(lines.map((line) => line.text), ['push:', 'pull_request:']);
  const commands = jobsOf(ci.text).flatMap(stepsOf).map((step) => valueOf(step, 'run')).filter((value) => value !== undefined);
  assert.deepEqual(commands, ['npm ci --ignore-scripts', 'npm test']);
});

test('rounds and trials never run at the same time and a waiting one is never cancelled', () => {
  for (const file of [caller, trialCaller]) {
    const { lines } = block(linesOf(file.text), 'concurrency');
    assert.deepEqual(lines.map((line) => line.text), ['group: round', 'queue: max', 'cancel-in-progress: false']);
  }
});

// --- Planted violations ---------------------------------------------------------

// The checkout of the app in the job measure; the job start has one too.
const MEASURED_APP = `repository: ${OWNER}/massage-booking\n          ref: \${{ needs.start.outputs.app_commit }}`;

// [name, check, file, text to replace, replacement]; each must give at least one finding.
const PLANTED = [
  ['write-all for the workflow', checkPermissions, called, 'permissions: {}', 'permissions: write-all'],
  ['write for the whole workflow', checkPermissions, called, 'permissions: {}', 'permissions:\n  contents: write'],
  ['missing permissions', checkPermissions, called, 'permissions: {}', ''],
  ['write in the job start', checkPermissions, called, 'contents: read', 'contents: write'],
  ['write in the measuring job', checkPermissions, called, 'permissions: {}\n    outputs', 'permissions:\n      contents: write\n    outputs'],
  ['read in the measuring job', checkMeasureIsolated, called, 'permissions: {}\n    outputs', 'permissions:\n      contents: read\n    outputs'],
  ['measuring without the check of an earlier result', checkMeasureIsolated, called, /^    if: \$\{\{ !cancelled.*\n/m, ''],
  ['measuring before the bugs are stored', checkMeasureIsolated, called, " && (inputs.mode == 'trial' || needs.keep.result == 'success')", ''],
  ['measuring after a failed start', checkMeasureIsolated, called, "needs.start.result == 'success' && ", ''],
  ['the evaluator at a branch', checkCheckouts, called, 'ref: ${{ inputs.evaluator_commit }}', 'ref: main'],
  ['the evaluator at a branch in a trial', checkCheckouts, trial, 'ref: ${{ inputs.evaluator_commit }}', 'ref: main'],
  ['all rounds in the job start', checkStart, called, '/rounds/${{ inputs.round_id }}/verdict.json', '/rounds/'],
  ['the app installed in the job start', checkStart, called, 'working-directory: evaluator', 'working-directory: app'],
  ['scripts of packages in the job start', checkStart, called, 'npm ci --ignore-scripts', 'npm ci'],
  ['a key for the installation in a round', checkSecrets, called, '        run: npm ci --ignore-scripts',
    '        env:\n          KEY: ${{ secrets.GEMINI_API_KEY }}\n        run: npm ci --ignore-scripts'],
  ['a package installed in the job that keeps the bugs', checkKeep, called,
    '          node ../evaluator/runner/keep.mjs', '          npm ci\n          node ../evaluator/runner/keep.mjs'],
  ['paid bugs lost after a failed start', checkKeep, called, "always() && needs.start.outputs.prepared", 'needs.start.outputs.prepared'],
  ['paid bugs not uploaded after a failure', checkKeep, called, /        id: upload\n        if: always\(\)\n/, '        id: upload\n'],
  ['push of the bugs to another address', checkPushes, called, PUSH, 'git push https://example.com/x'],
  ['another token for a checkout', checkCheckouts, called, 'ref: ${{ needs.start.outputs.app_commit }}', 'ref: main\n          token: ${{ secrets.PAT }}'],
  ['one more write permission in the storing job', checkPermissions, called, 'contents: write', 'contents: write\n      actions: write'],
  ['permissions in braces', checkPermissions, called, 'permissions:\n      contents: read', 'permissions: { contents: write }'],
  ['write-all in the caller', checkPermissions, caller, 'permissions: {}', 'permissions: write-all'],
  ['all secrets passed on', checkPermissions, caller, '    with:', '    secrets: inherit\n    with:'],
  ['credentials kept after checkout', checkCheckouts, called, 'persist-credentials: false', 'persist-credentials: true'],
  ['persist-credentials left out', checkCheckouts, called, '          persist-credentials: false\n', ''],
  ['another repository in the storing job', checkCheckouts, called, 'persist-credentials: true', `persist-credentials: false\n          repository: ${OWNER}/booking-qa-suite`],
  ['rounds from the moment of the dispatch', checkCheckouts, called, '          ref: main\n', ''],
  ['whole private repository in the job start', checkStart, called, /^ *sparse-checkout: \|\n(?: {12}\/.*\n)+/m, ''],
  ['private repository by an expression', checkMeasureIsolated, called, MEASURED_APP, MEASURED_APP.replace(`${OWNER}/massage-booking`, '${{ github.repository }}')],
  ['code of the suite in the job start', checkStart, called, 'run: node evaluator/runner/start.mjs', 'run: node suite/scripts/lib/config.mjs'],
  ['private repository by its name', checkMeasureIsolated, called, MEASURED_APP, MEASURED_APP.replace('massage-booking', 'booking-qa-evaluator-runs')],
  ['the app built in the job that stores the round', checkRecord, called, 'node ../evaluator/runner/store.mjs', 'npm ci && node ../evaluator/runner/store.mjs'],
  ['another script with the secrets in the check of the logs', checkRecord, called, 'node evaluator/runner/log-check.mjs', 'node evaluator/runner/round.mjs'],
  ['no check of the logs after a round without tests', checkRecord, called, "always() && needs.start.result != 'skipped'", "always() && needs.measure.result != 'skipped'"],
  ['the log of the job that keeps the bugs left out', checkRecord, called, 'needs: [start, keep, measure, record]', 'needs: [start, measure, record]'],
  ['the reasons of the bugs in the measuring job', checkMeasureIsolated, called, 'name: candidates\n          path: candidates', 'name: prepared\n          path: candidates'],
  ['a key in the measuring job', checkSecrets, called, 'CANDIDATES_FILE: ${{ github.workspace }}/candidates/candidates.json', 'KEY: ${{ secrets.GEMINI_API_KEY }}'],
  ['push from the measuring job', checkPushes, called, 'run: node evaluator/runner/round.mjs', 'run: git -C suite push'],
  ['push to another address', checkPushes, called, PUSH, `git push https://github.com/${OWNER}/massage-booking`],
  ['writing by curl', checkPushes, called, 'code=0', 'curl -X PUT https://api.github.com/repos/x/y/contents/z'],
  ['copying the artifact without the check', checkRecord, called, 'code=0\n          node ../evaluator/runner/store.mjs',
    'cp -R ../out/. "trials/$ROUND_ID/"\n          node ../evaluator/runner/store.mjs'],
  ['an action at a tag', checkActions, called, /actions\/checkout@\w{40} # v[\d.]+/, 'actions/checkout@v7'],
  ['another action', checkActions, called, 'uses: actions/setup-node@', 'uses: actions/github-script@'],
  ['another evaluator_commit than the pin', checkPin, caller, /evaluator_commit: \w{40}/, `evaluator_commit: ${'0'.repeat(40)}`],
  ['pin to a branch', checkPin, caller, /@\w{40}/, '@main'],
  ['input inside a script', checkScripts, called, 'run: node evaluator/runner/round.mjs', 'run: node evaluator/runner/round.mjs ${{ inputs.mode }}'],
  ['input inside a longer script', checkScripts, called, 'code=0', 'echo "trials/${{ inputs.round_id }}"'],
  ['input in a comment of a script', checkScripts, called, 'code=0', '# ${{ inputs.mode }}'],
  ['write in the tests of this repository', checkPermissions, ci, 'contents: read', 'contents: write'],
  ['credentials kept in the tests of this repository', checkCheckouts, ci, 'persist-credentials: false', 'persist-credentials: true'],
  ['a key for the whole job', checkSecrets, trial, '    defaults:', '    env:\n      KEY: ${{ secrets.GEMINI_API_KEY }}\n    defaults:'],
  ['a key for the installation', checkSecrets, trial, '        run: npm ci --ignore-scripts', '        env:\n          KEY: ${{ secrets.GEMINI_API_KEY }}\n        run: npm ci --ignore-scripts'],
  ['all secrets as one text', checkSecrets, trial, 'TRIAL_ID: ${{ inputs.trial_id }}', 'ALL: ${{ toJSON(secrets) }}'],
  ['a key in the job that builds the app', checkSecrets, trial, 'OUT_DIR: ${{ github.workspace }}/out', 'KEY: ${{ secrets.OPENROUTER_API_KEY }}'],
  ['a secret in a round', checkSecrets, called, 'MODE: ${{ inputs.mode }}', 'KEY: ${{ secrets.OPENROUTER_API_KEY }}'],
  ['the rounds in the job with the keys', checkTrialGenerate, trial, 'sparse-checkout: /model-trials/', 'sparse-checkout: /'],
  ['the app installed in the job with the keys', checkTrialGenerate, trial, 'working-directory: evaluator', 'working-directory: app'],
  ['scripts of packages in the job with the keys', checkTrialGenerate, trial, 'npm ci --ignore-scripts', 'npm ci'],
  ['the app built in the job with the keys', checkTrialGenerate, trial, 'run: node evaluator/runner/trial-start.mjs', 'run: node evaluator/runner/trial-build.mjs'],
  ['read in the job that builds the app', checkTrialBuild, trial, '    permissions: {}', '    permissions:\n      contents: read'],
  ['the private repository in the job that builds the app', checkTrialBuild, trial, / {10}repository: \S+massage-booking\n( {10}ref: \S+ needs\S+ \S+\n)/, (_, ref) => ref],
  ['write in the job with the keys', checkPermissions, trial, 'contents: read', 'contents: write'],
  ['a trial stored again', checkTrialRecord, trial, KEEP_TRIAL, 'true'],
  ['the app built in the job that writes', checkTrialRecord, trial, 'code=0', 'node ../evaluator/runner/trial-build.mjs'],
  ['the app built in the job that checks the logs', checkTrialRecord, trial, WITH_SECRETS[TRIAL]['log-check'], 'node evaluator/runner/trial-build.mjs'],
  ['push of a trial to another address', checkPushes, trial, PUSH, `git push https://github.com/${OWNER}/massage-booking`],
  ['another pin of the trial', checkPin, trialCaller, /evaluator_commit: \w{40}/, `evaluator_commit: ${'0'.repeat(40)}`],
  ['all secrets passed to the trial', checkPermissions, trialCaller, /    secrets:\n(?: {6}.*\n)+/, '    secrets: inherit\n'],
  ['a key for the installation of the check', checkSecrets, check, '        run: npm ci --ignore-scripts', '        env:\n          KEY: ${{ secrets.GEMINI_API_KEY }}\n        run: npm ci --ignore-scripts'],
  ['read in the check of the models', checkModelCheck, check, '    permissions: {}', '    permissions:\n      contents: read'],
  ['the private repository in the check of the models', checkModelCheck, check, / {10}repository: .*\n/, ''],
  ['another script in the check of the models', checkModelCheck, check, WITH_SECRETS[CHECK].check, 'node evaluator/runner/model-trial.mjs'],
  ['scripts of packages in the check of the models', checkModelCheck, check, 'npm ci --ignore-scripts', 'npm ci'],
  ['a key for the score', checkSecrets, score, 'ACCEPTED: ${{ inputs.accepted }}', 'KEY: ${{ secrets.GEMINI_API_KEY }}'],
  ['write in the score', checkPermissions, score, 'contents: read', 'contents: write'],
  ['all trials for the score', checkScore, score, '/model-trials/${{ inputs.trial_id }}/mutants.json\n          sparse-checkout-cone-mode', '/model-trials/\n          sparse-checkout-cone-mode'],
  ['the trial printed by the score', checkScore, score, 'run: node evaluator/runner/trial-score.mjs', 'run: cat "$MUTANTS_FILE"'],
  ['the score of an old state', checkCheckouts, score, '          ref: main\n', ''],
  ['the app built in the status', checkStatus, status, 'node ../evaluator/runner/status.mjs', 'npm ci && node ../evaluator/runner/status.mjs'],
  ['everything stored by the status', checkStatus, status, 'git add --force -- status.json rounds', 'git add --all'],
  ['the history printed by the status', checkStatus, status, ' > "$DAYS_FILE"', ''],
  ['a key for the status', checkSecrets, status, 'DAYS_FILE: ${{ github.workspace }}/days.txt', 'KEY: ${{ secrets.GEMINI_API_KEY }}'],
  ['the input of the page in the environment', checkPublish, publish, 'ROUNDS_FILE: ${{ github.workspace }}/site/data/rounds.json', 'DATA: ${{ inputs.data }}'],
  ['the whole event in the environment', checkPublish, publish, 'ROUNDS_FILE: ${{ github.workspace }}/site/data/rounds.json', 'DATA: ${{ toJSON(github) }}'],
  ['the rounds stored without the tests', checkPublish, publish, '        run: npm test', '        run: echo "skipped"'],
  ['everything stored with the rounds', checkPublish, publish, 'git add -- site/data/rounds.json', 'git add --all'],
  ['other files committed with the rounds', checkPublish, publish, 'git commit --quiet', 'git commit --all --quiet'],
  ['another script in the job that writes the page', checkPublish, publish, 'code=0', 'node runner/round.mjs'],
  ['another start of the publishing', checkPublish, publish, '  workflow_dispatch:', '  pull_request_target:\n  workflow_dispatch:'],
  ['push of the page to another address', checkPushes, publish, PUSH, `git push https://github.com/${OWNER}/massage-booking`],
  ['one more write permission for the page', checkPermissions, publish, 'contents: write', 'contents: write\n      actions: write'],
  ['write in the check from outside', checkPermissions, watchdog, 'contents: read', 'contents: write'],
  ['another script in the check from outside', checkWatchdog, watchdog, 'node runner/watchdog.mjs', 'node runner/publish-rounds.mjs'],
  ['the rounds in the job with the token of the page', checkStatus, status, /( {2}publish:\n[^]*?) {10}repository: .*\n/, (_, before) => before],
  ['publishing without the status', checkStatus, status, 'needs: [review, status, log-check]', 'needs: [review, log-check]'],
  ['publishing without clean logs', checkStatus, status, " && needs.log-check.result == 'success'", ''],
  ['no publishing after a failed review', checkStatus, status, "${{ !cancelled() && needs.status.result == 'success'", "${{ needs.status.result == 'success'"],
  ['no status after a failed review', checkStatus, status, '    needs: review\n    if: ${{ !cancelled() }}\n', '    needs: review\n'],
  ['the log of the status left out', checkStatus, status, 'needs: [review, status]\n', 'needs: review\n'],
  ['paid reviews not uploaded after a failure', checkStatus, status, /        id: upload\n        if: always\(\)\n/, '        id: upload\n'],
  ['everything of the private repository in the review', checkStatus, status, '            /summaries/\n', '            /summaries/\n            /ledger.json\n'],
  ['the app installed in the review', checkStatus, status, 'npm ci --ignore-scripts', 'npm ci'],
  ['another script with the key of the reviewers', checkStatus, status, 'node evaluator/runner/review.mjs', 'node evaluator/runner/round.mjs'],
  ['the key for the installation in the review', checkSecrets, status,
    '        run: npm ci --ignore-scripts', '        env:\n          KEY: ${{ secrets.OPENROUTER_API_KEY }}\n        run: npm ci --ignore-scripts'],
  ['write in the review', checkPermissions, status, 'contents: read', 'contents: write'],
  ['the private repository in the check of the reviewers', checkModelCheck, reviewCheck, / {10}repository: .*\n/, ''],
  ['another script in the check of the reviewers', checkModelCheck, reviewCheck, 'node evaluator/runner/review-check.mjs', 'node evaluator/runner/review.mjs'],
  ['manual start of the check of the reviewers in the public repository', checkTrigger, reviewCheck, '  workflow_call:', '  workflow_dispatch:\n  workflow_call:'],
  ['another script with the token of the page', checkStatus, status, 'node evaluator/runner/publish-input.mjs', 'node evaluator/runner/status.mjs'],
  ['the token of the page in the job that writes', checkSecrets, status, 'DAYS_FILE: ${{ github.workspace }}/days.txt', 'PUBLISH_TOKEN: ${{ secrets.PUBLISH_TOKEN }}'],
  ['another script in the planner', checkPlan, plan, 'node evaluator/runner/plan-round.mjs', 'node evaluator/runner/round.mjs'],
  ['the rounds in the planner', checkPlan, plan, `          repository: ${EVALUATOR}\n`, ''],
  ['a secret in the planner', checkSecrets, plan, 'GITHUB_TOKEN: ${{ github.token }}', 'KEY: ${{ secrets.PUBLISH_TOKEN }}'],
  ['one more write permission in the planner', checkPermissions, plan, 'contents: read\n', 'contents: write\n'],
  ['another pin of the planner', checkPin, planCaller, /evaluator_commit: \w{40}/, `evaluator_commit: ${'1'.repeat(40)}`],
  ['another pin of the status', checkPin, statusCaller, /evaluator_commit: \w{40}/, `evaluator_commit: ${'0'.repeat(40)}`],
  ['manual start of the status in the public repository', checkTrigger, status, '  workflow_call:', '  workflow_dispatch:\n  workflow_call:'],
  ['manual start of the check in the public repository', checkTrigger, check, '  workflow_call:', '  workflow_dispatch:\n  workflow_call:'],
  ['manual start of the score in the public repository', checkTrigger, score, '  workflow_call:', '  workflow_dispatch:\n  workflow_call:'],
  ['manual start of the trial in the public repository', checkTrigger, trial, '  workflow_call:', '  workflow_dispatch:\n  workflow_call:'],
  ['manual start in the public repository', checkTrigger, called, '  workflow_call:', '  workflow_dispatch:\n  workflow_call:'],
];

for (const [name, check, file, from, to] of PLANTED) {
  test(`A8 catches: ${name}`, () => {
    const text = file.text.replace(from, typeof to === 'function' ? to : () => to);
    assert.notEqual(text, file.text, 'the planted text is not in the file');
    assert.ok(check({ path: file.path, text }).length > 0);
  });
}
