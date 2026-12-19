// The list of areas: which part of the application a bug of an area may change (spec P3, rule R16).
// The code in these tests is invented; none of it comes from the application.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { areaProblems, partRanges } from '../src/areas.js';

const TS = `import { seed } from './seed';

// Comment above.
export function water(days: number): string {
  return 'w' + days;
}

function prune(plant: { age: number }) {
  const water = 1;
  return plant.age > water;
}

export const harvest = async (n: number): Promise<number> => n * 2;
const LIMIT = 5;
const LEFT = 1, RIGHT = 2;
type Pot = { size: number };
export async function repot<T>(x: T) {
  return <T>x;
}
`;

const TSX = `export default function Bed({ rows }: { rows: number }) {
  return <p className="bed">{rows}</p>;
}
const Label = (props: { text: string }) => <b>{props.text}</b>;
`;

const cut = (text, names) => partRanges(text, names).map(({ name, start, end }) => [name, text.slice(start, end)]);

test('partRanges finds an exported and a private function, whole and without the comment above', () => {
  assert.deepEqual(cut(TS, ['water', 'prune']), [
    ['water', "export function water(days: number): string {\n  return 'w' + days;\n}"],
    ['prune', 'function prune(plant: { age: number }) {\n  const water = 1;\n  return plant.age > water;\n}'],
  ]);
});

test('partRanges finds constants, also an arrow function and one of several in a declaration', () => {
  assert.deepEqual(cut(TS, ['harvest', 'LIMIT', 'RIGHT']), [
    ['harvest', 'export const harvest = async (n: number): Promise<number> => n * 2;'],
    ['LIMIT', 'const LIMIT = 5;'],
    ['RIGHT', 'RIGHT = 2'],
  ]);
});

test('partRanges reads TSX', () => {
  assert.deepEqual(
    cut(TSX, ['Label', 'Bed']).map(([name, text]) => [name, text.slice(0, 12)]),
    [['Label', 'const Label '], ['Bed', 'export defau']],
  );
});

test('partRanges takes * as the whole file', () => {
  assert.deepEqual(partRanges(TS, ['*']), [{ name: '*', start: 0, end: TS.length }]);
});

test('partRanges refuses an unknown name, an import, a type, a name inside a function and a broken file', () => {
  for (const name of ['nothing', 'seed', 'Pot', 'plant']) assert.throws(() => partRanges(TS, [name]), { message: `unknown name: ${name}` });
  assert.throws(() => partRanges('export function (', ['a']), { message: 'the file does not parse' });
  assert.throws(() => partRanges('export function (', ['*']), { message: 'the file does not parse' });
});

// --- areaProblems ----------------------------------------------------------

const files = { 'a.ts': TS, 'b.tsx': TSX, 'c.ts': 'const only = 1;' };
// Eight areas without a problem: seven on files of their own, one on a part of a.ts.
const good = () => {
  const areas = Array.from({ length: 8 }, (_, i) => ({
    id: `area-${i}`,
    name: `Oblast ${i}`,
    parts: [{ file: `own-${i}.ts`, names: ['*'] }],
    coreScenarios: ['US-01'],
  }));
  areas[0].parts = [{ file: 'a.ts', names: ['water', 'LIMIT'] }];
  return areas;
};
const allFiles = { ...files, ...Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`own-${i}.ts`, 'const x = 1;'])) };
const problemsAfter = (change) => {
  const areas = good();
  change(areas);
  return areaProblems(areas, allFiles);
};

test('areaProblems is empty for a correct list, also when two areas share a file by names', () => {
  assert.deepEqual(problemsAfter(() => {}), []);
  assert.deepEqual(problemsAfter((areas) => (areas[1].parts = [{ file: 'a.ts', names: ['prune'] }])), []);
});

test('areaProblems finds every kind of wrong list', () => {
  const cases = [
    [(a) => a.pop(), 'only 7 areas, at least 8 are needed'],
    [(a) => (a[1].id = 'area-0'), 'area-0: the id is used twice'],
    [(a) => (a[1].id = 'Area 1'), 'area 2: the id is missing or malformed'],
    [(a) => (a[1].name = ' '), 'area-1: the name is missing'],
    [(a) => (a[1].parts = []), 'area-1: no parts'],
    [(a) => delete a[1].parts, 'area-1: no parts'],
    [(a) => (a[1].parts[0].names = []), 'area-1: own-1.ts has no names'],
    [(a) => (a[1].parts[0].names = ['*', 'x']), 'area-1: own-1.ts has * together with names'],
    [(a) => (a[1].coreScenarios = []), 'area-1: no core scenarios'],
    [(a) => (a[1].coreScenarios = ['US-1']), 'area-1: malformed core scenario'],
    [(a) => (a[1].parts[0].file = 'gone.ts'), 'area-1: gone.ts is missing'],
    [(a) => (a[0].parts[0].names = ['water', 'gone']), 'area-0: a.ts: unknown name: gone'],
    [(a) => (a[1].parts = [{ file: 'a.ts', names: ['*'] }]), 'a.ts: * in area-1, but the file is also in area-0'],
    [(a) => (a[1].parts = [{ file: 'a.ts', names: ['water'] }]), 'a.ts: water is in area-0 and area-1'],
    [(a) => a[0].parts.push({ file: 'a.ts', names: ['prune'] }), 'area-0: a.ts is listed twice'],
  ];
  for (const [change, expected] of cases) assert.deepEqual(problemsAfter(change), [expected]);
  assert.deepEqual(areaProblems({}, allFiles), ['the areas are not a list']);
});

test('areaProblems does not take an inherited property for a file', () => {
  assert.deepEqual(problemsAfter((a) => (a[1].parts[0].file = 'constructor')), ['area-1: constructor is missing']);
});

// --- The real list -----------------------------------------------------------

test('config/areas.json is correct apart from the application, which is not in this repository', () => {
  const areas = JSON.parse(readFileSync(new URL('../config/areas.json', import.meta.url), 'utf8'));
  // Invented sources with exactly the listed names, so that only the list itself is checked here.
  const sources = {};
  for (const { file, names } of areas.flatMap((area) => area.parts)) {
    sources[file] = (sources[file] ?? '') + names.filter((name) => name !== '*').map((name) => `const ${name} = 1;\n`).join('');
  }
  assert.deepEqual(areaProblems(areas, sources), []);
});
