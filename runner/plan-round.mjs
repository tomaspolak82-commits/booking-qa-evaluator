// One check of the planner (docs/architecture.md, "Plánovač"): reads the state from GitHub, asks src/plan-round.js what to do and does it.
// It starts round.yml of the private repository, or turns off its own workflow and fails, so that GitHub sends one mail.
import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { newestRound, planRound } from '../src/plan-round.js';
import { github } from './github.mjs';
import { guard, logStep } from './log.mjs';

const SUITE = 'tomaspolak82-commits/booking-qa-suite';
// Longer than any month and than the three days between rounds.
const DAYS = 40;
const SEEN_TRIES = 12;

// hub: see github.mjs. repo: the private repository. manual: a person started the check. outputFile: file with the outputs of the step.
// Returns the exit code.
export async function planOnce({ hub, repo, manual, now, wait, outputFile }) {
  const runs = await hub.runs(repo, new Date(Date.parse(now) - DAYS * 86_400_000).toISOString());
  const newest = newestRound(runs);
  const [jobs, status, suiteHead] = await Promise.all([newest ? hub.jobs(repo, newest.id) : null, hub.status(repo), hub.head(SUITE)]);
  const { action, round, attempt, suiteCommit, reason } = planRound({ now, runs, jobs, status, suiteHead, manual });

  if (action === 'start') {
    await hub.start(repo, 'round.yml', { round_id: String(round), attempt: String(attempt), suite_commit: suiteCommit, mode: 'live' });
    logStep('plan', 'start', { round, attempt });
    // The next check must see the run, otherwise it would start the round again. Checks run one at a time.
    await seen({ hub, repo, title: `Round ${round} (live), attempt ${attempt}`, wait });
    return 0;
  }
  logStep('plan', `${action} ${reason}`);
  if (action === 'wait') {
    // Status failed or did not start; without it no round would ever start again.
    if (reason === 'no status') await hub.start(repo, 'status.yml');
    return 0;
  }
  appendFileSync(outputFile, `reason=${reason}\n`);
  await hub.disable(repo, 'plan-round.yml');
  return 1;
}

async function seen({ hub, repo, title, wait }) {
  for (let i = 0; i < SEEN_TRIES; i += 1) {
    if ((await hub.runsOf(repo, 'round.yml')).some((run) => run.title === title)) return;
    await wait(5000);
  }
  throw new Error('the started round is not in the list of runs');
}

if (import.meta.main) {
  const { GITHUB_API_URL, GITHUB_REPOSITORY, GITHUB_TOKEN, GITHUB_EVENT_NAME, GITHUB_OUTPUT, ERROR_FILE } = process.env;
  mkdirSync(dirname(ERROR_FILE), { recursive: true });
  process.exitCode = await guard(
    () =>
      planOnce({
        hub: github({ api: GITHUB_API_URL, token: GITHUB_TOKEN, fetch: globalThis.fetch }),
        repo: GITHUB_REPOSITORY,
        // In a called workflow it is the event of the caller.
        manual: GITHUB_EVENT_NAME === 'workflow_dispatch',
        now: new Date().toISOString(),
        wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
        outputFile: GITHUB_OUTPUT,
      }),
    ERROR_FILE,
  );
}
