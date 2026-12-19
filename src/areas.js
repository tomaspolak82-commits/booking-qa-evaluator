// Areas of the application (config/areas.json): where a bug of an area may be, and whether the list fits the application.
// An area is { id, name, parts: [{ file, names }], coreScenarios }; names are functions and constants at the top
// level of the file, ['*'] is the whole file.
import { parse } from '@babel/parser';

const MIN_AREAS = 8;

// JSX first; a .ts file may hold syntax that JSX forbids, such as the type assertion <T>x.
export function parseProgram(text) {
  for (const plugins of [['typescript', 'jsx'], ['typescript']]) {
    try {
      return parse(text, { sourceType: 'module', plugins }).program;
    } catch {
      // tried without JSX, then reported below
    }
  }
  throw new Error('the file does not parse');
}

function declared(statement) {
  const { start, end } = statement;
  const node = statement.declaration ?? statement;
  if (node.type === 'FunctionDeclaration' && node.id) return [{ name: node.id.name, start, end }];
  if (node.type !== 'VariableDeclaration') return [];
  const single = node.declarations.length === 1;
  return node.declarations
    .filter((d) => d.id.type === 'Identifier')
    .map((d) => ({ name: d.id.name, start: single ? start : d.start, end: single ? end : d.end }));
}

// Positions of the named parts in the text, in the order of the names. An unknown name is an error.
export function partRanges(text, names) {
  const known = new Map(parseProgram(text).body.flatMap(declared).map((range) => [range.name, range]));
  return names.map((name) => {
    if (name === '*') return { name, start: 0, end: text.length };
    const range = known.get(name);
    if (!range) throw new Error(`unknown name: ${name}`);
    return range;
  });
}

const filled = (list) => Array.isArray(list) && list.length > 0;

// What is wrong with the list; empty when it fits. `files` is { path: text } of the application.
export function areaProblems(areas, files) {
  if (!Array.isArray(areas)) return ['the areas are not a list'];
  const problems = [];
  if (areas.length < MIN_AREAS) problems.push(`only ${areas.length} areas, at least ${MIN_AREAS} are needed`);

  const ids = new Set();
  const owners = new Map(); // file -> [{ id, names }]
  for (const [index, area] of areas.entries()) {
    const valid = typeof area.id === 'string' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(area.id);
    const id = valid ? area.id : `area ${index + 1}`;
    if (!valid) problems.push(`${id}: the id is missing or malformed`);
    else if (ids.has(id)) problems.push(`${id}: the id is used twice`);
    ids.add(id);
    if (typeof area.name !== 'string' || area.name.trim() === '') problems.push(`${id}: the name is missing`);
    if (!filled(area.coreScenarios)) problems.push(`${id}: no core scenarios`);
    else if (!area.coreScenarios.every((s) => /^(US|TK)-\d\d$/.test(s))) problems.push(`${id}: malformed core scenario`);
    if (!filled(area.parts)) {
      problems.push(`${id}: no parts`);
      continue;
    }
    const seen = new Set();
    for (const { file, names } of area.parts) {
      if (seen.has(file)) {
        problems.push(`${id}: ${file} is listed twice`);
        continue;
      }
      seen.add(file);
      if (!filled(names)) {
        problems.push(`${id}: ${file} has no names`);
        continue;
      }
      if (names.includes('*') && names.length > 1) problems.push(`${id}: ${file} has * together with names`);
      else problems.push(...fileProblems(files, file, names).map((problem) => `${id}: ${problem}`));
      owners.set(file, [...(owners.get(file) ?? []), { id, names }]);
    }
  }
  for (const [file, users] of owners) problems.push(...sharedProblems(file, users));
  return problems;
}

function fileProblems(files, file, names) {
  if (!Object.hasOwn(files, file)) return [`${file} is missing`];
  const problems = new Set();
  for (const name of names) {
    try {
      partRanges(files[file], [name]);
    } catch (error) {
      problems.add(`${file}: ${error.message}`);
    }
  }
  return [...problems];
}

// A part belongs to one area only.
function sharedProblems(file, users) {
  const whole = users.find(({ names }) => names.includes('*'));
  if (whole) {
    const others = users.filter((user) => user !== whole).map(({ id }) => id);
    return others.length ? [`${file}: * in ${whole.id}, but the file is also in ${others.join(', ')}`] : [];
  }
  const owner = new Map();
  const problems = [];
  for (const { id, names } of users) {
    for (const name of names) {
      if (owner.has(name)) problems.push(`${file}: ${name} is in ${owner.get(name)} and ${id}`);
      else owner.set(name, id);
    }
  }
  return problems;
}
