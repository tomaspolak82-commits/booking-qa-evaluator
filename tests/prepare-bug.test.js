// The bugs of a round, made before its tests (spec P3, P4, P12; rules R8, R14, R15, R18, R19). No test calls a real model.
// The code in these tests is invented; none of it comes from the application.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { logStep } from '../runner/log.mjs';
import { buildable, prepareRound } from '../runner/prepare-bug.mjs';
import { roundBugs, withBugs } from '../src/ledger.js';
import { withFailed } from '../src/round-bugs.js';
import limits from '../config/limits.json' with { type: 'json' };
import models from '../config/models.json' with { type: 'json' };
import { GARDEN, FILE, KEYS, MADE, chat, down, near, rationale, reply } from './fixtures/garden.mjs';

const COMMIT = 'a'.repeat(40);
const areas = Array.from({ length: 8 }, (_, i) => ({
  id: `bed-${i + 1}`, name: `Záhon ${i + 1}`, parts: [{ file: `src/bed${i + 1}.ts`, names: ['water'] }], coreScenarios: ['US-01'],
}));
const sources = Object.fromEntries(areas.map(({ parts: [{ file }] }) => [file, GARDEN]));
const round = { mode: 'live', roundId: 7, suiteCommit: COMMIT };
const old = (change = {}) => ({ origin: 'live', round: 1, number: 1, area: 'bed-1', fingerprint: 'an old one', rationale, madeBy: MADE, used: true, ...change });
const ledger = { bugs: [old()] };
const isCheck = (text) => text.includes('causes = false');

// bug(n), check(n): the answer to the n-th request of that kind, undefined for the usual good one.
async function prepare({ bug = () => undefined, check = () => undefined, ...change } = {}) {
  const asked = { bug: 0, check: 0 };
  const bodies = [];
  const saved = [];
  const logged = [];
  // Another bug every time, also when the round runs again; a repeated one would be refused.
  const first = 10 + 20 * (change.prepared?.candidates.length ?? 0);
  const fetch = async (url, { body }) => {
    bodies.push(body);
    if (isCheck(body)) return check((asked.check += 1)) ?? reply(chat({ causes: true }, { cost: 0.002 }));
    const n = (asked.bug += 1);
    const file = /=== File (\S+) \(allowed/.exec(body)[1];
    return bug(n, file) ?? reply(chat({ file, original: 'days > 3', replacement: `days > ${first + saved.length}`, rationale }));
  };
  let clock = 0;
  const code = await prepareRound({
    round, areas, models, limits, sources, prepared: null, ledger, trials: [], prompt: 'the prompt', keys: KEYS, fetch, random: () => 0,
    now: () => (clock += 60_000), save: (state) => saved.push(structuredClone(state)), log: (...args) => logged.push(args), ...change,
  });
  return { code, asked, bodies, saved, logged, last: saved.at(-1) };
}
const states = ({ candidates }) => candidates.map(({ state }) => state);
const no = () => reply(chat({ causes: false }, { cost: 0.002 }));
const invalid = (n, file) => reply(chat({ file, original: 'not there', replacement: 'x', rationale }));

test('a round makes one bug, checked by another family, and no other once it has a confirmed one', async () => {
  const { code, asked, last } = await prepare();
  assert.deepEqual([code, asked, last.state, states(last), last.attemptsUsed, last.calls], [0, { bug: 1, check: 1 }, 'ready', ['confirmed'], 1, 2]);
  near(last.costUsd, 0.012);
  assert.deepEqual(last.candidates.map(({ number }) => number), [1]);
  assert.notEqual(last.area, 'bed-1', 'R10: the area of the last bug is not repeated');
  assert.deepEqual([last.mode, last.roundId, last.suiteCommit], ['live', 7, COMMIT]);
  assert.ok(last.minutes > 0);
  for (const { madeBy, checkedBy } of last.candidates) assert.notEqual(madeBy.family, checkedBy.family);
});

test('a bug that cannot be used is replaced by another one', async () => {
  const { code, asked, last } = await prepare({ bug: (n, file) => (n === 1 ? invalid(n, file) : undefined), check: (n) => (n === 1 ? no() : undefined) });
  assert.deepEqual([code, asked, last.state, states(last), last.attemptsUsed], [0, { bug: 3, check: 2 }, 'ready', ['rejected', 'rejected', 'confirmed'], 3]);
  assert.deepEqual(last.candidates.map(({ number }) => number), [1, 2, 3]);
});

test('the bugs of the round are among the earlier ones of the next attempt, and one of another area is refused by the code', async () => {
  const { bodies } = await prepare({ check: no });
  const makers = bodies.filter((body) => !isCheck(body));
  assert.deepEqual(makers.map((body) => (body.match(/\+[^+]*days>1\d/g) ?? []).length), [0, 1, 2]);
  const used = (await prepare()).last.candidates[0].fingerprint;
  const again = await prepare({ ledger: { bugs: [...ledger.bugs, old({ round: 2, area: 'bed-8', fingerprint: used, used: false })] } });
  assert.deepEqual(again.last.candidates[0].problems, ['already_used']);
});

test('the reason of the checker is stored with the bug, but neither logged nor given to the job measure', async () => {
  const reason = 'the planted reason of the checker';
  for (const causes of [true, false]) {
    const { last, logged } = await prepare({ check: () => reply(chat({ reason, causes }, { cost: 0.002 })) });
    assert.ok(last.candidates.every(({ checkReason }) => checkReason === reason));
    assert.ok(!JSON.stringify([logged, buildable(last)]).includes(reason));
  }
  const { last } = await prepare({ bug: invalid });
  assert.ok(last.candidates.every(({ checkReason }) => checkReason === null), 'nobody checked them');
});

test('R5 mutant-fingerprint-never-reused: the same bug twice in one round is refused', async () => {
  const same = (n, file) => reply(chat({ file, original: 'days > 3', replacement: 'days > 5', rationale }));
  const { last } = await prepare({ bug: same, check: no });
  assert.deepEqual(last.candidates.map(({ problems }) => problems), [['not_confirmed'], ['already_used'], ['already_used']]);
});

test('three bugs that cannot be used end the attempts of the round, the clean app is still measured (R17)', async () => {
  const { code, last, asked } = await prepare({ bug: (n, file) => (n === 1 ? invalid(n, file) : undefined), check: no });
  assert.deepEqual([code, last.state, states(last), last.attemptsUsed], [0, 'exhausted', ['rejected', 'rejected', 'rejected'], 3]);
  assert.deepEqual(last.candidates.map(({ problems }) => problems), [['original_not_found'], ['not_confirmed'], ['not_confirmed']]);
  assert.deepEqual(asked, { bug: 3, check: 2 });
  assert.equal(last.candidates[0].fingerprint, null);
});

// --- The round runs again (R15) ------------------------------------------------

test('R15 retry-reuses-prepared-mutant: a stored confirmed bug is used without any call', async () => {
  const { last } = await prepare();
  const again = await prepare({ prepared: { ...last, state: 'unfinished' } });
  assert.deepEqual([again.code, again.bodies.length, again.last.state, again.last.candidates], [0, 0, 'ready', last.candidates]);
  assert.deepEqual([again.last.costUsd, again.last.calls, again.last.area, again.last.model], [last.costUsd, last.calls, last.area, last.model]);
});

test('a bug with which the app did not build is replaced by one other when the round runs again', async () => {
  let { last } = await prepare();
  for (const made of [2, 3]) {
    const again = await prepare({ prepared: withFailed(last, [{ number: made - 1, problem: 'build_failed' }]), random: () => 0.99 });
    assert.deepEqual([again.code, again.asked, again.last.state], [0, { bug: 1, check: 1 }, 'ready']);
    assert.deepEqual([again.last.area, again.last.model, again.last.attemptsUsed], [last.area, last.model, made]);
    assert.deepEqual(buildable(again.last).candidates.map(({ number }) => number), [made]);
    ({ last } = again);
  }
  const none = await prepare({ prepared: withFailed(last, [{ number: 3, problem: 'start_failed' }]) });
  assert.deepEqual([none.code, none.bodies.length, none.last.state], [0, 0, 'exhausted']);
});

test('R15: of a stored bug that nobody checked only the check is finished', async () => {
  const first = await prepare({ check: () => down(503)() });
  assert.deepEqual([first.code, first.last.state, states(first.last), first.last.attemptsUsed], [1, 'api_unavailable', ['unchecked'], 0]);
  const { last, bodies } = await prepare({ prepared: first.last });
  assert.ok(isCheck(bodies[0]));
  assert.deepEqual(last.candidates[0].mutant, first.last.candidates[0].mutant);
  assert.deepEqual([states(last), last.attemptsUsed], [['confirmed'], 1]);
  assert.equal(last.calls, first.last.calls + bodies.length);
  near(last.costUsd, first.last.costUsd + 0.002);
  const refused = await prepare({ prepared: first.last, check: (n) => (n === 1 ? no() : undefined) });
  assert.deepEqual(states(refused.last), ['rejected', 'confirmed']);
});

test('R15: a round that used up two attempts has only one more, in the same area and with the same model', async () => {
  const { last } = await prepare({ check: no });
  const prepared = { ...last, state: 'unfinished', candidates: last.candidates.slice(0, 2), attemptsUsed: 2, area: 'bed-5' };
  const again = await prepare({ prepared, random: () => 0.99 });
  assert.deepEqual(again.asked, { bug: 1, check: 1 });
  assert.deepEqual([again.last.area, again.last.model, states(again.last)], ['bed-5', last.model, ['rejected', 'rejected', 'confirmed']]);
  const none = await prepare({ prepared: last });
  assert.deepEqual([none.bodies.length, none.last.state], [0, 'exhausted']);
});

test('R14 every-generated-mutant-is-recorded: the bug is saved before its check, and every saved state can go on', async () => {
  const { saved } = await prepare({ check: (n) => (n === 1 ? no() : undefined) });
  assert.ok(saved.some((state) => states(state).join() === 'unchecked' && state.calls === 1 && state.costUsd === 0.01));
  for (const [i, prepared] of saved.entries()) {
    const { last } = await prepare({ prepared });
    const prints = last.candidates.map(({ fingerprint }) => fingerprint);
    assert.equal(last.state, 'ready', `state ${i}`);
    assert.deepEqual(prints.slice(0, prepared.candidates.length), prepared.candidates.map(({ fingerprint }) => fingerprint));
    assert.ok(last.calls >= prepared.calls && last.costUsd >= prepared.costUsd && last.attemptsUsed <= limits.attempts);
    assert.equal(withBugs({ bugs: [] }, [...roundBugs(prepared), ...roundBugs(last)]).bugs.length, new Set(prints).size);
  }
});

test('a crash after a paid bug leaves it saved', async () => {
  const saved = [];
  const save = (state) => {
    saved.push(structuredClone(state));
    if (state.candidates.length === 1) throw new Error('the disk is full');
  };
  await assert.rejects(prepare({ save }));
  assert.deepEqual([saved.at(-1).state, states(saved.at(-1))], ['unfinished', ['unchecked']]);
});

// --- A round without a bug -----------------------------------------------------

test('when nobody can replace a rejected bug, the round ends without one and its next attempt makes it', async () => {
  for (const [status, state] of [[503, 'api_unavailable'], [401, 'config_error']]) {
    const { code, last } = await prepare({ bug: (n) => (n > 1 ? down(status)() : undefined), check: no });
    assert.deepEqual([code, last.state, states(last), last.attemptsUsed], [1, state, ['rejected'], 1], status);
    const again = await prepare({ prepared: last });
    assert.deepEqual([again.code, again.last.state, states(again.last)], [0, 'ready', ['rejected', 'confirmed']], status);
  }
});

test('R18 config-error-is-not-retried: wrong keys are another state than an outage', async () => {
  const keys = await prepare({ bug: () => down(401)() });
  assert.deepEqual([keys.code, keys.last.state, keys.last.failures.length], [1, 'config_error', 1]);
  assert.ok(keys.last.failures[0].skipped.every(({ reason }) => reason === 'config_error'));
  const outage = await prepare({ bug: () => down(503)() });
  assert.deepEqual([outage.code, outage.last.state], [1, 'api_unavailable']);
  assert.deepEqual([outage.last.calls, outage.last.costUsd], [3, 0]);
});

test('R18 config-error-is-not-retried: a setup that does not fit stops the round before the first call', async () => {
  const { last } = await prepare();
  const setups = {
    'a file of an area is gone': { sources: { ...sources, 'src/bed2.ts': undefined } },
    'a missing ledger': { ledger: undefined },
    'a damaged ledger': { ledger: null },
    'no prompt': { prompt: '' },
    'a stored area that is gone': { prepared: { ...last, candidates: [], area: 'gone' } },
    'a stored model that is gone': { prepared: { ...last, candidates: [], model: 'gone' } },
    'bugs of another version of the suite': { prepared: { ...last, suiteCommit: 'b'.repeat(40) } },
    'bugs of the round in the ledger without its stored state': { ledger: withBugs(ledger, roundBugs(last)) },
  };
  for (const [name, change] of Object.entries(setups)) {
    const { code, last: end, bodies } = await prepare(change);
    assert.deepEqual([code, end.state, bodies.length], [1, 'config_error', 0], name);
    if (change.prepared) assert.deepEqual([end.costUsd, end.calls, end.candidates], [last.costUsd, last.calls, change.prepared.candidates], name);
  }
});

// --- The limits of the whole round (R19) ------------------------------------------

test('R19 generator-cost-always-recorded: a round that runs again adds its price and its calls to the earlier ones', async () => {
  const first = await prepare({ bug: () => down(500)() });
  assert.ok(first.last.costUsd > 0 && first.last.candidates.length === 0);
  const second = await prepare({ prepared: first.last });
  near(second.last.costUsd, first.last.costUsd + 0.012);
  assert.equal(second.last.calls, first.last.calls + 2);
});

test('a lasting outage (503) ends at the limit of the calls, not of the price, and then nobody is asked', async () => {
  let prepared = null;
  let runs = 0;
  do {
    ({ last: prepared } = await prepare({ prepared, bug: () => down(503)() }));
    runs += 1;
  } while (prepared.state === 'api_unavailable' && runs < 50);
  assert.deepEqual([prepared.state, prepared.calls, prepared.costUsd], ['budget_stop', limits.roundCalls, 0]);
  const { code, bodies, last } = await prepare({ prepared });
  assert.deepEqual([code, bodies.length, last.state, last.calls], [1, 0, 'budget_stop', limits.roundCalls]);
});

test('the price of the earlier attempts is taken off the limit of the round', async () => {
  const { last } = await prepare({ bug: () => down(503)() });
  const { last: end, bodies } = await prepare({ prepared: { ...last, costUsd: limits.roundUsd } });
  assert.deepEqual([end.state, bodies.length, end.costUsd], ['budget_stop', 0, limits.roundUsd]);
});

// --- What leaves the job ---------------------------------------------------------

test('the measuring job gets only the confirmed changes, without the reasons and the history', async () => {
  const { last } = await prepare({ check: (n) => (n === 1 ? no() : undefined) });
  const given = buildable(last);
  assert.deepEqual(given.candidates.map(({ number }) => number), [2]);
  assert.deepEqual(Object.keys(given), ['area', 'attemptsUsed', 'costUsd', 'minutes', 'candidates']);
  assert.deepEqual([given.attemptsUsed, given.costUsd, given.minutes], [2, last.costUsd, last.minutes]);
  for (const candidate of given.candidates) assert.deepEqual(Object.keys(candidate), ['number', 'file', 'original', 'replacement']);
});

test('R4: the log has only codes and numbers', async () => {
  const marked = (n, file) => reply(chat({ file, original: 'days > 3', replacement: `days > ${n} + 100`, rationale: { ...rationale, change: 'MARKER-5b' } }));
  for (const change of [{ bug: marked }, { bug: () => down(503)() }, { bug: marked, check: no }, { ledger: null }]) {
    const { logged } = await prepare(change);
    assert.ok(logged.length > 0 && !JSON.stringify(logged).includes('MARKER'));
    for (const args of logged) assert.doesNotThrow(() => quiet(() => logStep(...args)));
  }
});

function quiet(fn) {
  const { write } = process.stdout;
  process.stdout.write = () => true;
  try {
    fn();
  } finally {
    process.stdout.write = write;
  }
}

test('the script stores its state also when the app does not fit, and prints no path and no text', () => {
  const root = mkdtempSync(join(tmpdir(), 'evaluator-prepare-'));
  mkdirSync(join(root, 'app'));
  mkdirSync(join(root, 'runs'));
  writeFileSync(join(root, 'runs/ledger.json'), JSON.stringify(ledger));
  const script = fileURLToPath(new URL('../runner/prepare-bug.mjs', import.meta.url));
  const { status, stdout, stderr } = spawnSync(process.execPath, [script], {
    encoding: 'utf8',
    env: {
      ...process.env, ROUND_ID: '7', ATTEMPT: '1', SUITE_COMMIT: COMMIT, MODE: 'live', APP_DIR: join(root, 'app'), RUNS_DIR: join(root, 'runs'),
      OUT_DIR: join(root, 'out'), ERROR_FILE: join(root, 'error/e.log'), GENERATOR_PROMPT: '', OPENROUTER_API_KEY: '', GEMINI_API_KEY: '',
    },
  });
  assert.deepEqual([status, stderr], [1, '']);
  assert.match(stdout, /^prepare: config_error /m);
  const stored = JSON.parse(readFileSync(join(root, 'out/prepared.json'), 'utf8'));
  assert.deepEqual([stored.state, stored.candidates, stored.costUsd, stored.calls], ['config_error', [], 0, 0]);
  const { minutes, ...given } = JSON.parse(readFileSync(join(root, 'out/candidates.json'), 'utf8'));
  assert.equal(minutes, stored.minutes);
  assert.deepEqual(given, { area: null, attemptsUsed: 0, costUsd: 0, candidates: [] });
  assert.ok(!existsSync(join(root, 'error/e.log')));
  assert.ok(!stdout.includes(FILE));
});
