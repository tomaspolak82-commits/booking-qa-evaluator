// One bug from one model, checked by a model of another family (spec P3, P4 and point 17). Who is asked and in which order, also for
// the review of a round (`review.mjs`);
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
You get the files of one area of the application, a change in one of them and a description: what was changed, in which situation a user runs into it, and the consequence.
Decide from the code whether the change really causes the described consequence in the described situation.
Follow the changed value through all the files.
Answer causes = false when the behaviour stays the same, when the situation cannot happen, when another part of the code prevents the consequence, or when the consequence is different from the described one.
Write reason first: in Czech, at most three sentences, what you found in the code that decides the answer.`;

const text = { type: 'string' };
const object = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const BUG = object({
  file: text,
  original: text,
  replacement: text,
  rationale: object({ change: text, situation: text, consequence: text }),
});
// The reason comes first, so that the model thinks before it decides.
const CHECK = object({ reason: text, causes: { type: 'boolean' } });

export const secretsFromEnv = ({ GENERATOR_PROMPT, OPENROUTER_API_KEY, GEMINI_API_KEY }) => ({
  prompt: GENERATOR_PROMPT,
  keys: { openrouter: OPENROUTER_API_KEY, gemini: GEMINI_API_KEY },
});

// `models` in the order of preference: the first one with the role 'bug' that answers makes the bug, the first one with the
// role 'check' and of another family that answers checks it; those of the company of the maker are asked last. A valid "no" of the checker is final, nobody else is asked.
// A model that does not answer is no used attempt; it is listed in `skipped` as { role, model, reason }. A wrong, empty or
// exhausted key skips the models of its route with the reason 'config_error', the models of the other route are still asked.
// budgetUsd: how much may still be spent. callsLeft: how many requests may still be sent. A model that does not fit is skipped
// with the reason 'budget_stop'; when nobody answers and any model was skipped for it, it is also the kind of the failure,
// because another attempt would end at the same limit. Neither has a default: without them the limits would not hold.
// Returns { mutant, problems, checked, checkReason, costUsd, calls, madeBy, checkedBy, skipped }; madeBy and checkedBy are
// { family, model, version }, calls is the number of the sent requests, also of those that failed. checkReason is what the checker
// wrote, as secret as the bug; null when nobody checked it or the checker gave no reason.
// The bug may be used only when `problems` is empty and `checked` is true. When no model makes a bug, throws ApiError with
// `skipped`. When nobody checks it, the bug would be lost by throwing (R14): `problems` has the kind of the failure,
// 'api_unavailable', 'config_error' or 'budget_stop'.
// earlier: [{ fingerprint, rationale }] of this area, for the model. used: the fingerprints of all the bugs of all areas, only
// for the check by code; it has no default, so that a used bug cannot pass because the caller forgot the list.
// onMade: gets the result as it is before the check, also of a bug that is not valid, so that what was paid for can be stored.
// When it throws, the bug is not checked.
export async function generateMutant({
  models, area, sources, earlier, used, onMade = () => {}, prompt, keys, fetch, limits, budgetUsd, callsLeft,
}) {
  if (!setupWorks({ models, area, sources, earlier, used, onMade, prompt, budgetUsd, callsLeft })) throw new ApiError('config_error', null, 0, []);
  const closed = new Set(); // the routes with a key that does not work
  const skipped = [];
  const problemsOf = (mutant) => mutantProblems({ mutant, area, sources, used });

  const made = await askInTurn({
    models, skipped, closed, keys, fetch, limits, budgetUsd, callsLeft, role: 'bug', schema: BUG, maxTokens: limits.generateTokens,
    readable: (value) => !problemsOf(value).includes('not_an_object'),
    system: `${prompt}\n${ANSWER_RULES}`,
    user: generatorInput(area, sources, earlier),
  });
  const { file, original, replacement, rationale } = made.value;
  const mutant = { file, original, replacement, rationale };
  const { costUsd, calls, by: madeBy } = made;
  const result = { mutant, problems: problemsOf(mutant), checked: false, checkReason: null, costUsd, calls, madeBy, checkedBy: null, skipped };
  await onMade(structuredClone(result));
  if (result.problems.length > 0) return result;

  const rest = { budgetUsd: budgetUsd - costUsd, callsLeft: callsLeft - calls };
  const check = await askChecker({ models, area, sources, mutant, madeBy, closed, keys, fetch, limits, ...rest });
  return { ...result, ...check, costUsd: costUsd + check.costUsd, calls: calls + check.calls, skipped: [...skipped, ...check.skipped] };
}

// Only the check, for a stored bug that nobody has checked yet. Returns { problems, checked, checkReason, costUsd, calls, checkedBy, skipped },
// where costUsd and calls are of the check alone. The keys are tried again, they may have been repaired since the bug was made.
export async function checkMutant({ models, area, sources, mutant, madeBy, keys, fetch, limits, budgetUsd, callsLeft }) {
  const works = modelsWork(models) && restWorks(budgetUsd, callsLeft) && typeof madeBy?.family === 'string' && hasChecker(models, madeBy)
    && Array.isArray(area?.parts) && area.parts.every(({ file }) => Object.hasOwn(sources, file))
    && area.parts.some(({ file }) => file === mutant?.file);
  if (!works) throw new ApiError('config_error', null, 0, []);
  return askChecker({ models, area, sources, mutant, madeBy, closed: new Set(), keys, fetch, limits, budgetUsd, callsLeft });
}

async function askChecker({ models, area, sources, mutant, madeBy, ...request }) {
  const skipped = [];
  const vendor = models.find(({ family }) => family === madeBy.family)?.vendor;
  const others = models.filter(({ family }) => family !== madeBy.family);
  const same = (model) => vendor !== undefined && model.vendor === vendor;
  try {
    const { value, by, costUsd, calls } = await askInTurn({
      models: [...others.filter((model) => !same(model)), ...others.filter(same)],
      ...request, skipped, role: 'check', schema: CHECK, maxTokens: request.limits.checkTokens,
      readable: (answer) => typeof answer?.causes === 'boolean',
      system: CHECK_RULES,
      user: checkerInput(mutant, area, sources),
    });
    const checkReason = typeof value.reason === 'string' && value.reason.trim() !== '' ? value.reason : null;
    return { problems: value.causes ? [] : ['not_confirmed'], checked: true, checkReason, costUsd, calls, checkedBy: by, skipped };
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    return { problems: [error.kind], checked: false, checkReason: null, costUsd: error.costUsd, calls: error.calls, checkedBy: null, skipped };
  }
}

// The most one generateMutant can cost, when every model is asked and none says its price. The instructions and the schema
// have under 10 000 characters. The checker gets the files and the bug, counted as four characters for a token.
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
function setupWorks({ models, area, sources, earlier, used, onMade, prompt, budgetUsd, callsLeft }) {
  if (!restWorks(budgetUsd, callsLeft)) return false;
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

// A rest of money below zero is valid: an earlier call cost more than expected and nothing more may be sent.
const restWorks = (budgetUsd, callsLeft) => Number.isFinite(budgetUsd) && Number.isInteger(callsLeft) && callsLeft >= 0;
const modelsWork = (models) =>
  new Set(models.map(({ id }) => id)).size === models.length && models.every(({ route }) => Object.hasOwn(ROUTES, route));
const hasChecker = (models, maker) => models.some(({ roles, family }) => roles.includes('check') && family !== maker.family);

// Asks the models with the role one after another until one gives a readable answer: { value, by, costUsd, calls }, the price and
// the number of all the calls. When none does, it is a stop of the budget when any model was skipped for it, otherwise an outage,
// unless every model failed because of the setup.
export async function askInTurn({ models, skipped, closed, keys, role, readable, fetch, budgetUsd, callsLeft, ...request }) {
  let costUsd = 0;
  let calls = 0;
  const counted = (...args) => {
    calls += 1;
    return fetch(...args);
  };
  let kind = 'config_error';
  let status = null;
  for (const model of models.filter(({ roles }) => roles.includes(role))) {
    const { id, family, route } = model;
    const key = keys[route];
    if (typeof key !== 'string' || !/^\S+$/.test(key)) closed.add(route); // fetch would report a line break as an outage
    let reason = 'config_error';
    if (!closed.has(route) && calls >= callsLeft) reason = 'budget_stop';
    else if (!closed.has(route)) {
      try {
        const answer = await ROUTES[route]({ ...request, model, name: role, key, fetch: counted, budgetUsd: budgetUsd - costUsd });
        costUsd += answer.costUsd;
        if (readable(answer.value)) return { value: answer.value, by: { family, model: id, version: answer.version }, costUsd, calls };
        reason = 'bad_response';
      } catch (error) {
        if (!(error instanceof ApiError)) throw error;
        costUsd += error.costUsd;
        ({ kind: reason, status } = error);
        if (SAME_FOR_ROUTE.has(status)) closed.add(route);
      }
    }
    if (reason === 'budget_stop') kind = reason;
    else if (reason !== 'config_error' && kind !== 'budget_stop') kind = 'api_unavailable';
    skipped.push({ role, model: id, reason });
  }
  throw new ApiError(kind, status, costUsd, skipped, calls);
}

function generatorInput(area, sources, earlier) {
  const files = area.parts.map(({ file, names }) => {
    const allowed = names.includes('*') ? 'the whole file' : names.join(', ');
    return `=== File ${file} (allowed to change: ${allowed}) ===\n${sources[file]}`;
  });
  return [`Area of the application: ${area.name}`, ...files, `=== Earlier bugs ===\n${JSON.stringify(earlier)}`].join('\n\n');
}

// All the files of the area: a change in one layer may be stopped by another one, and then it is no bug.
function checkerInput({ file, original, replacement, rationale }, area, sources) {
  return [
    ...area.parts.map((part) => `=== File ${part.file}${part.file === file ? ' before the change' : ''} ===\n${sources[part.file]}`),
    `=== Changed file ===\n${file}`,
    `=== Replaced text ===\n${original}`,
    `=== New text ===\n${replacement}`,
    `=== Description ===\nWhat was changed: ${rationale.change}\nSituation: ${rationale.situation}\nConsequence: ${rationale.consequence}`,
  ].join('\n\n');
}
