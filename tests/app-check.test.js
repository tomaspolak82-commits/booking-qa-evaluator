// The check of the app before the tests with real processes and a real port; only Next.js is replaced by a small script. The rest
// of its behaviour is in tests/round.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chooseBug, isUp } from '../runner/app-check.mjs';
import { run } from '../runner/exec.mjs';

// build fails for an app with BUILD-FAILS; start answers like /api/health of the app, ends at once for START-FAILS and
// answers 503 for SICK.
const NEXT = `
const { mkdirSync, readFileSync } = require('node:fs');
const app = readFileSync('app.txt', 'utf8');
if (process.argv[2] === 'build') mkdirSync('.next');
if (process.argv[2] === 'build') process.exit(app.includes('BUILD-FAILS') ? 1 : 0);
if (app.includes('START-FAILS') || !process.env.DATABASE_URL) process.exit(1);
const [port, host] = [process.argv[4], process.argv[6]];
const server = require('node:http').createServer((request, response) => {
  response.statusCode = request.url !== '/api/health' ? 404 : app.includes('SICK') ? 503 : 200;
  response.end();
});
server.listen(Number(port), host);
if (app.includes('SICK')) setTimeout(() => process.exit(1), 1500);
`;

test('the first bug with which the app really builds and answers is chosen, every server is stopped', async () => {
  const app = mkdtempSync(join(tmpdir(), 'evaluator-app-'));
  mkdirSync(join(app, 'node_modules/next/dist/bin'), { recursive: true });
  writeFileSync(join(app, 'node_modules/next/dist/bin/next'), NEXT);
  writeFileSync(join(app, 'app.txt'), 'clean');
  const saved = [];
  const candidates = ['BUILD-FAILS', 'START-FAILS', 'SICK', 'good'].map((replacement, i) => ({ number: i + 1, file: 'app.txt', original: 'clean', replacement }));
  const result = await chooseBug({
    candidates, attemptsLeft: false, app, env: process.env, serverEnv: { ...process.env, DATABASE_URL: 'x' }, logFile: join(app, 'check.log'),
    exec: run, isUp, wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)), save: (failed) => saved.push(structuredClone(failed)),
  });
  assert.equal(result.bug?.number, 4);
  assert.deepEqual(saved.at(-1), [
    { number: 1, problem: 'build_failed' }, { number: 2, problem: 'start_failed' }, { number: 3, problem: 'start_failed' },
  ]);
  assert.equal(readFileSync(join(app, 'app.txt'), 'utf8'), 'clean');
  assert.equal(existsSync(join(app, '.next')), false, 'a build with a bug was left');
  assert.equal(await isUp('http://127.0.0.1:3199/api/health'), false, 'a server was left running');
});
