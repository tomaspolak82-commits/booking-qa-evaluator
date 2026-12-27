// The check that every model answers in each of its roles (spec P7, point 17). No test calls a real model.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { logStep } from '../runner/log.mjs';
import { checkModels } from '../runner/model-check.mjs';
import limits from '../config/limits.json' with { type: 'json' };
import models from '../config/models.json' with { type: 'json' };

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const MARKER = 'SECRET-OF-THE-TEST-7a';
const KEYS = { openrouter: `key-1-${MARKER}`, gemini: `key-2-${MARKER}` };
const ROLES = models.flatMap(({ id, route, roles }, i) => roles.filter((role) => role !== 'review').map((role) => ({ id, route, role, model: i + 1 })));

// The whole bug is in the request of the checker; the maker changes the first comparison it is shown.
function bugFor(text) {
  const [, file] = text.match(/=== File (\S+) \(allowed/);
  const [original] = text.match(/\w+ > \d+/);
  return { file, original, replacement: `${original}0`, rationale: { change: MARKER, situation: 's', consequence: 'c' } };
}

function service(answer = () => undefined) {
  const calls = [];
  const fetch = async (url, options) => {
    const body = JSON.parse(options.body);
    const gemini = /\/([^/]+):generateContent$/.exec(url);
    const schema = gemini ? body.generationConfig.responseFormat.text.schema : body.response_format.json_schema.schema;
    const role = schema.properties.causes ? 'check' : 'bug';
    const call = { id: gemini?.[1] ?? body.model, role, route: gemini ? 'gemini' : 'openrouter' };
    calls.push(call);
    const special = answer(call);
    if (special) return special;
    const text = JSON.stringify(role === 'check' ? { causes: true } : bugFor(gemini ? body.contents[0].parts[0].text : body.messages[1].content));
    return gemini
      ? Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text }] } }], usageMetadata: { promptTokenCount: 1000, totalTokenCount: 2000 } })
      : Response.json({ choices: [{ finish_reason: 'stop', message: { content: text } }], usage: { cost: 0.01 } });
  };
  return { fetch, calls };
}

async function check(answer, change = {}) {
  const { fetch, calls } = service(answer);
  const logged = [];
  const code = await checkModels({ models, limits, keys: KEYS, fetch, log: (...args) => logged.push(args), ...change });
  return { code, calls, rows: logged.slice(0, -1), end: logged.at(-1) };
}

test('every model is called once in each of its roles and nobody else is', async () => {
  const { code, calls, rows, end } = await check();
  assert.equal(code, 0);
  assert.equal(new Set(calls.map(({ id }) => id)).size, 6);
  assert.deepEqual(calls, ROLES.map(({ id, role, route }) => ({ id, role, route })));
  assert.deepEqual(rows.map(([name, status, { model, answered }]) => [name, status, model, answered]), ROLES.map(({ role, model }) => [`role ${role}`, 'ok', model, 1]));
  assert.deepEqual([end[0], end[1], end[2].roles, end[2].answered], ['model-check', 'done', 7, 7]);
  assert.ok(Math.abs(end[2].cost - rows.reduce((sum, [, , { cost }]) => sum + cost, 0)) < 1e-3);
});

test('the failure of any one model in any role is seen and does not stop the others', async () => {
  for (const broken of ROLES) {
    const { code, calls, rows } = await check(({ id, role }) => (id === broken.id && role === broken.role ? Response.json({ error: { code: 400 } }, { status: 400 }) : undefined));
    assert.deepEqual([code, calls.length], [1, ROLES.length]);
    const failed = rows.filter(([, , { answered }]) => answered === 0);
    assert.deepEqual(failed.map(([name, status, { model, http }]) => [name, status, model, http]), [[`role ${broken.role}`, 'config_error', broken.model, 400]]);
  }
});

test('a missing key is blamed only on the models of its service', async () => {
  for (const route of ['openrouter', 'gemini']) {
    const { code, calls, rows } = await check(undefined, { keys: { ...KEYS, [route]: '' } });
    assert.equal(code, 1);
    assert.ok(calls.every((call) => call.route !== route));
    assert.deepEqual(rows.map(([, , { answered }]) => answered), ROLES.map((role) => (role.route === route ? 0 : 1)));
  }
});

test('an outage has no code of the answer, an unreadable answer has 200 and neither counts as an answer', async () => {
  const outage = await check(() => { throw new Error(MARKER); });
  assert.ok(outage.rows.every(([, status, numbers]) => status === 'api_unavailable' && !('http' in numbers) && numbers.answered === 0));
  assert.equal(outage.calls.length, 7);
  assert.ok(outage.end[2].cost < 2, 'the highest possible price of the whole check');
  const unreadable = await check(({ route }) => (route === 'gemini' ? Response.json({}) : Response.json({ choices: [] })));
  assert.ok(unreadable.rows.every(([, , { http, answered }]) => http === 200 && answered === 0));
});

test('an answer in the right form counts, even when the bug is wrong or the checker says no', async () => {
  const answers = { bug: { file: 'x', original: 'a', replacement: 'b', rationale: {} }, check: { causes: false } };
  const { code, rows } = await check(({ role, route }) => (route === 'openrouter'
    ? Response.json({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(answers[role]) } }], usage: { cost: 0 } }) : undefined));
  assert.equal(code, 0);
  assert.deepEqual(rows.slice(1, 3).map(([, status]) => status), ['file_outside_area rationale_missing', 'not_confirmed']);
});

test('the log has only the order of the model, codes and the price', async (t) => {
  const written = [];
  t.mock.method(process.stdout, 'write', (text) => written.push(String(text)) > 0);
  await check(({ id }) => (id === models[1].id ? new Response(MARKER, { status: 500 }) : undefined), { log: logStep });
  t.mock.restoreAll();
  const lines = written.join('').trimEnd().split('\n');
  assert.equal(lines.length, 8);
  for (const line of lines.slice(0, -1)) assert.match(line, /^role (bug|check): [a-z_ ]+ model=[1-6] answered=[01]( http=\d+)? cost=[\d.]+$/);
  assert.match(lines.at(-1), /^model-check: failed roles=7 answered=5 cost=[\d.]+$/);
});

test('the script without keys calls nobody and needs no prompt', () => {
  const env = { ...process.env, OPENROUTER_API_KEY: '', GEMINI_API_KEY: '', ERROR_FILE: join(mkdtempSync(join(tmpdir(), 'evaluator-check-')), 'error/e.log') };
  const { status, stdout, stderr } = spawnSync(process.execPath, [join(ROOT, 'runner/model-check.mjs')], { encoding: 'utf8', env });
  assert.deepEqual([status, stderr], [1, '']);
  assert.match(stdout, /^(role (bug|check): config_error model=\d answered=0 cost=0\n){7}model-check: failed roles=7 answered=0 cost=0\n$/);
});
