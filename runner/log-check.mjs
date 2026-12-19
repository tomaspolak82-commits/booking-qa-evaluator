// Looks for the marker of the trial bug in the logs of the round's jobs (docs/architecture.md, A5) and logs only a count.
// Runs as the last job of round.yml, in the private repository. A log that cannot be read is an error, never zero.
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import trialBug from '../config/trial-bug.json' with { type: 'json' };
import { guard, logStep } from './log.mjs';

export const MARKER = trialBug.replacement.match(/QA-TRIAL-MARKER-\w+/)[0];
const CHECKED = ['start', 'measure', 'record'];
const LOG_TRIES = 5;

export function countMarker(logText, marker) {
  return logText.split(marker).length - 1;
}

// fetch and wait are replaced in tests. Returns the exit code: 0 only when every log was read and has no marker.
export async function checkRun({ api, repo, runId, token, fetch, wait }) {
  const get = (path) =>
    fetch(`${api}/repos/${repo}/actions/${path}`, {
      headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json' },
    });

  // filter=all: also the jobs of earlier attempts of the same run.
  const response = await get(`runs/${runId}/jobs?filter=all&per_page=100`);
  if (!response.ok) throw new Error(`list of jobs: HTTP ${response.status}`);
  const { jobs } = await response.json();
  // A job of a called workflow is named "<job of the caller> / <job>".
  const nameOf = (job) => job.name.split(' / ').at(-1);
  // A skipped job has no log.
  const checked = jobs.filter((job) => CHECKED.includes(nameOf(job)) && job.conclusion !== 'skipped');
  if (!checked.some((job) => nameOf(job) === 'measure')) throw new Error('the job measure is not in the run');

  let markers = 0;
  for (const job of checked) {
    const log = await readLog(() => get(`jobs/${job.id}/logs`), wait);
    markers += countMarker(log, MARKER);
  }
  logStep('log-check', 'done', { logs: checked.length, markers });
  return markers === 0 ? 0 : 1;
}

// The log may appear a moment after the job ends.
async function readLog(download, wait) {
  let status;
  for (let attempt = 1; attempt <= LOG_TRIES; attempt += 1) {
    if (attempt > 1) await wait(5000);
    const response = await download();
    const text = response.ok ? await response.text() : '';
    if (text !== '') return text;
    status = response.status;
  }
  throw new Error(`log of a job: nothing to read, HTTP ${status}`);
}

if (import.meta.main) {
  const { GITHUB_API_URL, GITHUB_REPOSITORY, GITHUB_RUN_ID, GITHUB_TOKEN, ERROR_FILE } = process.env;
  mkdirSync(dirname(ERROR_FILE), { recursive: true });
  process.exitCode = await guard(
    () =>
      checkRun({
        api: GITHUB_API_URL,
        repo: GITHUB_REPOSITORY,
        runId: GITHUB_RUN_ID,
        token: GITHUB_TOKEN,
        fetch: globalThis.fetch,
        wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
      }),
    ERROR_FILE,
  );
}
