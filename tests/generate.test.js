// One bug from one model and its check by the other (spec P3, P4, P12; points 16 and 17; rules R18 and R19).
// No test calls a real model. The code in these tests is invented; none of it comes from the application.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inspect } from 'node:util';
import { ApiError, generateMutant, secretsFromEnv } from '../runner/generate.mjs';
import { fingerprint } from '../src/fingerprint.js';
import models from '../config/models.json' with { type: 'json' };
import limits from '../config/limits.json' with { type: 'json' };

const FILE = 'src/garden.ts';
const GARDEN = `export function water(days: number) {
  return days > 3;
}

export function prune(age: number) {
  return age > 2;
}
`;
const sources = { [FILE]: GARDEN, 'src/shed.ts': 'export const shed = 1;\n' };
const area = { id: 'watering', name: 'Zalévání', parts: [{ file: FILE, names: ['water'] }], coreScenarios: ['US-01'] };
const rationale = { change: 'a later day', situation: 'a gardener waters', consequence: 'the bed is dry' };
const bug = { file: FILE, original: 'days > 3', replacement: 'days > 4', rationale };
const [model, second] = models;
const KEY = 'test-key';
const PROMPT = 'the prompt of the test';

const chat = (value, { cost = 0.01, finish = 'stop', version = 'google/gemini-9' } = {}) => ({
  model: version,
  choices: [{ finish_reason: finish, message: { content: typeof value === 'string' ? value : JSON.stringify(value) } }],
  usage: { cost },
});
const reply = (body, status = 200) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
const yes = () => reply(chat({ causes: true }, { cost: 0.002, version: 'deepseek/deepseek-9' }));

// Answers the calls in turn: a function makes the response (or throws). Keeps what was asked.
function fake(...answers) {
  const calls = [];
  const fetch = async (url, options) => {
    calls.push({ url, options, body: JSON.parse(options.body) });
    const answer = answers[calls.length - 1];
    assert.ok(answer, 'a call nobody expected');
    return answer(options);
  };
  return { fetch, calls };
}

const run = (fetch, change = {}) =>
  generateMutant({ models, area, sources, earlier: [], prompt: PROMPT, key: KEY, fetch, limits, ...change });

async function failure(promise) {
  try {
    await promise;
  } catch (error) {
    assert.ok(error instanceof ApiError, inspect(error));
    return error;
  }
  return assert.fail('no error was thrown');
}

const ceiling = (call, { maxPrice }, tokens) => (call.options.body.length / 2 * maxPrice.prompt + tokens * maxPrice.completion) / 1e6;
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} is not ${expected}`);

// --- What is asked ---------------------------------------------------------

test('both calls use the approved providers only, without storing data, with a limit of price, tokens and time', async () => {
  const { fetch, calls } = fake(() => reply(chat(bug)), yes);
  await run(fetch);
  assert.equal(calls.length, 2);
  for (const [i, [asked, tokens]] of [[model, limits.generateTokens], [second, limits.checkTokens]].entries()) {
    const { url, options, body } = calls[i];
    assert.equal(url, 'https://openrouter.ai/api/v1/chat/completions');
    assert.equal(options.method, 'POST');
    assert.equal(options.headers.Authorization, `Bearer ${KEY}`);
    assert.ok(options.signal instanceof AbortSignal);
    assert.equal(options.redirect, 'error');
    assert.ok(!options.body.includes(KEY), 'the key is only in the header');
    assert.equal(body.model, asked.id);
    assert.equal(body.max_tokens, tokens);
    assert.equal(body.stream, undefined);
    assert.deepEqual(body.provider, {
      only: asked.providers,
      zdr: true,
      data_collection: 'deny',
      require_parameters: true,
      max_price: asked.maxPrice,
    });
    assert.equal(body.response_format.type, 'json_schema');
    assert.equal(body.response_format.json_schema.strict, true);
  }
});

test('the generator gets the prompt, the area with the allowed names, its files and the earlier bugs', async () => {
  const earlier = [{ fingerprint: 'src/garden.ts\n-old\n+new', rationale: { ...rationale, change: 'an earlier change' } }];
  const { fetch, calls } = fake(() => reply(chat(bug)), yes);
  await run(fetch, { earlier });
  const [system, user] = calls[0].body.messages;
  assert.equal(system.role, 'system');
  assert.ok(system.content.startsWith(PROMPT));
  for (const text of [area.name, FILE, 'water', GARDEN, 'an earlier change', JSON.stringify(earlier[0].fingerprint)]) {
    assert.ok(user.content.includes(text), text);
  }
  assert.ok(!user.content.includes('src/shed.ts'), 'a file of another area');
});

test('the checker gets the change, the rationale and the file, not the prompt of the generator', async () => {
  const { fetch, calls } = fake(() => reply(chat(bug)), yes);
  await run(fetch);
  const text = calls[1].body.messages.map(({ content }) => content).join('\n');
  for (const part of [FILE, bug.original, bug.replacement, GARDEN, ...Object.values(rationale)]) assert.ok(text.includes(part), part);
  assert.ok(!calls[1].options.body.includes(PROMPT));
});

// --- Answers ---------------------------------------------------------------

const MADE = { model: model.id, version: 'google/gemini-9' };
const CHECKED = { model: second.id, version: 'deepseek/deepseek-9' };
const refusal = (status = 403) => () =>
  reply({ error: { code: 403, message: 'x', metadata: { error_type: 'refusal' } }, usage: { cost: 0.01 } }, status);
const down = (status) => () => reply({ error: { code: status, message: 'x' } }, status);

test('a valid bug that the other model confirmed, with the versions that answered', async () => {
  const { costUsd, ...result } = await run(fake(() => reply(chat(bug)), yes).fetch);
  assert.deepEqual(result, { mutant: bug, problems: [], checked: true, madeBy: MADE, checkedBy: CHECKED, skipped: [] });
  near(costUsd, 0.012);
});

test('a bug that is not valid is not checked by the other model', async () => {
  for (const [change, code] of [[{ original: 'age > 2', replacement: 'age > 3' }, 'outside_part'], [{ rationale: { ...rationale, change: '' } }, 'rationale_missing']]) {
    const result = await run(fake(() => reply(chat({ ...bug, ...change }))).fetch);
    assert.deepEqual([result.mutant, result.problems, result.checked, result.costUsd], [{ ...bug, ...change }, [code], false, 0.01]);
  }
});

test('a bug that was already used is refused', async () => {
  const earlier = [{ fingerprint: fingerprint(FILE, GARDEN, GARDEN.replace('days > 3', 'days > 4')), rationale }];
  assert.deepEqual((await run(fake(() => reply(chat(bug))).fetch, { earlier })).problems, ['already_used']);
});

test('the other model says that the bug does not do what it promises', async () => {
  const result = await run(fake(() => reply(chat(bug)), () => reply(chat({ causes: false }))).fetch);
  assert.deepEqual([result.mutant, result.problems, result.checked], [bug, ['not_confirmed'], true]);
});

// --- A model that does not answer is never a used attempt -----------------------

const third = { id: '~test/third-latest', providers: ['test'], maxPrice: { prompt: 1, completion: 5 } };
const SILENT = {
  'not JSON': () => reply(chat('no json here')),
  'cut by the limit': () => reply(chat(bug, { finish: 'length' })),
  'stopped by a filter': () => reply(chat(bug, { finish: 'content_filter' })),
  'another shape': () => reply(chat({ bug })),
  'null': () => reply(chat('null')),
  'no text': () => reply({ choices: [{ finish_reason: 'stop', message: { content: null } }], usage: { cost: 0.01 } }),
  'no choices': () => reply({ choices: [], usage: { cost: 0.01 } }),
  'refused': refusal(),
  'refused with the status 200': refusal(200),
  'down': down(503),
  'the model is gone': down(404),
  'the model refuses the form of the request': down(400),
};

test('when a model does not answer, the next one makes the bug and another one checks it', async () => {
  for (const [name, silent] of Object.entries(SILENT)) {
    const { fetch, calls } = fake(silent, () => reply(chat(bug)), yes);
    const result = await run(fetch, { models: [model, second, third] });
    assert.deepEqual(result.problems, [], name);
    assert.equal(result.madeBy.model, second.id, name);
    assert.equal(result.checkedBy.model, model.id, name);
    assert.deepEqual(result.skipped.map(({ role, model: id }) => [role, id]), [['bug', model.id]], name);
    assert.deepEqual(calls.map(({ body }) => body.model), [model.id, second.id, model.id], name);
    assert.ok(result.costUsd >= 0.022 - 1e-9, name);
  }
});

test('when the checker does not answer, the next one checks, never the one that made the bug', async () => {
  for (const [name, silent] of Object.entries(SILENT)) {
    const { fetch, calls } = fake(() => reply(chat(bug)), silent, yes);
    const result = await run(fetch, { models: [model, second, third] });
    assert.deepEqual([result.problems, result.checkedBy.model], [[], third.id], name);
    assert.deepEqual(calls.map(({ body }) => body.model), [model.id, second.id, third.id], name);
  }
});

test('when no model answers, it is an outage to repeat later, with the price of all the calls', async () => {
  const error = await failure(run(fake(refusal(), () => reply(chat('no json here'))).fetch));
  assert.equal(error.kind, 'api_unavailable');
  near(error.costUsd, 0.02);
});

test('R18 config-error-is-not-retried: a wrong key or no credit stops at once, no other model is asked', async () => {
  for (const status of [401, 402, 403]) {
    const { fetch, calls } = fake(down(status));
    const error = await failure(run(fetch));
    assert.deepEqual([error.kind, error.status, calls.length], ['config_error', status, 1]);
    near(error.costUsd, ceiling(calls[0], model, limits.generateTokens));
  }
  for (const status of [400, 404]) assert.equal((await failure(run(fake(down(status), down(status)).fetch))).kind, 'config_error');
});

test('the code in the body decides when the status is 200', async () => {
  for (const body of [{ error: { code: 502, message: 'x' } }, { choices: [{ error: { code: 502, message: 'x' }, message: { content: '' } }] }]) {
    const error = await failure(run(fake(() => reply(body), () => reply(body)).fetch));
    assert.deepEqual([error.kind, error.status], ['api_unavailable', 502]);
  }
});

test('an error page that is not JSON is judged by its status, an answer that breaks off is an outage', async () => {
  const page = () => reply('<html>', 502);
  assert.equal((await failure(run(fake(page, page).fetch))).status, 502);
  const broken = () => reply('{"choices": [');
  const error = await failure(run(fake(broken, broken).fetch));
  assert.deepEqual([error.kind, error.status], ['api_unavailable', null]);
});

test('R19 generator-cost-always-recorded: a timeout costs the highest possible price', async () => {
  const slow = (options) => new Promise((resolve, reject) => {
    const hold = setTimeout(() => {}, 5000); // the timer of AbortSignal does not keep the process alive
    options.signal.addEventListener('abort', () => {
      clearTimeout(hold);
      reject(options.signal.reason);
    });
  });
  const { fetch, calls } = fake(slow, slow);
  const error = await failure(run(fetch, { limits: { ...limits, timeoutMs: 5 } }));
  assert.deepEqual([error.kind, error.status], ['api_unavailable', null]);
  near(error.costUsd, ceiling(calls[0], model, limits.generateTokens) + ceiling(calls[1], second, limits.generateTokens));
});

test('R19 generator-cost-always-recorded: a missing or wrong cost is replaced by the highest possible price', async () => {
  for (const cost of [undefined, null, '0.01', -1]) {
    const { fetch, calls } = fake(() => reply({ ...chat(bug), usage: { cost } }), yes);
    near((await run(fetch)).costUsd, ceiling(calls[0], model, limits.generateTokens) + 0.002);
  }
});

test('R14 every-generated-mutant-is-recorded: the bug is not lost when nobody checks it, and it is not usable', async () => {
  for (const [status, kind] of [[401, 'config_error'], [503, 'api_unavailable']]) {
    const { fetch, calls } = fake(() => reply(chat(bug)), down(status));
    const result = await run(fetch);
    assert.deepEqual([result.mutant, result.problems, result.checked, result.checkedBy], [bug, [kind], false, null]);
    near(result.costUsd, 0.01 + ceiling(calls[1], second, limits.checkTokens));
  }
});

test('a version that is not a plain name of a model is not kept', async () => {
  const result = await run(fake(() => reply(chat(bug, { version: 'a b\n<script>' })), yes).fetch);
  assert.equal(result.madeBy.version, null);
});

// --- Before anything is paid -------------------------------------------------

test('a setup that cannot work is found before the first call and costs nothing', async () => {
  const setups = {
    'too much text': { limits: { ...limits, inputChars: 100 } },
    'no key': { key: '' },
    'a key with a line break': { key: 'abc\n' },
    'no prompt': { prompt: ' ' },
    'undefined prompt': { prompt: undefined },
    'a missing file': { sources: {} },
    'a missing function': { area: { ...area, parts: [{ file: FILE, names: ['sow'] }] } },
    'the same model twice': { models: [model, model] },
    'one model only': { models: [model] },
  };
  for (const [name, change] of Object.entries(setups)) {
    const { fetch, calls } = fake();
    const error = await failure(run(fetch, change));
    assert.deepEqual([error.kind, error.costUsd, calls.length], ['config_error', 0, 0], name);
  }
});

test('the secrets come from the environment', () => {
  assert.deepEqual(secretsFromEnv({ GENERATOR_PROMPT: 'p', OPENROUTER_API_KEY: 'k', OTHER: 'x' }), { prompt: 'p', key: 'k' });
});

// --- Nothing secret in an error ----------------------------------------------

test('R4: no error carries the prompt, the key, the answer or the message of the service', async () => {
  const MARK = 'MARKER-7f3a';
  const secret = { prompt: `${MARK} prompt`, key: `${MARK}-key` };
  const noisy = { error: { code: 502, message: MARK, metadata: { raw: MARK, error_type: MARK } }, choices: [{ message: { content: MARK } }] };
  const failing = [
    () => reply(noisy),
    () => reply(noisy, 401),
    () => reply({ error: { code: MARK, message: MARK } }),
    () => reply(MARK, 500),
    () => reply(MARK),
    () => { throw new TypeError(MARK, { cause: new Error(MARK) }); },
  ];
  for (const [i, answer] of failing.entries()) {
    const error = await failure(run(fake(answer, answer).fetch, secret));
    assert.ok(!inspect(error, { depth: 10, showHidden: true }).includes(MARK), `answer ${i}`);
  }
  const early = await failure(run(fake().fetch, { ...secret, limits: { ...limits, inputChars: 10 } }));
  assert.ok(!inspect(early, { depth: 10, showHidden: true }).includes(MARK));
});

test('the limits keep the promises of the spec', () => {
  assert.ok(limits.attempts <= 3);
  assert.equal(limits.budgetUsd, 5);
  assert.equal(limits.minutes, 1000);
});
