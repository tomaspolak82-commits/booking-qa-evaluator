// One call of a model, the same for every service: the limits, the price, the failures. The services differ in `openrouter.mjs` and `gemini.mjs`.
import { apiFailure } from '../src/api-failure.js';

// Says only what kind of failure it is, its code and the price: the text of the service may contain the prompt or the bug.
// `skipped` lists the models that did not answer, [{ role, model, reason }]; null when it is not known who was asked.
// `calls` is how many requests were sent; an error of one call leaves it at 0, they are counted in `generate.mjs`.
export class ApiError extends Error {
  constructor(kind, status, costUsd, skipped = null, calls = 0) {
    super(`${kind}, status ${status}, cost ${costUsd} USD`);
    this.name = 'ApiError';
    this.kind = kind;
    this.status = status;
    this.costUsd = costUsd;
    this.skipped = skipped;
    this.calls = calls;
  }
}

// The service refused the call before the model worked. Google bills no 4xx or 5xx answer (Gemini API, Billing),
// OpenRouter no answer that ended with an error (Zero Completion Insurance); both read on 2026-12-20. Only these
// two codes are counted as free, after the others the model may have worked.
const NOT_BILLED = [429, 503];

// Returns { value, version, costUsd }, where an unreadable answer has the value null. A failed call throws ApiError.
// A call that could cost more than `budgetUsd` is not sent and throws the kind 'budget_stop'.
// `version` is the model behind the name of the family, null when the service does not say it.
// `read` takes what the service answered (null when nothing readable came) and returns { text, version, costUsd, error, refused }:
// text only from a finished answer, costUsd undefined when the service does not say it, error with the code of the failure.
export async function callModel({ url, headers, body, maxTokens, maxPrice, read, fetch, limits, budgetUsd }) {
  const sent = JSON.stringify(body);
  if (sent.length > limits.inputChars) throw new ApiError('config_error', null, 0);
  // The most the call can cost (R19), counting two characters of the input as a token.
  const ceiling = priceOf(sent.length / 2, maxTokens, maxPrice);
  if (!(ceiling <= budgetUsd)) throw new ApiError('budget_stop', null, 0); // also when the budget is missing

  const { status, answer } = await send({ url, headers, body: sent, fetch, timeoutMs: limits.timeoutMs });
  const { text, version: name, costUsd: cost, error, refused } = read(answer);
  const unknown = NOT_BILLED.includes(status) ? 0 : ceiling;
  const costUsd = Number.isFinite(cost) && cost >= 0 ? cost : unknown;
  const version = typeof name === 'string' && /^[\w~.:/-]{1,100}$/.test(name) ? name : null;
  if (refused) return { value: null, version, costUsd };
  if (error || status !== 200) {
    const code = status === 200 ? Number(error.code) : status;
    throw new ApiError(apiFailure(code), code, costUsd);
  }
  return { value: parsed(text), version, costUsd };
}

// Prices are in USD for a million tokens.
export const priceOf = (input, output, { prompt, completion }) => (input * prompt + output * completion) / 1e6;

// The status is null when no whole answer came. An error page that is not JSON keeps its status.
async function send({ url, headers, body, fetch, timeoutMs }) {
  let status = null;
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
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

function parsed(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
