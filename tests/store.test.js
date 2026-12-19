// Storing the record of a round: only known files, and a damaged result never gets to the private repository.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../runner/store.mjs', import.meta.url));
const MARKER = 'QA-TRIAL-MARKER-5c1e';
const COMMIT = 'a'.repeat(40);
const VERDICT = { state: 'caught', caughtBy: ['b'] };
const SUMMARY = {
  round: 1, date: '2026-12-19', area: 'trial', suiteCommit: COMMIT, suiteDate: '2026-12-18', state: 'caught', costUsd: 0, minutes: 14,
};
const UNFINISHED = { state: 'infra_fail', caughtBy: [] };

function store(files) {
  const root = mkdtempSync(join(tmpdir(), 'evaluator-store-'));
  mkdirSync(join(root, 'out'));
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, 'out', name)), { recursive: true });
    writeFileSync(join(root, 'out', name), typeof content === 'string' ? content : JSON.stringify(content));
  }
  const to = join(root, 'runs/trials/1');
  const result = spawnSync(process.execPath, [script], {
    encoding: 'utf8',
    env: {
      ...process.env, ROUND_ID: '1', SUITE_COMMIT: COMMIT, FROM_DIR: join(root, 'out'), TO_DIR: to, ERROR_FILE: join(root, 'error/e.log'),
    },
  });
  assert.ok(!(result.stdout + result.stderr).includes(MARKER), 'the marker leaked to the output');
  const entries = existsSync(to) ? readdirSync(to, { recursive: true, withFileTypes: true }) : [];
  const stored = entries.filter((entry) => entry.isFile()).map((entry) => entry.name).sort();
  const json = (name) => (existsSync(join(to, name)) ? JSON.parse(readFileSync(join(to, name), 'utf8')) : null);
  return { code: result.status, output: result.stdout, stored, verdict: json('verdict.json'), summary: json('summary.json') };
}

test('a whole record is stored', () => {
  const names = ['baseline-record.json', 'baseline-result.json', 'mutant-record.json', 'mutant-result.json'];
  const logs = ['setup', 'suite-date', 'error', 'baseline', 'mutant', 'baseline-build', 'mutant-build'].map((name) => `logs/${name}.log`);
  const others = Object.fromEntries([...names, ...logs].map((name) => [name, MARKER]));
  const result = store({ 'verdict.json': VERDICT, 'summary.json': SUMMARY, ...others });
  assert.equal(result.code, 0, result.output);
  assert.equal(result.stored.length, 13);
  assert.deepEqual([result.verdict, result.summary], [VERDICT, SUMMARY]);
});

test('a failed preparation stores the attempt and no verdict, so the round may run again', () => {
  const result = store({ 'attempts/2.json': { state: 'infra_fail', step: 'database' }, 'logs/setup.log': 'x' });
  assert.deepEqual([result.code, result.stored], [0, ['2.json', 'setup.log']]);
});

test('an unknown file is refused and the rest is stored', () => {
  for (const name of [`${MARKER}.txt`, 'logs/other.log', 'attempts/x.json', '.github/workflows/x.yml']) {
    const result = store({ 'verdict.json': VERDICT, 'summary.json': SUMMARY, [name]: MARKER });
    assert.deepEqual([result.code, result.stored], [1, ['summary.json', 'verdict.json']], name);
    assert.deepEqual(result.verdict, VERDICT);
  }
});

test('a damaged verdict or summary is never stored; the round ends as infra_fail, so no test runs twice', () => {
  const damaged = [
    { 'verdict.json': { state: 'caught', caughtBy: ['b'], note: MARKER }, 'summary.json': SUMMARY },
    { 'verdict.json': { state: 'caught', caughtBy: [] }, 'summary.json': SUMMARY },
    { 'verdict.json': { state: 'not_caught', caughtBy: ['b'] }, 'summary.json': { ...SUMMARY, state: 'not_caught' } },
    { 'verdict.json': { state: 'caught', caughtBy: [1] }, 'summary.json': SUMMARY },
    { 'verdict.json': { state: MARKER, caughtBy: [] }, 'summary.json': SUMMARY },
    { 'verdict.json': MARKER, 'summary.json': SUMMARY },
    { 'verdict.json': 'null', 'summary.json': SUMMARY },
    { 'verdict.json': VERDICT },
    { 'summary.json': SUMMARY },
    { 'verdict.json': VERDICT, 'summary.json': { ...SUMMARY, area: MARKER } },
    { 'verdict.json': VERDICT, 'summary.json': { ...SUMMARY, note: MARKER } },
    { 'verdict.json': VERDICT, 'summary.json': { ...SUMMARY, state: 'not_caught' } },
    { 'verdict.json': VERDICT, 'summary.json': { ...SUMMARY, round: 2 } },
    { 'verdict.json': VERDICT, 'summary.json': { ...SUMMARY, suiteCommit: 'b'.repeat(40) } },
  ];
  damaged.forEach((files, i) => {
    const result = store(files);
    assert.deepEqual([result.code, result.verdict, result.summary], [1, UNFINISHED, null], `case ${i}`);
  });
});
