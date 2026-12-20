import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const MARKER = 'QA-TRIAL-MARKER-5c1e';
const child = fileURLToPath(new URL('./fixtures/exec-child.mjs', import.meta.url));
const logModule = new URL('../runner/log.mjs', import.meta.url).href;

function tmpFile(name) {
  return join(mkdtempSync(join(tmpdir(), 'evaluator-')), name);
}

function runChild(mode, env = process.env) {
  const logFile = tmpFile('child.log');
  const out = spawnSync(process.execPath, [child, logFile, mode ?? ''], { encoding: 'utf8', env });
  return { out, logFile };
}

test('exec: child output goes to the log file, not to the parent output', () => {
  const { out, logFile } = runChild();
  assert.equal(out.status, 0);
  assert.ok(!out.stdout.includes(MARKER), 'marker leaked to stdout');
  assert.ok(!out.stderr.includes(MARKER), 'marker leaked to stderr');
  const log = readFileSync(logFile, 'utf8');
  assert.equal(log.split(MARKER).length - 1, 2);
  const result = JSON.parse(out.stdout);
  assert.equal(result.code, 0);
  assert.equal(typeof result.durationMs, 'number');
});

test('exec: child never sees the files that change the job and the folders of the round', () => {
  const env = { ...process.env, GITHUB_STEP_SUMMARY: 's', GITHUB_OUTPUT: 'o', GITHUB_ENV: 'e', GITHUB_PATH: 'p', OUT_DIR: 'x', SUITE_DIR: 'x', CANDIDATES_FILE: 'x' };
  const { out, logFile } = runChild('env', env);
  assert.equal(out.status, 0);
  const seen = JSON.parse(readFileSync(logFile, 'utf8').trim());
  assert.deepEqual(seen, { s: null, o: null, e: null, p: null, out: null, suite: null, bugs: null });
});

test('exec: non-zero exit code is returned, not thrown', () => {
  const { out } = runChild('fail');
  assert.equal(out.status, 0);
  assert.equal(JSON.parse(out.stdout).code, 3);
});

test('exec: missing program returns code null and error, details only in log file', () => {
  const { out, logFile } = runChild('missing');
  assert.equal(out.status, 0);
  const result = JSON.parse(out.stdout);
  assert.equal(result.code, null);
  assert.equal(result.error, 'ENOENT');
  assert.ok(readFileSync(logFile, 'utf8').includes('definitely-not-a-program-5c1e'));
});

test('exec: a child over the time limit is stopped with everything it started', async () => {
  const { out, logFile } = runChild('timeout');
  const result = JSON.parse(out.stdout);
  assert.equal(result.code, null);
  assert.equal(result.error, 'timeout');
  assert.ok(result.durationMs < 3000);
  await new Promise((resolve) => setTimeout(resolve, 3500));
  assert.equal(readFileSync(logFile, 'utf8').includes('late'), false);
});

test('exec: a running child is stopped by the signal, one that ended before keeps its code', async () => {
  const { out } = runChild('stopped');
  const { stopped, ended } = JSON.parse(out.stdout);
  assert.deepEqual([stopped.code, stopped.error, stopped.durationMs < 5000], [null, 'stopped', true]);
  assert.equal(ended.code, 0);
});

function runScript(code) {
  return spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8' });
}

test('logStep: writes one line with name, status and numbers', () => {
  const out = runScript(`import { logStep } from '${logModule}'; logStep('run 1', 'ok', { tests: 12, minutes: 7.5 });`);
  assert.equal(out.status, 0);
  assert.equal(out.stdout, 'run 1: ok tests=12 minutes=7.5\n');
});

test('logStep: text instead of a number throws and prints nothing', () => {
  const out = runScript(`import { logStep } from '${logModule}'; try { logStep('run', 'ok', { tests: '${MARKER}' }); } catch { process.exit(7); }`);
  assert.equal(out.status, 7);
  assert.equal(out.stdout, '');
});

test('logStep: unsafe name or status throws', () => {
  const out = runScript([
    `import { logStep } from '${logModule}';`,
    `const cases = [['x: y', 'ok'], ['run', '${MARKER}'], ['${MARKER}', 'ok'], ['run', 'ok\\nleak']];`,
    'let n = 0;',
    'for (const [a, b] of cases) { try { logStep(a, b); } catch { n++; } }',
    'process.exit(n);',
  ].join('\n'));
  assert.equal(out.status, 4);
  assert.equal(out.stdout, '');
});

test('guard: unhandled error goes to the file, log gets only the code', () => {
  const errorFile = tmpFile('error.log');
  const out = runScript(`import { guard } from '${logModule}'; const code = await guard(() => { throw new Error('${MARKER}'); }, ${JSON.stringify(errorFile)}); process.exit(code);`);
  assert.equal(out.status, 1);
  assert.equal(out.stdout, 'error: unhandled\n');
  assert.ok(!out.stderr.includes(MARKER));
  assert.ok(existsSync(errorFile));
  assert.ok(readFileSync(errorFile, 'utf8').includes(MARKER));
});

test('guard: a code that is not a code of Node is not logged', () => {
  for (const code of [MARKER, 'SOME_TEXT']) {
    const errorFile = tmpFile('error.log');
    const out = runScript([
      `import { guard } from '${logModule}';`,
      `const e = new Error('x'); e.code = '${code}';`,
      `process.exit(await guard(async () => { throw e; }, ${JSON.stringify(errorFile)}));`,
    ].join('\n'));
    assert.equal(out.status, 1);
    assert.equal(out.stdout, 'error: unhandled\n');
  }
});

test('guard: error.code is logged when present', () => {
  const errorFile = tmpFile('error.log');
  const out = runScript([
    `import { guard } from '${logModule}';`,
    `const e = new Error('${MARKER}'); e.code = 'ENOENT';`,
    `process.exit(await guard(async () => { throw e; }, ${JSON.stringify(errorFile)}));`,
  ].join('\n'));
  assert.equal(out.status, 1);
  assert.equal(out.stdout, 'error: ENOENT\n');
});
