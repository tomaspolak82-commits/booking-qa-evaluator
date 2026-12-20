// The fingerprint of a bug (rule R5, architecture A13): the same change of the code has one fingerprint.
// The code in these tests is invented; none of it comes from the application.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fingerprint } from '../src/fingerprint.js';
import { applyBug } from '../src/apply-bug.js';

const FILE = 'src/garden.ts';
const BEFORE = `export function water(days: number) {
  const dry = days > 3;
  return dry;
}

export function prune(age: number) {
  if (age < 2) return false;
  return true;
}
`;
const print = (original, replacement) => fingerprint(FILE, BEFORE, applyBug(BEFORE, { original, replacement }));

test('R5 mutant-fingerprint-never-reused: a wider replacement with the same result has the same fingerprint', () => {
  const narrow = print('days > 3', 'days > 4');
  assert.equal(print('  const dry = days > 3;\n  return dry;', '  const dry = days > 4;\n  return dry;'), narrow);
  assert.equal(print(BEFORE, BEFORE.replace('> 3', '> 4')), narrow);
});

test('R5 mutant-fingerprint-never-reused: spaces, indentation, line breaks and line numbers do not matter', () => {
  const plain = print('days > 3', 'days > 4');
  assert.equal(print('  const dry = days > 3;', '\tconst dry =\n      days>4;\n'), plain);
  const moved = `\n\n// a new line above\n${BEFORE.replaceAll('  ', '    ')}`;
  assert.equal(fingerprint(FILE, moved, moved.replace('> 3', '> 4')), plain);
  const windows = BEFORE.replaceAll('\n', '\r\n');
  assert.equal(fingerprint(FILE, windows, windows.replace('> 3', '> 4')), plain);
});

test('another change, another line or another file has another fingerprint', () => {
  const prints = [
    print('days > 3', 'days > 4'),
    print('days > 3', 'days >= 3'),
    print('age < 2', 'age <= 2'),
    print('  return dry;\n', ''),
    print('  return true;\n', ''),
    print('  return dry;', '  days++;\n  return dry;'),
    print('  return true;', '  days++;\n  return true;'),
    fingerprint('src/shed.ts', BEFORE, BEFORE.replace('> 3', '> 4')),
  ];
  assert.equal(new Set(prints).size, prints.length);
});

test('a change of spaces inside a text is a change with its own fingerprint', () => {
  const texts = "const a = 'red rose';\nconst b = 'blue bell';\n";
  const red = fingerprint(FILE, texts, texts.replace('red rose', 'redrose'));
  assert.notEqual(red, fingerprint(FILE, texts, texts.replace('blue bell', 'bluebell')));
  assert.match(red, /redrose/);
});

test('a change of the number of spaces or lines inside a text has a fingerprint, the opposite change another one', () => {
  const pairs = [
    ["const a = 'red  rose';\n", "const a = 'red rose';\n"],
    ['const a = `red\n  rose`;\n', 'const a = `red\n    rose`;\n'],
    ['const a = `red\n\nrose`;\n', 'const a = `red\nrose`;\n'],
    ['const a = `red\nrose`;\n', 'const a = `redrose`;\n'],
  ];
  for (const [before, after] of pairs) {
    const there = fingerprint(FILE, before, after);
    assert.notEqual(there, fingerprint(FILE, after, before));
    const windows = (text) => `// above\n${text}`.replaceAll('\n', '\r\n');
    assert.equal(fingerprint(FILE, windows(before), windows(after)), there, 'line ends and other lines do not matter');
  }
});

test('the same file before and after has no fingerprint', () => {
  assert.throws(() => fingerprint(FILE, BEFORE, BEFORE), /no change/);
  assert.throws(() => fingerprint(FILE, BEFORE, `${BEFORE}\n\n`), /no change/);
});
