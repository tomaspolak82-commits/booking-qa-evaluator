// Is a proposed bug valid and new (spec P4, rules R5, R12 and R16)? Whether the application builds with it is checked later.
// A bug is { file, original, replacement, rationale: { change, situation, consequence } }.
import { applyBug } from './apply-bug.js';
import { parseProgram, partRanges } from './areas.js';
import { fingerprint } from './fingerprint.js';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const hasText = (value) => typeof value === 'string' && value.trim() !== '';

// Codes of what is wrong with the bug, empty when it is valid. A code never carries anything of the bug.
// `sources` is { path: text } of the application, `used` the fingerprints of the bugs that exist already.
// An area that does not fit the application throws: it is an error of the setup and another bug would not help.
export function mutantProblems({ mutant, area, sources, used }) {
  if (!isObject(mutant) || ![mutant.file, mutant.original, mutant.replacement].every((v) => typeof v === 'string')) {
    return ['not_an_object'];
  }
  const problems = codeProblems(mutant, area, sources, used);
  const { rationale } = mutant;
  const complete = isObject(rationale) && [rationale.change, rationale.situation, rationale.consequence].every(hasText);
  return complete ? problems : [...problems, 'rationale_missing'];
}

function codeProblems({ file, original, replacement }, area, sources, used) {
  const part = area.parts.find((p) => p.file === file);
  if (!part) return ['file_outside_area'];
  if (!Object.hasOwn(sources, file)) throw new Error(`${file} is missing`);
  const before = sources[file];
  const outsideBefore = outside(before, part.names);

  const at = original === '' ? -1 : before.indexOf(original);
  if (at === -1) return ['original_not_found'];
  if (before.indexOf(original, at + 1) !== -1) return ['original_repeated'];
  if (original === replacement) return ['no_code_change'];

  const after = applyBug(before, { original, replacement });
  let program;
  try {
    program = parseProgram(after);
  } catch {
    return ['does_not_parse'];
  }
  if (shape(program) === shape(parseProgram(before))) return ['no_code_change'];
  if (!staysInside(after, part.names, outsideBefore)) return ['outside_part'];
  return used.includes(fingerprint(file, before, after)) ? ['already_used'] : [];
}

// The file without the named parts.
function outside(text, names) {
  let rest = '';
  let from = 0;
  for (const { start, end } of partRanges(text, names).sort((a, b) => a.start - b.start)) {
    rest += `${text.slice(from, start)}\0`;
    from = end;
  }
  return rest + text.slice(from);
}

function staysInside(after, names, outsideBefore) {
  try {
    return outside(after, names) === outsideBefore;
  } catch {
    return false; // a named part is gone, for example renamed
  }
}

// The code as text without positions, comments and the way of writing (quotes, brackets around an expression, indentation).
const NOT_CODE = new Set(['start', 'end', 'loc', 'range', 'extra', 'leadingComments', 'trailingComments', 'innerComments']);

function shape(program) {
  return JSON.stringify(program, (key, value) => {
    if (NOT_CODE.has(key)) return undefined;
    if (typeof value === 'bigint') return `${value}n`;
    if (key === 'children' && Array.isArray(value)) return value.flatMap(visibleChild);
    return value;
  });
}

// JSX drops line breaks with the spaces around them, and a comment in braces shows nothing.
function visibleChild(child) {
  if (child.type === 'JSXExpressionContainer' && child.expression.type === 'JSXEmptyExpression') return [];
  if (child.type !== 'JSXText') return [child];
  const lines = child.value.split(/\r\n|\n|\r/);
  const text = lines
    .map((line, i) => {
      const left = i === 0 ? line : line.replace(/^[ \t]+/, '');
      return i === lines.length - 1 ? left : left.replace(/[ \t]+$/, '');
    })
    .filter((line) => line !== '')
    .join(' ');
  return text === '' ? [] : [{ type: 'JSXText', value: text }];
}
