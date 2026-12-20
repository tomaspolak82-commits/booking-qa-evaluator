import { SCORE_FROM, score } from './lib/score.js';
import { drawBelow } from './overview.js';
import { $, RESULT, element, icon, modifier } from './ui.js';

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

drawCopy();
try {
  const response = await fetch('data/rounds.json', { cache: 'no-cache' });
  if (!response.ok) throw new Error(`rounds.json: HTTP ${response.status}`);
  const { rounds } = await response.json();
  const result = score(rounds);
  drawScore(result);
  drawScene(result.valid);
  drawBelow(rounds, play);
} catch (error) {
  console.error(error);
  scene.dataset.state = 'error';
  $('score-value').textContent = 'Výsledky se nepodařilo načíst';
  $('score-note').textContent = 'Zkuste stránku obnovit.';
  $('stav-lead').textContent = 'Výsledky se nepodařilo načíst.';
}
