// Which area and which model come next (rules R10, R14 and R20).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pickArea, pickModel } from '../src/pick.js';

const AREAS = JSON.parse(readFileSync(new URL('../config/areas.json', import.meta.url), 'utf8'));
const MODELS = ['model-a', 'model-b'].map((family) => ({ id: `~test/${family}-latest`, family, backup: false }));
const BACKUP = { id: 'model-a-latest', family: 'model-a', backup: true };
const ROUNDS = 120;
const SEEDS = Array.from({ length: 200 }, (_, i) => i + 1);

// Repeatable random numbers (mulberry32), so that a failure can be repeated.
function randomFrom(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function simulate(areas, seed) {
  const random = randomFrom(seed);
  const history = [];
  for (let round = 0; round < ROUNDS; round += 1) {
    const area = pickArea({ areas, history, random });
    history.push({ area, family: pickModel({ models: [...MODELS, BACKUP], area, history }).family });
  }
  return history;
}

const spread = (counts) => Math.max(...counts) - Math.min(...counts);
const uses = (ids, list) => ids.map((id) => list.filter((x) => x === id).length);
const rounds = (...ids) => ids.map((area) => ({ area, family: 'model-a' }));

for (const count of [13, 8]) {
  const areas = AREAS.slice(0, count);
  const ids = areas.map(({ id }) => id);

  test(`R10 area-not-repeated-within-five-rounds: ${ROUNDS} rounds with ${count} areas`, () => {
    for (const seed of SEEDS) {
      const picked = simulate(areas, seed).map(({ area }) => area);
      picked.forEach((area, i) => assert.ok(!picked.slice(Math.max(0, i - 5), i).includes(area), `seed ${seed}, round ${i}`));
    }
  });

  test(`R20 areas-are-balanced: ${ROUNDS} rounds with ${count} areas`, (t) => {
    let worst = 0;
    for (const seed of SEEDS) {
      const picked = simulate(areas, seed).map(({ area }) => area);
      picked.forEach((_, i) => { worst = Math.max(worst, spread(uses(ids, picked.slice(0, i + 1)))); });
    }
    t.diagnostic(`biggest difference in uses after any round: ${worst}`);
    assert.ok(worst <= 1);
  });

  test(`R14 both models reach every area and are used evenly: ${ROUNDS} rounds with ${count} areas`, (t) => {
    let inArea = 0;
    let overall = 0;
    for (const seed of SEEDS) {
      const history = simulate(areas, seed);
      const models = (list) => uses(['model-a', 'model-b'], list.map(({ family }) => family));
      for (const id of ids) {
        const counts = models(history.filter(({ area }) => area === id));
        assert.ok(Math.min(...counts) > 0, `seed ${seed}, ${id}`);
        inArea = Math.max(inArea, spread(counts));
      }
      history.forEach((_, i) => { overall = Math.max(overall, spread(models(history.slice(0, i + 1)))); });
    }
    t.diagnostic(`biggest difference between the models: ${inArea} in one area, ${overall} at any moment overall`);
    assert.ok(inArea <= 1);
    assert.ok(overall <= count);
  });
}

test('R20 areas-are-balanced: the least used allowed area wins, a tie is decided by chance', () => {
  const areas = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((id) => ({ id }));
  const history = rounds('f', 'a', 'b', 'c', 'd', 'e');
  assert.equal(pickArea({ areas, history, random: () => 0 }), 'g');
  assert.equal(pickArea({ areas, history, random: () => 0.99 }), 'h');
  assert.equal(pickArea({ areas: areas.slice(0, 6), history, random: () => 0.5 }), 'f');
});

test('the sixth last area may come back', () => {
  const areas = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({ id }));
  assert.equal(pickArea({ areas, history: rounds('a', 'b', 'c', 'd', 'e', 'f'), random: () => 0 }), 'a');
});

test('no allowed area, no model and a history without an area or a model are errors', () => {
  const areas = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id }));
  assert.throws(() => pickArea({ areas, history: rounds('a', 'b', 'c', 'd', 'e'), random: () => 0 }), /no area/);
  assert.throws(() => pickArea({ areas, history: [{ family: 'model-a' }], random: () => 0 }), /history/);
  assert.throws(() => pickModel({ models: MODELS, area: 'a', history: [{ area: 'a' }] }), /history/);
  assert.throws(() => pickModel({ models: [], area: 'a', history: [] }), /no model/);
  assert.throws(() => pickModel({ models: [BACKUP], area: 'a', history: [] }), /no model/);
});

test('pickModel takes the model less used in the area, then the one less used overall', () => {
  const history = [{ area: 'a', family: 'model-a' }, { area: 'b', family: 'model-b' }, { area: 'b', family: 'model-a' }];
  const pick = (change) => pickModel({ models: MODELS, area: 'a', history, ...change }).family;
  assert.equal(pick({}), 'model-b');
  assert.equal(pick({ area: 'c' }), 'model-b');
  assert.equal(pick({ area: 'c', history: [] }), 'model-a');
  assert.equal(pick({ models: [MODELS[0]] }), 'model-a');
});

test('pickModel never picks a backup, and a bug made by a backup counts for its family', () => {
  assert.equal(pickModel({ models: [BACKUP, ...MODELS], area: 'a', history: [] }), MODELS[0]);
  const spare = { id: 'spare', family: 'spare', backup: true };
  assert.equal(pickModel({ models: [spare, ...MODELS], area: 'a', history: [{ area: 'a', family: 'model-a' }] }), MODELS[1]);
  assert.equal(pickModel({ models: [spare, ...MODELS], area: 'a', history: [{ area: 'a', family: 'spare' }] }), MODELS[0]);
});
