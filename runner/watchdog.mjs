// The check from outside (docs/architecture.md, "n8n"): fails when the last round on the page is older than MAX_DAYS, also when n8n
// is down. GitHub then sends a mail about the failed run.
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { daysSinceLastRound } from '../src/site-data.js';
import { guard, logStep } from './log.mjs';

export function watch({ roundsFile, maxDays, now }) {
  if (!/^\d{1,3}$/.test(maxDays ?? '')) throw new Error('MAX_DAYS is not a whole number from 0');
  const limit = Number(maxDays);
  const days = daysSinceLastRound(JSON.parse(readFileSync(roundsFile, 'utf8')).rounds, now);
  const isOld = days > limit;
  logStep('watchdog', isOld ? 'too old' : 'ok', { days, limit });
  return isOld ? 1 : 0;
}

if (import.meta.main) {
  const { ROUNDS_FILE, MAX_DAYS, ERROR_FILE } = process.env;
  mkdirSync(dirname(ERROR_FILE), { recursive: true });
  process.exitCode = await guard(() => watch({ roundsFile: ROUNDS_FILE, maxDays: MAX_DAYS, now: new Date().toISOString() }), ERROR_FILE);
}
