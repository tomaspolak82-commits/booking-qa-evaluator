// After the status of a round: sends all live rounds to publish-rounds.yml of the public repository (docs/architecture.md, "Zápis na stránku").
// The same rounds sent again make no commit there, so a failed publishing is repaired by the next one.
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { conclusionOf, newestRound } from '../src/plan-round.js';
import { LIVE_RUN } from '../src/site-data.js';
import { github } from './github.mjs';
import { guard, logStep } from './log.mjs';

const PUBLIC = 'tomaspolak82-commits/booking-qa-evaluator';

// Only the public fields (R4); src/site-data.js checks them once more on the other side. runs: see github.mjs.
export const publishInput = ({ status, runs }) => ({
  rounds: status.rounds.map(({ round, state, tested, costUsd, review }) => ({ round, state, tested, costUsd, review })),
  runs: runs.filter(({ title }) => LIVE_RUN.test(title))
    .map(({ title, conclusion, startedAt, updatedAt }) => ({ displayTitle: title, conclusion, startedAt, updatedAt })),
});

// hub reads the private repository, publisher starts the workflow of the public one; null: there is no token for it yet.
export async function sendRounds({ hub, publisher, repo }) {
  if (publisher === null) {
    logStep('publish', 'off - no token');
    return 0;
  }
  const runs = await hub.runsOf(repo, 'round.yml');
  const last = newestRound(runs.filter(({ status }) => status === 'completed'));
  // A text of a bug may be in the logs (R4): nothing more gets out until a person has looked at it.
  if (last === null || conclusionOf(await hub.jobs(repo, last.id), 'log-check') !== 'success') {
    logStep('publish', 'waits for a clean log-check');
    return 0;
  }
  const data = publishInput({ status: await hub.status(repo), runs });
  await publisher.start(PUBLIC, 'publish-rounds.yml', { data: JSON.stringify(data) });
  logStep('publish', 'sent', { rounds: data.rounds.length });
  return 0;
}

if (import.meta.main) {
  const { GITHUB_API_URL: api, GITHUB_REPOSITORY, GITHUB_TOKEN, PUBLISH_TOKEN, ERROR_FILE } = process.env;
  const { fetch } = globalThis;
  mkdirSync(dirname(ERROR_FILE), { recursive: true });
  process.exitCode = await guard(
    () =>
      sendRounds({
        hub: github({ api, token: GITHUB_TOKEN, fetch }),
        publisher: PUBLISH_TOKEN ? github({ api, token: PUBLISH_TOKEN, fetch }) : null,
        repo: GITHUB_REPOSITORY,
      }),
    ERROR_FILE,
  );
}
