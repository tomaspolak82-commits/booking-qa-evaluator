// Small helpers shared by the parts of the page.
export const $ = (id) => document.getElementById(id);
export const RESULT = { caught: 'chycená', not_caught: 'unikla' };
const ICON = { caught: 'M5 12.5l4.5 4.5L19 7.5', not_caught: 'M7 7l10 10M17 7L7 17' };

export const usd = new Intl.NumberFormat('cs-CZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const day = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric', year: 'numeric' });
export const modifier = (state) => (state === 'caught' ? 'caught' : 'missed');

export function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function icon(state) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', ICON[state]);
  svg.append(path);
  return svg;
}

// Result of a round as a coloured label with a symbol and a word, never colour alone.
export function badge(round) {
  const known = RESULT[round.state] && round.disputed !== true;
  const text = round.disputed === true ? 'vyřazené ze skóre' : known ? `chyba ${RESULT[round.state]}` : 'bez výsledku';
  const node = element('span', `badge badge--${known ? modifier(round.state) : 'none'}`);
  if (known) node.append(icon(round.state));
  node.append(text);
  return node;
}

// Czech plural: 1 kolo, 2–4 kola, 5 kol.
export function plural(count, one, few, many) {
  if (count === 1) return one;
  return count >= 2 && count <= 4 ? few : many;
}
