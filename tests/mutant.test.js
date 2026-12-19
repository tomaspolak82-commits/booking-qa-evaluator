// Which bugs are valid and new (spec P4, rules R5, R12 and R16).
// The code in these tests is invented; none of it comes from the application.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mutantProblems } from '../src/mutant.js';
import { fingerprint } from '../src/fingerprint.js';

const FILE = 'src/garden.ts';
const PAGE = 'src/bed.tsx';
const GARDEN = `'use server';
import { seed } from './seed';

export function water(days: number) {
  // dry soil
  const dry = days > 3;
  return dry;
}

export function prune(age: number) {
  return age > 2;
}
`;
const BED = `export function Bed({ rows }: { rows: number }) {
  return (
    <p className="bed">
      Rows: {rows}
    </p>
  );
}
`;
const sources = { [FILE]: GARDEN, [PAGE]: BED, 'src/shed.ts': 'export const shed = 1;\n' };
const area = { id: 'watering', name: 'Zalévání', parts: [{ file: FILE, names: ['water'] }, { file: PAGE, names: ['*'] }], coreScenarios: ['US-01'] };
const rationale = { change: 'a later day', situation: 'a gardener waters', consequence: 'the bed is dry' };
const good = { file: FILE, original: 'days > 3', replacement: 'days > 4', rationale };
const problems = (change = {}, used = []) => mutantProblems({ mutant: { ...good, ...change }, area, sources, used });

test('a valid new bug has no problems', () => {
  assert.deepEqual(problems(), []);
  assert.deepEqual(problems({ file: PAGE, original: '{rows}\n', replacement: '{rows - 1}\n' }), []);
});

test('something that is not a bug is not_an_object', () => {
  for (const mutant of [null, undefined, 'text', 5, [], [good], {}, { ...good, file: 1 }, { ...good, original: null }, { ...good, replacement: undefined }]) {
    assert.deepEqual(mutantProblems({ mutant, area, sources, used: [] }), ['not_an_object']);
  }
});

test('R16 mutant-stays-in-area: a file of another area or a path around the list', () => {
  for (const file of ['src/shed.ts', '../src/garden.ts', 'src/../src/garden.ts', './src/garden.ts', '/src/garden.ts', 'src\\garden.ts', 'toString', '']) {
    assert.deepEqual(problems({ file }), ['file_outside_area'], file);
  }
});

test('R16 mutant-stays-in-area: a change outside the named parts of a shared file', () => {
  const outside = [
    ['age > 2', 'age > 3'],
    ["'use server';\n", ''],
    ["import { seed } from './seed';", "import { seed } from './seeds';"],
    ['function water', 'function soak'],
    ['  return dry;\n}', '  return dry;\n}\nexport const extra = 1;'],
    ['  return dry;\n}\n\nexport function prune(age: number) {\n  return age > 2;', '  return !dry;\n}\n\nexport function prune(age: number) {\n  return age > 3;'],
  ];
  for (const [original, replacement] of outside) assert.deepEqual(problems({ original, replacement }), ['outside_part'], replacement);
});

test('R16 mutant-stays-in-area: the quoted text may reach over the part when the change does not', () => {
  const original = '  return dry;\n}\n\nexport function prune';
  assert.deepEqual(problems({ original, replacement: original.replace('dry', '!dry') }), []);
});

test('the original must be in the file exactly once', () => {
  assert.deepEqual(problems({ original: 'days > 5' }), ['original_not_found']);
  assert.deepEqual(problems({ original: '' }), ['original_not_found']);
  assert.deepEqual(problems({ original: 'return' }), ['original_repeated']);
});

test('a file that does not parse after the change', () => {
  assert.deepEqual(problems({ replacement: 'days > ' }), ['does_not_parse']);
});

test('a change of comments, spaces or the way of writing only is no_code_change', () => {
  const none = [
    { original: 'days > 3', replacement: 'days > 3' },
    { original: '// dry soil', replacement: '// wet soil' },
    { original: 'days > 3', replacement: '(days>3) /* same */' },
    { original: "'use server'", replacement: '"use server"', file: FILE },
    { file: PAGE, original: '      Rows: {rows}\n', replacement: '  Rows: {rows}\n\n' },
    { file: PAGE, original: '{rows}\n', replacement: '{rows}\n{/* note */}\n' },
  ];
  for (const change of none) {
    const found = problems(change);
    assert.ok(found.includes('no_code_change'), JSON.stringify(change));
  }
});

test('a change of a text or of a space that the user sees is a change', () => {
  assert.deepEqual(problems({ file: PAGE, original: 'Rows: {', replacement: 'Rows:{' }), []);
  assert.deepEqual(problems({ file: PAGE, original: 'Rows:', replacement: 'Lines:' }), []);
});

test('removing a directive of the file is a change', () => {
  const whole = { ...area, parts: [{ file: FILE, names: ['*'] }] };
  const mutant = { ...good, original: "'use server';\n", replacement: '' };
  assert.deepEqual(mutantProblems({ mutant, area: whole, sources, used: [] }), []);
});

test('R12 mutant-without-rationale-is-invalid', () => {
  const missing = [undefined, null, 'text', [], {}, ...Object.keys(rationale).flatMap((key) => ['', ' \n', 5, undefined].map((value) => ({ ...rationale, [key]: value })))];
  for (const value of missing) assert.deepEqual(problems({ rationale: value }), ['rationale_missing']);
  assert.deepEqual(problems({ rationale: {}, replacement: 'days > ' }), ['does_not_parse', 'rationale_missing']);
});

test('R5 mutant-fingerprint-never-reused: a bug that was used is refused, also quoted more widely', () => {
  const used = [fingerprint(FILE, GARDEN, GARDEN.replace('days > 3', 'days > 4'))];
  assert.deepEqual(problems({}, used), ['already_used']);
  assert.deepEqual(problems({ original: 'const dry = days > 3;', replacement: 'const dry = days>4;' }, used), ['already_used']);
  assert.deepEqual(problems({ replacement: 'days > 5' }, used), []);
});

test('the codes carry nothing of the bug', () => {
  const codes = new Set(['not_an_object', 'file_outside_area', 'original_not_found', 'original_repeated', 'outside_part', 'does_not_parse', 'no_code_change', 'rationale_missing', 'already_used']);
  const mark = 'MARK_7f';
  const marked = [
    { file: mark }, { original: mark }, { replacement: mark }, { replacement: `${mark} (` }, { replacement: `days > 3 /* ${mark} */` },
    { rationale: mark }, { rationale: { change: mark } }, { [mark]: mark }, { original: 'age > 2', replacement: mark },
  ];
  for (const change of marked) for (const code of problems(change)) assert.ok(codes.has(code), code);
});

test('an area that does not fit the application is an error of the setup, not an invalid bug', () => {
  const run = (parts) => () => mutantProblems({ mutant: good, area: { ...area, parts }, sources, used: [] });
  assert.throws(run([{ file: FILE, names: ['soak'] }]), /unknown name: soak/);
  assert.throws(() => mutantProblems({ mutant: good, area, sources: {}, used: [] }), /src\/garden\.ts is missing/);
  assert.throws(() => mutantProblems({ mutant: good, area, sources: { [FILE]: 'const = ;' }, used: [] }), /does not parse/);
});
