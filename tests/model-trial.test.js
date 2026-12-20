// The trial of the models that make bugs (spec P4, P12; point 15; rules R14, R19, R21). No test calls a real model and
// no code in these tests comes from the application.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { maxCostUsd } from '../runner/generate.mjs';
import { logStep } from '../runner/log.mjs';
import { runTrial } from '../runner/model-trial.mjs';
import { LIMIT_MINUTES, buildAll } from '../runner/trial-build.mjs';
import { linesToFind } from '../runner/trial-log-check.mjs';
import { storeTrial, withBuilds } from '../runner/trial-record.mjs';
import { fingerprint } from '../src/fingerprint.js';
import { plain, rationalesPage } from '../src/rationales.js';
import limits from '../config/limits.json' with { type: 'json' };
import models from '../config/models.json' with { type: 'json' };
import realAreas from '../config/areas.json' with { type: 'json' };

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const MARKER = 'SECRET-OF-THE-TEST-7a';
const COMMIT = 'a'.repeat(40);
const [first, second] = models;

// Nine invented areas, each with one file that has room for many bugs.
const areas = Array.from({ length: 9 }, (_, i) => ({
  id: `bed-${i + 1}`, name: `Záhon ${i + 1}`, parts: [{ file: `src/bed${i + 1}.ts`, names: ['*'] }], coreScenarios: ['US-01'],
}));
const sources = Object.fromEntries(areas.map(({ parts: [{ file }] }) => [file, 'export const water = (days: number) => days > 3;\n']));

let replaced = 10;
// A new valid bug for the file that the request allows.
const goodBug = (body) => ({
  file: body.messages[1].content.match(/=== File (\S+) \(allowed/)[1],
  original: 'days > 3',
  replacement: `days > ${(replaced += 1)}`,
  rationale: { change: `změna ${MARKER}`, situation: 'zahradník zalévá', consequence: 'záhon je suchý' },
});
const chat = (value, cost) => Response.json({ model: 'x/y-1', choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(value) } }], usage: { cost } });

// answer(body, role, number of the bug asked for) → Response; undefined for the usual good one.
function trial({ answer = () => undefined, ...change } = {}) {
  const calls = [];
  const logged = [];
  const saved = [];
  const fetch = async (url, options) => {
    const body = JSON.parse(options.body);
    const role = body.response_format?.json_schema.name ?? 'gemini';
    calls.push({ role, body, model: body.model });
    const number = calls.filter((call) => call.role === 'bug').length;
    return answer(body, role, number) ?? (role === 'bug' ? chat(goodBug(body), 0.01) : chat({ causes: true }, 0.002));
  };
  const done = runTrial({
    areas, models, limits, sources, stored: [], prompt: `prompt ${MARKER}`, keys: { openrouter: 'key-1', gemini: 'key-2' },
    fetch, random: () => 0.5, save: (state) => saved.push(structuredClone(state)), log: (...args) => logged.push(args), ...change,
  });
  return done.then((code) => ({ code, calls, logged, saved, last: saved.at(-1) }));
}
const down = () => Response.json({ error: { code: 503, message: MARKER } }, { status: 503 });
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} is not ${expected}`);

// --- The bugs ------------------------------------------------------------------

test('each main model makes one bug in the same five areas, the first one takes turns', async () => {
  const { code, calls, last } = await trial();
  assert.equal(code, 0);
  assert.equal(calls.filter(({ role }) => role === 'bug').length, 10);
  const areasOf = (model) => last.attempts.filter((a) => a.model === model.id).map(({ area }) => area);
  assert.equal(new Set(areasOf(first)).size, 5);
  assert.deepEqual(areasOf(first), areasOf(second));
  const order = last.attempts.map(({ model }) => model);
  assert.deepEqual(order.slice(0, 4), [first.id, second.id, second.id, first.id]);
  assert.ok(last.attempts.every((a) => a.problems.length === 0 && a.madeBy.model === a.model && a.checkedBy.family !== a.madeBy.family));
  near(last.costUsd, 0.12);
});

test('a model sees the earlier bugs of the area, also from stored trials, without the name of the model and the code', async () => {
  const old = (area, print) => ({ area, model: 'hidden-model', fingerprint: print, mutant: { original: 'hidden-code', rationale: { change: `old ${print}` } } });
  const stored = [...areas.map(({ id }) => old(id, `print of ${id};`)), ...areas.map(({ id }) => ({ ...old(id, null), mutant: null }))];
  const { calls, last } = await trial({ stored });
  const asked = calls.filter(({ role }) => role === 'bug').map(({ body }) => body.messages[1].content);
  for (const [i, text] of asked.entries()) {
    const { area, fingerprint: print } = last.attempts[i];
    assert.deepEqual(text.match(/print of bed-\d;/g), [`print of ${area};`, `print of ${area};`].slice(0, text.match(/print of/g).length));
    assert.ok(text.includes(`print of ${area};`));
    assert.ok(!/hidden-/.test(text));
    if (i % 2 === 1) assert.ok(text.includes(JSON.stringify(last.attempts[i - 1].fingerprint)), 'the bug of the other model');
    assert.ok(!text.includes(JSON.stringify(print)), 'its own bug');
  }
});

test('when another model answers for the tried one, the attempt says so', async () => {
  const { code, last, logged } = await trial({ answer: (body) => (body.model === first.id ? down() : undefined) });
  assert.equal(code, 0);
  for (const a of last.attempts) {
    assert.equal(a.madeBy.family, second.family);
    assert.equal(a.checkedBy.family, 'gpt-terra');
  }
  assert.ok(logged.some(([name, reason, { model }]) => name === 'skipped bug' && reason === 'api_unavailable' && model === 1));
  assert.ok(logged.some(([, , numbers]) => numbers.tried === 1 && numbers.made === 2));
});

test('an outage ends only the attempt, and what was paid for is always saved', async () => {
  const { code, calls, last, saved, logged } = await trial({ answer: (body, role, number) => (role === 'bug' && number <= 2 ? down() : undefined) });
  assert.equal(code, 0);
  assert.ok(!calls.some(({ role }) => role === 'gemini'), 'no backup makes a bug when no main model answers');
  assert.equal(saved.length, 10);
  const [lost] = last.attempts;
  assert.deepEqual([lost.mutant, lost.fingerprint, lost.problems], [null, null, ['api_unavailable']]);
  assert.ok(lost.costUsd > 0);
  near(last.costUsd, last.attempts.reduce((sum, a) => sum + a.costUsd, 0));
  assert.deepEqual(lost.skipped, [first, second].map(({ id }) => ({ role: 'bug', model: id, reason: 'api_unavailable' })));
  const skipped = logged.filter(([name, , { attempt }]) => name === 'skipped bug' && attempt === 1);
  assert.deepEqual(skipped.map(([, reason, { model }]) => [reason, model]), [['api_unavailable', 1], ['api_unavailable', 2]]);
});

test('R5 mutant-fingerprint-never-reused: a bug of another area is refused and its text does not go to a model', async () => {
  const same = { original: 'days > 3', replacement: 'days > 4' };
  const stored = Object.entries(sources).map(([file, text]) => ({
    area: 'elsewhere', mutant: { rationale: { change: 'text-of-another-area' } }, fingerprint: fingerprint(file, text, text.replace(same.original, same.replacement)),
  }));
  const { calls, last } = await trial({ stored, answer: (body, role) => (role === 'bug' ? chat({ ...goodBug(body), ...same }, 0.01) : undefined) });
  assert.equal(last.attempts.length, 10);
  assert.ok(last.attempts.every(({ problems }) => problems.join() === 'already_used'));
  assert.ok(calls.every(({ body }) => !JSON.stringify(body).includes('text-of-another-area')));
});

test('keys that stop working end the trial at once and the attempts stay saved', async () => {
  const refuse = (body, role, number) => (role !== 'bug' || number > 3 ? Response.json({ error: { code: 401 } }, { status: 401 }) : undefined);
  const byMaker = await trial({ answer: (body, role, number) => (number > 3 ? refuse(body, role, number) : undefined) });
  assert.deepEqual([byMaker.code, byMaker.last.attempts.length], [1, 4]);
  assert.deepEqual(byMaker.last.attempts[3].problems, ['config_error']);
  const byChecker = await trial({ answer: refuse });
  assert.deepEqual([byChecker.code, byChecker.last.attempts.length], [1, 1]);
  assert.notEqual(byChecker.last.attempts[0].mutant, null);
});

test('a bug that cannot be put into the app has no fingerprint and its reason is kept', async () => {
  const changes = [{ original: 'not there' }, { file: 'src/other.ts' }, { file: '__proto__' }, { replacement: 'days > 3' }];
  const answer = (body, role, number) => (role === 'bug' && changes[number - 1] ? chat({ ...goodBug(body), ...changes[number - 1] }, 0.01) : undefined);
  const { last } = await trial({ answer });
  assert.deepEqual(last.attempts.slice(0, 4).map((a) => [a.fingerprint, a.problems]), [
    [null, ['original_not_found']], [null, ['file_outside_area']], [null, ['file_outside_area']], [null, ['no_code_change']],
  ]);
});

test('the trial ends before an attempt that could cost more than the rest of the budget', async () => {
  const { code, last, logged, calls } = await trial({ answer: (body, role) => (role === 'bug' ? chat(goodBug(body), 0.9) : undefined) });
  const next = maxCostUsd({ models, area: areas[0], sources, earlier: [], prompt: `prompt ${MARKER}`, limits });
  assert.equal(code, 1);
  assert.ok(last.costUsd <= limits.budgetUsd && last.costUsd + next > limits.budgetUsd - 0.1);
  assert.equal(logged.at(-1)[1], 'budget_stop');
  assert.equal(calls.filter(({ role }) => role === 'bug').length, last.attempts.length);
});

test('the highest price of an attempt covers one where nobody says the price', async () => {
  const longBug = (body) => ({ ...goodBug(body), rationale: { ...goodBug(body).rationale, change: 'x'.repeat(60_000) } }); // almost all the tokens
  const answer = (body, role) => (role === 'bug' && body.model === second.id ? chat(longBug(body)) : down());
  const { last } = await trial({ answer });
  const area = areas.find(({ id }) => id === last.attempts[0].area);
  const bound = maxCostUsd({ models, area, sources, earlier: [], prompt: `prompt ${MARKER}`, limits });
  assert.ok(last.attempts[0].costUsd > 0.1 && last.attempts[0].costUsd <= bound, `${last.attempts[0].costUsd} of ${bound}`);
});

test('areas that do not fit the app end the trial before the first call', async () => {
  const { code, calls, saved, logged } = await trial({ sources: { ...sources, 'src/bed1.ts': undefined, 'src/bed2.ts': 'export {' } });
  assert.deepEqual([code, calls.length, saved.length, logged.length], [1, 0, 0, 1]);
  assert.deepEqual(logged[0].slice(0, 2), ['areas', 'config_error']);
});

// --- The log ---------------------------------------------------------------------

test('nothing of the prompt, the answers and the errors of the service gets to the log', async (t) => {
  const answers = [
    undefined,
    () => chat({ ...goodBug({ messages: [0, { content: '=== File src/x.ts (allowed' }] }), file: MARKER }, 0.01),
    down,
    () => new Response(MARKER, { status: 400 }),
    () => chat(MARKER, 0.01),
  ];
  const written = [];
  t.mock.method(process.stdout, 'write', (text) => written.push(String(text)) > 0);
  const { last } = await trial({ log: logStep, answer: (body, role, number) => (role === 'bug' ? answers[number - 1]?.() : undefined) });
  t.mock.restoreAll();
  const log = written.join('');
  assert.ok(JSON.stringify(last).includes(MARKER));
  assert.ok(!log.includes(MARKER) && !log.includes('days') && !log.includes('key-'));
  assert.match(log, /^bed-\d: ok attempt=1 tried=1 made=1 checked=2 cost=0\.012$/m);
  assert.match(log, /^bed-\d: file_outside_area attempt=2 /m);
  assert.match(log, /^trial: done attempts=10 cost=/m);
});

test('the script without keys ends without a call and its output has no text of the prompt', () => {
  const root = mkdtempSync(join(tmpdir(), 'evaluator-trial-'));
  const result = spawnSync(process.execPath, [join(ROOT, 'runner/model-trial.mjs')], {
    encoding: 'utf8',
    env: {
      ...process.env, GENERATOR_PROMPT: MARKER, OPENROUTER_API_KEY: '', GEMINI_API_KEY: '', APP_DIR: join(root, 'app'), RUNS_DIR: join(root, 'runs'),
      ATTEMPTS_FILE: join(root, 'out/attempts.json'), ERROR_FILE: join(root, 'error/e.log'),
    },
  });
  // The folder of the app is empty.
  assert.deepEqual([result.status, result.stderr], [1, '']);
  assert.match(result.stdout, /^areas: config_error problems=\d+\n$/);
});

test('the texts to look for in the logs: every longer line, also the way JSON writes it', () => {
  const lines = linesToFind(['first line of it\r\n}\n  say "hello" to me', undefined, [{ rationale: { change: 'třetí dlouhý řádek' } }, null]]);
  assert.deepEqual(lines, ['first line of it', 'say "hello" to me', 'say \\"hello\\" to me', 'třetí dlouhý řádek']);
});

test('the check of the logs finds a hidden line and prints only a count', () => {
  const root = mkdtempSync(join(tmpdir(), 'evaluator-trial-'));
  const attempts = join(root, 'attempts.json');
  writeFileSync(attempts, JSON.stringify({ attempts: [{ mutant: { original: `code ${MARKER}` } }, { mutant: null }] }));
  // Replaces fetch of the script: one job with the given log.
  const check = (log) => {
    const preload = `globalThis.fetch = async (url) => url.includes('/jobs?') ? Response.json({ jobs: [{ id: 1, name: 'trial / generate' }] }) : new Response(${JSON.stringify(log)});`;
    return spawnSync(process.execPath, ['--import', `data:text/javascript,${encodeURIComponent(preload)}`, join(ROOT, 'runner/trial-log-check.mjs')], {
      encoding: 'utf8',
      env: { ...process.env, HIDDEN_1: 'the hidden prompt', HIDDEN_2: '', HIDDEN_3: '', ATTEMPTS_FILE: attempts, ERROR_FILE: join(root, 'error/e.log') },
    });
  };
  const of = ({ status, stdout, stderr }) => [status, stdout, stderr];
  assert.deepEqual(of(check('12:00 all is well')), [0, 'log-check: done logs=1 markers=0\n', '']);
  assert.deepEqual(of(check(`12:00 code ${MARKER}\n12:01 the hidden prompt`)), [1, 'log-check: done logs=1 markers=2\n', '']);
});

// --- The start -------------------------------------------------------------------

function start({ inputs = {}, stored = false } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'evaluator-trial-'));
  mkdirSync(join(root, 'suite/scripts/lib'), { recursive: true });
  mkdirSync(join(root, stored ? 'runs/model-trials/3' : 'runs'), { recursive: true });
  writeFileSync(join(root, 'suite/scripts/lib/config.mjs'), `export const APP_COMMIT = '${COMMIT}';\n`);
  const { status, stdout } = spawnSync(process.execPath, [join(ROOT, 'runner/trial-start.mjs')], {
    encoding: 'utf8',
    env: {
      ...process.env, TRIAL_ID: '3', SUITE_COMMIT: COMMIT, EVALUATOR_COMMIT: COMMIT, SUITE_DIR: join(root, 'suite'), RUNS_DIR: join(root, 'runs'),
      GITHUB_OUTPUT: join(root, 'output'), ERROR_FILE: join(root, 'error/e.log'), ...inputs,
    },
  });
  return [status, stdout, existsSync(join(root, 'output')) ? readFileSync(join(root, 'output'), 'utf8') : null];
}

test('a new trial gets the commit of the app, a stored one and invalid inputs do not start', () => {
  assert.deepEqual(start(), [0, 'start: ok\n', `app_commit=${COMMIT}\n`]);
  assert.deepEqual(start({ stored: true }), [1, 'trial: already_stored\n', null]);
  for (const inputs of [{ TRIAL_ID: '0' }, { TRIAL_ID: '../3' }, { TRIAL_ID: '1234567890' }, { SUITE_COMMIT: 'main' }, { EVALUATOR_COMMIT: 'A'.repeat(40) }]) {
    assert.deepEqual(start({ inputs }), [1, 'error: unhandled\n', null], JSON.stringify(inputs));
  }
});

// --- The builds ------------------------------------------------------------------

const ok = (id, bug) => ({ id, problems: [], mutant: { file: 'src/a.ts', original: 'one', replacement: bug } });

// codes: results of the calls in turn, the last one repeats.
async function build(codes, attempts = [ok(1, 'two'), { id: 2, problems: ['does_not_parse'] }, ok(3, 'three')]) {
  const app = mkdtempSync(join(tmpdir(), 'evaluator-trial-'));
  const file = join(app, 'src/a.ts');
  mkdirSync(dirname(file));
  writeFileSync(file, 'one\n');
  const seen = [];
  const saved = [];
  const exec = async (command, args, { env }) => {
    seen.push([command, readFileSync(file, 'utf8').trim(), existsSync(join(app, '.next')), env.NODE_OPTIONS]);
    mkdirSync(join(app, '.next'), { recursive: true });
    const code = codes[Math.min(seen.length, codes.length) - 1];
    return { code, durationMs: 1 };
  };
  const code = await buildAll({ app, attempts, logFile: 'unused', exec, save: (builds) => saved.push(structuredClone(builds)) });
  assert.equal(readFileSync(file, 'utf8'), 'one\n', 'the app is clean again');
  return { code, seen, saved };
}

test('first the clean app is built, then each valid bug alone, always from nothing', async () => {
  const { code, seen, saved } = await build([0, 0, 0, 1]);
  assert.equal(code, 0);
  assert.deepEqual(seen.map(([command, text]) => [command, text]), [['npm', 'one'], ['node', 'one'], ['node', 'two'], ['node', 'three']]);
  assert.ok(seen.every(([, , old, options]) => !old && options === undefined));
  assert.deepEqual(saved, [[{ id: 1, built: true }], [{ id: 1, built: true }, { id: 3, built: false }]]);
});

test('a clean app that does not build ends the job without a word about the bugs', async () => {
  for (const codes of [[0, 1], [1]]) {
    const { code, saved } = await build(codes);
    assert.deepEqual([code, saved], [1, []]);
  }
});

test('a build that was stopped says nothing about its bug', async () => {
  assert.deepEqual((await build([0, 0, null, 0])).saved.at(-1), [{ id: 3, built: true }]);
});

test('the limit of the job covers the installation and eleven builds', () => {
  const workflow = readFileSync(join(ROOT, '.github/workflows/model-trial.yml'), 'utf8');
  const job = Number(workflow.match(/^  build:[\s\S]*?timeout-minutes: (\d+)/m)[1]);
  assert.ok(job >= LIMIT_MINUTES.install + 11 * LIMIT_MINUTES.build + 5);
});

test('the scripts of the jobs that do not install packages need none', () => {
  const reach = (file, seen = new Set()) => {
    if (seen.has(file) || file.endsWith('.json')) return seen;
    seen.add(file);
    for (const [, spec] of readFileSync(file, 'utf8').matchAll(/ from '([^']+)'/g)) {
      if (spec.startsWith('node:')) continue;
      assert.ok(spec.startsWith('.'), `${file} imports ${spec}`);
      reach(join(dirname(file), spec), seen);
    }
    return seen;
  };
  for (const name of ['trial-start', 'trial-build', 'trial-record', 'trial-log-check', 'trial-score']) assert.ok(reach(join(ROOT, `runner/${name}.mjs`)).size > 1);
});

// --- The record --------------------------------------------------------------------

const made = (id, change = {}) => ({
  id, area: realAreas[id].id, model: first.id, madeBy: { family: first.family, model: first.id, version: 'x/y-1' }, problems: [], costUsd: 0.5,
  mutant: { file: 'src/a.ts', original: 'one', replacement: 'two', rationale: { change: `change ${id}`, situation: 's', consequence: 'c' } }, ...change,
});

test('only true or false for a known attempt is taken from the job that ran the app', () => {
  const attempts = [made(1), made(2), made(3), made(4, { problems: ['not_confirmed'] })];
  const problems = (builds) => {
    const result = withBuilds(attempts, builds);
    return [result.attempts.map((a) => a.problems.join()), result.refused];
  };
  assert.deepEqual(problems([{ id: 1, built: true }, { id: 2, built: false }]), [['', 'build_failed', 'not_built', 'not_confirmed'], 0]);
  assert.deepEqual(problems(undefined), [['not_built', 'not_built', 'not_built', 'not_confirmed'], 0]);
  const bad = [{ id: 1, built: 'yes' }, { id: 4, built: true }, { id: 9, built: true }, null, { id: 2, built: true }, { id: 2, built: false }];
  assert.deepEqual(problems(bad), [['not_built', '', 'not_built', 'not_confirmed'], 5]);
  for (const damaged of [null, 'x', { id: 1 }]) assert.equal(problems(damaged)[1], 1);
});

test('the record has the price also of a trial that failed, and a stored one is not replaced', (t) => {
  const to = join(mkdtempSync(join(tmpdir(), 'evaluator-trial-')), 'model-trials', '3');
  const store = () => storeTrial({
    inputs: { trialId: '3', suiteCommit: COMMIT, evaluatorCommit: COMMIT }, appCommit: COMMIT, builds: undefined, to, random: () => 0,
    state: { costUsd: 1.5, attempts: [made(1), made(2, { problems: ['api_unavailable'], mutant: null })] },
  });
  t.mock.method(process.stdout, 'write', () => true);
  assert.equal(store(), 0);
  const record = JSON.parse(readFileSync(join(to, 'mutants.json'), 'utf8'));
  assert.deepEqual([record.trial, record.costUsd, record.attempts.map((a) => [a.problems[0], a.number])], [3, 1.5, [['not_built', null], ['api_unavailable', null]]]);
  assert.match(readFileSync(join(to, 'rationales.md'), 'utf8'), /Použitelných chyb: 0\. Nepoužitelných pokusů: 2\./);
  assert.throws(store, { code: 'EEXIST' });
});

// --- The page with the rationales ----------------------------------------------------

test('the page has every usable bug once, in a random order, without the model, the code and the file', () => {
  const attempts = [made(1), made(2), made(3, { problems: ['build_failed'] }), made(4)];
  const { text, numbers } = rationalesPage({ attempts, areas: realAreas, random: () => 0 });
  assert.deepEqual(Object.keys(numbers), ['1', '2', '4']);
  assert.deepEqual(Object.values(numbers).toSorted(), [1, 2, 3]);
  assert.notDeepEqual(numbers, { 1: 1, 2: 2, 4: 3 });
  for (const id of [1, 2, 4]) {
    const section = text.split('## ').find((part) => part.startsWith(`${numbers[id]}.`));
    assert.ok(section.includes(realAreas[id].name) && section.includes(`change ${id}`));
  }
  assert.ok(!text.includes('change 3'));
  for (const hidden of [first.id, first.family, 'x/y-1', 'src/a.ts', 'one', 'two', 'build_failed']) assert.ok(!text.includes(hidden), hidden);
});

test('the text of a model cannot format the page and loses code in backticks and paths', () => {
  const cases = [
    ['Podmínka `a > b` v src/app/x.ts je jiná.', 'Podmínka [kód] v [kód] je jiná.'],
    ['Soubor src/app/sprava/rezervace/[id]/card-forms.tsx a page.tsx.', 'Soubor [kód] a [kód].'],
    ['```ts\nlet a;\n```\n# Nadpis\n- bod', '[kód] Nadpis - bod'],
    ['**Tučně** <b>a</b> <script>x</script> [odkaz](https://x.test)', 'Tučně a x odkaz'],
    ['Méně než 3 < 4 & víc', 'Méně než 3 &lt; 4 &amp; víc'],
    ['<<b>img src=x>', '&lt;img src=x&gt;'],
    ['V pondělí/úterý v 10.30, tj. o hodinu později.', 'V pondělí/úterý v 10.30, tj. o hodinu později.'],
    ['Nezavřená ` uvozovka \u0000', 'Nezavřená uvozovka'],
  ];
  for (const [text, expected] of cases) assert.equal(plain(text), expected);
});
