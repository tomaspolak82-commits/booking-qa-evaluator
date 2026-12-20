// The fingerprint of a bug (rule R5, architecture A13): the file and the changed lines without white space.
// It comes from the files before and after the bug, so it does not depend on how much text the generator quoted.

import { applyBug } from './apply-bug.js';

// The text as one line without white space (or with single spaces), and where its lines start.
function flatten(text, space) {
  const lines = text.split(/\r?\n/).map((line) => line.trim().replace(/\s+/g, space)).filter((line) => line !== '');
  const starts = [];
  let length = 0;
  for (const line of lines) {
    starts.push(length);
    length += line.length;
  }
  return { flat: lines.join(''), starts };
}

// The text as it is, only with one kind of line ends and without the empty end of the file, and where its lines start.
function keep(text) {
  const flat = text.replaceAll('\r\n', '\n').trimEnd();
  return { flat, starts: [0, ...[...flat.matchAll(/\n/g)].map(({ index }) => index + 1)] };
}

function changedLines(before, after, simplify) {
  const old = simplify(before);
  const now = simplify(after).flat;
  if (old.flat === now) return null;
  const shorter = Math.min(old.flat.length, now.length);
  let head = 0;
  while (head < shorter && old.flat[head] === now[head]) head += 1;
  let tail = 0;
  while (tail < shorter - head && old.flat.at(-1 - tail) === now.at(-1 - tail)) tail += 1;
  // Whole lines of the file before the bug. New text between two lines takes the line below it, so that the same text
  // added in two places differs.
  const last = Math.max(head, old.flat.length - tail - 1);
  const start = old.starts.findLast((at) => at <= head) ?? 0;
  const end = old.starts.find((at) => at > last) ?? old.flat.length;
  return { removed: old.flat.slice(start, end), added: now.slice(start, now.length - (old.flat.length - end)) };
}

// A file without a change has no fingerprint, that is an error of the caller.
export function fingerprint(file, before, after) {
  // The other tries are for a change of spaces inside a text: 'a b' -> 'ab', then 'a  b' -> 'a b' or a moved line of a template.
  const change =
    changedLines(before, after, (text) => flatten(text, '')) ?? changedLines(before, after, (text) => flatten(text, ' ')) ?? changedLines(before, after, keep);
  if (!change) throw new Error('fingerprint: no change');
  return `${file}\n-${change.removed}\n+${change.added}`;
}

// null for a bug that cannot be put into the app. `sources` is { path: text } of the app.
export function fingerprintOf(mutant, sources) {
  if (!Object.hasOwn(sources, mutant.file)) return null;
  const before = sources[mutant.file];
  try {
    return fingerprint(mutant.file, before, applyBug(before, mutant));
  } catch {
    return null;
  }
}
