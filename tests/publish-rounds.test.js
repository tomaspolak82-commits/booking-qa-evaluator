// The script of publish-rounds.yml (spec P10, R4): the input comes in the file of the event and the log has only counts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { siteFile } from '../src/site-data.js';

const script = fileURLToPath(new URL('../runner/publish-rounds.mjs', import.meta.url));
const MARKER = 'SECRET-OF-THE-TEST-7c';
const PAGE = siteFile([{ round: 1, date: '2026-12-20', state: 'caught', costUsd: 0.1, minutes: 18, review: { realistic: true, agrees: true } }]);
const round = (n, state, change = {}) => ({ round: n, state, tested: true, costUsd: 0.1, review: null, ...change });
const run = (n, change = {}) =>
  ({ displayTitle: `Round ${n} (live), attempt 1`, conclusion: 'success', startedAt: '2026-12-20T10:00:00Z', updatedAt: '2026-12-20T10:18:00Z', ...change });

function publish(data) {
  const folder = mkdtempSync(join(tmpdir(), 'publish-'));
  const [event, rounds, error] = ['event.json', 'rounds.json', 'error.log'].map((name) => join(folder, name));
  writeFileSync(event, JSON.stringify({ inputs: { data: typeof data === 'string' ? data : JSON.stringify(data) } }));
  writeFileSync(rounds, PAGE);
  const { status, stdout, stderr } = spawnSync(process.execPath, [script], {
    encoding: 'utf8', env: { ...process.env, GITHUB_EVENT_PATH: event, ROUNDS_FILE: rounds, ERROR_FILE: error },
  });
  return { status, stdout, stderr, page: readFileSync(rounds, 'utf8'), error: () => readFileSync(error, 'utf8') };
}

test('a new round gets to the page and the log has only counts', () => {
  const { status, stdout, page } = publish({ rounds: [round(1, 'caught'), round(2, 'not_caught')], runs: [run(1), run(2)] });
  assert.equal(status, 0);
  assert.equal(stdout, 'publish: ok rounds=2 added=1\n');
  assert.deepEqual(JSON.parse(page).rounds.map(({ round: n, state, review }) => [n, state, review !== undefined]), [[1, 'caught', true], [2, 'not_caught', false]]);
});

test('the same data leave the file byte by byte the same', () => {
  const { status, page } = publish({ rounds: [round(1, 'caught')], runs: [run(1)] });
  assert.equal(status, 0);
  assert.equal(page, PAGE);
});

test('a refused input leaves the page as it was and its text is nowhere', () => {
  const good = { rounds: [round(1, 'caught')], runs: [run(1)] };
  for (const data of [
    MARKER,
    `{"rounds": ${MARKER}`,
    { ...good, note: MARKER },
    { ...good, rounds: [round(1, MARKER)] },
    { ...good, rounds: [round(1, 'caught', { review: { by: 'ai', confirmed: true, reason: MARKER } })] },
    { ...good, runs: [run(1, { displayTitle: MARKER })] },
    { rounds: [round(2, 'caught')], runs: [run(2)] },
  ]) {
    const { status, stdout, stderr, page, error } = publish(data);
    assert.equal(status, 1);
    assert.equal(page, PAGE);
    assert.equal(stdout, 'error: unhandled\n');
    assert.ok(![stdout, stderr, error()].join().includes(MARKER));
  }
});
