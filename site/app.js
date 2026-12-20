import { SCORE_FROM, score } from './lib/score.js';

const $ = (id) => document.getElementById(id);
const RESULT = { caught: 'chycená', not_caught: 'unikla' };
const ICON = { caught: 'M5 12.5l4.5 4.5L19 7.5', not_caught: 'M7 7l10 10M17 7L7 17' };
const usd = new Intl.NumberFormat('cs-CZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const day = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric', year: 'numeric' });
const average = (rounds, key) => rounds.reduce((sum, r) => sum + r[key], 0) / rounds.length;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

// One replay of a round, in ms from the start: the copy rises, the layers get their names,
// the beam passes, the results appear, the verdict is said in words. About 5 seconds, played once.
const STEPS = [
  [0, 'split'],
  [1000, 'named'],
  [1500, 'scanning'],
  [3500, 'scanned'],
  [4300, 'done'],
];
const VERDICT = {
  caught: (n) => `Kolo ${n}: na kopii s chybou aspoň jeden test selhal. Chyba chycená.`,
  not_caught: (n) => `Kolo ${n}: testy prošly i na kopii s chybou. Chyba unikla.`,
};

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

function drawScore({ valid, caught, shown }) {
  $('score-value').textContent = shown
    ? `Testy chytily ${caught} z ${valid.length} chyb`
    : `Zatím ${valid.length} z ${SCORE_FROM} kol`;
  $('score-note').textContent = shown
    ? 'Každou chybu posoudil člověk, jestli by se mohla opravdu stát.'
    : `Souhrnné číslo se ukáže až po ${SCORE_FROM} platných kolech. Z menšího počtu by neříkalo skoro nic.`;
}

// The scene: two layers of a simplified booking screen, the original and its copy with a bug.
const scene = $('scene');
let timers = [];

function setStep(step, round) {
  scene.dataset.step = step;
  scene.dataset.state = step === 'done' ? 'done' : 'playing';
  if (step === 'done') $('verdict').textContent = VERDICT[round.state](round.round);
}

function play(round) {
  for (const timer of timers) clearTimeout(timer);
  timers = [];
  for (const button of document.querySelectorAll('.round')) {
    button.setAttribute('aria-pressed', String(button.dataset.round === String(round.round)));
  }
  $('verdict').textContent = '';
  // Back to the start without animation, so a replay starts from layers lying on each other.
  scene.dataset.instant = '';
  scene.dataset.step = 'idle';
  scene.dataset.result = round.state;
  $('copy-result').replaceChildren(icon(round.state), `chyba ${RESULT[round.state]}`);
  void scene.offsetWidth;
  delete scene.dataset.instant;
  if (reducedMotion.matches) {
    setStep('done', round);
    return;
  }
  for (const [at, step] of STEPS) timers.push(setTimeout(() => setStep(step, round), at));
}

// The copy shows the same screen; the HTML holds it once.
function drawCopy() {
  const app = document.querySelector('.layer--original .app');
  document.querySelector('.layer--copy .app').replaceWith(app.cloneNode(true));
}

function drawScene(valid) {
  if (valid.length === 0) return;
  const list = $('round-buttons');
  for (const round of [...valid].sort((a, b) => a.round - b.round)) {
    const item = element('li');
    const button = element('button', `round round--${modifier(round.state)}`);
    button.type = 'button';
    button.dataset.round = String(round.round);
    button.setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-label', `Přehrát kolo ${round.round}: chyba ${RESULT[round.state]}`);
    button.append(icon(round.state), element('span', 'round__number', String(round.round)));
    button.addEventListener('click', () => play(round));
    item.append(button);
    list.append(item);
  }
  for (let i = valid.length; i < SCORE_FROM; i++) {
    const empty = element('li', 'round round--empty');
    empty.setAttribute('aria-hidden', 'true');
    list.append(empty);
  }
  play(valid.reduce((a, b) => (b.round > a.round ? b : a)));
}

// On a computer the scene leans a little towards the mouse.
function followMouse() {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const hero = document.querySelector('.hero');
  const tilt = $('scene-tilt');
  hero.addEventListener('pointermove', (event) => {
    if (reducedMotion.matches) return;
    const box = scene.getBoundingClientRect();
    const x = Math.max(-1, Math.min(1, (event.clientX - box.left - box.width / 2) / box.width));
    const y = Math.max(-1, Math.min(1, (event.clientY - box.top - box.height / 2) / box.height));
    tilt.style.setProperty('--ry', `${(x * 8).toFixed(2)}deg`);
    tilt.style.setProperty('--rx', `${(-y * 6).toFixed(2)}deg`);
  });
  hero.addEventListener('pointerleave', () => {
    tilt.style.removeProperty('--ry');
    tilt.style.removeProperty('--rx');
  });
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

drawCopy();
followMouse();
try {
  const response = await fetch('data/rounds.json', { cache: 'no-cache' });
  if (!response.ok) throw new Error(`rounds.json: HTTP ${response.status}`);
  const { rounds } = await response.json();
  const result = score(rounds);
  drawScore(result);
  drawScene(result.valid);
  drawStats(result.valid);
  drawRounds(rounds);
} catch (error) {
  console.error(error);
  scene.dataset.state = 'error';
  $('score-value').textContent = 'Výsledky se nepodařilo načíst';
  $('score-note').textContent = 'Zkuste stránku obnovit.';
}
