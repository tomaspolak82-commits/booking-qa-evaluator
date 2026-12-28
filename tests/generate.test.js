// One bug from one model and its check by another family (spec P3, P4, P7, P12; points 16 to 18; rules R18 and R19).
// No test calls a real model. The code in these tests is invented; none of it comes from the application.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inspect } from 'node:util';
import { secretsFromEnv } from '../runner/generate.mjs';
import { fingerprint } from '../src/fingerprint.js';
import allModels from '../config/models.json' with { type: 'json' };
import limits from '../config/limits.json' with { type: 'json' };
import {
  FILE, GARDEN, GATE, GATE_TEXT, sources, area, rationale, bug, models, model, second, KEY, KEYS, PROMPT, chat, reply, yes, fake, run, REASON,
  failure, ceiling, near, MADE, CHECKED, down, third, wide,
} from './fixtures/garden.mjs';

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
    assert.deepEqual(body.reasoning, { effort: 'low' });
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

test('the checker sees all the files of the area once, because another one may stop the consequence, and no file of another area', async () => {
  const { fetch, calls } = fake(() => reply(chat(bug)), yes);
  await run(fetch, wide);
  const [system, user] = calls[1].body.messages.map(({ content }) => content);
  for (const part of [FILE, GATE, GARDEN, GATE_TEXT]) assert.ok(user.includes(part), part);
  assert.equal(user.split(GARDEN).length, 2);
  assert.ok(!user.includes('src/shed.ts'));
  assert.match(system, /another part of the code/);
});

test('the checker gives its reason before the answer and it is kept with the bug', async () => {
  const { fetch, calls } = fake(() => reply(chat(bug)), yes);
  assert.equal((await run(fetch)).checkReason, REASON);
  const { schema } = calls[1].body.response_format.json_schema;
  assert.deepEqual([Object.keys(schema.properties), schema.required], [['reason', 'causes'], ['reason', 'causes']]);
  const refused = await run(fake(() => reply(chat(bug)), () => reply(chat({ reason: 'another layer stops it', causes: false }))).fetch);
  assert.deepEqual([refused.problems, refused.checkReason], [['not_confirmed'], 'another layer stops it']);
  // A "no" without a reason is still a "no"; the missing reason is visible as null.
  for (const reason of [undefined, '', 5]) {
    const result = await run(fake(() => reply(chat(bug)), () => reply(chat({ reason, causes: false }))).fetch);
    assert.deepEqual([result.problems, result.checked, result.checkReason], [['not_confirmed'], true, null]);
  }
});

// --- Answers ---------------------------------------------------------------

const refusal = (status = 403) => () =>
  reply({ error: { code: 403, message: 'x', metadata: { error_type: 'refusal' } }, usage: { cost: 0.01 } }, status);

test('a valid bug that the other model confirmed, with the versions that answered', async () => {
  const { costUsd, ...result } = await run(fake(() => reply(chat(bug)), yes).fetch);
  assert.deepEqual(result, { mutant: bug, problems: [], checked: true, checkReason: REASON, madeBy: MADE, checkedBy: CHECKED, skipped: [], calls: 2 });
  near(costUsd, 0.012);
});

test('a bug that is not valid is not checked by the other model', async () => {
  for (const [change, code] of [[{ original: 'age > 2', replacement: 'age > 3' }, 'outside_part'], [{ rationale: { ...rationale, change: '' } }, 'rationale_missing']]) {
    const result = await run(fake(() => reply(chat({ ...bug, ...change }))).fetch);
    assert.deepEqual([result.mutant, result.problems, result.checked, result.costUsd], [{ ...bug, ...change }, [code], false, 0.01]);
  }
});

test('R5 mutant-fingerprint-never-reused: a bug used in any area is refused, and the model does not get the list', async () => {
  const used = [fingerprint(FILE, GARDEN, GARDEN.replace('days > 3', 'days > 4'))];
  const { fetch, calls } = fake(() => reply(chat(bug)));
  assert.deepEqual((await run(fetch, { used })).problems, ['already_used']);
  assert.ok(!calls[0].options.body.includes('days > 4') && !calls[0].options.body.includes('days>4'));
});

test('the other model says that the bug does not do what it promises', async () => {
  const result = await run(fake(() => reply(chat(bug)), () => reply(chat({ causes: false }))).fetch);
  assert.deepEqual([result.mutant, result.problems, result.checked], [bug, ['not_confirmed'], true]);
});

// --- A model that does not answer is never a used attempt -----------------------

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
  'down': down(500),
  'the model is gone': down(404),
  'the model refuses the form of the request': down(400),
};

test('when a model does not answer, the next one makes the bug and another one checks it', async () => {
  for (const [name, silent] of Object.entries(SILENT)) {
    const { fetch, calls } = fake(silent, () => reply(chat(bug)), yes);
    const result = await run(fetch, { models: [{ ...model, roles: ['bug', 'check'] }, second, third] });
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

test('R18 config-error-is-not-retried: with a wrong key or no credit no other model of the same route is asked', async () => {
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
  for (const [status, kind] of [[401, 'config_error'], [500, 'api_unavailable']]) {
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
    'no key': { keys: {} },
    'empty keys': { models: allModels, keys: { openrouter: '', gemini: '' } },
    'keys with a line break': { models: allModels, keys: { openrouter: 'abc\n', gemini: 'abc\n' } },
    'no prompt': { prompt: ' ' },
    'undefined prompt': { prompt: undefined },
    'a missing file': { sources: {} },
    'a missing function': { area: { ...area, parts: [{ file: FILE, names: ['sow'] }] } },
    'the same model twice': { models: [model, model] },
    'one model only': { models: [model] },
    'one family only': { models: [model, { ...model, id: 'gemini-flash-latest', route: 'gemini' }] },
    'nobody makes bugs': { models: models.map((item) => ({ ...item, roles: ['check'] })) },
    'nobody checks bugs': { models: models.map((item) => ({ ...item, roles: ['bug'] })) },
    'an unknown route': { models: [model, { ...second, route: 'other' }] },
    'no list of the used bugs': { used: undefined },
    'used bugs that are not a list': { used: 'a fingerprint' },
    'no list of the earlier bugs': { earlier: undefined },
    'onMade that cannot be called': { onMade: 'x' },
    'no budget': { budgetUsd: undefined },
    'a budget that is not a number': { budgetUsd: '2' },
    'a budget that is NaN': { budgetUsd: NaN },
    'no number of calls': { callsLeft: undefined },
    'a half of a call': { callsLeft: 1.5 },
    'fewer calls than none': { callsLeft: -1 },
  };
  for (const [name, change] of Object.entries(setups)) {
    const { fetch, calls } = fake();
    const error = await failure(run(fetch, change));
    assert.deepEqual([error.kind, error.costUsd, error.calls, calls.length], ['config_error', 0, 0, 0], name);
    if (!['too much text', 'no key', 'empty keys', 'keys with a line break'].includes(name)) assert.deepEqual(error.skipped, [], name);
  }
});

test('the secrets come from the environment', () => {
  assert.deepEqual(secretsFromEnv({ GENERATOR_PROMPT: 'p', OPENROUTER_API_KEY: 'k', GEMINI_API_KEY: 'g', OTHER: 'x' }), {
    prompt: 'p',
    keys: { openrouter: 'k', gemini: 'g' },
  });
});

// --- Nothing secret in an error ----------------------------------------------

test('R4: no error carries the prompt, the key, the answer or the message of the service', async () => {
  const MARK = 'MARKER-7f3a';
  const secret = { prompt: `${MARK} prompt`, keys: { openrouter: `${MARK}-key`, gemini: `${MARK}-key` } };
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

// --- The backups (step 4b) ---------------------------------------------------

const GOOGLE = 'generativelanguage.googleapis.com';
const direct = (value) => ({
  candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(value) }] } }],
  modelVersion: 'gemini-9',
  usageMetadata: { promptTokenCount: 100, totalTokenCount: 200 },
});
const ofGoogle = (url) => url.includes(GOOGLE);
const idOf = (url, body) => (ofGoogle(url) ? url.match(/models\/(.+):generateContent$/)[1] : body.model);

// Every service answers correctly, except the calls for which `broken(id, url)` gives a response or throws.
function world(broken) {
  const calls = [];
  const fetch = async (url, options) => {
    const body = JSON.parse(options.body);
    const id = idOf(url, body);
    const role = options.body.includes('causes = false') ? 'check' : 'bug';
    calls.push({ role, id });
    const failed = broken(id, url, options);
    if (failed) return failed;
    const value = role === 'check' ? { causes: true } : bug;
    return reply(ofGoogle(url) ? direct(value) : chat(value));
  };
  return { fetch, calls };
}
const byId = (id) => allModels.find((item) => item.id === id);
const [geminiFlash, deepseek, luna, terra, directFlash, directPro] = allModels.map(({ id }) => id);
const openRouter = (id, url) => !ofGoogle(url);
const timeout = () => { throw new DOMException('x', 'TimeoutError'); };

// [what does not work, which calls, the maker and the checker when Gemini is first, the same when DeepSeek is first]
const OUTAGES = [
  ['nothing', () => false, [geminiFlash, deepseek], [deepseek, luna]],
  ['DeepSeek', (id) => id === deepseek, [geminiFlash, luna], [geminiFlash, luna]],
  ['Google by both routes', (id) => /gemini/.test(id), [deepseek, luna], [deepseek, luna]],
  ['Gemini by OpenRouter', (id) => id === geminiFlash, [deepseek, luna], [deepseek, luna]],
  ['the Gemini API', (id, url) => ofGoogle(url), [geminiFlash, deepseek], [deepseek, luna]],
  ['GPT Luna', (id) => id === luna, [geminiFlash, deepseek], [deepseek, terra]],
  ['OpenAI', (id) => /gpt/.test(id), [geminiFlash, deepseek], [deepseek, directPro]],
  ['the whole OpenRouter', openRouter, [directFlash, directPro], [directFlash, directPro]],
];
const KINDS = { 503: down(503), 'a wrong key': down(401), 'a timeout': timeout };

test('P7: when any one service does not work, the bug has a maker and a checker of another family', async () => {
  for (const [name, hit, ...expected] of OUTAGES) {
    for (const [kind, answer] of Object.entries(KINDS)) {
      // A wrong key concerns the whole route, never one model.
      if (kind === 'a wrong key' && !['the whole OpenRouter', 'the Gemini API'].includes(name)) continue;
      for (const [i, first] of [geminiFlash, deepseek].entries()) {
        const { fetch } = world((id, url) => hit(id, url) && answer());
        const order = [byId(first), ...allModels.filter(({ id }) => id !== first)];
        const result = await run(fetch, { models: order });
        const at = `${name}, ${kind}, ${first} first`;
        assert.deepEqual([result.madeBy.model, result.checkedBy.model], expected[i], at);
        assert.deepEqual([result.problems, result.checked], [[], true], at);
        assert.notEqual(result.madeBy.family, result.checkedBy.family, at);
        // Two companies in a round leave the third one for its review. Only without the whole OpenRouter it is Google twice.
        const companies = new Set([result.madeBy, result.checkedBy].map(({ model: id }) => byId(id).vendor));
        assert.equal(companies.size, name === 'the whole OpenRouter' ? 1 : 2, at);
      }
    }
  }
});

test('nobody makes a bug: an outage. Nobody checks it: the bug is kept with the problem', async () => {
  const error = await failure(run(world(() => down(503)()).fetch, { models: allModels }));
  assert.equal(error.kind, 'api_unavailable');
  const { fetch, calls } = world((id, url, { body }) => body.includes('causes = false') && down(503)());
  const result = await run(fetch, { models: allModels });
  assert.deepEqual([result.mutant, result.problems, result.checked], [bug, ['api_unavailable'], false]);
  assert.deepEqual(calls.map(({ id }) => id), [geminiFlash, deepseek, luna, terra, directPro]);
});

test('R18 config-error-is-not-retried: a wrong key of one service does not stop the round and is in skipped', async () => {
  for (const status of [401, 402, 403]) {
    const { fetch, calls } = world((id, url) => openRouter(id, url) && down(status)());
    const result = await run(fetch, { models: allModels });
    assert.deepEqual(result.problems, []);
    assert.deepEqual(calls.map(({ id }) => id), [geminiFlash, directFlash, directPro], 'OpenRouter is asked only once');
    assert.deepEqual(result.skipped, [['bug', geminiFlash], ['bug', deepseek], ['check', deepseek], ['check', luna], ['check', terra]]
      .map(([role, id]) => ({ role, model: id, reason: 'config_error' })));
  }
});

test('an empty key of one service costs nothing and the other service does the work', async () => {
  for (const empty of ['', undefined, 'abc\n']) {
    const { fetch, calls } = world(() => false);
    const result = await run(fetch, { models: allModels, keys: { ...KEYS, openrouter: empty } });
    assert.deepEqual(calls.map(({ id }) => id), [directFlash, directPro]);
    assert.ok(result.skipped.every(({ reason }) => reason === 'config_error'));
    near(result.costUsd, (100 * 2 + 100 * 10 + 100 * 6 + 100 * 30) / 1e6);
  }
});

test('R18 config-error-is-not-retried: wrong keys of both services are an error of the setup, one wrong key with an outage is not', async () => {
  const both = world(() => down(401)());
  const error = await failure(run(both.fetch, { models: allModels }));
  assert.deepEqual([error.kind, both.calls.length], ['config_error', 2]);
  const mixed = world((id, url) => down(ofGoogle(url) ? 503 : 401)());
  const outage = await failure(run(mixed.fetch, { models: allModels }));
  assert.equal(outage.kind, 'api_unavailable');
  // Who was asked and why it failed; GPT Terra makes no bugs, so it is not there.
  assert.deepEqual(outage.skipped, [[geminiFlash, 'config_error'], [deepseek, 'config_error'], [directFlash, 'api_unavailable']]
    .map(([id, reason]) => ({ role: 'bug', model: id, reason })));
});

test('every service gets its own key only', async () => {
  for (const broken of [() => false, openRouter]) {
    await run(world((id, url, options) => {
      const sent = JSON.stringify([url, options.headers, options.body]);
      const [own, other] = ofGoogle(url) ? [KEYS.gemini, KEYS.openrouter] : [KEYS.openrouter, KEYS.gemini];
      assert.ok(sent.includes(own) && !sent.includes(`"${other}"`) && !sent.includes(`Bearer ${other}`));
      return broken(id, url) && down(503)();
    }).fetch, { models: allModels });
  }
});

test('a valid "no" of the checker is final, no backup is asked', async () => {
  const { fetch, calls } = world((id, url, { body }) => body.includes('causes = false') && reply(chat({ causes: false })));
  const result = await run(fetch, { models: allModels });
  assert.deepEqual([result.problems, calls.length], [['not_confirmed'], 2]);
});

test('a checker of the company that made the bug is asked only after all the others, whatever the order of the models', async () => {
  const order = [byId(geminiFlash), byId(directPro), byId(terra), byId(deepseek)];
  const { fetch, calls } = world((id, url, { body }) => body.includes('causes = false') && id !== directPro && down(503)());
  const result = await run(fetch, { models: order });
  assert.deepEqual(calls.map(({ id }) => id), [geminiFlash, terra, deepseek, directPro]);
  assert.equal(result.checkedBy.model, directPro);
});

test('every model has its company and thinks little, only for a review it may think more', () => {
  for (const { id, vendor, effort, roles, reviewEffort } of allModels) {
    assert.equal(vendor, id.startsWith('gemini-') ? 'google' : id.split('/')[0].replace('~', ''), id);
    assert.equal(effort, 'low', id);
    assert.ok(roles.includes('review') ? ['low', 'high'].includes(reviewEffort) : reviewEffort === undefined, id);
  }
});

test('the limits keep the promises of the spec', () => {
  assert.ok(limits.attempts <= 3);
  assert.equal(limits.budgetUsd, 5);
  assert.equal(limits.roundUsd, 2);
  assert.equal(limits.roundCalls, 30);
  assert.equal(limits.minutes, 1000);
});
