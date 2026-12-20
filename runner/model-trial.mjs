// A trial of the models that make bugs: each main model makes one bug in each of five areas (docs/architecture.md, "Zkouška
// modelů"). The only script of the trial with the keys; it reads the app as text and runs nothing of it.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import areas from '../config/areas.json' with { type: 'json' };
import limits from '../config/limits.json' with { type: 'json' };
import models from '../config/models.json' with { type: 'json' };
import { areaProblems } from '../src/areas.js';
import { fingerprintOf } from '../src/fingerprint.js';
import { pickArea } from '../src/pick.js';
import { ApiError, generateMutant, maxCostUsd, secretsFromEnv } from './generate.mjs';
import { guard, logStep, rounded } from './log.mjs';
import { readSources, readTrials } from './read.mjs';

const AREAS = 5;

// sources: { path: text } of the app. stored: the attempts of earlier trials. save: gets { costUsd, attempts } after every
// attempt, so that what was paid for is kept also after a crash. fetch, random and log are replaced in tests.
// An attempt is { id, area, model, madeBy, checkedBy, skipped, mutant, fingerprint, problems, checked, checkReason, costUsd, calls },
// where model is the tried one; another one may have made the bug (madeBy). Returns the exit code: 1 when the trial ended early.
export async function runTrial({ areas, models, limits, sources, stored, prompt, keys, fetch, random, save, log }) {
  const problems = areaProblems(areas, sources);
  if (problems.length > 0) {
    log('areas', 'config_error', { problems: problems.length });
    return 1;
  }
  const picked = [];
  while (picked.length < AREAS) picked.push({ area: pickArea({ areas, history: picked, random }) });

  const main = models.filter(({ backup }) => !backup);
  // Only the main models are tried, so no backup makes a bug.
  const checkers = models.filter(({ backup, roles }) => backup && !roles.includes('bug'));
  const numberOf = (id) => models.findIndex((model) => model.id === id) + 1;
  const attempts = [];
  let costUsd = 0;
  const end = (status) => {
    log('trial', status, { attempts: attempts.length, cost: rounded(costUsd) });
    return status === 'done' ? 0 : 1;
  };

  for (const [i, { area: areaId }] of picked.entries()) {
    const area = areas.find(({ id }) => id === areaId);
    // The second model sees the bug of the first one, so the models take turns in being the first.
    for (const tried of i % 2 === 0 ? main : main.toReversed()) {
      const known = [...stored, ...attempts].filter((bug) => bug.fingerprint !== null);
      const request = {
        models: [tried, ...main.filter((model) => model !== tried), ...checkers],
        area, sources, prompt, limits,
        earlier: earlierBugs(known, areaId),
        used: known.map((bug) => bug.fingerprint),
      };
      if (costUsd + maxCostUsd(request) > limits.budgetUsd) return end('budget_stop');
      const result = await attempt({ ...request, keys, fetch, budgetUsd: limits.budgetUsd - costUsd, callsLeft: limits.roundCalls });
      attempts.push({ id: attempts.length + 1, area: areaId, model: tried.id, ...result });
      costUsd += result.costUsd;
      save({ costUsd, attempts });

      const { madeBy, checkedBy, skipped } = result;
      for (const { role, model, reason } of skipped) log(`skipped ${role}`, reason, { attempt: attempts.length, model: numberOf(model) });
      log(areaId, result.problems.join(' ') || 'ok', {
        attempt: attempts.length,
        tried: numberOf(tried.id),
        ...(madeBy && { made: numberOf(madeBy.model) }),
        ...(checkedBy && { checked: numberOf(checkedBy.model) }),
        cost: rounded(result.costUsd),
      });
      if (result.problems.includes('config_error')) return end('config_error');
    }
  }
  return end('done');
}

async function attempt(request) {
  try {
    const { mutant, ...result } = await generateMutant(request);
    return { ...result, mutant, fingerprint: fingerprintOf(mutant, request.sources) };
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    return {
      problems: [error.kind], checked: false, checkReason: null, costUsd: error.costUsd, calls: error.calls, madeBy: null, checkedBy: null,
      skipped: error.skipped, mutant: null, fingerprint: null,
    };
  }
}

const earlierBugs = (attempts, areaId) =>
  attempts
    .filter(({ area }) => area === areaId)
    .map(({ fingerprint: print, mutant }) => ({ fingerprint: print, rationale: mutant.rationale }));

if (import.meta.main) {
  const { APP_DIR, RUNS_DIR, ATTEMPTS_FILE, ERROR_FILE } = process.env;
  for (const file of [ATTEMPTS_FILE, ERROR_FILE]) mkdirSync(dirname(file), { recursive: true });
  process.exitCode = await guard(
    () =>
      runTrial({
        areas, models, limits,
        sources: readSources(APP_DIR, areas),
        stored: readTrials(RUNS_DIR).flatMap(({ attempts }) => attempts),
        ...secretsFromEnv(process.env),
        fetch: globalThis.fetch,
        random: Math.random,
        save: (state) => writeFileSync(ATTEMPTS_FILE, `${JSON.stringify(state, null, 2)}\n`),
        log: logStep,
      }),
    ERROR_FILE,
  );
}
