// The checks of architecture rule A8 over { path, text } of one workflow; each returns findings. They also refuse forms they
// could not read safely, e.g. permissions written in braces. tests/workflows.test.js runs them.
import { linesOf, under, block, jobsOf, stepsOf, valueOf } from './workflow-yaml.mjs';

export const PUBLIC = '.github/workflows/';
export const PRIVATE = 'runs-repo/.github/workflows/';
export const OWNER = 'tomaspolak82-commits';
export const EVALUATOR = `${OWNER}/booking-qa-evaluator`;

// The only places allowed to have a write permission: file, job, permissions.
export const WRITERS = {
  [`${PUBLIC}round.yml`]: { keep: ['contents: write'], record: ['contents: write'] },
  [`${PRIVATE}round.yml`]: { round: ['contents: write'] },
  [`${PUBLIC}model-trial.yml`]: { record: ['contents: write'] },
  [`${PRIVATE}model-trial.yml`]: { trial: ['contents: write'] },
  [`${PUBLIC}status.yml`]: { status: ['contents: write'] },
  [`${PRIVATE}status.yml`]: { status: ['contents: write'] },
  // Starts rounds and turns off its own plan; it writes no repository (checkPlan).
  [`${PUBLIC}plan-round.yml`]: { plan: ['actions: write'] },
  [`${PRIVATE}plan-round.yml`]: { plan: ['actions: write'] },
  // The only one that writes to this repository: the rounds on the page (checkPublish).
  [`${PUBLIC}publish-rounds.yml`]: { publish: ['contents: write'] },
  // Publishing the results page needs these two; it writes no repository.
  [`${PUBLIC}pages.yml`]: { deploy: ['pages: write', 'id-token: write'] },
};
// Workflows of the public repository that only the private one may start.
export const CALLED_ONLY = ['round.yml', 'model-trial.yml', 'model-check.yml', 'trial-score.yml', 'status.yml', 'plan-round.yml', 'review-check.yml'].map((name) => PUBLIC + name);

export function permissionProblems(where, permissions, allowed) {
  if (permissions.value === '{}') return [];
  if (permissions.value !== '') return [`${where}: permissions must be {} or one per line, not ${permissions.value}`];
  return permissions.lines
    .filter(({ text }) => !/^[a-z-]+: (read|none)$/.test(text) && !allowed.includes(text))
    .map(({ text }) => `${where}: ${text} is not allowed`);
}

export function checkPermissions({ path, text }) {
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

export function checkCheckouts({ path, text }) {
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
export const PUBLIC_REPOS = ['booking-qa-evaluator', 'booking-qa-suite', 'massage-booking'].map((name) => `${OWNER}/${name}`);
export const isPrivate = (step) => !PUBLIC_REPOS.includes(valueOf(step, 'repository'));

export const PUSH = 'git pull --quiet --rebase origin main && git push --quiet origin HEAD:main && exit "$code"';

export function checkPushes({ path, text }) {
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

export function checkPin({ path, text }) {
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

export const MEASURE_IF = "${{ !cancelled() && needs.start.result == 'success' && needs.start.outputs.run_attempt == github.run_attempt && " +
  "(inputs.mode == 'trial' || needs.keep.result == 'success') }}";

// The measuring job runs the code of the suite and the app: it must not see the private repository at all.
export function checkMeasureIsolated({ path, text }) {
  if (path !== `${PUBLIC}round.yml`) return [];
  const measure = jobsOf(text).find((job) => job.name === 'measure');
  const findings = stepsOf(measure)
    .filter((step) => valueOf(step, 'uses')?.startsWith('actions/checkout@') && isPrivate(step))
    .map(() => `${path} measure: checks out the private repository`);
  // The artifact prepared has the reasons and the history.
  const downloads = stepsOf(measure).filter((step) => valueOf(step, 'uses')?.startsWith('actions/download-artifact@'));
  if (downloads.some((step) => valueOf(block(step, 'with')?.lines ?? [], 'name') !== 'candidates')) findings.push(`${path} measure: reads more than the changes to try`);
  if (block(measure.lines, 'permissions')?.value !== '{}') findings.push(`${path} measure: permissions must be {}`);
  if (valueOf(measure.lines, 'needs') !== '[start, keep]' || valueOf(measure.lines, 'if') !== MEASURE_IF) {
    findings.push(`${path} measure: may run without the check of an earlier result or before the bugs are stored`);
  }
  return findings;
}

// What the job start may read in the private repository: its own round, and the earlier bugs, so that none is made again.
export const START_READS = [
  '/trials/${{ inputs.round_id }}/verdict.json',
  ...['rehearsals', 'rounds'].flatMap((folder) => ['verdict', 'prepared'].map((name) => `/${folder}/\${{ inputs.round_id }}/${name}.json`)),
  '/ledger.json',
  '/model-trials/',
];

// The paths a checkout takes, empty when it takes everything.
function sparsePaths(step) {
  const at = step.findIndex((line) => line.text === 'sparse-checkout: |');
  return at === -1 || valueOf(step, 'sparse-checkout-cone-mode') !== 'false' ? [] : under(step, at).map((line) => line.text);
}

// The job start has the keys: it runs no code of the suite or the app, only its own scripts.
export function checkStart({ path, text }) {
  if (path !== `${PUBLIC}round.yml`) return [];
  const job = jobNamed(text, 'start');
  const own = privateCheckouts(job);
  const sparse = (step) => sparsePaths(step).join() === START_READS.join();
  const findings = own.length === 1 && own.every(sparse) ? [] : [`${path} start: checks out more than its round and the earlier bugs`];
  const expected = ['node evaluator/runner/start.mjs', 'npm ci --ignore-scripts', WITH_SECRETS[path].start];
  const install = stepsOf(job).find((step) => valueOf(step, 'run')?.startsWith('npm'));
  if (scriptsOf(job).join() !== expected.join() || valueOf(install, 'working-directory') !== 'evaluator') {
    findings.push(`${path} start: runs something else than its scripts`);
  }
  return findings;
}

// The job keep can write: it runs one script of this repository and installs nothing. It must run also after a failed start.
export function checkKeep({ path, text }) {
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

export const TRIAL = `${PUBLIC}model-trial.yml`;
export const CHECK = `${PUBLIC}model-check.yml`;
export const REVIEW_CHECK = `${PUBLIC}review-check.yml`;
export const SCORE = `${PUBLIC}trial-score.yml`;
export const STATUS = `${PUBLIC}status.yml`;
export const jobNamed = (text, name) => jobsOf(text).find((job) => job.name === name);
export const privateCheckouts = (job) => stepsOf(job).filter((step) => valueOf(step, 'uses')?.startsWith('actions/checkout@') && isPrivate(step));
export const scriptsOf = (job) => stepsOf(job).map((step) => valueOf(step, 'run')).filter((value) => value !== undefined);

// The steps allowed to have the secrets: file, job, script. Each is in a job without code of the app. Anywhere else, also for a whole job,
// other steps would see them, such as an installation.
export const WITH_SECRETS = {
  [`${PUBLIC}round.yml`]: { start: 'node evaluator/runner/prepare-bug.mjs', 'log-check': 'node evaluator/runner/log-check.mjs' },
  [TRIAL]: { generate: 'node evaluator/runner/model-trial.mjs', 'log-check': 'node evaluator/runner/trial-log-check.mjs' },
  [CHECK]: { check: 'node evaluator/runner/model-check.mjs' },
  [REVIEW_CHECK]: { check: 'node evaluator/runner/review-check.mjs' },
  [STATUS]: {
    review: 'node evaluator/runner/review.mjs', 'log-check': 'node evaluator/runner/review-log-check.mjs', publish: 'node evaluator/runner/publish-input.mjs',
  },
};

export function checkSecrets({ path, text }) {
  if (!path.startsWith(PUBLIC)) return [];
  const used = (lines) => lines.filter((line) => /\bsecrets\b(?!:)/.test(line.text)).length;
  const allowed = jobsOf(text).flatMap((job) => {
    const script = WITH_SECRETS[path]?.[job.name];
    return script === undefined ? [] : stepsOf(job).filter((step) => valueOf(step, 'run') === script).map(used);
  }).reduce((sum, count) => sum + count, 0);
  return used(linesOf(text)) === allowed ? [] : [`${path}: a secret outside the steps that need it`];
}

// The job with the keys reads the app and the earlier trials and runs only scripts of this repository.
export function checkTrialGenerate({ path, text }) {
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
export function checkTrialBuild({ path, text }) {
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
export const KEEP_TRIAL = 'if [[ -e "model-trials/$TRIAL_ID" ]]; then echo "the trial is already stored"; exit 0; fi';

export function checkTrialRecord({ path, text }) {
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

// The two checks of the models have the keys, so they see no other repository and run only their script.
export function checkModelCheck({ path, text }) {
  if (path !== CHECK && path !== REVIEW_CHECK) return [];
  const jobs = jobsOf(text);
  const [job] = jobs;
  const findings = [];
  if (jobs.length !== 1 || block(job.lines, 'permissions')?.value !== '{}') findings.push(`${path}: one job with permissions {} is expected`);
  if (privateCheckouts(job).length > 0) findings.push(`${path}: checks out the private repository`);
  const install = stepsOf(job).find((step) => valueOf(step, 'run')?.startsWith('npm'));
  if (scriptsOf(job).join() !== `npm ci --ignore-scripts,${WITH_SECRETS[path].check}` || valueOf(install, 'working-directory') !== 'evaluator') {
    findings.push(`${path}: runs something else than its script`);
  }
  return findings;
}

// The score reads one file of one trial and runs only its script.
export function checkScore({ path, text }) {
  if (path !== SCORE) return [];
  const jobs = jobsOf(text);
  const own = jobs.flatMap(privateCheckouts);
  const one = own.length === 1 && valueOf(own[0], 'sparse-checkout') === '/model-trials/${{ inputs.trial_id }}/mutants.json' &&
    valueOf(own[0], 'sparse-checkout-cone-mode') === 'false';
  const findings = one ? [] : [`${path}: checks out more than one stored trial`];
  if (jobs.flatMap(scriptsOf).join() !== 'node evaluator/runner/trial-score.mjs') findings.push(`${path}: runs something else than its script`);
  return findings;
}

// The status sees all rounds and can write: one script, nothing installed, and only its own files are stored. The job review has the key of the
// models, so it only reads the rounds and runs its script. The job publish has the token of the page, so it does not check out the rounds,
// and it must wait for clean logs also when the review failed.
export const STATUS_IFS = {
  status: '${{ !cancelled() }}', 'log-check': '${{ !cancelled() }}',
  publish: "${{ !cancelled() && needs.status.result == 'success' && needs.log-check.result == 'success' }}",
};
const STATUS_NEEDS = { status: 'review', 'log-check': '[review, status]', publish: '[review, status, log-check]' };
const STATUS_READS = { review: ['/rounds/', '/summaries/'], 'log-check': ['/rounds/*/prepared.json', '/rounds/*/review.json'] };

export function checkStatus({ path, text }) {
  if (path !== STATUS) return [];
  const jobs = jobsOf(text);
  const lines = jobs.flatMap((job) => job.lines.map((line) => line.text));
  const findings = [];
  const programsOf = (job) => job.lines.map((line) => line.text.replace(/^run: /, '')).filter((line) => /\b(node|npm|npx|bash)\s/.test(line)).join();
  const own = WITH_SECRETS[STATUS];
  const expected = { review: `npm ci --ignore-scripts,${own.review}`, status: 'node ../evaluator/runner/status.mjs', 'log-check': own['log-check'], publish: own.publish };
  if (jobs.map(({ name }) => name).join() !== Object.keys(expected).join() || jobs.some((job) => programsOf(job) !== expected[job.name])) {
    findings.push(`${path}: runs something else than its scripts`);
  }
  for (const job of jobs) {
    const where = `${path} ${job.name}`;
    if (valueOf(job.lines, 'needs') !== STATUS_NEEDS[job.name] || block(job.lines, 'if')?.value !== STATUS_IFS[job.name]) findings.push(`${where}: runs at a wrong time`);
    const reads = STATUS_READS[job.name];
    if (reads && (privateCheckouts(job).length !== 1 || sparsePaths(privateCheckouts(job)[0]).join() !== reads.join())) findings.push(`${where}: checks out something else`);
  }
  const upload = stepsOf(jobNamed(text, 'review') ?? { lines: [{ indent: 0, text: '' }] }).find((step) => valueOf(step, 'path') === 'reviews/reviews.json');
  if (valueOf(upload ?? [], 'if') !== 'always()') findings.push(`${path} review: does not upload the paid reviews after a failure`);
  const publish = jobNamed(text, 'publish');
  if (publish && privateCheckouts(publish).length > 0) findings.push(`${path} publish: sees the rounds`);
  if (lines.filter((line) => line.startsWith('git add')).join() !== 'git add --force -- status.json rounds') findings.push(`${path}: stores other files`);
  // The names of the files are no secret, but the log has only counts (A5).
  if (lines.some((line) => line.startsWith('git log') && !line.endsWith('> "$DAYS_FILE"'))) findings.push(`${path}: prints the history`);
  return findings;
}

// The planner may start workflows: one job, one script, no secret (checkSecrets) and no content of a round.
export const PLAN = `${PUBLIC}plan-round.yml`;

export function checkPlan({ path, text }) {
  if (path !== PLAN) return [];
  const jobs = jobsOf(text);
  const programs = jobs.flatMap((job) => job.lines).map((line) => line.text.replace(/^run: /, '')).filter((line) => /^(node|npm|npx|bash)\s/.test(line));
  const findings = jobs.length === 1 && programs.join() === 'node evaluator/runner/plan-round.mjs' ? [] : [`${path}: runs something else than its script`];
  if (jobs.some((job) => privateCheckouts(job).length > 0)) findings.push(`${path}: checks out the private repository`);
  return findings;
}

// The rounds on the page are written to this public repository: one job, only its script and the tests, one stored file, and the input
// neither in the environment nor in a script, because GitHub would print it to the public log.
export const PUBLISH = `${PUBLIC}publish-rounds.yml`;

export function checkPublish({ path, text }) {
  if (path !== PUBLISH) return [];
  const findings = [];
  const jobs = jobsOf(text);
  const lines = jobs.flatMap((job) => job.lines.map((line) => line.text));
  const programs = lines.map((line) => line.replace(/^run: /, '')).filter((line) => /\b(node|npm|npx|bash)\s/.test(line));
  if (jobs.length !== 1 || programs.join() !== 'npm ci --ignore-scripts,node runner/publish-rounds.mjs,npm test') {
    findings.push(`${path}: runs something else than its script and then the tests`);
  }
  const at = (start) => lines.findIndex((line) => line.startsWith(start));
  if (at('run: npm test') > at('git commit')) findings.push(`${path}: stores the rounds before the tests`);
  if (lines.filter((line) => /^git (add|commit)\b/.test(line)).join() !== 'git add -- site/data/rounds.json,git commit --quiet -m "Publish the finished rounds"') {
    findings.push(`${path}: stores other files`);
  }
  if (lines.some((line) => /\binputs\b|github\.event\b|toJSON/.test(line))) findings.push(`${path}: the input would be in the log`);
  if (eventsOf(text).join() !== 'workflow_dispatch:') findings.push(`${path}: must start only by workflow_dispatch`);
  return findings;
}

// The check from outside only reads the page.
export const WATCHDOG = `${PUBLIC}watchdog.yml`;

export function checkWatchdog({ path, text }) {
  if (path !== WATCHDOG) return [];
  const programs = jobsOf(text).flatMap((job) => job.lines).map((line) => line.text.replace(/^run: /, '')).filter((line) => /^(node|npm|npx|bash)\s/.test(line));
  return programs.join() === 'node runner/watchdog.mjs' ? [] : [`${path}: runs something else than its script`];
}

// The job record can write: it runs only store.mjs, which checks the artifact and never replaces a stored result
// (tests/store.test.js); any other copying would go around it. log-check has the secrets, so it runs only its script, and it must
// look also at a round that ended without tests.
export function checkRecord({ path, text }) {
  if (path !== `${PUBLIC}round.yml`) return [];
  const findings = [];
  const lines = jobNamed(text, 'record').lines.map((line) => line.text);
  const programs = lines.filter((line) => /\b(node|npm|npx|bash)\s/.test(line));
  if (programs.join() !== 'node ../evaluator/runner/store.mjs || code=1' || lines.some((line) => /^(cp|mv|rsync)\b/.test(line))) {
    findings.push(`${path} record: runs something else than store.mjs`);
  }
  const logs = jobNamed(text, 'log-check');
  if (scriptsOf(logs).join() !== WITH_SECRETS[path]['log-check']) findings.push(`${path} log-check: runs something else than its script`);
  if (valueOf(logs.lines, 'needs') !== '[start, keep, measure, record]' || valueOf(logs.lines, 'if') !== "always() && needs.start.result != 'skipped'") {
    findings.push(`${path} log-check: may leave out a log`);
  }
  return findings;
}

// A value put into a script by an expression would run as code.
export function checkScripts({ path, text }) {
  const lines = linesOf(text);
  // GitHub fills in an expression even behind a # of a script, and its value may start a new line.
  const comments = text.split('\n').filter((line) => /#.*\$\{\{/.test(line)).map(() => `${path}: expression in a comment`);
  return comments.concat(lines.flatMap((line, i) =>
    /^run:/.test(line.text) && [line, ...under(lines, i)].some((l) => l.text.includes('${{')) ? [`${path}: expression in a script`] : [],
  ));
}

// Only these actions, each at a full commit: a tag can be moved to another code. The comment names the version.
export const ACTIONS = ['checkout', 'setup-node', 'upload-artifact', 'download-artifact', 'configure-pages', 'upload-pages-artifact', 'deploy-pages'];

export function checkActions({ path, text }) {
  const used = text.split('\n').filter((line) => /^\s*(- )?uses:/.test(line) && !line.includes(`${EVALUATOR}/`));
  const allowed = new RegExp(`uses: actions/(${ACTIONS.join('|')})@[0-9a-f]{40} # v\\d+\\.\\d+\\.\\d+$`);
  return used.filter((line) => !allowed.test(line)).map((line) => `${path}: ${line.trim()}`);
}

function eventsOf(text) {
  const { lines } = block(linesOf(text), 'on') ?? { lines: [] };
  return lines.filter((line) => line.indent === lines[0].indent).map((line) => line.text);
}

export function checkTrigger({ path, text }) {
  if (!CALLED_ONLY.includes(path)) return [];
  const events = eventsOf(text);
  return events.length === 1 && events[0] === 'workflow_call:' ? [] : [`${path}: must start only by workflow_call`];
}
