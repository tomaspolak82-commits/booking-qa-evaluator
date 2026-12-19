// Puts a bug into the text of one file. The errors never contain the snippet, because they may be logged.
export function applyBug(text, { original, replacement }) {
  if (typeof original !== 'string' || original === '') throw new Error('applyBug: original must be a non-empty text');
  if (typeof replacement !== 'string') throw new Error('applyBug: replacement must be a text');
  if (original === replacement) throw new Error('applyBug: replacement equals original');
  const at = text.indexOf(original);
  if (at === -1) throw new Error('applyBug: original is not in the file');
  if (text.indexOf(original, at + 1) !== -1) throw new Error('applyBug: original is in the file more than once');
  return text.slice(0, at) + replacement + text.slice(at + original.length);
}
