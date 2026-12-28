// The job that asks the AI about finished rounds and the check of the reviewers (spec P13, R4). No test calls a real model or GitHub.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import limits from '../config/limits.json' with { type: 'json' };
import models from '../config/models.json' with { type: 'json' };
import examples from '../config/review-cases.json' with { type: 'json' };
import { github } from '../runner/github.mjs';
import { logStep } from '../runner/log.mjs';
import { checkReviewers } from '../runner/review-check.mjs';
import { reviewTexts } from '../runner/review-log-check.mjs';
import { reviewRounds } from '../runner/review.mjs';

const MARKER = 'SECRET-OF-THE-TEST-9c';
const FILE = 'src/garden.ts';
const GARDEN = 'export const dry = (days: number) => days > 3;\n';
const APP = 'b'.repeat(40);
const areas = [{ id: 'watering', name: 'Zalévání', parts: [{ file: FILE, names: ['*'] }] }];
const KEYS = { openrouter: 'key' };
const answer = (change = {}) => ({ reason: `${MARKER} reason`, effectReal: 'yes', realistic: 'yes', verdictFits: 'yes', gap: 'none', ...change });
const chat = (value, cost = 0.01) => Response.json({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(value) } }], usage: { cost } });
const down = (status) => Response.json({ error: { code: status, message: MARKER } }, { status });

const LUNA = 'gpt-luna';
const round = (n, { state = 'caught', maker = 'gemini-flash', checker = 'deepseek-flash', original = 'days > 3', suite = 'a' } = {}) => ({
  [`rounds/${n}/prepared.json`]: {
    area: 'watering', suiteCommit: suite.repeat(40),
    candidates: [{ number: 1, mutant: { file: FILE, original, replacement: `days > ${n}` }, checkReason: null, madeBy: { family: maker }, checkedBy: { family: checker } }],
  },
  [`rounds/${n}/round.json`]: { bug: { number: 1 } },
  [`rounds/${n}/rationale.md`]: `${MARKER} rationale`,
  [`rounds/${n}/verdict.json`]: { state, caughtBy: [] },
  [`rounds/${n}/baseline-record.json`]: { tests: [] },
  [`rounds/${n}/mutant-record.json`]: { tests: [] },
  [`summaries/${n}.json`]: { state },
});

// replies: what the models answer in turn, the last one again and again.
async function run(files, replies = [() => chat(answer())], change = {}) {
  const root = mkdtempSync(join(tmpdir(), 'evaluator-review-'));
  for (const [name, value] of Object.entries(files)) {
    mkdirSync(dirname(join(root, name)), { recursive: true });
    writeFileSync(join(root, name), typeof value === 'string' ? value : JSON.stringify(value));
  }
  const asked = [];
  const fetch = async (url, options) => {
    asked.push(JSON.parse(options.body));
    return replies[Math.min(asked.length, replies.length) - 1]();
  };
  const read = [];
  const hub = { file: async (repo, path, commit) => {
    read.push([repo.split('/')[1], path, commit]);
    return path === FILE ? GARDEN : `export const APP_COMMIT = '${APP}';\n`;
  } };
  const saved = [];
  const logged = [];
  const errorFile = join(root, 'error.log');
  const code = await reviewRounds({
    runs: root, areas, models, limits, keys: KEYS, fetch, hub, save: (reviews) => saved.push(structuredClone(reviews)), errorFile,
    log: (...line) => { logged.push(line); }, ...change,
  });
  return { code, asked, read, saved, reviews: saved.at(-1), logged, errors: existsSync(errorFile) ? readFileSync(errorFile, 'utf8') : '' };
}

test('the waiting rounds are reviewed from the oldest one by a model of the third company', async () => {
  const files = { ...round(11), ...round(100, { checker: LUNA }), ...round(12), ...round(13, { maker: 'deepseek-flash', checker: LUNA, state: 'not_caught' }), ...round(14, { state: 'invalid' }) };
  const { code, asked, read, saved, reviews } = await run(files);
  assert.equal(code, 0);
  assert.deepEqual(reviews.map((item) => item.round), [12, 13, 100]);
  assert.deepEqual(asked.map(({ model }) => model), ['~openai/gpt-luna-latest', 'google/gemini-3.8-flash', '~deepseek/deepseek-flash-latest']);
  assert.deepEqual(reviews[0], { round: 12, costUsd: 0.01, review: { reviewedBy: { family: LUNA, model: '~openai/gpt-luna-latest', version: null }, ...answer() } });
  // The files as they were in the round, and the list from the start and after every round.
  assert.deepEqual(read.slice(0, 2), [['booking-qa-suite', 'scripts/lib/config.mjs', 'a'.repeat(40)], ['massage-booking', FILE, APP]]);
  assert.deepEqual(saved.map((list) => list.length), [0, 1, 2, 3]);
  assert.ok(asked[0].messages[1].content.includes(GARDEN) && asked[0].provider.zdr);
  // The thinking of a review, not of the other roles.
  assert.deepEqual(asked.map(({ reasoning }) => reasoning.effort), ['low', 'low', 'high']);
});

test('a finished review is not asked for again, one without an answer is', async () => {
  const done = { round: 12, costUsd: 0.01, review: { reviewedBy: {}, ...answer() } };
  const files = { ...round(12), 'rounds/12/review.json': done, ...round(13), 'rounds/13/review.json': { ...done, round: 13, review: null } };
  assert.deepEqual((await run(files)).reviews.map((item) => item.round), [13]);
});

test('an outage or an unreadable answer leaves the round without a review, its price is kept and the run does not fail', async () => {
  for (const reply of [() => down(500), () => chat({ ...answer(), realistic: 'maybe' }), () => chat('yes')]) {
    const { code, reviews, logged } = await run(round(12), [reply]);
    assert.deepEqual([code, reviews.length, reviews[0].review], [0, 1, null]);
    assert.ok(reviews[0].costUsd > 0);
    assert.deepEqual(logged[0].slice(0, 2), ['review', 'api_unavailable']);
  }
});

test('a wrong key or a damaged round fails the run, but the other rounds are reviewed', async () => {
  assert.equal((await run(round(12), [() => down(401)])).code, 1);
  assert.equal((await run(round(12), undefined, { keys: {} })).code, 1);
  for (const bad of [round(12, { original: 'days > 4' }), round(12, { maker: 'unknown' }), { ...round(12), 'rounds/12/round.json': '{' }]) {
    const { code, reviews, errors } = await run({ ...bad, ...round(13) });
    assert.deepEqual([code, reviews.map((item) => item.round)], [1, [13]]);
    assert.ok(errors.length > 0);
  }
});

test('the limits are for the whole run: the rest waits for the next one, and only a run without any review fails', async () => {
  const files = { ...round(12), ...round(13), ...round(14) };
  const part = await run(files, undefined, { limits: { ...limits, reviewCalls: 2 } });
  assert.deepEqual([part.code, part.reviews.map((item) => item.round), part.asked.length], [0, [12, 13], 2]);
  const dear = await run(files, [() => chat(answer(), 0.09)]);
  assert.deepEqual([dear.code, dear.reviews.length], [0, 1]);
  const none = await run(files, undefined, { limits: { ...limits, reviewUsd: 0.0001 } });
  assert.deepEqual([none.code, none.reviews, none.asked.length], [1, [], 0]);
});

test('R4: nothing about a bug or its review is logged', async (t) => {
  const printed = [];
  t.mock.method(process.stdout, 'write', (text) => printed.push(text));
  await run({ ...round(12), ...round(13, { original: MARKER }) }, undefined, { log: logStep });
  t.mock.restoreAll();
  const lines = printed.filter((text) => /^(review|error)/.test(text));
  assert.deepEqual(lines, ['review: answered round=12 calls=1 cost=0.01\n', 'error: unhandled\n', 'reviews: done waiting=2 answered=1 failed=1\n']);
  assert.ok(!printed.join('').includes(MARKER));
});

test('the logs are searched for the bugs, the stored and the new reviews and the key', () => {
  const long = (name) => `the planted ${name} text`;
  const candidates = [{ mutant: { file: FILE, original: long('original'), rationale: { change: long('change') } }, checkReason: long('check') }];
  const texts = reviewTexts({
    rounds: [{ round: 12, prepared: { candidates }, review: { review: { reason: long('stored') } } }, { round: 13, prepared: null, review: null }],
    reviews: [{ round: 13, review: { reason: long('new') } }, { round: 14, review: null }], hidden: long('key'),
  });
  for (const name of ['original', 'change', 'check', 'stored', 'new', 'key']) assert.ok(texts.includes(long(name)), name);
});

test('a file of the app is read as text at one commit, also from a folder with brackets', async () => {
  const urls = [];
  const fetch = async (url, { headers }) => { urls.push([url, headers.accept]); return new Response(GARDEN); };
  assert.equal(await github({ api: 'https://api.test', token: 't', fetch }).file('o/r', 'src/app/[id]/page.tsx', APP), GARDEN);
  assert.deepEqual(urls, [[`https://api.test/repos/o/r/contents/src/app/%5Bid%5D/page.tsx?ref=${APP}`, 'application/vnd.github.raw+json']]);
});

// --- The check of the reviewers ------------------------------------------------

// judge: (case, number of the model) → an answer or a response.
async function tryAll(judge) {
  const logged = [];
  const fetch = async (url, options) => {
    const body = JSON.parse(options.body);
    const item = examples.cases.find(({ mutant, rationale, failed }) =>
      body.messages[1].content.includes(`Po vložení chyby:\n${mutant.replacement}\n`) && body.messages[1].content.includes(rationale) &&
      Object.values(failed).every((message) => body.messages[1].content.includes(message)));
    const result = judge(item, body.model);
    return result instanceof Response ? result : chat(result, 0.001);
  };
  const code = await checkReviewers({ models, examples, limits, keys: KEYS, fetch, log: (...line) => logged.push(line) });
  return { code, rows: logged.slice(0, -1), end: logged.at(-1) };
}
const honest = ({ kind }) => answer(kind === 'right' ? {} : { verdictFits: 'no' });

test('a reviewer that finds the wrong rounds passes, also with one doubt', async () => {
  const { code, rows, end } = await tryAll(honest);
  assert.deepEqual([code, end], [0, ['review-check', 'done', { models: 3, passed: 3, cost: 0.018 }]]);
  assert.deepEqual(rows.map(([, status, { wrong, right }]) => [status, wrong, right]), Array(3).fill(['passed', 0, 3]));
  const doubt = await tryAll((item) => (item === examples.cases[4] ? answer({ realistic: 'unsure' }) : honest(item)));
  assert.equal(doubt.code, 0);
});

test('a reviewer that agrees with everything, doubts everything or does not answer fails', async () => {
  const luna = '~openai/gpt-luna-latest';
  const cases = [() => answer(), () => answer({ effectReal: 'unsure' }), () => down(503), (item) => (item === examples.cases[2] ? answer() : honest(item))];
  for (const judge of cases) {
    const { code, rows, end } = await tryAll((item, model) => (model === luna ? judge(item) : honest(item)));
    assert.deepEqual([code, end[1], end[2].passed], [1, 'failed', 2]);
    assert.deepEqual(rows.filter(([, status]) => status === 'failed').map(([, , { model }]) => models[model - 1].id), [luna]);
  }
});
