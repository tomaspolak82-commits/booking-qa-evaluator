// Finds the first bug with which the app builds and starts, before any test (spec P4, R17). The clean app goes first: only
// when it builds and starts does a failure say something about the bug.
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { applyBug } from '../src/apply-bug.js';
import { logStep } from './log.mjs';

export const CHECK_MINUTES = { build: 5, start: 1.5 };
const NEXT = 'node_modules/next/dist/bin/next';
// Not a port of the suite (3100 to 3104).
const PORT = '3199';

const withoutOptions = ({ NODE_OPTIONS, ...env }) => env;

// A build from before must never be what is judged.
export async function buildApp({ exec, app, env, logFile }) {
  rmSync(join(app, '.next'), { recursive: true, force: true });
  return exec('node', [NEXT, 'build'], { cwd: app, env: withoutOptions(env), logFile, timeoutMs: CHECK_MINUTES.build * 60_000 });
}

// The states Playwright takes as a server that is ready, so that the suite would start with the same app.
export async function isUp(url) {
  try {
    const { status } = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(5000) });
    return status >= 200 && status <= 403;
  } catch {
    // Nobody answers yet; the caller asks again until its time limit.
    return false;
  }
}

// A program that did not even start says nothing about the app: the round ends here and may run again, no test ran.
function mustHaveRun({ code, error }) {
  if (code === null && error !== 'timeout') throw new Error(`app check: ${error}`);
}

async function startsUp({ exec, app, env, logFile, isUp, wait }) {
  const stop = new AbortController();
  let ended = false;
  const server = exec('node', [NEXT, 'start', '-p', PORT, '-H', '127.0.0.1'], {
    cwd: app, env: withoutOptions(env), logFile, timeoutMs: CHECK_MINUTES.start * 60_000, signal: stop.signal,
  }).finally(() => {
    ended = true;
  });
  let up = false;
  try {
    while (!up && !ended) {
      up = await isUp(`http://127.0.0.1:${PORT}/api/health`);
      if (!up && !ended) await wait(500);
    }
  } finally {
    stop.abort();
    await server;
  }
  if (!up) mustHaveRun(await server);
  return up;
}

// candidates: [{ number, file, original, replacement }]. env: for the build, serverEnv: for the server. save: gets the failed bugs
// after each one. Leaves the app clean. Returns one of
//   { bug }: the one to measure, { state }: the final state of a round without tests, { step }: what failed; the round may run again.
export async function chooseBug({ candidates, attemptsLeft, app, env, serverEnv, logFile, exec, isUp, wait, save }) {
  const build = async (name) => {
    const result = await buildApp({ exec, app, env, logFile });
    logStep(name, result.code === 0 ? 'ok' : 'failed', { seconds: Math.round(result.durationMs / 1000) });
    return result;
  };
  const start = async (name) => {
    const up = await startsUp({ exec, app, env: serverEnv, logFile, isUp, wait });
    logStep(name, up ? 'ok' : 'failed');
    return up;
  };
  const problemOfBug = async () => {
    const built = await build('bug build');
    mustHaveRun(built);
    if (built.code !== 0) return 'build_failed';
    return (await start('bug start')) ? null : 'start_failed';
  };

  const clean = await build('clean build');
  if (clean.code === null) return { step: 'clean_build' };
  if (clean.code !== 0) return { state: 'baseline_build_fail' };
  if (candidates.length > 0 && !(await start('clean start'))) return { step: 'clean_start' };

  const failed = [];
  for (const bug of candidates) {
    const file = join(app, bug.file);
    const before = readFileSync(file, 'utf8');
    let problem;
    try {
      writeFileSync(file, applyBug(before, bug));
      problem = await problemOfBug();
    } finally {
      writeFileSync(file, before);
    }
    // Nothing built with a bug may be there when the tests of the clean app begin.
    rmSync(join(app, '.next'), { recursive: true, force: true });
    if (problem === null) return { bug };
    failed.push({ number: bug.number, problem });
    save(failed);
  }
  return attemptsLeft ? { step: 'no_bug' } : { state: 'invalid' };
}
