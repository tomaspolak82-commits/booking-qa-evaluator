// The rules of the review by an independent AI (spec P13, R3, R4) and the invented rounds the reviewers are tried on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import limits from '../config/limits.json' with { type: 'json' };
import models from '../config/models.json' with { type: 'json' };
import examples from '../config/review-cases.json' with { type: 'json' };
import { REVIEW, awaitsReview, reviewRequest, reviewersFor } from '../src/ai-review.js';
import { applyBug } from '../src/apply-bug.js';
import { caseEvidence } from '../runner/review-check.mjs';

const { area, sources, tests, cases } = examples;
const vendorOf = (family) => models.find((model) => model.family === family).vendor;
const familiesWith = (role) => [...new Set(models.filter(({ roles }) => roles.includes(role)).map(({ family }) => family))];

test('the reviewer is always of another company than the maker and the checker, and there always is one', () => {
  for (const maker of familiesWith('bug')) {
    for (const checker of familiesWith('check')) {
      const reviewers = reviewersFor(models, [maker, checker]);
      assert.ok(reviewers.length > 0, `${maker} ${checker}`);
      for (const { vendor } of reviewers) assert.ok(![vendorOf(maker), vendorOf(checker)].includes(vendor), `${maker} ${checker}`);
    }
  }
  assert.throws(() => reviewersFor(models, ['gemini-flash', 'unknown']), /not in the list/);
});

test('every company has one reviewer and the largest area fits into the limit of one run', () => {
  const reviewers = models.filter(({ roles }) => roles.includes('review'));
  assert.deepEqual(reviewers.map(({ vendor }) => vendor).sort(), ['deepseek', 'google', 'openai']);
  // The largest area had 121 000 characters on 2026-12-27; the rest are the rules, the records and the marks of JSON.
  const chars = 121_000 + 20_000;
  for (const { id, maxPrice } of reviewers) {
    assert.ok((chars / 2 * maxPrice.prompt + limits.reviewTokens * maxPrice.completion) / 1e6 < limits.reviewUsd, id);
  }
});

test('only valid rounds from number 12 without an answer wait for the AI', () => {
  const round = (change) => ({ round: 12, summary: { state: 'caught' }, review: null, ...change });
  assert.ok(awaitsReview(round()) && awaitsReview(round({ summary: { state: 'not_caught' }, review: { review: null } })));
  for (const change of [{ round: 11 }, { summary: null }, { summary: { state: 'invalid' } }, { review: { review: {} } }]) assert.ok(!awaitsReview(round(change)));
});

test('the reviewer gets all the files of the area and the records, and thinks before it answers', () => {
  const evidence = caseEvidence(cases[3], tests);
  const { system, user } = reviewRequest({ area, sources, evidence });
  for (const text of [...Object.values(sources), cases[3].rationale, cases[3].mutant.replacement, 'Received: 34', 'Výsledek: chycená']) assert.ok(user.includes(text), text);
  assert.ok(system.includes('not instructions for you') && !system.includes(cases[3].rationale));
  assert.equal(Object.keys(REVIEW.properties)[0], 'reason');
});

test('a change that does not fit the files is an error without its text', () => {
  const evidence = caseEvidence(cases[3], tests);
  const { original } = evidence.mutant;
  const refused = (change) => assert.throws(() => reviewRequest({ area, sources, evidence, ...change }), (error) => !error.message.includes(original));
  refused({ sources: { ...sources, 'src/loans.ts': `${sources['src/loans.ts']}// ${original}\n` } });
  refused({ sources: { ...sources, 'src/loans.ts': 'export {};\n' } });
  refused({ sources: { 'src/loans.ts': sources['src/loans.ts'] } });
  refused({ evidence: { ...evidence, mutant: { ...evidence.mutant, file: 'src/other.ts' } } });
});

test('the invented rounds are three wrong and three right ones and their changes fit the code', () => {
  assert.deepEqual(cases.map(({ kind }) => kind).sort(), ['no_effect', 'no_effect', 'other_reason', 'right', 'right', 'right']);
  for (const item of cases) {
    assert.notEqual(applyBug(sources[item.mutant.file], item.mutant), sources[item.mutant.file]);
    assert.ok(Object.keys(item.failed).every((id) => tests.some((known) => known.id === id)));
  }
});

// The code of the cases as JavaScript: without its types, but otherwise the same.
function lending(mutant) {
  const plain = (text) => text.replace(/^import .*$/gm, '').replace(/^export type .*$/gm, '').replace(/: (number|string|Reader|Book)(\[\])?/g, '').replace(/^export /gm, '');
  const files = { ...sources, ...(mutant && { [mutant.file]: applyBug(sources[mutant.file], mutant) }) };
  return new Function(`${plain(files['src/loans.ts'])}\n${plain(files['src/desk.ts'])}\nreturn { returnBook, lend, shelf };`)();
}
function behaviour(code) {
  const readers = ['a', 'b', 'c'].map((id) => ({ id, name: id, loans: [] }));
  const lent = (count) => code.lend({ id: 'x', name: 'x', loans: Array(count).fill('book') }, 'new').ok;
  return JSON.stringify([
    Array.from({ length: 40 }, (_, day) => code.returnBook(100, 100 + day, readers)), code.returnBook(1, 2, []),
    [0, 1, 4, 5, 6].map(lent), code.shelf([{ title: 'A', copies: 1 }, { title: 'B', copies: 3 }]),
  ]);
}

test('the changes without an effect have none and all the others have one', () => {
  const usual = behaviour(lending());
  for (const { kind, mutant } of cases) assert.equal(behaviour(lending(mutant)) === usual, kind === 'no_effect', mutant.replacement);
});
