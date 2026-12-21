// The check from outside (watchdog.yml, spec P7): a page without a new round for too long fails the run.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../runner/watchdog.mjs', import.meta.url));
const pragueDay = (time) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Prague' }).format(time);

function watch({ rounds, maxDays }) {
  const folder = mkdtempSync(join(tmpdir(), 'watchdog-'));
  const file = join(folder, 'rounds.json');
  writeFileSync(file, JSON.stringify({ rounds }));
  return spawnSync(process.execPath, [script], { encoding: 'utf8', env: { ...process.env, ROUNDS_FILE: file, MAX_DAYS: maxDays, ERROR_FILE: join(folder, 'error.log') } });
}
// 36 hours ago is one or two days ago in Prague, whatever the time of the test.
const rounds = [{ round: 1, date: pragueDay(Date.now() - 36 * 3_600_000) }];

test('a recent round is all right and an old one fails', () => {
  const recent = watch({ rounds, maxDays: '5' });
  assert.equal(recent.status, 0);
  assert.match(recent.stdout, /^watchdog: ok days=[12] limit=5\n$/);
  const old = watch({ rounds, maxDays: '0' });
  assert.equal(old.status, 1);
  assert.match(old.stdout, /^watchdog: too old days=[12] limit=0\n$/);
});

test('what cannot be read is never all right', () => {
  for (const input of [{ rounds: [], maxDays: '5' }, { rounds: [{ round: 1 }], maxDays: '5' }, { rounds, maxDays: '' }, { rounds, maxDays: 'five' }, { rounds, maxDays: '-1' }]) {
    assert.equal(watch(input).status, 1, JSON.stringify(input));
  }
});
