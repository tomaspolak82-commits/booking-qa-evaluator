// The page a person reads after a trial of the models: what each usable bug does, in a random order, without the name of
// the model, without code and without paths of files.

const CODE = '[kód]';
const HIDDEN = '\u0000'; // stands for CODE until the marks of Markdown are gone

// `attempts` are the attempts after the build. Returns { text, numbers }, where numbers is { id of the attempt: number on the page }.
export function rationalesPage({ attempts, areas, random }) {
  const usable = shuffled(attempts.filter(({ problems }) => problems.length === 0), random);
  const sections = usable.map(({ area, mutant: { rationale } }, i) =>
    [
      `## ${i + 1}. ${areas.find(({ id }) => id === area).name}`,
      `**Co se změnilo:** ${plain(rationale.change)}`,
      `**Kdy na to uživatel narazí:** ${plain(rationale.situation)}`,
      `**Co se mu stane:** ${plain(rationale.consequence)}`,
    ].join('\n\n'),
  );
  const intro = `# Zdůvodnění chyb\n\nPoužitelných chyb: ${usable.length}. Nepoužitelných pokusů: ${attempts.length - usable.length}.`;
  return {
    text: `${[intro, ...sections].join('\n\n')}\n`,
    numbers: Object.fromEntries(usable.map(({ id }, i) => [id, i + 1])),
  };
}

function shuffled(list, random) {
  const result = [...list];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const other = Math.floor(random() * (i + 1));
    [result[i], result[other]] = [result[other], result[i]];
  }
  return result;
}

// The text of a model on one line, without code in backticks, paths, HTML and Markdown. Code described without backticks stays.
export function plain(text) {
  return text
    .replace(/[\p{Cc}\s]+/gu, ' ')
    .replace(/(`+).*?\1/g, HIDDEN)
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1') // a link keeps its text
    .replace(/(?<![\w/])(src|app|db|tests)\/[\w@.()[\]/-]*[\w)\]]/g, HIDDEN)
    .replace(/[\w@.()[\]/-]*[\w)\]]\.(tsx?|jsx?|mjs|cjs|css|json|sql|html)\b/g, HIDDEN)
    .replace(/<\/?[a-z!][^>]*>/gi, '')
    .replace(/[`*_~#|\\[\]]/g, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll(HIDDEN, CODE)
    .replace(/ +/g, ' ')
    .trim();
}
