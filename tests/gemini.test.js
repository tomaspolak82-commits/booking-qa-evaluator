// The Gemini API called without OpenRouter (step 4b; rules R4 and R19). No test calls a real model.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inspect } from 'node:util';
import { askGemini } from '../runner/gemini.mjs';
import { ApiError } from '../runner/model-call.mjs';
import models from '../config/models.json' with { type: 'json' };
import limits from '../config/limits.json' with { type: 'json' };

const model = models.find(({ id }) => id === 'gemini-flash-latest');
const KEY = 'test-key';
const schema = { type: 'object', properties: { causes: { type: 'boolean' } }, required: ['causes'], additionalProperties: false };
const TOKENS = 1000;
const reply = (body, status = 200) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });

const answer = ({ parts = [{ text: '{"causes": true}' }], finishReason = 'STOP', ...rest } = {}) => ({
  candidates: [{ finishReason, content: { role: 'model', parts } }],
  modelVersion: 'gemini-9-flash',
  usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 20, thoughtsTokenCount: 80, totalTokenCount: 1100 },
  ...rest,
});
const PRICE = (1000 * 2 + 100 * 10) / 1e6;

async function ask(respond, change = {}) {
  const calls = [];
  const fetch = async (url, options) => {
    calls.push({ url, options });
    return respond(options);
  };
  const result = askGemini({ model, system: 'rules', user: 'question', schema, maxTokens: TOKENS, key: KEY, fetch, limits, budgetUsd: limits.roundUsd, ...change });
  return { calls, outcome: await result.catch((error) => error) };
}
const ceiling = ({ options }) => (options.body.length / 2 * 2 + TOKENS * 10) / 1e6;
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} is not ${expected}`);

test('the request has the instructions, the form of the answer and a limit and is not stored; the key is only in the header', async () => {
  const { calls: [{ url, options }] } = await ask(() => reply(answer()));
  assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent');
  assert.equal(options.method, 'POST');
  assert.equal(options.redirect, 'error');
  assert.ok(options.signal instanceof AbortSignal);
  assert.deepEqual(options.headers, { 'x-goog-api-key': KEY, 'Content-Type': 'application/json' });
  assert.ok(!url.includes(KEY) && !options.body.includes(KEY));
  assert.deepEqual(JSON.parse(options.body), {
    systemInstruction: { parts: [{ text: 'rules' }] },
    contents: [{ role: 'user', parts: [{ text: 'question' }] }],
    generationConfig: { maxOutputTokens: TOKENS, responseFormat: { text: { mimeType: 'APPLICATION_JSON', schema } }, thinkingConfig: { thinkingLevel: 'LOW' } },
    store: false,
  });
});

test('a finished answer is read without the thinking, with the version and a price that includes the thinking', async () => {
  const parts = [{ text: 'let me think', thought: true }, { text: '{"causes":' }, { text: ' false}' }];
  const { outcome } = await ask(() => reply(answer({ parts })));
  assert.deepEqual([outcome.value, outcome.version], [{ causes: false }, 'gemini-9-flash']);
  near(outcome.costUsd, PRICE);
});

test('an answer that cannot be used has no value, but its price is kept', async () => {
  const silent = {
    'cut by the limit': answer({ finishReason: 'MAX_TOKENS' }),
    'stopped by a filter': answer({ finishReason: 'SAFETY' }),
    'an unknown reason': answer({ finishReason: 'OTHER' }),
    'no reason': { ...answer(), candidates: [{ content: { parts: [{ text: '{"causes": true}' }] } }] },
    'a refused prompt': answer({ candidates: undefined, promptFeedback: { blockReason: 'PROHIBITED_CONTENT' } }),
    'no candidates': answer({ candidates: [] }),
    'no content': answer({ candidates: [{ finishReason: 'STOP' }] }),
    'parts of another shape': answer({ parts: 'text' }),
    'only thinking': answer({ parts: [{ text: '{"causes": true}', thought: true }] }),
    'an empty part': answer({ parts: [null] }),
    'not JSON': answer({ parts: [{ text: 'no json' }] }),
  };
  for (const [name, body] of Object.entries(silent)) {
    const { outcome } = await ask(() => reply(body));
    assert.equal(outcome.value, null, name);
    near(outcome.costUsd, PRICE);
  }
});

test('a failure is an outage or an error of the setup', async () => {
  const kinds = { 400: 'config_error', 401: 'config_error', 403: 'config_error', 404: 'config_error', 429: 'api_unavailable', 500: 'api_unavailable', 503: 'api_unavailable' };
  for (const [code, kind] of Object.entries(kinds)) {
    const status = Number(code);
    const { outcome, calls } = await ask(() => reply({ error: { code: status, message: 'x', status: 'X' } }, status));
    assert.ok(outcome instanceof ApiError);
    assert.deepEqual([outcome.kind, outcome.status], [kind, status]);
    near(outcome.costUsd, [429, 503].includes(status) ? 0 : ceiling(calls[0]));
  }
});

test('R19 generator-cost-always-recorded: a timeout and an answer that breaks off cost the highest possible price', async () => {
  const slow = (options) => new Promise((resolve, reject) => {
    const hold = setTimeout(() => {}, 5000); // the timer of AbortSignal does not keep the process alive
    options.signal.addEventListener('abort', () => {
      clearTimeout(hold);
      reject(options.signal.reason);
    });
  });
  for (const respond of [slow, () => reply('{"candidates": [')]) {
    const { outcome, calls } = await ask(respond, { limits: { ...limits, timeoutMs: 20 } });
    assert.deepEqual([outcome.kind, outcome.status], ['api_unavailable', null]);
    near(outcome.costUsd, ceiling(calls[0]));
  }
});

test('R19 generator-cost-always-recorded: without usable counts the highest possible price is used', async () => {
  for (const usageMetadata of [undefined, null, {}, { promptTokenCount: 5 }, { totalTokenCount: 5 }, { promptTokenCount: 5, totalTokenCount: 4 }, { promptTokenCount: '5', totalTokenCount: 9 }]) {
    const { outcome, calls } = await ask(() => reply(answer({ usageMetadata })));
    assert.deepEqual(outcome.value, { causes: true });
    near(outcome.costUsd, ceiling(calls[0]));
  }
});

test('a missing count of the thinking does not make the price lower', async () => {
  const { outcome } = await ask(() => reply(answer({ usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 20, totalTokenCount: 1100 } })));
  near(outcome.costUsd, PRICE);
});

test('too much text is refused before the call', async () => {
  const { outcome, calls } = await ask(() => reply(answer()), { limits: { ...limits, inputChars: 10 } });
  assert.deepEqual([outcome.kind, outcome.costUsd, calls.length], ['config_error', 0, 0]);
});

test('R4: no error carries the prompt, the key, the answer or the message of the service', async () => {
  const MARK = 'MARKER-7f3a';
  const noisy = { ...answer({ parts: [{ text: MARK }], modelVersion: `${MARK} x` }), error: { code: 400, message: MARK, status: MARK, details: [{ reason: MARK }] } };
  const failing = [
    () => reply(noisy, 400),
    () => reply(noisy),
    () => reply(MARK, 503),
    () => reply(MARK),
    () => { throw new TypeError(MARK, { cause: new Error(MARK) }); },
  ];
  for (const [i, respond] of failing.entries()) {
    const { outcome } = await ask(respond, { system: MARK, user: MARK, key: `${MARK}-key` });
    assert.ok(outcome instanceof ApiError, `answer ${i}`);
    assert.ok(!inspect(outcome, { depth: 10, showHidden: true }).includes(MARK), `answer ${i}`);
  }
});
