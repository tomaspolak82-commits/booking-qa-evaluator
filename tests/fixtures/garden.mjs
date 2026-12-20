// What the tests of the generator share: an invented garden, a bug in it and the answers of the models.
import assert from 'node:assert/strict';
import { inspect } from 'node:util';
import { ApiError, generateMutant } from '../../runner/generate.mjs';
import allModels from '../../config/models.json' with { type: 'json' };
import limits from '../../config/limits.json' with { type: 'json' };

export const FILE = 'src/garden.ts';
export const GARDEN = `export function water(days: number) {
  return days > 3;
}

export function prune(age: number) {
  return age > 2;
}
`;
export const sources = { [FILE]: GARDEN, 'src/shed.ts': 'export const shed = 1;\n' };
export const area = { id: 'watering', name: 'Zalévání', parts: [{ file: FILE, names: ['water'] }], coreScenarios: ['US-01'] };
// The same area with one more file, which takes part in the same behaviour.
export const GATE = 'src/gate.ts';
export const GATE_TEXT = 'export const gate = (days: number) => days < 30;\n';
export const wide = {
  area: { ...area, parts: [...area.parts, { file: GATE, names: ['gate'] }] },
  sources: { ...sources, [GATE]: GATE_TEXT },
};
export const rationale = { change: 'a later day', situation: 'a gardener waters', consequence: 'the bed is dry' };
export const bug = { file: FILE, original: 'days > 3', replacement: 'days > 4', rationale };
export const models = allModels.filter(({ backup }) => !backup); // the backups have their own tests at the end and in gemini.test.js
export const [model, second] = models;
export const KEY = 'test-key';
export const KEYS = { openrouter: KEY, gemini: 'test-gemini-key' };
export const PROMPT = 'the prompt of the test';

export const chat = (value, { cost = 0.01, finish = 'stop', version = 'google/gemini-9' } = {}) => ({
  model: version,
  choices: [{ finish_reason: finish, message: { content: typeof value === 'string' ? value : JSON.stringify(value) } }],
  usage: { cost },
});
export const reply = (body, status = 200) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
export const REASON = 'the bed waits one more day';
export const yes = () => reply(chat({ reason: REASON, causes: true }, { cost: 0.002, version: 'deepseek/deepseek-9' }));

// Answers the calls in turn: a function makes the response (or throws). Keeps what was asked.
export function fake(...answers) {
  const calls = [];
  const fetch = async (url, options) => {
    calls.push({ url, options, body: JSON.parse(options.body) });
    const answer = answers[calls.length - 1];
    assert.ok(answer, 'a call nobody expected');
    return answer(options);
  };
  return { fetch, calls };
}

export const run = (fetch, change = {}) =>
  generateMutant({ models, area, sources, earlier: [], used: [], prompt: PROMPT, keys: KEYS, fetch, limits, budgetUsd: limits.roundUsd, callsLeft: limits.roundCalls, ...change });

export async function failure(promise) {
  try {
    await promise;
  } catch (error) {
    assert.ok(error instanceof ApiError, inspect(error));
    return error;
  }
  return assert.fail('no error was thrown');
}

export const ceiling = (call, { maxPrice }, tokens) => (call.options.body.length / 2 * maxPrice.prompt + tokens * maxPrice.completion) / 1e6;
export const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} is not ${expected}`);

// Who made and who checked the bug in the usual answers.
export const MADE = { family: model.family, model: model.id, version: 'google/gemini-9' };
export const CHECKED = { family: second.family, model: second.id, version: 'deepseek/deepseek-9' };
export const down = (status) => () => reply({ error: { code: status, message: 'x' } }, status);
export const third = { id: '~test/third-latest', family: 'third', route: 'openrouter', roles: ['bug', 'check'], backup: false, providers: ['test'], maxPrice: { prompt: 1, completion: 5 } };
