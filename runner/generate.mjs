// One bug from one model, checked by the other model (spec P3, P4 and point 17). The only file that calls OpenRouter (A3).
import { apiFailure } from '../src/api-failure.js';
import { partRanges } from '../src/areas.js';
import { mutantProblems } from '../src/mutant.js';

const ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions';

// The code 403 covers a wrong key and also a model that refuses to answer; another model may help with the second one.
const NO_ANSWER = new Set(['refusal', 'content_policy_violation', 'max_tokens_exceeded']);

// These concern the key, so another model would fail in the same way. 400 and 404 may concern one model or its new version.
const SAME_FOR_ALL = new Set([401, 402, 403]);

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

// Says only what kind of failure it is, its code and the price: the text of the service may contain the prompt or the bug.
export class ApiError extends Error {
  constructor(kind, status, costUsd) {
    super(`${kind}, status ${status}, cost ${costUsd} USD`);
    this.name = 'ApiError';
    this.kind = kind;
    this.status = status;
    this.costUsd = costUsd;
  }
}

export const secretsFromEnv = ({ GENERATOR_PROMPT, OPENROUTER_API_KEY }) => ({ prompt: GENERATOR_PROMPT, key: OPENROUTER_API_KEY });

// `models` in the order of preference: the first one that answers makes the bug, the first of the others that answers
// checks it. A model that does not answer is no used attempt; it is listed in `skipped` as { role, model, reason }.
// Returns { mutant, problems, checked, costUsd, madeBy, checkedBy, skipped }; madeBy and checkedBy are { model, version }.
// The bug may be used only when `problems` is empty. When no model makes a bug, throws ApiError. When nobody checks it,
// the bug would be lost by throwing (R14): `problems` has the kind of the failure, 'api_unavailable' or 'config_error'.
export async function generateMutant({ models, area, sources, earlier, prompt, key, fetch, limits }) {
  if (!setupWorks({ models, area, sources, prompt, key })) throw new ApiError('config_error', null, 0);
  const skipped = [];
  const used = earlier.map((bug) => bug.fingerprint);
  const problemsOf = (mutant) => mutantProblems({ mutant, area, sources, used });

  const made = await askInTurn({
    models, skipped, role: 'bug', key, fetch, limits, schema: BUG, maxTokens: limits.generateTokens,
    readable: (value) => !problemsOf(value).includes('not_an_object'),
    system: `${prompt}\n${ANSWER_RULES}`,
    user: generatorInput(area, sources, earlier),
  });
  const { file, original, replacement, rationale } = made.value;
  const mutant = { file, original, replacement, rationale };
  const result = { mutant, checked: false, costUsd: made.costUsd, madeBy: made.by, checkedBy: null, skipped };
  const problems = problemsOf(mutant);
  if (problems.length > 0) return { ...result, problems };

  try {
    const check = await askInTurn({
      models: models.filter(({ id }) => id !== made.by.model), skipped, role: 'check', key, fetch, limits, schema: CHECK,
      maxTokens: limits.checkTokens,
      readable: (value) => typeof value?.causes === 'boolean',
      system: CHECK_RULES,
      user: checkerInput(mutant, sources[file]),
    });
    const costUsd = made.costUsd + check.costUsd;
    return { ...result, problems: check.value.causes ? [] : ['not_confirmed'], checked: true, costUsd, checkedBy: check.by };
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    return { ...result, problems: [error.kind], costUsd: made.costUsd + error.costUsd };
  }
}

// Checked before the first call, so that a mistake in the setup costs nothing.
function setupWorks({ models, area, sources, prompt, key }) {
  if (models.length < 2 || new Set(models.map(({ id }) => id)).size !== models.length) return false;
  if (typeof prompt !== 'string' || prompt.trim() === '') return false;
  if (typeof key !== 'string' || !/^\S+$/.test(key)) return false; // fetch would report a line break as an outage
  try {
    for (const { file, names } of area.parts) partRanges(sources[file], names);
    return true;
  } catch {
    return false;
  }
}

// Asks the models one after another until one gives a readable answer: { value, by, costUsd }, the price of all the calls.
// When none does, it is an outage, unless every model failed because of the setup.
async function askInTurn({ models, skipped, role, readable, ...request }) {
  let costUsd = 0;
  let kind = 'config_error';
  let status = null;
  for (const model of models) {
    let reason = 'bad_response';
    try {
      const answer = await ask({ ...request, model, name: role });
      costUsd += answer.costUsd;
      if (readable(answer.value)) return { value: answer.value, by: { model: model.id, version: answer.version }, costUsd };
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      costUsd += error.costUsd;
      ({ kind: reason, status } = error);
      if (SAME_FOR_ALL.has(status)) throw new ApiError(reason, status, costUsd);
    }
    if (reason !== 'config_error') kind = 'api_unavailable';
    skipped.push({ role, model: model.id, reason });
  }
  throw new ApiError(kind, status, costUsd);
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

// One call: { value, version, costUsd }, where an unreadable answer has the value null. A failed call throws ApiError.
// `version` is the model behind the name of the family, null when the service does not say it.
async function ask({ model, system, user, name, schema, maxTokens, key, fetch, limits }) {
  const body = JSON.stringify({
    model: model.id,
    messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
    max_tokens: maxTokens,
    response_format: { type: 'json_schema', json_schema: { name, strict: true, schema } },
    provider: { only: model.providers, zdr: true, data_collection: 'deny', require_parameters: true, max_price: model.maxPrice },
  });
  if (body.length > limits.inputChars) throw new ApiError('config_error', null, 0);
  // The most the call can cost (R19), counting two characters of the input as a token.
  const ceiling = ((body.length / 2) * model.maxPrice.prompt + maxTokens * model.maxPrice.completion) / 1e6;

  const { status, answer } = await send({ body, key, fetch, timeoutMs: limits.timeoutMs });
  const cost = answer?.usage?.cost;
  const costUsd = Number.isFinite(cost) && cost >= 0 ? cost : ceiling;
  const choice = answer?.choices?.[0];
  // A failure of the provider may come with the status 200 and its code in the body.
  const error = answer?.error ?? choice?.error;
  const version = typeof answer?.model === 'string' && /^[\w~.:/-]{1,100}$/.test(answer.model) ? answer.model : null;
  if (NO_ANSWER.has(error?.metadata?.error_type)) return { value: null, version, costUsd };
  if (error || status !== 200) {
    const code = status === 200 ? Number(error.code) : status;
    throw new ApiError(apiFailure(code), code, costUsd);
  }
  return { value: choice?.finish_reason === 'stop' ? parsed(choice.message?.content) : null, version, costUsd };
}

// The status is null when no whole answer came. An error page that is not JSON keeps its status.
async function send({ body, key, fetch, timeoutMs }) {
  let status = null;
  try {
    const response = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body,
      redirect: 'error', // a redirect would send the prompt to another address
      signal: AbortSignal.timeout(timeoutMs),
    });
    status = response.status;
    return { status, answer: await response.json() };
  } catch {
    return { status: status === 200 ? null : status, answer: null };
  }
}

function parsed(content) {
  try {
    return JSON.parse(content);
  } catch {
    return null;
  }
}
