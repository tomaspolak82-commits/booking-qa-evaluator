// After a live round: writes site/data/rounds.json from status.json and the list of runs of the private repository.
// Reads only what a session may read (docs/architecture.md, A11). Run: node scripts/update-site-data.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { siteFile, siteRows } from '../src/site-data.js';

const REPO = 'tomaspolak82-commits/booking-qa-evaluator-runs';
const FILE = new URL('../site/data/rounds.json', import.meta.url);
const gh = (...args) => JSON.parse(execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 1 << 24 }));

const status = gh('api', `repos/${REPO}/contents/status.json`, '-H', 'Accept: application/vnd.github.raw+json');
const runs = gh('run', 'list', '-R', REPO, '-w', 'round.yml', '-L', '500', '--json', 'displayTitle,conclusion,startedAt,updatedAt');
const previous = JSON.parse(readFileSync(FILE, 'utf8')).rounds;
const { rows, waiting } = siteRows({ status, runs, previous });
writeFileSync(FILE, siteFile(rows));
console.log(`rounds on the page: ${rows.length}${waiting.length ? `; without a result yet: ${waiting.join(', ')}` : ''}`);
