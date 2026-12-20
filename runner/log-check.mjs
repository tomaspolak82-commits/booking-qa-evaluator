// Looks for the bugs of the round with their rationales and the reasons of the checker, the prompt, the keys and the marker of the trial bug in the logs of the
// round's jobs (docs/architecture.md, A5) and logs only a count. Runs as the last job of round.yml, in the private repository.
// The trial of models looks for its own texts (trial-log-check.mjs). A log that cannot be read is an error, never zero.
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import trialBug from '../config/trial-bug.json' with { type: 'json' };
import { guard, logStep } from './log.mjs';

export const MARKER = trialBug.replacement.match(/QA-TRIAL-MARKER-\w+/)[0];
const ROUND_JOBS = ['start', 'keep', 'measure', 'record'];
const LOG_TRIES = 5;
// A shorter line, such as a bracket, is in every log.
const MIN_LENGTH = 12;

const textsIn = (value) => {
  if (typeof value === 'string') return [value];
  return typeof value === 'object' && value !== null ? Object.values(value).flatMap(textsIn) : [];
};

// A log puts a time before every line, so each line of a text is looked for alone, also the way JSON writes it.
export function linesToFind(values) {
  const lines = textsIn(values).flatMap((text) => text.split(/\r?\n/)).map((line) => line.trim()).filter((line) => line.length >= MIN_LENGTH);
  return [...new Set(lines.flatMap((line) => [line, JSON.stringify(line).slice(1, -1)]))];
}

// What checkRun looks for in a round. prepared: prepared.json, or null when there is none; generated: whether the models were to
// make bugs, results: { job: its result } of the jobs after start, hidden: the prompt and the keys.
export function roundCheck({ prepared, generated, results, hidden }) {
  if (generated && prepared === null) throw new Error('the bugs of the round are missing, their texts cannot be looked for');
  return {
    names: ROUND_JOBS,
    required: ROUND_JOBS.filter((name) => name === 'start' || results[name] !== 'skipped'),
    texts: [MARKER, ...linesToFind([hidden, (prepared?.candidates ?? []).map(({ mutant, checkReason }) => [mutant, checkReason])])],
  };
}

export function countMarker(logText, marker) {
  return logText.split(marker).length - 1;
}

// names: the jobs to read, required: those that must be among them, texts: what must not be in their logs.
// fetch and wait are replaced in tests. Returns the exit code: 0 only when every log was read and has none of the texts.
export async function checkRun({ api, repo, runId, token, fetch, wait, names, required, texts }) {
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
  const listed = jobs.filter((job) => names.includes(nameOf(job)));
  const missing = required.find((name) => !listed.some((job) => nameOf(job) === name && job.conclusion !== 'skipped'));
  if (missing) throw new Error(`the job ${missing} is not in the run`);

  // A skipped job has no log, nor has one that was cancelled before its first step.
  const ran = ({ conclusion, steps }) => conclusion !== 'skipped' && !(conclusion === 'cancelled' && steps?.length === 0);
  const checked = listed.filter(ran);
  let markers = 0;
  for (const job of checked) {
    const log = await readLog(() => get(`jobs/${job.id}/logs`), wait);
    for (const text of texts) markers += countMarker(log, text);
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

// The run this script is a part of.
export const thisRun = ({ GITHUB_API_URL, GITHUB_REPOSITORY, GITHUB_RUN_ID, GITHUB_TOKEN }) => ({
  api: GITHUB_API_URL,
  repo: GITHUB_REPOSITORY,
  runId: GITHUB_RUN_ID,
  token: GITHUB_TOKEN,
  fetch: globalThis.fetch,
  wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
});

if (import.meta.main) {
  // Neutral names: the names of the secrets belong to generate.mjs (A3). PREPARED: empty when no bugs were uploaded.
  const { HIDDEN_1, HIDDEN_2, HIDDEN_3, PREPARED, PREPARED_FILE, GENERATE, KEEP_RESULT, MEASURE_RESULT, RECORD_RESULT, ERROR_FILE } = process.env;
  mkdirSync(dirname(ERROR_FILE), { recursive: true });
  process.exitCode = await guard(() => {
    const prepared = PREPARED ? JSON.parse(readFileSync(PREPARED_FILE, 'utf8')) : null;
    const results = { keep: KEEP_RESULT, measure: MEASURE_RESULT, record: RECORD_RESULT };
    const check = roundCheck({ prepared, generated: GENERATE === 'yes', results, hidden: [HIDDEN_1, HIDDEN_2, HIDDEN_3] });
    return checkRun({ ...thisRun(process.env), ...check });
  }, ERROR_FILE);
}
