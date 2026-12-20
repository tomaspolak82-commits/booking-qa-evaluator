// One bug from one model, checked by a model of another family (spec P3, P4 and point 17). Who is asked and in which order;
// the calls themselves are in `openrouter.mjs` and `gemini.mjs`. The only file with the names of the secrets (A3).
import { partRanges } from '../src/areas.js';
import { mutantProblems } from '../src/mutant.js';
import { askGemini } from './gemini.mjs';
import { ApiError, priceOf } from './model-call.mjs';
import { askOpenRouter } from './openrouter.mjs';

export { ApiError };

const ROUTES = { openrouter: askOpenRouter, gemini: askGemini };

// These concern the key, so the other models of the same route would fail in the same way. 400 and 404 may concern one model
// or its new version.
const SAME_FOR_ROUTE = new Set([401, 402, 403]);

// Added to the secret prompt: only how to answer.
const ANSWER_RULES = `
Answer with one bug as a replacement of one piece of text in one file:
- file: the path of one of the files below.
- original: the replaced text, copied exactly from the file. It must be in the file exactly once, so quote enough of it, but no more than needed.
- replacement: the new text. Change only the parts of the file that are listed as allowed. The file must still parse.
- rationale: in Czech, for a person who does not program. change = what was changed, situation = who runs into it and what they are doing, consequence = what happens to them.
The bug must differ from all the earlier bugs, also in its idea.`;

const CHECK_RULES = `You check one change of a web application for bookings.
You get a file, a change in it and a description: what was changed, in which situation a user runs into it, and the consequence.
Decide from the code whether the change really causes the described consequence in the described situation.
Answer causes = false when the behaviour stays the same, when the situation cannot happen, or when the consequence is different from the described one.`;

const text = { type: 'string' };
const object = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const BUG = object({
  file: text,
  original: text,
  replacement: text,
  rationale: object({ change: text, situation: text, consequence: text }),
});
const CHECK = object({ causes: { type: 'boolean' } });

export const secretsFromEnv = ({ GENERATOR_PROMPT, OPENROUTER_API_KEY, GEMINI_API_KEY }) => ({
  prompt: GENERATOR_PROMPT,
  keys: { openrouter: OPENROUTER_API_KEY, gemini: GEMINI_API_KEY },
});

// `models` in the order of preference: the first one with the role 'bug' that answers makes the bug, the first one with the
// role 'check' and of another family that answers checks it. A valid "no" of the checker is final, nobody else is asked.
// A model that does not answer is no used attempt; it is listed in `skipped` as { role, model, reason }. A wrong, empty or
// exhausted key skips the models of its route with the reason 'config_error', the models of the other route are still asked.
// Returns { mutant, problems, checked, costUsd, madeBy, checkedBy, skipped }; madeBy and checkedBy are { family, model, version }.
// The bug may be used only when `problems` is empty and `checked` is true. When no model makes a bug, throws ApiError with
// `skipped`. When nobody checks it, the bug would be lost by throwing (R14): `problems` has the kind of the failure,
// 'api_unavailable' or 'config_error'.
// earlier: [{ fingerprint, rationale }] of this area, for the model. used: the fingerprints of all the bugs of all areas, only
// for the check by code; it has no default, so that a used bug cannot pass because the caller forgot the list.
// onMade: gets the result as it is before the check, also of a bug that is not valid, so that what was paid for can be stored.
// When it throws, the bug is not checked.
export async function generateMutant({ models, area, sources, earlier, used, onMade = () => {}, prompt, keys, fetch, limits }) {
  if (!setupWorks({ models, area, sources, earlier, used, onMade, prompt })) throw new ApiError('config_error', null, 0, []);
  const closed = new Set(); // the routes with a key that does not work
  const skipped = [];
  const problemsOf = (mutant) => mutantProblems({ mutant, area, sources, used });

  const made = await askInTurn({
    models, skipped, closed, keys, fetch, limits, role: 'bug', schema: BUG, maxTokens: limits.generateTokens,
    readable: (value) => !problemsOf(value).includes('not_an_object'),
    system: `${prompt}\n${ANSWER_RULES}`,
    user: generatorInput(area, sources, earlier),
  });
  const { file, original, replacement, rationale } = made.value;
  const mutant = { file, original, replacement, rationale };
  const result = { mutant, problems: problemsOf(mutant), checked: false, costUsd: made.costUsd, madeBy: made.by, checkedBy: null, skipped };
  await onMade(structuredClone(result));
  if (result.problems.length > 0) return result;

  const check = await askChecker({ models, sources, mutant, madeBy: made.by, closed, keys, fetch, limits });
  return { ...result, ...check, costUsd: made.costUsd + check.costUsd, skipped: [...skipped, ...check.skipped] };
}

// Only the check, for a stored bug that nobody has checked yet. Returns { problems, checked, costUsd, checkedBy, skipped }, where
// costUsd is the price of the check alone. The keys are tried again, they may have been repaired since the bug was made.
export async function checkMutant({ models, sources, mutant, madeBy, keys, fetch, limits }) {
  const works = modelsWork(models) && typeof madeBy?.family === 'string' && hasChecker(models, madeBy)
    && typeof mutant?.file === 'string' && Object.hasOwn(sources, mutant.file);
  if (!works) throw new ApiError('config_error', null, 0, []);
  return askChecker({ models, sources, mutant, madeBy, closed: new Set(), keys, fetch, limits });
}

async function askChecker({ models, sources, mutant, madeBy, closed, keys, fetch, limits }) {
  const skipped = [];
  try {
    const { value, by, costUsd } = await askInTurn({
      models: models.filter(({ family }) => family !== madeBy.family),
      skipped, closed, keys, fetch, limits, role: 'check', schema: CHECK, maxTokens: limits.checkTokens,
      readable: (answer) => typeof answer?.causes === 'boolean',
      system: CHECK_RULES,
      user: checkerInput(mutant, sources[mutant.file]),
    });
    return { problems: value.causes ? [] : ['not_confirmed'], checked: true, costUsd, checkedBy: by, skipped };
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    return { problems: [error.kind], checked: false, costUsd: error.costUsd, checkedBy: null, skipped };
  }
}

// The most one generateMutant can cost, when every model is asked and none says its price. The instructions and the schema
// have under 10 000 characters. The checker gets one of the files and the bug, counted as four characters for a token.
export function maxCostUsd({ models, area, sources, earlier, prompt, limits }) {
  const files = area.parts.map(({ file }) => sources[file]);
  const given = JSON.stringify([prompt, area, files, JSON.stringify(earlier)]).length + 10_000;
  const cost = (role, chars, tokens) =>
    models
      .filter(({ roles }) => roles.includes(role))
      .reduce((sum, { maxPrice }) => sum + priceOf(Math.min(chars, limits.inputChars) / 2, tokens, maxPrice), 0);
  return cost('bug', given, limits.generateTokens) + cost('check', given + limits.generateTokens * 4, limits.checkTokens);
}

// Checked before the first call, so that a mistake in the setup costs nothing.
function setupWorks({ models, area, sources, earlier, used, onMade, prompt }) {
  if (!modelsWork(models) || !models.some((model) => model.roles.includes('bug') && hasChecker(models, model))) return false;
  if (!Array.isArray(earlier) || !Array.isArray(used) || typeof onMade !== 'function') return false;
  if (typeof prompt !== 'string' || prompt.trim() === '') return false;
  try {
    for (const { file, names } of area.parts) partRanges(sources[file], names);
    return true;
  } catch {
    return false;
  }
}

const modelsWork = (models) =>
  new Set(models.map(({ id }) => id)).size === models.length && models.every(({ route }) => Object.hasOwn(ROUTES, route));
const hasChecker = (models, maker) => models.some(({ roles, family }) => roles.includes('check') && family !== maker.family);

// Asks the models with the role one after another until one gives a readable answer: { value, by, costUsd }, the price of all
// the calls. When none does, it is an outage, unless every model failed because of the setup.
async function askInTurn({ models, skipped, closed, keys, role, readable, ...request }) {
  let costUsd = 0;
  let kind = 'config_error';
  let status = null;
  for (const model of models.filter(({ roles }) => roles.includes(role))) {
    const { id, family, route } = model;
    const key = keys[route];
    if (typeof key !== 'string' || !/^\S+$/.test(key)) closed.add(route); // fetch would report a line break as an outage
    let reason = 'config_error';
    if (!closed.has(route)) {
      try {
        const answer = await ROUTES[route]({ ...request, model, name: role, key });
        costUsd += answer.costUsd;
        if (readable(answer.value)) return { value: answer.value, by: { family, model: id, version: answer.version }, costUsd };
        reason = 'bad_response';
      } catch (error) {
        if (!(error instanceof ApiError)) throw error;
        costUsd += error.costUsd;
        ({ kind: reason, status } = error);
        if (SAME_FOR_ROUTE.has(status)) closed.add(route);
      }
    }
    if (reason !== 'config_error') kind = 'api_unavailable';
    skipped.push({ role, model: id, reason });
  }
  throw new ApiError(kind, status, costUsd, skipped);
}

function generatorInput(area, sources, earlier) {
  const files = area.parts.map(({ file, names }) => {
    const allowed = names.includes('*') ? 'the whole file' : names.join(', ');
    return `=== File ${file} (allowed to change: ${allowed}) ===\n${sources[file]}`;
  });
  return [`Area of the application: ${area.name}`, ...files, `=== Earlier bugs ===\n${JSON.stringify(earlier)}`].join('\n\n');
}

function checkerInput({ file, original, replacement, rationale }, fileText) {
  return [
    `=== File ${file} before the change ===\n${fileText}`,
    `=== Replaced text ===\n${original}`,
    `=== New text ===\n${replacement}`,
    `=== Description ===\nWhat was changed: ${rationale.change}\nSituation: ${rationale.situation}\nConsequence: ${rationale.consequence}`,
  ].join('\n\n');
}
