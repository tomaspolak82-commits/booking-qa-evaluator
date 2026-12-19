// The only place in runner/ allowed to write to the Actions log (A5).
// Only a step name, a status and finite numbers ever reach stdout.
import { writeFileSync } from 'node:fs';

// Lower case only: the marker of the trial bug is in upper case.
const SAFE = /^[a-z0-9_ -]+$/;
// Codes of Node, e.g. ENOENT or ERR_INVALID_ARG_TYPE. Any other code may carry a text from outside.
const NODE_CODE = /^E[A-Z0-9_]+$/;

// A price in USD for the log.
export const rounded = (usd) => Math.round(usd * 1e4) / 1e4;

export function logStep(name, status, numbers = {}) {
  if (typeof name !== 'string' || !SAFE.test(name)) throw new Error('logStep: invalid name');
  if (typeof status !== 'string' || !SAFE.test(status)) throw new Error('logStep: invalid status');
  const parts = [];
  for (const [key, value] of Object.entries(numbers)) {
    if (!SAFE.test(key) || key.includes(' ')) throw new Error('logStep: invalid key');
    if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`logStep: ${key} is not a finite number`);
    parts.push(`${key}=${value}`);
  }
  process.stdout.write(`${name}: ${status}${parts.length ? ' ' + parts.join(' ') : ''}\n`);
}

export async function guard(fn, errorFile) {
  try {
    return await fn();
  } catch (error) {
    const text = error && error.stack ? error.stack : String(error);
    writeFileSync(errorFile, text + '\n', { flag: 'a' });
    const code = error && typeof error.code === 'string' && NODE_CODE.test(error.code) ? error.code : 'unhandled';
    process.stdout.write(`error: ${code}\n`);
    return 1;
  }
}
