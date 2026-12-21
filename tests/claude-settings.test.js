// A11: sessions of this repo must not read round data of the private runs repo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const settingsUrl = new URL('../.claude/settings.json', import.meta.url);

const PATTERNS = [
  'gh api *booking-qa-evaluator-runs/contents/rounds*',
  'gh api *booking-qa-evaluator-runs/contents/ledger.json*',
  'gh api *booking-qa-evaluator-runs/contents/summaries*',
  'gh api *booking-qa-evaluator-runs/git/*',
  'gh api *booking-qa-evaluator-runs/issues*',
  'gh issue *booking-qa-evaluator-runs*',
  'git clone *booking-qa-evaluator-runs*',
  'gh repo clone *booking-qa-evaluator-runs*',
  // R21: trials of the generator are as blind as live rounds.
  'gh api *booking-qa-evaluator-runs/contents/model-trials*',
  'gh api *booking-qa-evaluator-runs/contents/rehearsals*',
  // The same content by another way: a diff of a commit, an archive, an artifact.
  'gh api *booking-qa-evaluator-runs/commits*',
  'gh api *booking-qa-evaluator-runs/compare*',
  'gh api *booking-qa-evaluator-runs/tarball*',
  'gh api *booking-qa-evaluator-runs/zipball*',
  'gh api *booking-qa-evaluator-runs/actions/artifacts*',
  'gh api *booking-qa-evaluator-runs/actions/runs/*/artifacts*',
  // For every repository: the command may name it only behind a switch.
  'gh run download *',
  // Logs of the runs: a leak that log-check finds would be there. The switch may be before or after the repository.
  'gh *booking-qa-evaluator-runs*--log*',
  'gh *--log*booking-qa-evaluator-runs*',
  'gh api *booking-qa-evaluator-runs/actions/*/logs*',
  // Ways around the paths above, for every repository: no session here needs them.
  'gh api *graphql*',
  'gh search *',
  'gh auth token*',
  'gh auth status *-t*',
  // The content of the repository by git without a clone.
  'git *fetch*booking-qa-evaluator-runs*',
  'git *pull*booking-qa-evaluator-runs*',
  'git *remote*booking-qa-evaluator-runs*',
  'git *archive*booking-qa-evaluator-runs*',
  // Data of the runs of n8n and its tables.
  '*/api/v1/executions*',
  '*/api/v1/data-tables*',
];

test('.claude/settings.json is valid JSON with a deny list', () => {
  const settings = JSON.parse(readFileSync(settingsUrl, 'utf8'));
  assert.ok(Array.isArray(settings.permissions?.deny));
});

test('.claude/settings.json denies every A11 rule for Bash and PowerShell', () => {
  const deny = JSON.parse(readFileSync(settingsUrl, 'utf8')).permissions.deny;
  for (const tool of ['Bash', 'PowerShell']) {
    for (const pattern of PATTERNS) assert.ok(deny.includes(`${tool}(${pattern})`), `missing ${tool}(${pattern})`);
  }
});

test('.claude/settings.json has no allow rules that could widen access', () => {
  const settings = JSON.parse(readFileSync(settingsUrl, 'utf8'));
  assert.deepEqual(settings.permissions.allow ?? [], []);
});
