// What a round needs around a paid bug: to store it before its check, and to finish only the check (spec P4; rules R14, R15).
// No test calls a real model. The code in these tests is invented; none of it comes from the application.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkMutant } from '../runner/generate.mjs';
import limits from '../config/limits.json' with { type: 'json' };
import { CHECKED, GATE, GATE_TEXT, KEYS, MADE, area, bug, ceiling, chat, down, failure, fake, model, models, near, reply, run, second, sources, third, wide, yes } from './fixtures/garden.mjs';

// --- The bug is handed over before its check ---------------------------------

test('R14 every-generated-mutant-is-recorded: onMade gets the paid bug once, before the checker is asked', async () => {
  const { fetch, calls } = fake(down(500), () => reply(chat(bug)), down(503), yes);
  const seen = [];
  const onMade = (made) => seen.push({ made, callsBefore: calls.length });
  const result = await run(fetch, { models: [{ ...model, roles: ['bug', 'check'] }, second, third], onMade });
  assert.equal(seen.length, 1);
  assert.equal(seen[0].callsBefore, 2);
  const { costUsd, madeBy, ...rest } = seen[0].made;
  near(costUsd, ceiling(calls[0], model, limits.generateTokens) + 0.01);
  assert.equal(madeBy.model, second.id);
  assert.deepEqual(rest, { mutant: bug, problems: [], checked: false, checkReason: null, checkedBy: null, skipped: [{ role: 'bug', model: model.id, reason: 'api_unavailable' }], calls: 2 });
  assert.deepEqual([result.problems, result.checked, result.skipped.length, result.calls], [[], true, 2, 4]);
});

test('R14 every-generated-mutant-is-recorded: onMade gets also a bug that is not valid', async () => {
  const seen = [];
  const wrong = { ...bug, original: 'not there' };
  const result = await run(fake(() => reply(chat(wrong))).fetch, { onMade: (made) => seen.push(made) });
  assert.deepEqual(seen, [result]);
  assert.deepEqual([seen[0].mutant, seen[0].problems, seen[0].costUsd], [wrong, ['original_not_found'], 0.01]);
});

test('when the bug cannot be stored, nobody is paid for its check', async () => {
  const full = new Error('the disk is full');
  for (const onMade of [() => { throw full; }, () => Promise.reject(full)]) {
    const { fetch, calls } = fake(() => reply(chat(bug)));
    await assert.rejects(run(fetch, { onMade }), (error) => error === full);
    assert.equal(calls.length, 1);
  }
});

test('a bug made by the only model that could check it is kept, not lost', async () => {
  const { fetch } = fake(down(503), () => reply(chat(bug)));
  const result = await run(fetch, { models: [{ ...model, roles: ['bug'] }, second] });
  assert.deepEqual([result.mutant, result.problems, result.checked], [bug, ['config_error'], false]);
});

// --- The check alone ---------------------------------------------------------

const check = (fetch, change = {}) => checkMutant({ models, area, sources, mutant: bug, madeBy: MADE, keys: KEYS, fetch, limits, budgetUsd: limits.roundUsd, callsLeft: limits.roundCalls, ...change });

test('R15 retry-reuses-prepared-mutant: the check of a stored bug can be finished, with the price of the check only', async () => {
  for (const [causes, problems] of [[true, []], [false, ['not_confirmed']]]) {
    const { fetch, calls } = fake(() => reply(chat({ reason: 'why', causes }, { cost: 0.002, version: CHECKED.version })));
    assert.deepEqual(await check(fetch), { problems, checked: true, checkReason: 'why', costUsd: 0.002, checkedBy: CHECKED, skipped: [], calls: 1 });
    assert.deepEqual(calls.map(({ body }) => body.model), [second.id]);
  }
});

test('the check of a stored bug sees the same as the check of a new one', async () => {
  const fresh = fake(() => reply(chat(bug)), yes);
  await run(fresh.fetch, wide);
  const stored = fake(yes);
  await check(stored.fetch, wide);
  assert.deepEqual(stored.calls[0].body, fresh.calls[1].body);
  assert.ok(stored.calls[0].options.body.includes(GATE) && stored.calls[0].body.messages[1].content.includes(GATE_TEXT));
});

test('an outage or a wrong key is in the problems, and the family of the maker is never asked', async () => {
  for (const [status, kind] of [[500, 'api_unavailable'], [401, 'config_error']]) {
    const { fetch, calls } = fake(down(status));
    const { costUsd, ...result } = await check(fetch);
    assert.deepEqual(result, { problems: [kind], checked: false, checkReason: null, checkedBy: null, skipped: [{ role: 'check', model: second.id, reason: kind }], calls: 1 });
    near(costUsd, ceiling(calls[0], second, limits.checkTokens));
    assert.equal(calls.length, 1);
  }
});

test('a check that cannot work is found before the first call and costs nothing', async () => {
  const setups = {
    'one family only': { models: [model] },
    'an unknown route': { models: [model, { ...second, route: 'other' }] },
    'a missing file': { sources: {} },
    'a missing file that the bug does not change': { area: wide.area },
    'no area': { area: undefined },
    'a bug outside the area': { area: { ...area, parts: [{ file: 'src/shed.ts', names: ['shed'] }] } },
    'an unknown maker': { madeBy: null },
    'no bug': { mutant: null },
    'no budget': { budgetUsd: undefined },
    'no number of calls': { callsLeft: undefined },
  };
  for (const [name, change] of Object.entries(setups)) {
    const { fetch, calls } = fake();
    const error = await failure(check(fetch, change));
    assert.deepEqual([error.kind, error.costUsd, error.skipped, calls.length], ['config_error', 0, [], 0], name);
  }
});
