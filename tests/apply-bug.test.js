import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyBug } from '../src/apply-bug.js';

const MARKER = 'QA-TRIAL-MARKER-5c1e';

test('applyBug replaces the only occurrence and keeps the rest', () => {
  assert.equal(applyBug('a OLD b', { original: 'OLD', replacement: 'NEW' }), 'a NEW b');
});

test('applyBug inserts the replacement literally, without $ patterns', () => {
  assert.equal(applyBug('a OLD b', { original: 'OLD', replacement: "$& $' $1" }), "a $& $' $1 b");
});

test('applyBug refuses a missing, repeated, overlapping, empty or unchanged snippet without showing it', () => {
  const cases = [
    ['text', { original: MARKER, replacement: 'x' }],
    [`${MARKER} ${MARKER}`, { original: MARKER, replacement: 'x' }],
    ['aaa', { original: 'aa', replacement: MARKER }],
    ['text', { original: '', replacement: MARKER }],
    [MARKER, { original: MARKER, replacement: MARKER }],
    [MARKER, { original: MARKER }],
  ];
  for (const [text, bug] of cases) {
    assert.throws(() => applyBug(text, bug), (error) => error instanceof Error && !error.message.includes(MARKER));
  }
});
