// A call of a model of Google without a middleman, for the time when OpenRouter does not work. The only file with its address (A3).
// No tools of Google: its search would store the text for 30 days.
import { callModel, priceOf } from './model-call.mjs';

const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';

export const askGemini = ({ model, system, user, schema, maxTokens, key, fetch, limits, budgetUsd }) =>
  callModel({
    url: `${ENDPOINT}/${model.id}:generateContent`,
    headers: { 'x-goog-api-key': key }, // never in the address, which may be logged
    body: {
      store: false, // has precedence over the logging of the project, which Google turns on by default
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: user }] }],
      generationConfig: {
        maxOutputTokens: maxTokens,
        thinkingConfig: { thinkingLevel: model.effort.toUpperCase() },
        responseFormat: { text: { mimeType: 'APPLICATION_JSON', schema } },
      },
    },
    maxTokens,
    maxPrice: model.maxPrice,
    read: (answer) => read(answer, model.maxPrice),
    fetch,
    limits,
    budgetUsd,
  });

// A refused prompt has no candidates, a refused or cut answer has another finishReason than STOP.
function read(answer, maxPrice) {
  const candidate = answer?.candidates?.[0];
  const parts = candidate?.finishReason === 'STOP' ? candidate.content?.parts : null;
  return {
    text: Array.isArray(parts) ? parts.filter((part) => part?.thought !== true).map((part) => part?.text ?? '').join('') : null,
    version: answer?.modelVersion,
    costUsd: cost(answer?.usageMetadata, maxPrice),
    error: answer?.error,
  };
}

// The service does not say the price, so it is counted from the highest one. Everything that is not the prompt is paid as
// the output, also the thinking. Without the counts it is undefined and the highest possible price is used.
function cost(usage, maxPrice) {
  const { promptTokenCount: input, totalTokenCount: total } = usage ?? {};
  if (!Number.isInteger(input) || !Number.isInteger(total) || input < 0 || total < input) return undefined;
  return priceOf(input, total - input, maxPrice);
}
