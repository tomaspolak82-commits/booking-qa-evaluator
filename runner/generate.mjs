// One bug from one model, checked by the other model (spec P3, P4 and point 17). The only file that calls OpenRouter (A3).
import { apiFailure } from '../src/api-failure.js';
import { partRanges } from '../src/areas.js';
import { mutantProblems } from '../src/mutant.js';

const ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions';

// The code 403 covers a wrong key and also a model that refuses to answer; another attempt may help with the second one.
const NO_ANSWER = new Set(['refusal', 'content_policy_violation', 'max_tokens_exceeded']);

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

// { mutant, problems, checked, costUsd }: the bug may be used only when `problems` is empty; `checked` says that the other
// model gave a readable answer. A failed call for the bug throws ApiError. A failed call for the check does not, the bug
// would be lost (R14): its kind ('api_unavailable' or 'config_error') is in `problems`.
export async function generateMutant({ model, checker, area, sources, earlier, prompt, key, fetch, limits }) {
  if (!setupWorks({ model, checker, area, sources, prompt, key })) throw new ApiError('config_error', null, 0);

  const made = await ask({
    model, key, fetch, limits, name: 'bug', schema: BUG, maxTokens: limits.generateTokens,
    system: `${prompt}\n${ANSWER_RULES}`,
    user: generatorInput(area, sources, earlier),
  });
  const { costUsd } = made;
  const used = earlier.map((bug) => bug.fingerprint);
  const problems = mutantProblems({ mutant: made.value, area, sources, used });
  if (problems.includes('not_an_object')) return { mutant: null, problems: ['bad_response'], checked: false, costUsd };

  const { file, original, replacement, rationale } = made.value;
  const mutant = { file, original, replacement, rationale };
  if (problems.length > 0) return { mutant, problems, checked: false, costUsd };

  const check = await confirm({ mutant, fileText: sources[file], checker, key, fetch, limits });
  return { mutant, problems: check.problems, checked: check.checked, costUsd: costUsd + check.costUsd };
}

// Checked before the first call, so that a mistake in the setup costs nothing.
function setupWorks({ model, checker, area, sources, prompt, key }) {
  if (model.id === checker.id) return false;
  if (typeof prompt !== 'string' || prompt.trim() === '') return false;
  if (typeof key !== 'string' || !/^\S+$/.test(key)) return false; // fetch would report a line break as an outage
  try {
    for (const { file, names } of area.parts) partRanges(sources[file], names);
    return true;
  } catch {
    return false;
  }
}

function generatorInput(area, sources, earlier) {
  const files = area.parts.map(({ file, names }) => {
    const allowed = names.includes('*') ? 'the whole file' : names.join(', ');
    return `=== File ${file} (allowed to change: ${allowed}) ===\n${sources[file]}`;
  });
  return [`Area of the application: ${area.name}`, ...files, `=== Earlier bugs ===\n${JSON.stringify(earlier)}`].join('\n\n');
}

async function confirm({ mutant, fileText, checker, key, fetch, limits }) {
  const { file, original, replacement, rationale } = mutant;
  let answer;
  try {
    answer = await ask({
      model: checker, key, fetch, limits, name: 'check', schema: CHECK, maxTokens: limits.checkTokens,
      system: CHECK_RULES,
      user: [
        `=== File ${file} before the change ===\n${fileText}`,
        `=== Replaced text ===\n${original}`,
        `=== New text ===\n${replacement}`,
        `=== Description ===\nWhat was changed: ${rationale.change}\nSituation: ${rationale.situation}\nConsequence: ${rationale.consequence}`,
      ].join('\n\n'),
    });
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    return { problems: [error.kind], checked: false, costUsd: error.costUsd };
  }
  const { value, costUsd } = answer;
  if (typeof value?.causes !== 'boolean') return { problems: ['check_failed'], checked: false, costUsd };
  return { problems: value.causes ? [] : ['not_confirmed'], checked: true, costUsd };
}

// One call: { value, costUsd }, where an unreadable answer has the value null. A failed call throws ApiError.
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
  if (NO_ANSWER.has(error?.metadata?.error_type)) return { value: null, costUsd };
  if (error || status !== 200) {
    const code = status === 200 ? Number(error.code) : status;
    throw new ApiError(apiFailure(code), code, costUsd);
  }
  return { value: choice?.finish_reason === 'stop' ? parsed(choice.message?.content) : null, costUsd };
}

// The status is null when no whole answer came. An error page that is not JSON keeps its status.
async function send({ body, key, fetch, timeoutMs }) {
  let status = null;
  try {
    const response = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body,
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
