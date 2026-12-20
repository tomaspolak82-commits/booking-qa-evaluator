// The first job of a round: what lets the job measure start and what does not.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { appCommitOf } from '../src/round-inputs.js';

const script = fileURLToPath(new URL('../runner/start.mjs', import.meta.url));
const APP = 'b'.repeat(40);
const CONFIG = `export const ROOT = 1;\nexport const APP_COMMIT = '${APP}';\nexport const APP_PORT = 3100;\n`;

// inputs: changed inputs of the job.
function start({ config = CONFIG, verdict, folder = 'trials', inputs = {} } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'evaluator-start-'));
  mkdirSync(join(root, 'suite/scripts/lib'), { recursive: true });
  mkdirSync(join(root, `runs/${folder}/1`), { recursive: true });
  writeFileSync(join(root, 'suite/scripts/lib/config.mjs'), config);
  if (verdict !== undefined) writeFileSync(join(root, `runs/${folder}/1/verdict.json`), verdict);
  const result = spawnSync(process.execPath, [script], {
    encoding: 'utf8',
    env: {
      ...process.env, ROUND_ID: '1', ATTEMPT: '1', SUITE_COMMIT: 'a'.repeat(40), MODE: 'trial', GITHUB_RUN_ATTEMPT: '2',
      SUITE_DIR: join(root, 'suite'), RUNS_DIR: join(root, 'runs'), GITHUB_OUTPUT: join(root, 'output'),
      ERROR_FILE: join(root, 'error/e.log'), ...inputs,
    },
  });
  const read = (name) => (existsSync(join(root, name)) ? readFileSync(join(root, name), 'utf8') : null);
  return { code: result.status, stdout: result.stdout, stderr: result.stderr, output: read('output'), error: read('error/e.log') };
}

test('a new round gets the commit of the app and the number of the run attempt', () => {
  const result = start();
  assert.deepEqual(result, { code: 0, stdout: 'start: ok\n', stderr: '', output: `run_attempt=2\napp_commit=${APP}\n`, error: null });
});

test('a round that already has a result gives no outputs', () => {
  for (const state of ['caught', 'not_caught', 'infra_fail']) {
    const result = start({ verdict: JSON.stringify({ state, caughtBy: [] }) });
    assert.deepEqual([result.code, result.stdout, result.output], [0, 'round: skipped\n', null]);
  }
});

test('a round with a generated bug asks for it, and its result is in the folder of its mode', () => {
  for (const [MODE, folder] of [['rehearsal', 'rehearsals'], ['live', 'rounds']]) {
    const verdict = JSON.stringify({ state: 'caught', caughtBy: [] });
    assert.equal(start({ inputs: { MODE } }).output, `run_attempt=2\napp_commit=${APP}\ngenerate=yes\n`);
    assert.equal(start({ inputs: { MODE }, verdict, folder }).output, null);
    assert.notEqual(start({ inputs: { MODE }, verdict }).output, null, 'a trial of the same number is another round');
  }
});

test('a damaged stored verdict stops the round, it does not count as no result', () => {
  const result = start({ verdict: 'not json' });
  assert.deepEqual([result.code, result.output], [1, null]);
});

test('invalid inputs stop the round and their value is not in the output', () => {
  const bad = [
    { ROUND_ID: '0' }, { ROUND_ID: '1.5' }, { ROUND_ID: '../1' }, { ROUND_ID: '' }, { ATTEMPT: '0' }, { ATTEMPT: 'x' },
    { SUITE_COMMIT: 'main' }, { SUITE_COMMIT: 'A'.repeat(40) }, { MODE: 'other' }, { MODE: 'toString' }, { MODE: '' }, { GITHUB_RUN_ATTEMPT: '1\nx=1' },
  ];
  for (const inputs of bad) {
    const result = start({ inputs });
    const name = Object.keys(inputs)[0];
    assert.deepEqual([result.code, result.stdout, result.stderr, result.output], [1, 'error: unhandled\n', '', null], name);
    assert.match(result.error, /invalid/);
  }
});

test('the configuration of the suite is read as text, never run', () => {
  const result = start({ config: `${CONFIG}console.log('it runs');\nprocess.exit(9);\n` });
  assert.deepEqual([result.code, result.stdout], [0, 'start: ok\n']);
});

test('the commit of the app must be there exactly once and have 40 characters', () => {
  assert.equal(appCommitOf(CONFIG), APP);
  assert.equal(appCommitOf(CONFIG.replaceAll('\n', '\r\n')), APP);
  const line = CONFIG.split('\n')[1];
  for (const text of ['', CONFIG + CONFIG, CONFIG.replace(APP, 'main'), CONFIG.replace(APP, `${APP}\\nx=1`), `// ${line}`]) {
    assert.throws(() => appCommitOf(text), /APP_COMMIT/);
  }
});
