// Architecture rule A8: workflows have the smallest permissions and write only to the private repository.
// The YAML is read as text (A9 allows no YAML library), so the checks also refuse forms they could not read safely,
// e.g. permissions written in braces. Each check has a test on the real files and tests with a planted violation.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import limits from '../config/limits.json' with { type: 'json' };

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PUBLIC = '.github/workflows/';
const PRIVATE = 'runs-repo/.github/workflows/';
const OWNER = 'tomaspolak82-commits';
const EVALUATOR = `${OWNER}/booking-qa-evaluator`;

// The only places allowed to have a write permission: file, job, permissions.
const WRITERS = {
  [`${PUBLIC}round.yml`]: { keep: ['contents: write'], record: ['contents: write'] },
  [`${PRIVATE}round.yml`]: { round: ['contents: write'] },
  [`${PUBLIC}model-trial.yml`]: { record: ['contents: write'] },
  [`${PRIVATE}model-trial.yml`]: { trial: ['contents: write'] },
};
// Workflows of the public repository that only the private one may start.
const CALLED_ONLY = ['round.yml', 'model-trial.yml', 'model-check.yml', 'trial-score.yml', 'critic.yml', 'disputes.yml'].map((name) => PUBLIC + name);

// --- Reading ----------------------------------------------------------------

// Lines without empty ones and comments. The dash of a list item counts as indentation, so "- run:" and "  env:" of
// one step have the same indent; dash marks the first line of an item.
function linesOf(text) {
  return text
    .split(/\r?\n/)
    .filter((line) => line.trim() !== '' && !line.trimStart().startsWith('#'))
    .map((line) => {
      const [, spaces, dash = '', rest] = line.match(/^( *)(- +)?(.*)$/);
      return { indent: spaces.length + dash.length, dash: dash !== '', text: rest.trim().replace(/\s+#.*$/, '') };
    });
}

// Lines nested under the line at `index`.
function under(lines, index) {
  const end = lines.findIndex((line, i) => i > index && line.indent <= lines[index].indent);
  return lines.slice(index + 1, end === -1 ? undefined : end);
}

// Value and nested lines of a key at the top level of `lines`, or null.
function block(lines, key) {
  const index = lines.findIndex((line) => line.indent === lines[0].indent && line.text.startsWith(`${key}:`));
  return index === -1 ? null : { value: lines[index].text.slice(key.length + 1).trim(), lines: under(lines, index) };
}

function jobsOf(text) {
  const { lines } = block(linesOf(text), 'jobs') ?? { lines: [] };
  return lines.flatMap((line, i) =>
    line.indent === lines[0].indent ? [{ name: line.text.replace(/:$/, ''), lines: under(lines, i) }] : [],
  );
}

function stepsOf(job) {
  const { lines } = block(job.lines, 'steps') ?? { lines: [] };
  const starts = lines.flatMap((line, i) => (line.dash && line.indent === lines[0].indent ? [i] : []));
  return starts.map((start, n) => lines.slice(start, starts[n + 1]));
}

const valueOf = (lines, key) => lines.find((line) => line.text.startsWith(`${key}:`))?.text.slice(key.length + 1).trim();

// --- Checks -------------------------------------------------------------------

function permissionProblems(where, permissions, allowed) {
  if (permissions.value === '{}') return [];
  if (permissions.value !== '') return [`${where}: permissions must be {} or one per line, not ${permissions.value}`];
  return permissions.lines
    .filter(({ text }) => !/^[a-z-]+: (read|none)$/.test(text) && !allowed.includes(text))
    .map(({ text }) => `${where}: ${text} is not allowed`);
}

function checkPermissions({ path, text }) {
  const top = block(linesOf(text), 'permissions');
  if (top === null) return [`${path}: permissions are missing`];
  const findings = permissionProblems(path, top, []);
  for (const job of jobsOf(text)) {
    const permissions = block(job.lines, 'permissions');
    const allowed = WRITERS[path]?.[job.name] ?? [];
    if (permissions) findings.push(...permissionProblems(`${path} ${job.name}`, permissions, allowed));
  }
  if (/secrets:\s*inherit/.test(text)) findings.push(`${path}: secrets: inherit`);
  return findings;
}

function checkCheckouts({ path, text }) {
  const findings = [];
  for (const job of jobsOf(text)) {
    const writer = WRITERS[path]?.[job.name] !== undefined;
    for (const step of stepsOf(job)) {
      if (!valueOf(step, 'uses')?.startsWith('actions/checkout@')) continue;
      const own = isPrivate(step);
      const evaluator = valueOf(step, 'repository') === EVALUATOR;
      const where = `${path} ${job.name}: checkout of ${valueOf(step, 'repository') ?? 'the calling repository'}`;
      // The evaluator is the code of the job itself, at the commit the caller is pinned to.
      if (writer && !own && !evaluator) findings.push(`${where} in the job that can write`);
      if (valueOf(step, 'persist-credentials') !== 'false' && !(writer && own)) findings.push(`${where} keeps credentials`);
      // A token of its own could write where the token of the job cannot.
      if (valueOf(step, 'token') !== undefined) findings.push(`${where} has a token of its own`);
      if (CALLED_ONLY.includes(path) && own && valueOf(step, 'ref') !== 'main') {
        findings.push(`${where} must have ref: main, otherwise it misses rounds stored after the dispatch`);
      }
      if (CALLED_ONLY.includes(path) && evaluator && valueOf(step, 'ref') !== '${{ inputs.evaluator_commit }}') {
        findings.push(`${where} must be at the commit the caller is pinned to`);
      }
    }
  }
  return findings;
}

// Any other address, also an expression, may be the private repository with the rounds.
const PUBLIC_REPOS = ['booking-qa-evaluator', 'booking-qa-suite', 'massage-booking'].map((name) => `${OWNER}/${name}`);
const isPrivate = (step) => !PUBLIC_REPOS.includes(valueOf(step, 'repository'));

const PUSH = 'git pull --quiet --rebase origin main && git push --quiet origin HEAD:main && exit "$code"';

function checkPushes({ path, text }) {
  const findings = [];
  for (const job of jobsOf(text)) {
    const writer = WRITERS[path]?.[job.name] !== undefined;
    for (const { text: line } of job.lines) {
      const forbidden = /\bgit\b.*\b(push|remote)\b/.test(line) || /\b(gh|curl|wget)\s/.test(line);
      if (forbidden && !(writer && line === PUSH)) findings.push(`${path} ${job.name}: ${line}`);
    }
  }
  return findings;
}

function checkPin({ path, text }) {
  if (!path.startsWith(PRIVATE)) return [];
  const findings = [];
  const pinned = new RegExp(`^${EVALUATOR}/\\.github/workflows/[a-z-]+\\.yml@([0-9a-f]{40})$`);
  for (const job of jobsOf(text)) {
    const pin = valueOf(job.lines, 'uses')?.match(pinned)?.[1];
    if (!pin) findings.push(`${path} ${job.name}: uses must be a workflow of ${EVALUATOR} at a full commit`);
    else if (valueOf(job.lines, 'evaluator_commit') !== pin) findings.push(`${path} ${job.name}: evaluator_commit is not the pin`);
  }
  return findings;
}

const MEASURE_IF = "${{ !cancelled() && needs.start.result == 'success' && needs.start.outputs.run_attempt == github.run_attempt && " +
  "(inputs.mode == 'trial' || needs.keep.result == 'success') }}";

// The measuring job runs the code of the suite and the app: it must not see the private repository at all.
function checkMeasureIsolated({ path, text }) {
  if (path !== `${PUBLIC}round.yml`) return [];
  const measure = jobsOf(text).find((job) => job.name === 'measure');
  const findings = stepsOf(measure)
    .filter((step) => valueOf(step, 'uses')?.startsWith('actions/checkout@') && isPrivate(step))
    .map(() => `${path} measure: checks out the private repository`);
  if (block(measure.lines, 'permissions')?.value !== '{}') findings.push(`${path} measure: permissions must be {}`);
  if (valueOf(measure.lines, 'needs') !== '[start, keep]' || valueOf(measure.lines, 'if') !== MEASURE_IF) {
    findings.push(`${path} measure: may run without the check of an earlier result or before the bugs are stored`);
  }
  return findings;
}

// What the job start may read in the private repository: its own round, and the earlier bugs, so that none is made again.
const START_READS = [
  '/trials/${{ inputs.round_id }}/verdict.json',
  ...['rehearsals', 'rounds'].flatMap((folder) => ['verdict', 'prepared'].map((name) => `/${folder}/\${{ inputs.round_id }}/${name}.json`)),
  '/ledger.json',
  '/model-trials/',
];

// The job start has the keys: it runs no code of the suite or the app, only its own scripts.
function checkStart({ path, text }) {
  if (path !== `${PUBLIC}round.yml`) return [];
  const job = jobNamed(text, 'start');
  const own = privateCheckouts(job);
  const paths = (step) => {
    const at = step.findIndex((line) => line.text === 'sparse-checkout: |');
    return at === -1 ? [] : under(step, at).map((line) => line.text);
  };
  const sparse = (step) => paths(step).join() === START_READS.join() && valueOf(step, 'sparse-checkout-cone-mode') === 'false';
  const findings = own.length === 1 && own.every(sparse) ? [] : [`${path} start: checks out more than its round and the earlier bugs`];
  const expected = ['node evaluator/runner/start.mjs', 'npm ci --ignore-scripts', WITH_SECRETS[path].start];
  const install = stepsOf(job).find((step) => valueOf(step, 'run')?.startsWith('npm'));
  if (scriptsOf(job).join() !== expected.join() || valueOf(install, 'working-directory') !== 'evaluator') {
    findings.push(`${path} start: runs something else than its scripts`);
  }
  return findings;
}

// The job keep can write: it runs one script of this repository and installs nothing. It must run also after a failed start.
function checkKeep({ path, text }) {
  if (path !== `${PUBLIC}round.yml`) return [];
  const job = jobNamed(text, 'keep');
  const findings = [];
  const programs = job.lines.map((line) => line.text).filter((line) => /\b(node|npm|npx|bash)\s/.test(line));
  if (programs.join() !== 'node ../evaluator/runner/keep.mjs || code=1') findings.push(`${path} keep: runs something else than keep.mjs`);
  if (valueOf(job.lines, 'if') !== "always() && needs.start.outputs.prepared != ''") findings.push(`${path} keep: may leave out paid bugs`);
  const upload = stepsOf(jobNamed(text, 'start')).find((step) => valueOf(step, 'path') === 'out/prepared.json');
  if (valueOf(upload ?? [], 'if') !== 'always()') findings.push(`${path} start: does not upload the bugs after a failure`);
  return findings;
}

const TRIAL = `${PUBLIC}model-trial.yml`;
const CHECK = `${PUBLIC}model-check.yml`;
const SCORE = `${PUBLIC}trial-score.yml`;
const jobNamed = (text, name) => jobsOf(text).find((job) => job.name === name);
const privateCheckouts = (job) => stepsOf(job).filter((step) => valueOf(step, 'uses')?.startsWith('actions/checkout@') && isPrivate(step));
const scriptsOf = (job) => stepsOf(job).map((step) => valueOf(step, 'run')).filter((value) => value !== undefined);

// The steps allowed to have the secrets: file, job, script. Each is in a job without code of the app. Anywhere else, also for a whole job,
// other steps would see them, such as an installation.
const WITH_SECRETS = {
  [`${PUBLIC}round.yml`]: { start: 'node evaluator/runner/prepare-bug.mjs' },
  [TRIAL]: { generate: 'node evaluator/runner/model-trial.mjs', 'log-check': 'node evaluator/runner/trial-log-check.mjs' },
  [CHECK]: { check: 'node evaluator/runner/model-check.mjs' },
};

function checkSecrets({ path, text }) {
  if (!path.startsWith(PUBLIC)) return [];
  const used = (lines) => lines.filter((line) => /\bsecrets\b(?!:)/.test(line.text)).length;
  const allowed = jobsOf(text).flatMap((job) => {
    const script = WITH_SECRETS[path]?.[job.name];
    return script === undefined ? [] : stepsOf(job).filter((step) => valueOf(step, 'run') === script).map(used);
  }).reduce((sum, count) => sum + count, 0);
  return used(linesOf(text)) === allowed ? [] : [`${path}: a secret outside the steps that need it`];
}

// The job with the keys reads the app and the earlier trials and runs only scripts of this repository.
function checkTrialGenerate({ path, text }) {
  if (path !== TRIAL) return [];
  const job = jobNamed(text, 'generate');
  const own = stepsOf(job).filter((step) => valueOf(step, 'uses')?.startsWith('actions/checkout@') && isPrivate(step));
  const findings = [];
  if (own.length !== 1 || valueOf(own[0], 'sparse-checkout') !== '/model-trials/' || valueOf(own[0], 'sparse-checkout-cone-mode') !== 'false') {
    findings.push(`${path} generate: checks out more than the earlier trials`);
  }
  const expected = ['node evaluator/runner/trial-start.mjs', 'npm ci --ignore-scripts', WITH_SECRETS[TRIAL].generate];
  const install = stepsOf(job).find((step) => valueOf(step, 'run')?.startsWith('npm'));
  if (scriptsOf(job).join() !== expected.join() || valueOf(install, 'working-directory') !== 'evaluator') {
    findings.push(`${path} generate: runs something else than its scripts`);
  }
  return findings;
}

// The job that builds the app sees neither the private repository nor a secret (checkSecrets).
function checkTrialBuild({ path, text }) {
  if (path !== TRIAL) return [];
  const job = jobNamed(text, 'build');
  const findings = [];
  if (block(job.lines, 'permissions')?.value !== '{}') findings.push(`${path} build: permissions must be {}`);
  if (stepsOf(job).some((step) => valueOf(step, 'uses')?.startsWith('actions/checkout@') && isPrivate(step))) {
    findings.push(`${path} build: checks out the private repository`);
  }
  return findings;
}

// The jobs that write or check the logs run no code of the app, and a stored trial is never replaced.
const KEEP_TRIAL = 'if [[ -e "model-trials/$TRIAL_ID" ]]; then echo "the trial is already stored"; exit 0; fi';

function checkTrialRecord({ path, text }) {
  if (path !== TRIAL) return [];
  const findings = [];
  const lines = jobNamed(text, 'record').lines.map((line) => line.text);
  const keep = lines.indexOf(KEEP_TRIAL);
  const store = lines.findIndex((line) => line.startsWith('node ../evaluator/runner/trial-record.mjs'));
  if (keep === -1 || keep > store || lines.some((line) => /^(cp|mv|rsync)\b/.test(line))) findings.push(`${path} record: may replace a stored trial`);
  const programs = lines.filter((line) => /\b(node|npm|npx|bash)\s/.test(line));
  if (programs.length !== 1) findings.push(`${path} record: runs something else than trial-record.mjs`);
  if (scriptsOf(jobNamed(text, 'log-check')).join() !== WITH_SECRETS[TRIAL]['log-check']) findings.push(`${path} log-check: runs something else than its script`);
  return findings;
}

// The check of the models has the keys, so it sees no other repository and runs only its script.
function checkModelCheck({ path, text }) {
  if (path !== CHECK) return [];
  const jobs = jobsOf(text);
  const [job] = jobs;
  const findings = [];
  if (jobs.length !== 1 || block(job.lines, 'permissions')?.value !== '{}') findings.push(`${path}: one job with permissions {} is expected`);
  if (privateCheckouts(job).length > 0) findings.push(`${path}: checks out the private repository`);
  const install = stepsOf(job).find((step) => valueOf(step, 'run')?.startsWith('npm'));
  if (scriptsOf(job).join() !== `npm ci --ignore-scripts,${WITH_SECRETS[CHECK].check}` || valueOf(install, 'working-directory') !== 'evaluator') {
    findings.push(`${path}: runs something else than its script`);
  }
  return findings;
}

// The score reads one file of one trial and runs only its script.
function checkScore({ path, text }) {
  if (path !== SCORE) return [];
  const jobs = jobsOf(text);
  const own = jobs.flatMap(privateCheckouts);
  const one = own.length === 1 && valueOf(own[0], 'sparse-checkout') === '/model-trials/${{ inputs.trial_id }}/mutants.json' &&
    valueOf(own[0], 'sparse-checkout-cone-mode') === 'false';
  const findings = one ? [] : [`${path}: checks out more than one stored trial`];
  if (jobs.flatMap(scriptsOf).join() !== 'node evaluator/runner/trial-score.mjs') findings.push(`${path}: runs something else than its script`);
  return findings;
}

// A job "record" repeated later still has its old artifact: it must not replace a result stored in the meantime.
const KEEP_RESULT = 'if [[ -e "trials/$ROUND_ID/verdict.json" ]]; then echo "the round already has a result"; exit 0; fi';

function checkKeepsResult({ path, text }) {
  if (path !== `${PUBLIC}round.yml`) return [];
  const lines = jobsOf(text).find((job) => job.name === 'record').lines.map((line) => line.text);
  const keep = lines.indexOf(KEEP_RESULT);
  const copy = lines.findIndex((line) => line.startsWith('node ../evaluator/runner/store.mjs'));
  // Any other copying would go around the check of store.mjs.
  return keep !== -1 && keep < copy && !lines.some((line) => /^(cp|mv|rsync)\b/.test(line)) ? [] : [`${path} record: may replace a stored result`];
}

// A value put into a script by an expression would run as code.
function checkScripts({ path, text }) {
  const lines = linesOf(text);
  // GitHub fills in an expression even behind a # of a script, and its value may start a new line.
  const comments = text.split('\n').filter((line) => /#.*\$\{\{/.test(line)).map(() => `${path}: expression in a comment`);
  return comments.concat(lines.flatMap((line, i) =>
    /^run:/.test(line.text) && [line, ...under(lines, i)].some((l) => l.text.includes('${{')) ? [`${path}: expression in a script`] : [],
  ));
}

// Only these actions, each at a full commit: a tag can be moved to another code. The comment names the version.
const ACTIONS = ['checkout', 'setup-node', 'upload-artifact', 'download-artifact'];

function checkActions({ path, text }) {
  const used = text.split('\n').filter((line) => /^\s*(- )?uses:/.test(line) && !line.includes(`${EVALUATOR}/`));
  const allowed = new RegExp(`uses: actions/(${ACTIONS.join('|')})@[0-9a-f]{40} # v\\d+\\.\\d+\\.\\d+$`);
  return used.filter((line) => !allowed.test(line)).map((line) => `${path}: ${line.trim()}`);
}

function checkTrigger({ path, text }) {
  if (!CALLED_ONLY.includes(path)) return [];
  const { lines } = block(linesOf(text), 'on') ?? { lines: [] };
  const events = lines.filter((line) => line.indent === lines[0].indent).map((line) => line.text);
  return events.length === 1 && events[0] === 'workflow_call:' ? [] : [`${path}: must start only by workflow_call`];
}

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
const score = files.find((f) => f.path === SCORE);
const ci = files.find((f) => f.path === `${PUBLIC}ci.yml`);

test('the round workflows are read the way the checks expect', () => {
  assert.deepEqual(jobsOf(called.text).map((j) => [j.name, stepsOf(j).length]), [['start', 11], ['keep', 6], ['measure', 6], ['record', 6], ['log-check', 4]]);
  assert.deepEqual(jobsOf(caller.text).map((j) => j.name), ['round']);
  assert.deepEqual(jobsOf(trial.text).map((j) => [j.name, stepsOf(j).length]), [['generate', 10], ['build', 7], ['record', 7], ['log-check', 5]]);
  assert.deepEqual(jobsOf(trialCaller.text).map((j) => j.name), ['trial']);
  assert.deepEqual(jobsOf(check.text).map((j) => [j.name, stepsOf(j).length]), [['check', 5]]);
  assert.deepEqual(jobsOf(score.text).map((j) => [j.name, stepsOf(j).length]), [['score', 5]]);
});

test('no-write-access-to-other-repos', () => {
  for (const check of [checkPermissions, checkCheckouts, checkPushes]) assert.deepEqual(files.flatMap(check), []);
});

test('the caller passes the commit it is pinned to', () => assert.deepEqual(files.flatMap(checkPin), []));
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
test('the check of the models sees nothing but its script', () => assert.deepEqual(files.flatMap(checkModelCheck), []));
test('the score reads only one stored trial', () => assert.deepEqual(files.flatMap(checkScore), []));
test('actions are only the known ones at a full commit', () => assert.deepEqual(files.flatMap(checkActions), []));
test('a stored result of a round is never replaced', () => assert.deepEqual(files.flatMap(checkKeepsResult), []));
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
  ['record without the check of a stored result', checkKeepsResult, called, KEEP_RESULT, 'true'],
  ['push from the measuring job', checkPushes, called, 'run: node evaluator/runner/round.mjs', 'run: git -C suite push'],
  ['push to another address', checkPushes, called, PUSH, `git push https://github.com/${OWNER}/massage-booking`],
  ['writing by curl', checkPushes, called, 'code=0', 'curl -X PUT https://api.github.com/repos/x/y/contents/z'],
  ['copying the artifact without the check', checkKeepsResult, called, 'node ../evaluator/runner/store.mjs', 'cp -R ../out/. "trials/$ROUND_ID/"'],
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
