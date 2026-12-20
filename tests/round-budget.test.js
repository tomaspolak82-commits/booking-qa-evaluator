// The two limits of one round, the price and the number of calls (spec P12; rules R7, R19). No test calls a real model.
// The code in these tests is invented; none of it comes from the application.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkMutant } from '../runner/generate.mjs';
import allModels from '../config/models.json' with { type: 'json' };
import limits from '../config/limits.json' with { type: 'json' };
import { KEYS, MADE, area, bug, ceiling, chat, down, failure, fake, model, models, near, reply, run, second, sources, third, yes } from './fixtures/garden.mjs';

const free = () => reply({ ...chat(bug), usage: {} }); // the service does not say the price
const made = () => reply(chat(bug));
const check = (fetch, change = {}) =>
  checkMutant({ models, area, sources, mutant: bug, madeBy: MADE, keys: KEYS, fetch, limits, budgetUsd: limits.roundUsd, callsLeft: limits.roundCalls, ...change });
const stopped = (role, ...asked) => asked.map(({ id }) => ({ role, model: id, reason: 'budget_stop' }));

// The highest prices of the calls of one usual attempt.
async function ceilings() {
  const { fetch, calls } = fake(down(503), made, yes);
  await run(fetch, { models: [model, second, third] });
  return [ceiling(calls[0], model, limits.generateTokens), ceiling(calls[1], second, limits.generateTokens), ceiling(calls[2], model, limits.checkTokens)];
}

// --- The price -----------------------------------------------------------------

test('a model that could cost more than the rest is not called and a cheaper one answers', async () => {
  const [dear, cheap] = await ceilings();
  assert.ok(cheap < dear);
  const { fetch, calls } = fake(made, yes);
  const result = await run(fetch, { models: [model, second, third], budgetUsd: dear - 1e-6 });
  assert.equal(result.madeBy.model, second.id);
  assert.deepEqual(result.skipped, stopped('bug', model));
  assert.deepEqual([result.problems, result.calls, calls.length], [[], 2, 2]);
});

test('a call that fits exactly is sent', async () => {
  const [dear] = await ceilings();
  const { fetch, calls } = fake(made);
  await run(fetch, { budgetUsd: dear });
  assert.equal(calls[0].body.model, model.id);
});

test('when no model fits, it is budget_stop without a call, also with a rest below zero', async () => {
  for (const budgetUsd of [0.0001, 0, -0.5]) {
    const error = await failure(run(fake().fetch, { budgetUsd }));
    assert.deepEqual([error.kind, error.costUsd, error.calls, error.skipped], ['budget_stop', 0, 0, stopped('bug', model, second)]);
    const { costUsd, calls, ...result } = await check(fake().fetch, { budgetUsd });
    assert.deepEqual([costUsd, calls], [0, 0]);
    assert.deepEqual(result, { problems: ['budget_stop'], checked: false, checkReason: null, checkedBy: null, skipped: stopped('check', second) });
  }
});

test('an outage of one model and no money for the other one is budget_stop, in any order', async () => {
  const [dear, cheap] = await ceilings();
  const after = fake(down(500));
  const error = await failure(run(after.fetch, { budgetUsd: dear }));
  assert.deepEqual([error.kind, error.calls, error.skipped.map(({ reason }) => reason)], ['budget_stop', 1, ['api_unavailable', 'budget_stop']]);
  near(error.costUsd, dear);
  const before = await failure(run(fake(down(503)).fetch, { budgetUsd: cheap }));
  assert.deepEqual([before.kind, before.skipped.map(({ reason }) => reason)], ['budget_stop', ['budget_stop', 'api_unavailable']]);
});

test('the price of the bug is taken off before its check, and the bug is kept', async () => {
  const [dear] = await ceilings();
  const { fetch, calls } = fake(free);
  const result = await run(fetch, { budgetUsd: dear });
  assert.deepEqual([result.mutant, result.problems, result.checked, result.calls, calls.length], [bug, ['budget_stop'], false, 1, 1]);
  assert.deepEqual(result.skipped, stopped('check', second));
  near(result.costUsd, dear);
});

test('R19 generator-cost-always-recorded: never more than the budget is spent, also when nobody says the price', async () => {
  for (const answer of [down(503), down(500), () => reply('{"choices": [')]) {
    for (let budgetUsd = 0; budgetUsd < 0.7; budgetUsd += 0.01) {
      let bugs = 0;
      const fetch = async (url, { body }) => (body.includes('causes = false') ? answer() : (bugs += 1) < 2 ? answer() : free());
      const costUsd = await run(fetch, { models: allModels, budgetUsd }).then((result) => result.costUsd, (error) => error.costUsd);
      assert.ok(costUsd <= budgetUsd + 1e-9, `${costUsd} of ${budgetUsd}`);
    }
  }
});

test('a call that the service refused before the model worked costs nothing, unless the service says a price', async () => {
  for (const status of [429, 503]) {
    const error = await failure(run(fake(down(status), down(status)).fetch));
    assert.deepEqual([error.kind, error.costUsd, error.calls], ['api_unavailable', 0, 2]);
  }
  const priced = () => reply({ error: { code: 503, message: 'x' }, usage: { cost: 0.03 } }, 503);
  near((await failure(run(fake(priced, down(503)).fetch))).costUsd, 0.03);
  // Inside an answer with the status 200 the model may have worked already.
  const { fetch, calls } = fake(() => reply({ error: { code: 503, message: 'x' } }), down(503));
  near((await failure(run(fetch))).costUsd, ceiling(calls[0], model, limits.generateTokens));
});

// --- The number of calls --------------------------------------------------------

test('with one call left the bug is made and kept, and its check is not called', async () => {
  const { fetch, calls } = fake(made);
  const result = await run(fetch, { callsLeft: 1 });
  assert.deepEqual([result.mutant, result.problems, result.checked, result.calls, calls.length], [bug, ['budget_stop'], false, 1, 1]);
  assert.deepEqual(result.skipped, stopped('check', second));
});

test('with no call left nobody is called', async () => {
  const error = await failure(run(fake().fetch, { callsLeft: 0 }));
  assert.deepEqual([error.kind, error.costUsd, error.calls, error.skipped], ['budget_stop', 0, 0, stopped('bug', model, second)]);
  const result = await check(fake().fetch, { callsLeft: 0 });
  assert.deepEqual([result.problems, result.calls], [['budget_stop'], 0]);
});

test('an outage before the last call is used up is budget_stop', async () => {
  const error = await failure(run(fake(down(503)).fetch, { callsLeft: 1 }));
  assert.deepEqual([error.kind, error.calls, error.skipped.map(({ reason }) => reason)], ['budget_stop', 1, ['api_unavailable', 'budget_stop']]);
});

test('a failed call counts, a timeout too, a model skipped for its key or its price does not', async () => {
  const broken = () => { throw new DOMException('x', 'TimeoutError'); };
  const outage = await failure(run(fake(down(503), broken).fetch));
  assert.deepEqual([outage.kind, outage.calls], ['api_unavailable', 2]);
  const key = await failure(run(fake(down(401)).fetch));
  assert.deepEqual([key.kind, key.calls], ['config_error', 1]);
  const noKey = await failure(run(fake().fetch, { keys: {} }));
  assert.deepEqual([noKey.kind, noKey.calls], ['config_error', 0]);
  const long = await failure(run(fake().fetch, { limits: { ...limits, inputChars: 10 } }));
  assert.deepEqual([long.kind, long.calls], ['config_error', 0]);
  const checked = await run(fake(made, down(503), yes).fetch, { models: [model, second, third] });
  assert.equal(checked.calls, 3);
});

test('the longest attempts with all the models fit into the calls of a round', async () => {
  let longest = 0;
  for (const maker of allModels.filter(({ roles }) => roles.includes('bug'))) {
    const makers = [...allModels.filter((item) => item !== maker), maker]; // the one that answers is the last one asked
    const idOf = (url, body) => /models\/(.+):generateContent$/.exec(url)?.[1] ?? body.model;
    const value = { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(bug) }] } }], ...chat(bug) };
    const fetch = async (url, { body }) =>
      (!body.includes('causes = false') && idOf(url, JSON.parse(body)) === maker.id ? reply(value) : down(503)());
    const { madeBy, calls } = await run(fetch, { models: makers, budgetUsd: 100 });
    assert.equal(madeBy.model, maker.id);
    longest = Math.max(longest, calls);
  }
  assert.equal(longest, 6);
  assert.ok(limits.attempts * longest <= limits.roundCalls);
});
