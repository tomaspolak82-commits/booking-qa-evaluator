// Writes the rounds to the public page (docs/architecture.md, "Zápis na stránku"): takes the input `data` of publish-rounds.yml, checks it and
// writes site/data/rounds.json. The input is read from the file of the event, because GitHub prints the environment of a step to the log.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { publishedRows, siteFile } from '../src/site-data.js';
import { guard, logStep } from './log.mjs';

// The message of JSON.parse repeats a part of the text.
function parsed(text) {
  try {
    return JSON.parse(text);
  } catch {
    throw new Error('the input is not JSON');
  }
}

export function publishRounds({ eventFile, roundsFile }) {
  const { inputs } = JSON.parse(readFileSync(eventFile, 'utf8'));
  const previous = JSON.parse(readFileSync(roundsFile, 'utf8')).rounds;
  const rows = publishedRows({ data: parsed(inputs?.data), previous });
  writeFileSync(roundsFile, siteFile(rows));
  logStep('publish', 'ok', { rounds: rows.length, added: rows.length - previous.length });
  return 0;
}

if (import.meta.main) {
  const { GITHUB_EVENT_PATH, ROUNDS_FILE, ERROR_FILE } = process.env;
  mkdirSync(dirname(ERROR_FILE), { recursive: true });
  process.exitCode = await guard(() => publishRounds({ eventFile: GITHUB_EVENT_PATH, roundsFile: ROUNDS_FILE }), ERROR_FILE);
}
