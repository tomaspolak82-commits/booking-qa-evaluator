// Architecture rule A8: workflows have the smallest permissions and write only to the private repository.
// The YAML is read as text (A9 allows no YAML library), so the checks also refuse forms they could not read safely,
// e.g. permissions written in braces. Each check has a test on the real files and tests with a planted violation.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PUBLIC = '.github/workflows/';
const PRIVATE = 'runs-repo/.github/workflows/';
const OWNER = 'tomaspolak82-commits';
const EVALUATOR = `${OWNER}/booking-qa-evaluator`;

// The only places allowed to have a write permission: file, job, permissions.
const WRITERS = {
  [`${PUBLIC}round.yml`]: { record: ['contents: write'] },
  [`${PRIVATE}round.yml`]: { round: ['contents: write'] },
};
// Workflows of the public repository that only the private one may start.
const CALLED_ONLY = ['round.yml', 'critic.yml', 'disputes.yml'].map((name) => PUBLIC + name);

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

// The measuring job runs the code of the suite and the app: it must not see the private repository at all.
function checkMeasureIsolated({ path, text }) {
  if (path !== `${PUBLIC}round.yml`) return [];
  const measure = jobsOf(text).find((job) => job.name === 'measure');
  const findings = stepsOf(measure)
    .filter((step) => valueOf(step, 'uses')?.startsWith('actions/checkout@') && isPrivate(step))
    .map(() => `${path} measure: checks out the private repository`);
  if (block(measure.lines, 'permissions')?.value !== '{}') findings.push(`${path} measure: permissions must be {}`);
  if (valueOf(measure.lines, 'if') !== 'needs.start.outputs.run_attempt == github.run_attempt') {
    findings.push(`${path} measure: may run without the check of an earlier result`);
  }
  return findings;
}

// The job start may read the private repository: it takes only the verdict of its own round from there, never earlier
// bugs, and runs no code of the suite, only its own script.
function checkStart({ path, text }) {
  if (path !== `${PUBLIC}round.yml`) return [];
  const steps = stepsOf(jobsOf(text).find((job) => job.name === 'start'));
  const own = steps.filter((step) => valueOf(step, 'uses')?.startsWith('actions/checkout@') && isPrivate(step));
  const sparse = (step) =>
    valueOf(step, 'sparse-checkout') === '/trials/${{ inputs.round_id }}/verdict.json' &&
    valueOf(step, 'sparse-checkout-cone-mode') === 'false';
  const findings = own.length === 1 && own.every(sparse) ? [] : [`${path} start: checks out more than the verdict of the round`];
  const scripts = steps.map((step) => valueOf(step, 'run')).filter((value) => value !== undefined);
  if (scripts.join() !== 'node evaluator/runner/start.mjs') findings.push(`${path} start: runs something else than start.mjs`);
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
const ci = files.find((f) => f.path === `${PUBLIC}ci.yml`);

test('the round workflows are read the way the checks expect', () => {
  assert.deepEqual(jobsOf(called.text).map((j) => [j.name, stepsOf(j).length]), [['start', 6], ['measure', 6], ['record', 6], ['log-check', 4]]);
  assert.deepEqual(jobsOf(caller.text).map((j) => j.name), ['round']);
});

test('no-write-access-to-other-repos', () => {
  for (const check of [checkPermissions, checkCheckouts, checkPushes]) assert.deepEqual(files.flatMap(check), []);
});

test('the caller passes the commit it is pinned to', () => assert.deepEqual(files.flatMap(checkPin), []));
test('the measuring job cannot see the private repository', () => assert.deepEqual(files.flatMap(checkMeasureIsolated), []));
test('the job start sees only the verdict of its round and runs only its script', () => assert.deepEqual(files.flatMap(checkStart), []));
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

test('rounds never run at the same time and a waiting one is never cancelled', () => {
  const { lines } = block(linesOf(caller.text), 'concurrency');
  assert.deepEqual(lines.map((line) => line.text), ['group: round', 'queue: max', 'cancel-in-progress: false']);
});

// --- Planted violations ---------------------------------------------------------

// [name, check, file, text to replace, replacement]; each must give at least one finding.
const PLANTED = [
  ['write-all for the workflow', checkPermissions, called, 'permissions: {}', 'permissions: write-all'],
  ['write for the whole workflow', checkPermissions, called, 'permissions: {}', 'permissions:\n  contents: write'],
  ['missing permissions', checkPermissions, called, 'permissions: {}', ''],
  ['write in the job start', checkPermissions, called, 'contents: read', 'contents: write'],
  ['write in the measuring job', checkPermissions, called, 'permissions: {}\n    outputs', 'permissions:\n      contents: write\n    outputs'],
  ['read in the measuring job', checkMeasureIsolated, called, 'permissions: {}\n    outputs', 'permissions:\n      contents: read\n    outputs'],
  ['measuring without the check of an earlier result', checkMeasureIsolated, called, /^    if: needs\.start.*\n/m, ''],
  ['another token for a checkout', checkCheckouts, called, 'ref: ${{ needs.start.outputs.app_commit }}', 'ref: main\n          token: ${{ secrets.PAT }}'],
  ['one more write permission in the storing job', checkPermissions, called, 'contents: write', 'contents: write\n      actions: write'],
  ['permissions in braces', checkPermissions, called, 'permissions:\n      contents: read', 'permissions: { contents: write }'],
  ['write-all in the caller', checkPermissions, caller, 'permissions: {}', 'permissions: write-all'],
  ['all secrets passed on', checkPermissions, caller, '    with:', '    secrets: inherit\n    with:'],
  ['credentials kept after checkout', checkCheckouts, called, 'persist-credentials: false', 'persist-credentials: true'],
  ['persist-credentials left out', checkCheckouts, called, '          persist-credentials: false\n', ''],
  ['another repository in the storing job', checkCheckouts, called, 'persist-credentials: true', `persist-credentials: false\n          repository: ${OWNER}/booking-qa-suite`],
  ['rounds from the moment of the dispatch', checkCheckouts, called, '          ref: main\n', ''],
  ['whole private repository in the job start', checkStart, called, /^ *sparse-checkout: .*\n/m, ''],
  ['private repository by an expression', checkMeasureIsolated, called, `repository: ${OWNER}/massage-booking`, 'repository: ${{ github.repository }}'],
  ['code of the suite in the job start', checkStart, called, 'run: node evaluator/runner/start.mjs', 'run: node suite/scripts/lib/config.mjs'],
  ['private repository by its name', checkMeasureIsolated, called, `repository: ${OWNER}/massage-booking`, `repository: ${OWNER}/booking-qa-evaluator-runs`],
  ['record without the check of a stored result', checkKeepsResult, called, KEEP_RESULT, 'true'],
  ['push from the measuring job', checkPushes, called, 'run: node evaluator/runner/round.mjs', 'run: git -C suite push'],
  ['push to another address', checkPushes, called, PUSH, `git push https://github.com/${OWNER}/massage-booking`],
  ['writing by curl', checkPushes, called, 'code=0', 'curl -X PUT https://api.github.com/repos/x/y/contents/z'],
  ['copying the artifact without the check', checkKeepsResult, called, 'code=0', 'cp -R ../out/. "trials/$ROUND_ID/"'],
  ['an action at a tag', checkActions, called, /actions\/checkout@\w{40} # v[\d.]+/, 'actions/checkout@v7'],
  ['another action', checkActions, called, 'uses: actions/setup-node@', 'uses: actions/github-script@'],
  ['another evaluator_commit than the pin', checkPin, caller, /evaluator_commit: \w{40}/, `evaluator_commit: ${'0'.repeat(40)}`],
  ['pin to a branch', checkPin, caller, /@\w{40}/, '@main'],
  ['input inside a script', checkScripts, called, 'run: node evaluator/runner/round.mjs', 'run: node evaluator/runner/round.mjs ${{ inputs.mode }}'],
  ['input inside a longer script', checkScripts, called, 'code=0', 'echo "trials/${{ inputs.round_id }}"'],
  ['input in a comment of a script', checkScripts, called, 'code=0', '# ${{ inputs.mode }}'],
  ['write in the tests of this repository', checkPermissions, ci, 'contents: read', 'contents: write'],
  ['credentials kept in the tests of this repository', checkCheckouts, ci, 'persist-credentials: false', 'persist-credentials: true'],
  ['manual start in the public repository', checkTrigger, called, '  workflow_call:', '  workflow_dispatch:\n  workflow_call:'],
];

for (const [name, check, file, from, to] of PLANTED) {
  test(`A8 catches: ${name}`, () => {
    const text = file.text.replace(from, () => to);
    assert.notEqual(text, file.text, 'the planted text is not in the file');
    assert.ok(check({ path: file.path, text }).length > 0);
  });
}
