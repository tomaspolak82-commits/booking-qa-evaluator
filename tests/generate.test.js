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
const [model, checker] = models;
const KEY = 'test-key';
const PROMPT = 'the prompt of the test';

const chat = (value, { cost = 0.01, finish = 'stop' } = {}) => ({
  choices: [{ finish_reason: finish, message: { content: typeof value === 'string' ? value : JSON.stringify(value) } }],
  usage: { cost },
});
const reply = (body, status = 200) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
const yes = () => reply(chat({ causes: true }, { cost: 0.002 }));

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
  generateMutant({ model, checker, area, sources, earlier: [], prompt: PROMPT, key: KEY, fetch, limits, ...change });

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
  for (const [i, [asked, tokens]] of [[model, limits.generateTokens], [checker, limits.checkTokens]].entries()) {
    const { url, options, body } = calls[i];
    assert.equal(url, 'https://openrouter.ai/api/v1/chat/completions');
    assert.equal(options.method, 'POST');
    assert.equal(options.headers.Authorization, `Bearer ${KEY}`);
    assert.ok(options.signal instanceof AbortSignal);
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

test('a valid bug that the other model confirmed', async () => {
  const { fetch } = fake(() => reply(chat(bug)), yes);
  const { costUsd, ...result } = await run(fetch);
  assert.deepEqual(result, { mutant: bug, problems: [], checked: true });
  near(costUsd, 0.012);
});

test('an unreadable answer is a used attempt, not an outage, and nobody checks it', async () => {
  const answers = {
    'not JSON': chat('no json here'),
    'cut by the limit': chat(bug, { finish: 'length' }),
    'stopped by a filter': chat(bug, { finish: 'content_filter' }),
    'another shape': chat({ bug }),
    'null': chat('null'),
    'no text': { choices: [{ finish_reason: 'stop', message: { content: null } }], usage: { cost: 0.01 } },
    'no choices': { choices: [], usage: { cost: 0.01 } },
  };
  for (const [name, answer] of Object.entries(answers)) {
    const { fetch } = fake(() => reply(answer));
    assert.deepEqual(await run(fetch), { mutant: null, problems: ['bad_response'], checked: false, costUsd: 0.01 }, name);
  }
});

test('a model that refuses to answer is a used attempt, although the code is 403 as for a wrong key', async () => {
  for (const type of ['refusal', 'content_policy_violation', 'max_tokens_exceeded']) {
    for (const status of [200, 403]) {
      const { fetch } = fake(() => reply({ error: { code: 403, message: 'x', metadata: { error_type: type } }, usage: { cost: 0.01 } }, status));
      assert.deepEqual((await run(fetch)).problems, ['bad_response'], `${type} ${status}`);
    }
  }
});

test('a bug that is not valid is not checked by the other model', async () => {
  for (const [change, code] of [[{ original: 'age > 2', replacement: 'age > 3' }, 'outside_part'], [{ rationale: { ...rationale, change: '' } }, 'rationale_missing']]) {
    const { fetch } = fake(() => reply(chat({ ...bug, ...change })));
    assert.deepEqual(await run(fetch), { mutant: { ...bug, ...change }, problems: [code], checked: false, costUsd: 0.01 });
  }
});

test('a bug that was already used is refused', async () => {
  const earlier = [{ fingerprint: fingerprint(FILE, GARDEN, GARDEN.replace('days > 3', 'days > 4')), rationale }];
  const { fetch } = fake(() => reply(chat(bug)));
  assert.deepEqual((await run(fetch, { earlier })).problems, ['already_used']);
});

test('the other model refuses the bug, or its answer is unreadable', async () => {
  const refused = fake(() => reply(chat(bug)), () => reply(chat({ causes: false })));
  assert.deepEqual(await run(refused.fetch), { mutant: bug, problems: ['not_confirmed'], checked: true, costUsd: 0.02 });
  for (const answer of [chat('yes'), chat({ causes: 'true' }), chat({}), chat({ causes: true }, { finish: 'length' })]) {
    const { fetch } = fake(() => reply(chat(bug)), () => reply(answer));
    assert.deepEqual(await run(fetch), { mutant: bug, problems: ['check_failed'], checked: false, costUsd: 0.02 });
  }
});

// --- Failures of the service ------------------------------------------------

test('a wrong key is an error of the setup, a rate limit is an outage', async () => {
  for (const [status, kind] of [[401, 'config_error'], [429, 'api_unavailable']]) {
    const { fetch, calls } = fake(() => reply({ error: { code: status, message: 'x' } }, status));
    const error = await failure(run(fetch));
    assert.equal(error.kind, kind);
    assert.equal(error.status, status);
    near(error.costUsd, ceiling(calls[0], model, limits.generateTokens));
  }
});

test('the code in the body decides when the status is 200', async () => {
  for (const body of [{ error: { code: 502, message: 'x' } }, { choices: [{ error: { code: 502, message: 'x' }, message: { content: '' } }] }]) {
    const error = await failure(run(fake(() => reply(body)).fetch));
    assert.deepEqual([error.kind, error.status], ['api_unavailable', 502]);
  }
});

test('an error page that is not JSON is judged by its status', async () => {
  const error = await failure(run(fake(() => reply('<html>', 502)).fetch));
  assert.deepEqual([error.kind, error.status], ['api_unavailable', 502]);
});

test('R19 generator-cost-always-recorded: a timeout costs the highest possible price', async () => {
  const slow = (options) => new Promise((resolve, reject) => {
    const hold = setTimeout(() => {}, 5000); // the timer of AbortSignal does not keep the process alive
    options.signal.addEventListener('abort', () => {
      clearTimeout(hold);
      reject(options.signal.reason);
    });
  });
  const { fetch, calls } = fake(slow);
  const error = await failure(run(fetch, { limits: { ...limits, timeoutMs: 5 } }));
  assert.deepEqual([error.kind, error.status], ['api_unavailable', null]);
  near(error.costUsd, ceiling(calls[0], model, limits.generateTokens));
});

test('an answer that breaks off is an outage', async () => {
  const error = await failure(run(fake(() => reply('{"choices": [')).fetch));
  assert.deepEqual([error.kind, error.status], ['api_unavailable', null]);
});

test('R19 generator-cost-always-recorded: a missing or wrong cost is replaced by the highest possible price', async () => {
  for (const cost of [undefined, null, '0.01', -1]) {
    const answer = { ...chat(bug), usage: { cost } };
    const { fetch, calls } = fake(() => reply(answer), yes);
    near((await run(fetch)).costUsd, ceiling(calls[0], model, limits.generateTokens) + 0.002);
  }
});

test('R14 every-generated-mutant-is-recorded: the bug is not lost when the check fails, and it is not usable', async () => {
  for (const [status, kind] of [[401, 'config_error'], [503, 'api_unavailable']]) {
    const { fetch, calls } = fake(() => reply(chat(bug)), () => reply({ error: { code: status } }, status));
    const { costUsd, ...result } = await run(fetch);
    assert.deepEqual(result, { mutant: bug, problems: [kind], checked: false });
    near(costUsd, 0.01 + ceiling(calls[1], checker, limits.checkTokens));
  }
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
    'the same model twice': { checker: model },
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
    const error = await failure(run(fake(answer).fetch, secret));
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
