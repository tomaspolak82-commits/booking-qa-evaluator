// Asks every model once in each of its roles, so that a wrong key, a refused schema or a missing model is found before it is
// needed: the backups are otherwise called only during an outage. Everything sent is invented here, nothing is stored.
// The role review has its own check, which looks also at what the model answers (review-check.mjs).
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import limits from '../config/limits.json' with { type: 'json' };
import models from '../config/models.json' with { type: 'json' };
import { ApiError, generateMutant, secretsFromEnv } from './generate.mjs';
import { guard, logStep, rounded } from './log.mjs';

const FILE = 'src/garden.ts';
const REQUEST = {
  area: { id: 'watering', name: 'Zalévání', parts: [{ file: FILE, names: ['needsWater'] }], coreScenarios: ['US-01'] },
  sources: { [FILE]: 'export function needsWater(daysWithoutRain: number) {\n  return daysWithoutRain > 3;\n}\n' },
  earlier: [],
  used: [],
  prompt: 'The code decides when a garden needs water. Make one small bug in it that a gardener would notice.',
};
const READY = {
  bug: {
    file: FILE,
    original: 'daysWithoutRain > 3',
    replacement: 'daysWithoutRain > 30',
    rationale: {
      change: 'Zahrada se hlásí o vodu až po 30 dnech bez deště místo po 3.',
      situation: 'Zahradník se po týdnu bez deště podívá, jestli má zalévat.',
      consequence: 'Dozví se, že zalévat nemusí, a záhon uschne.',
    },
  },
  check: { reason: 'Podmínka se změnila z 3 na 30 dní, záhon se proto zalévá pozdě.', causes: true },
};
const OTHER = { bug: 'check', check: 'bug' };
const STAND_IN = 'stand-in';

// Logs one line for each role and a sum: answered=1 when the model answered in the right form, whatever it said; http is the
// code of the service, missing when no answer came. Returns the exit code, 1 when any model did not answer.
export async function checkModels({ models, limits, keys, fetch, log }) {
  const results = [];
  const spent = () => results.reduce((sum, { costUsd }) => sum + costUsd, 0);
  for (const [i, model] of models.entries()) {
    for (const role of model.roles.filter((name) => Object.hasOwn(OTHER, name))) {
      const { code, answered, http, costUsd } = await ask({ model, role, limits, keys, fetch, budgetUsd: limits.budgetUsd - spent() });
      results.push({ answered, costUsd });
      log(`role ${role}`, code, { model: i + 1, answered: Number(answered), ...(http !== null && { http }), cost: rounded(costUsd) });
    }
  }
  const answered = results.filter((result) => result.answered).length;
  const cost = rounded(spent());
  log('model-check', answered === results.length ? 'done' : 'failed', { roles: results.length, answered, cost });
  return answered === results.length ? 0 : 1;
}

async function ask({ model, role, limits, keys, fetch, budgetUsd }) {
  let http = null;
  // The other role is played by a ready answer, so only the call of the checked model goes out. It is on the same route:
  // a key missing for another service must not be blamed on this model.
  const partner = { id: STAND_IN, family: STAND_IN, route: model.route, roles: [OTHER[role]], effort: 'low', providers: [], maxPrice: { prompt: 0, completion: 0 } };
  const watched = async (url, options) => {
    if (url.includes(`/${STAND_IN}:`) || JSON.parse(options.body).model === STAND_IN) return readyAnswer(READY[OTHER[role]]);
    const response = await fetch(url, options);
    http = response.status;
    return response;
  };
  try {
    const result = await generateMutant({
      ...REQUEST, models: [{ ...model, roles: [role] }, partner], limits, keys, fetch: watched, budgetUsd, callsLeft: limits.roundCalls,
    });
    const by = role === 'bug' ? result.madeBy : result.checkedBy;
    return { code: result.problems.join(' ') || 'ok', answered: by?.model === model.id, http, costUsd: result.costUsd };
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    return { code: error.kind, answered: false, http, costUsd: error.costUsd };
  }
}

// In the forms of both services at once; each reads only its own fields.
function readyAnswer(value) {
  const text = JSON.stringify(value);
  return Response.json({
    choices: [{ finish_reason: 'stop', message: { content: text } }],
    usage: { cost: 0 },
    candidates: [{ finishReason: 'STOP', content: { parts: [{ text }] } }],
    usageMetadata: { promptTokenCount: 0, totalTokenCount: 0 },
  });
}

if (import.meta.main) {
  const { ERROR_FILE } = process.env;
  mkdirSync(dirname(ERROR_FILE), { recursive: true });
  process.exitCode = await guard(
    () => checkModels({ models, limits, keys: secretsFromEnv(process.env).keys, fetch: globalThis.fetch, log: logStep }),
    ERROR_FILE,
  );
}
