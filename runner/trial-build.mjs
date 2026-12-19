// Builds the app with every bug of a trial of the models. Runs code of the app, so the job has no permission and no key and
// gives back only { id, built } of each bug. It does not install the packages of this repository: nothing here may lead
// to src/areas.js or src/mutant.js.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { applyBug } from '../src/apply-bug.js';
import { run } from './exec.mjs';
import { guard, logStep } from './log.mjs';

// timeout-minutes of the job build must be more than the installation and eleven builds (tests/model-trial.test.js).
export const LIMIT_MINUTES = { install: 10, build: 5 };
const INSTALL_TRIES = 3;

// save: gets the list after every build. exec: run of exec.mjs. Returns the exit code.
export async function buildAll({ app, attempts, logFile, exec, save }) {
  const env = { ...process.env, NEXT_TELEMETRY_DISABLED: '1' };
  delete env.NODE_OPTIONS;
  const call = (command, args, minutes) => exec(command, args, { cwd: app, env, logFile, timeoutMs: minutes * 60_000 });
  // A build from before must never be what is judged.
  const build = async () => {
    rmSync(join(app, '.next'), { recursive: true, force: true });
    return call('node', ['node_modules/next/dist/bin/next', 'build'], LIMIT_MINUTES.build);
  };

  let installed = false;
  for (let i = 0; i < INSTALL_TRIES && !installed; i += 1) {
    installed = (await call('npm', ['ci'], LIMIT_MINUTES.install / INSTALL_TRIES)).code === 0;
  }
  logStep('install', installed ? 'ok' : 'failed');
  if (!installed) return 1;
  const clean = await build();
  logStep('clean build', clean.code === 0 ? 'ok' : 'failed', { seconds: Math.round(clean.durationMs / 1000) });
  if (clean.code !== 0) return 1;

  const builds = [];
  for (const { id, mutant } of attempts.filter(({ problems }) => problems.length === 0)) {
    const file = join(app, mutant.file);
    const before = readFileSync(file, 'utf8');
    let result;
    try {
      writeFileSync(file, applyBug(before, mutant));
      result = await build();
    } finally {
      writeFileSync(file, before);
    }
    const { code, durationMs } = result;
    // Without a code the build was stopped or did not start, which says nothing about the bug: it stays out of the list.
    if (code !== null) builds.push({ id, built: code === 0 });
    save(builds);
    logStep('build', code === null ? 'no_result' : code === 0 ? 'ok' : 'failed', { attempt: id, seconds: Math.round(durationMs / 1000) });
  }
  return 0;
}

if (import.meta.main) {
  const { APP_DIR, ATTEMPTS_FILE, OUT_DIR, ERROR_FILE } = process.env;
  for (const folder of [OUT_DIR, dirname(ERROR_FILE)]) mkdirSync(folder, { recursive: true });
  process.exitCode = await guard(
    () =>
      buildAll({
        app: APP_DIR,
        attempts: JSON.parse(readFileSync(ATTEMPTS_FILE, 'utf8')).attempts,
        logFile: ERROR_FILE,
        exec: run,
        save: (builds) => writeFileSync(join(OUT_DIR, 'builds.json'), `${JSON.stringify(builds)}\n`),
      }),
    ERROR_FILE,
  );
}
