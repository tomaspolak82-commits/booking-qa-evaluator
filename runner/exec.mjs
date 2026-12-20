// The only place in runner/ allowed to start subprocesses (A5).
// stdout and stderr of the child go to logFile, never to the Actions log.
import { spawn, spawnSync } from 'node:child_process';
import { openSync, closeSync, writeSync } from 'node:fs';

// Files a step can write to change the job (summary, outputs, env, PATH) and the folders of the round.
const STRIPPED = ['GITHUB_STEP_SUMMARY', 'GITHUB_OUTPUT', 'GITHUB_ENV', 'GITHUB_PATH', 'OUT_DIR', 'SUITE_DIR', 'CANDIDATES_FILE'];

// Ends the child and its process group: the suite waits for Playwright and would leave it running. On Linux a process
// that made a group of its own survives until the job ends; a round starts nothing more after a run over its limit.
function killTree(child) {
  if (process.platform === 'win32') spawnSync('taskkill', ['/T', '/F', '/PID', String(child.pid)], { stdio: 'ignore' });
  else {
    try {
      process.kill(-child.pid, 'SIGKILL');
    } catch (error) {
      // It ended on its own at the same moment.
      if (error.code !== 'ESRCH') throw error;
    }
  }
}

// Returns { code, durationMs }, or code null with error when the program did not start, ran over timeoutMs ('timeout') or was
// ended by signal, an AbortSignal ('stopped').
export function run(command, args = [], { cwd, env = process.env, logFile, timeoutMs, signal } = {}) {
  if (!logFile) throw new Error('run: logFile is required');
  const childEnv = { ...env };
  for (const key of STRIPPED) delete childEnv[key];
  const fd = openSync(logFile, 'a');
  const start = Date.now();
  return new Promise((resolve) => {
    let done = false;
    let timer;
    let killed;
    const finish = (result) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', stop);
      closeSync(fd);
      resolve({ ...result, durationMs: Date.now() - start });
    };
    let child;
    const kill = (reason) => {
      killed ??= reason;
      killTree(child);
    };
    const stop = () => kill('stopped');
    // Its own process group on Linux, so that killTree reaches the whole tree.
    const detached = (timeoutMs !== undefined || signal !== undefined) && process.platform !== 'win32';
    try {
      child = spawn(command, args, { cwd, env: childEnv, stdio: ['ignore', fd, fd], detached });
    } catch (error) {
      writeSync(fd, `run: failed to start ${command}: ${error.stack || error}\n`);
      finish({ code: null, error: error.code || 'spawn_failed' });
      return;
    }
    child.on('error', (error) => {
      if (done) return;
      writeSync(fd, `run: failed to start ${command}: ${error.stack || error}\n`);
      finish({ code: null, error: error.code || 'spawn_failed' });
    });
    child.on('close', (code) => finish(killed ? { code: null, error: killed } : { code }));
    if (child.pid === undefined) return;
    if (timeoutMs !== undefined) timer = setTimeout(() => kill('timeout'), timeoutMs);
    if (signal?.aborted) stop();
    else signal?.addEventListener('abort', stop);
  });
}
