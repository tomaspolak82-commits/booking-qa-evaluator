// Everything below the top screen: the state of the measurement and the table of rounds with a filter.
import { filterRounds, isUnconfirmed, overview, roundFromHash, wilson } from './lib/rounds.js';
import { $, badge, day, element, plural, usd } from './ui.js';

const FEW_ROUNDS = 10;
const FILTER_NAME = { all: 'všechna kola', caught: 'chycené chyby', not_caught: 'uniklé chyby', other: 'kola bez výsledku a vyřazená' };
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function drawOverview(rounds) {
  const o = overview(rounds);
  if (!o) {
    $('stav-lead').textContent = 'Zatím neproběhlo žádné kolo.';
    return;
  }
  const period = o.from === o.to ? day(o.from) : `${day(o.from)} – ${day(o.to)}`;
  const warning = o.valid < FEW_ROUNDS ? ` Z ${o.valid} ${plural(o.valid, 'platného kola', 'platných kol', 'platných kol')} se závěr o kvalitě testů dělat nedá.` : '';
  const started = `${o.total} ${plural(o.total, 'spuštěné kolo', 'spuštěná kola', 'spuštěných kol')}`;
  $('stav-lead').textContent = `Období ${period}, ${started}, poslední je kolo č. ${o.last}.${warning}`;
  $('count-valid').textContent = String(o.valid);
  $('count-reviewed').textContent = `${o.reviews.person + o.reviews.ai} z ${o.valid}`;
  $('count-reviewers').textContent = `člověk ${o.reviews.person}, nezávislá AI ${o.reviews.ai}; sporná kola: ${o.reviews.unconfirmed}`;
  $('count-disputed').textContent = String(o.disputed);
  $('count-without').textContent = String(o.withoutResult);
  $('count-reasons').textContent = o.reasons.length > 0
    ? o.reasons.map((r) => `${r.count}× ${r.text}`).join(', ')
    : 'žádné kolo neskončilo bez výsledku';
  $('clean-runs-value').textContent = o.cleanRuns.total > 0 ? `${o.cleanRuns.passed} z ${o.cleanRuns.total}` : 'zatím žádný';
  const time = o.minutes.total >= 120 ? `${Math.round(o.minutes.total / 60)}\u00a0h` : `${Math.round(o.minutes.total)}\u00a0min`;
  $('cost-total').textContent = `${usd.format(o.cost.total)} USD`;
  $('cost-note').textContent = `za ${o.total} ${plural(o.total, 'kolo', 'kola', 'kol')}, celkem ${time} běhu`;
  $('cost-average').textContent = `${usd.format(o.cost.average)} USD`;
  $('cost-missed').textContent = o.costPerMissed === null ? 'zatím žádná' : `${usd.format(o.costPerMissed)} USD`;
  $('time-average').textContent = `${Math.round(o.minutes.average)} min`;
  $('counts').hidden = false;
  $('costs').hidden = false;
  drawEstimate(o);
}

// From the first full set of rounds on, the card in "Jak číst výsledek" says how wide the guess still is.
function drawEstimate(o) {
  if (o.valid < FEW_ROUNDS) return;
  const { low, high } = wilson(o.caught, o.valid);
  const percent = (share) => Math.round(share * 100);
  $('estimate').textContent = `Při ${o.caught} chycených chybách z ${o.valid} leží skutečný podíl orientačně mezi ${percent(low)} a ${percent(high)}\u00a0% `
    + '(95% interval spolehlivosti). Výpočet předpokládá, že kola jsou na sobě nezávislá; tady to platí jen přibližně, protože '
    + 'část aplikace pro kolo se vybírá podle předchozích kol. Každé další kolo pásmo zúží. Proto hlavní výsledek uvádíme počtem, ne procentem.';
}

function drawTable(rounds, filter) {
  const shown = filterRounds(rounds, filter).sort((a, b) => b.round - a.round);
  const marked = roundFromHash(location.hash);
  const body = $('rounds');
  body.replaceChildren();
  for (const round of shown) {
    const row = element('tr', round.round === marked ? 'table__row--marked' : undefined);
    row.id = `kolo-${round.round}`;
    row.tabIndex = -1;
    row.dataset.round = String(round.round);
    const head = element('th', 'table__round', `Kolo ${round.round}`);
    head.scope = 'row';
    const result = element('td', 'table__result');
    result.append(badge(round));
    // It still counts to the score; a round out of the score says only that.
    if (isUnconfirmed(round) && round.disputed !== true) result.append(element('span', 'badge badge--none', 'sporné'));
    row.append(
      head,
      element('td', 'table__date', day(round.date)),
      result,
      element('td', 'table__number', `${usd.format(round.costUsd)} USD`),
      element('td', 'table__number', `${round.minutes} min`),
    );
    body.append(row);
  }
  $('rounds-caption').textContent = `${FILTER_NAME[filter]}: ${shown.length} z ${rounds.length}`;
  $('rounds-empty').hidden = shown.length > 0;
  for (const button of document.querySelectorAll('.filter__button')) {
    button.setAttribute('aria-pressed', String(button.dataset.filter === filter));
  }
}

// The address #kolo-N marks the row of round N, so a link to one round can be shared; the tiles under the x-ray lead here.
// A round the filter hides brings back all rounds first. An address of a round that does not exist marks nothing.
// Returns the filter in force afterwards.
function markRow(rounds, filter) {
  const number = roundFromHash(location.hash);
  const round = rounds.find((r) => r.round === number);
  const next = round && filterRounds([round], filter).length === 0 ? 'all' : filter;
  drawTable(rounds, next);
  const row = round ? document.getElementById(`kolo-${number}`) : null;
  if (row) {
    row.scrollIntoView({ block: 'center', behavior: reducedMotion.matches ? 'auto' : 'smooth' });
    row.focus({ preventScroll: true });
  }
  return next;
}

export function drawBelow(rounds) {
  drawOverview(rounds);
  let filter = 'all';
  drawTable(rounds, filter);
  for (const button of document.querySelectorAll('.filter__button')) {
    button.addEventListener('click', () => {
      filter = button.dataset.filter;
      drawTable(rounds, filter);
    });
  }
  addEventListener('hashchange', () => { filter = markRow(rounds, filter); });
  // A tile of the round already in the address changes no hash, yet the filter may have hidden its row since.
  $('round-links').addEventListener('click', (event) => {
    const link = event.target.closest('a');
    if (link && link.hash === location.hash) {
      event.preventDefault();
      filter = markRow(rounds, filter);
    }
  });
  if (roundFromHash(location.hash) !== null) filter = markRow(rounds, filter);
}
