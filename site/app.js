import { SCORE_FROM, score } from './lib/score.js';

const $ = (id) => document.getElementById(id);
const RESULT = { caught: 'chycená', not_caught: 'unikla' };
const ICON = { caught: 'M5 12.5l4.5 4.5L19 7.5', not_caught: 'M7 7l10 10M17 7L7 17' };
const usd = new Intl.NumberFormat('cs-CZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const day = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric', year: 'numeric' });
const average = (rounds, key) => rounds.reduce((sum, r) => sum + r[key], 0) / rounds.length;

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function icon(state) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', ICON[state]);
  svg.append(path);
  return svg;
}

const modifier = (state) => (state === 'caught' ? 'caught' : 'missed');

function drawResult({ valid, caught, shown }) {
  $('result-title').textContent = shown
    ? `Testy chytily ${caught} z ${valid.length} chyb`
    : `Zatím ${valid.length} z ${SCORE_FROM} kol`;
  $('result-note').textContent = shown
    ? 'Každou chybu posoudil člověk, jestli by se mohla opravdu stát.'
    : `Souhrnné číslo se ukáže až po ${SCORE_FROM} platných kolech. Z menšího počtu by neříkalo skoro nic.`;
  for (const round of valid) {
    const cell = element('li', `cell cell--${modifier(round.state)}`);
    cell.append(icon(round.state), element('span', 'cell__number', String(round.round)));
    cell.setAttribute('aria-label', `Kolo ${round.round}: chyba ${RESULT[round.state]}`);
    $('cells').append(cell);
  }
  for (let i = valid.length; i < SCORE_FROM; i++) {
    const cell = element('li', 'cell cell--empty');
    cell.setAttribute('aria-hidden', 'true');
    $('cells').append(cell);
  }
  $('legend-empty').hidden = valid.length >= SCORE_FROM;
  $('legend').hidden = false;
}

function drawStats(valid) {
  if (valid.length === 0) return;
  const last = valid.reduce((a, b) => (b.round > a.round ? b : a));
  $('stat-cost').textContent = `${usd.format(average(valid, 'costUsd'))} USD`;
  $('stat-time').textContent = `${Math.round(average(valid, 'minutes'))} minut`;
  $('stat-date').textContent = day(last.date);
  $('stat-date-note').textContent = `kolo č. ${last.round}`;
  $('stats').hidden = false;
}

function drawRounds(rounds) {
  for (const round of [...rounds].sort((a, b) => b.round - a.round)) {
    const row = element('tr');
    const head = element('th', 'table__round', `Kolo ${round.round}`);
    head.scope = 'row';
    const result = element('td', 'table__result');
    const known = RESULT[round.state] && round.disputed !== true;
    const text = round.disputed === true ? 'vyřazené ze skóre' : RESULT[round.state] ? `chyba ${RESULT[round.state]}` : 'bez výsledku';
    const badge = element('span', `badge badge--${known ? modifier(round.state) : 'none'}`);
    if (known) badge.append(icon(round.state));
    badge.append(text);
    result.append(badge);
    row.append(
      head,
      element('td', 'table__date', day(round.date)),
      result,
      element('td', 'table__number', `${usd.format(round.costUsd)} USD`),
      element('td', 'table__number', `${round.minutes} min`),
    );
    $('rounds').append(row);
  }
}

try {
  const response = await fetch('data/rounds.json', { cache: 'no-cache' });
  if (!response.ok) throw new Error(`rounds.json: HTTP ${response.status}`);
  const { rounds } = await response.json();
  const result = score(rounds);
  drawResult(result);
  drawStats(result.valid);
  drawRounds(rounds);
} catch (error) {
  console.error(error);
  $('result-title').textContent = 'Výsledky se nepodařilo načíst';
  $('result-note').textContent = 'Zkuste stránku obnovit.';
}
