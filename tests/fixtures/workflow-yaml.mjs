// Reads the YAML of the workflows as text (A9 allows no YAML library), only as much of it as the checks need.

// Lines without empty ones and comments. The dash of a list item counts as indentation, so "- run:" and "  env:" of
// one step have the same indent; dash marks the first line of an item.
export function linesOf(text) {
  return text
    .split(/\r?\n/)
    .filter((line) => line.trim() !== '' && !line.trimStart().startsWith('#'))
    .map((line) => {
      const [, spaces, dash = '', rest] = line.match(/^( *)(- +)?(.*)$/);
      return { indent: spaces.length + dash.length, dash: dash !== '', text: rest.trim().replace(/\s+#.*$/, '') };
    });
}

// Lines nested under the line at `index`.
export function under(lines, index) {
  const end = lines.findIndex((line, i) => i > index && line.indent <= lines[index].indent);
  return lines.slice(index + 1, end === -1 ? undefined : end);
}

// Value and nested lines of a key at the top level of `lines`, or null.
export function block(lines, key) {
  const index = lines.findIndex((line) => line.indent === lines[0].indent && line.text.startsWith(`${key}:`));
  return index === -1 ? null : { value: lines[index].text.slice(key.length + 1).trim(), lines: under(lines, index) };
}

export function jobsOf(text) {
  const { lines } = block(linesOf(text), 'jobs') ?? { lines: [] };
  return lines.flatMap((line, i) =>
    line.indent === lines[0].indent ? [{ name: line.text.replace(/:$/, ''), lines: under(lines, i) }] : [],
  );
}

export function stepsOf(job) {
  const { lines } = block(job.lines, 'steps') ?? { lines: [] };
  const starts = lines.flatMap((line, i) => (line.dash && line.indent === lines[0].indent ? [i] : []));
  return starts.map((start, n) => lines.slice(start, starts[n + 1]));
}

export const valueOf = (lines, key) => lines.find((line) => line.text.startsWith(`${key}:`))?.text.slice(key.length + 1).trim();
