// A call of a model through OpenRouter. The only file with its address (A3).
import { callModel } from './model-call.mjs';

const ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions';

// The code 403 covers a wrong key and also a model that refuses to answer; another model may help with the second one.
const NO_ANSWER = new Set(['refusal', 'content_policy_violation', 'max_tokens_exceeded']);

export const askOpenRouter = ({ model, system, user, name, schema, maxTokens, key, fetch, limits, budgetUsd }) =>
  callModel({
    url: ENDPOINT,
    headers: { Authorization: `Bearer ${key}` },
    body: {
      model: model.id,
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
      max_tokens: maxTokens, // the thinking counts too
      reasoning: { effort: model.effort },
      response_format: { type: 'json_schema', json_schema: { name, strict: true, schema } },
      provider: { only: model.providers, zdr: true, data_collection: 'deny', require_parameters: true, max_price: model.maxPrice },
    },
    maxTokens,
    maxPrice: model.maxPrice,
    read,
    fetch,
    limits,
    budgetUsd,
  });

function read(answer) {
  const choice = answer?.choices?.[0];
  // A failure of the provider may come with the status 200 and its code in the body.
  const error = answer?.error ?? choice?.error;
  return {
    text: choice?.finish_reason === 'stop' ? choice.message?.content : null,
    version: answer?.model,
    costUsd: answer?.usage?.cost,
    error,
    refused: NO_ANSWER.has(error?.metadata?.error_type),
  };
}
