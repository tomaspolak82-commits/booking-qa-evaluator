// The only file of a round that n8n reads (architecture A4, spec R4 and R13).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PREPARATION_STATES, buildSummary, summaryProblems } from '../src/public-summary.js';
import { STATES } from '../src/verdict.js';

const MARKER = 'QA-TRIAL-MARKER-5c1e if (slot.free)';
const areas = ['trial', 'booking-form'];
const input = {
  round: 1,
  date: '2026-12-19',
  area: 'trial',
  suiteCommit: 'a'.repeat(40),
  suiteDate: '2026-12-18',
  state: 'caught',
  costUsd: 0,
  minutes: 13.7,
};
const problems = (change) => summaryProblems({ ...input, ...change }, { areas });

test('public-outputs-have-no-mutant-details', () => {
  assert.deepEqual(summaryProblems(buildSummary(input), { areas }), []);
  for (const field of Object.keys(input)) {
    for (const value of [MARKER, `${input[field]} ${MARKER}`, `${input[field]}\n${MARKER}`, [input[field], MARKER], { text: MARKER }]) {
      const found = problems({ [field]: value });
      assert.ok(found.length >= 1, field);
      // Problems may reach a log, so they never repeat the value.
      assert.ok(!found.join('\n').includes('MARKER'), field);
    }
  }
  assert.ok(problems({ detail: 'x' }).length >= 1);
  assert.ok(!problems({ [MARKER]: 'x' }).join('\n').includes('MARKER'));
});

test('buildSummary keeps only the eight public fields', () => {
  assert.deepEqual(buildSummary({ ...input, detail: MARKER, caughtBy: ['a'] }), input);
});

test('every state of a round and of its preparation is allowed, others are not', () => {
  for (const state of [...STATES, ...PREPARATION_STATES]) assert.deepEqual(problems({ state }), []);
  assert.equal(problems({ state: 'running' }).length, 1);
});

test('values outside the format are reported', () => {
  const bad = {
    round: [0, -1, 1.5, '1', null],
    date: ['2026-13-01', '2026-02-30', '19. 12. 2026', '2026-12-19T06:00:00Z', ['2026-12-19']],
    suiteDate: ['2026-12-32', null],
    area: ['unknown', null],
    suiteCommit: ['a'.repeat(39), 'A'.repeat(40), ['a'.repeat(40)]],
    costUsd: [-1, NaN, Infinity, '0', null],
    minutes: [-1, NaN, Infinity, '1', null],
  };
  for (const [field, values] of Object.entries(bad)) {
    for (const value of values) assert.equal(problems({ [field]: value }).length, 1, `${field}: ${value}`);
  }
});

test('only a round without a bug may miss the area and the date of the suite, a wrong value is refused even there', () => {
  const { area, suiteDate, ...rest } = input;
  for (const state of PREPARATION_STATES) {
    assert.deepEqual(summaryProblems({ ...rest, state }, { areas }), []);
    assert.equal(summaryProblems({ ...rest, state, area: MARKER }, { areas }).length, 1);
    assert.equal(summaryProblems({ ...rest, state, suiteDate: null }, { areas }).length, 1);
    const { costUsd, ...unpaid } = rest;
    assert.equal(summaryProblems({ ...unpaid, state }, { areas }).length, 1);
  }
  for (const state of STATES) assert.equal(summaryProblems({ ...rest, state }, { areas }).length, 2);
});

test('a missing field and a summary that is not an object are reported', () => {
  for (const field of Object.keys(input)) {
    const { [field]: _, ...rest } = input;
    assert.ok(summaryProblems(rest, { areas }).length >= 1, field);
    assert.ok(summaryProblems(buildSummary(rest), { areas }).length >= 1, field);
  }
  for (const value of [null, undefined, 'text', [input]]) assert.ok(summaryProblems(value, { areas }).length >= 1);
});
