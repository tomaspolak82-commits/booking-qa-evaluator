// The only place in runner/ allowed to start subprocesses (A5).
// stdout and stderr of the child go to logFile, never to the Actions log.
import { spawn } from 'node:child_process';
import { openSync, closeSync, writeSync } from 'node:fs';

// Files a step can write to change the job (summary, outputs, env, PATH).
const STRIPPED = ['GITHUB_STEP_SUMMARY', 'GITHUB_OUTPUT', 'GITHUB_ENV', 'GITHUB_PATH'];

export function run(command, args = [], { cwd, env = process.env, logFile } = {}) {
  if (!logFile) throw new Error('run: logFile is required');
  const childEnv = { ...env };
  for (const key of STRIPPED) delete childEnv[key];
  const fd = openSync(logFile, 'a');
  const start = Date.now();
  return new Promise((resolve) => {
    let done = false;
    const finish = (result) => {
      if (done) return;
      done = true;
      closeSync(fd);
      resolve({ ...result, durationMs: Date.now() - start });
    };
    let child;
    try {
      child = spawn(command, args, { cwd, env: childEnv, stdio: ['ignore', fd, fd] });
    } catch (error) {
      writeSync(fd, `run: failed to start ${command}: ${error.stack || error}\n`);
      finish({ code: null, error: error.code || 'spawn_failed' });
      return;
    }
    child.on('error', (error) => {
      writeSync(fd, `run: failed to start ${command}: ${error.stack || error}\n`);
      finish({ code: null, error: error.code || 'spawn_failed' });
    });
    child.on('close', (code) => finish({ code }));
  });
}
