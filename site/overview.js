// Everything below the top screen: the state of the measurement, the table of rounds with a filter, the detail of a round.
import { filterRounds, overview, roundFromHash, sentence } from './lib/rounds.js';
import { $, badge, day, element, plural, usd } from './ui.js';

const FEW_ROUNDS = 10;
const FILTER_NAME = { all: 'všechna kola', caught: 'chycené chyby', not_caught: 'uniklé chyby', other: 'kola bez výsledku a vyřazená' };

function drawOverview(rounds) {
  const o = overview(rounds);
  if (!o) {
    $('stav-lead').textContent = 'Zatím neproběhlo žádné kolo.';
    return;
  }
  const period = o.from === o.to ? day(o.from) : `${day(o.from)} – ${day(o.to)}`;
  const warning = o.valid < FEW_ROUNDS ? ` Z ${o.valid} ${plural(o.valid, 'platného kola', 'platných kol', 'platných kol')} se závěr o kvalitě testů dělat nedá.` : '';
  $('stav-lead').textContent = `Období ${period}, poslední je kolo č. ${o.last}.${warning}`;
  $('count-valid').textContent = String(o.valid);
  $('count-disputed').textContent = String(o.disputed);
  $('count-without').textContent = String(o.withoutResult);
  $('count-reasons').textContent = o.reasons.length > 0
    ? o.reasons.map((r) => `${r.count}× ${r.text}`).join(', ')
    : 'žádné kolo neskončilo bez výsledku';
  $('count-total').textContent = String(o.total);
  $('count-period').textContent = period;
  $('cost-average').textContent = `${usd.format(o.cost.average)} USD`;
  $('cost-total').textContent = `${usd.format(o.cost.total)} USD`;
  $('cost-note').textContent = `za ${o.total} ${plural(o.total, 'kolo', 'kola', 'kol')}`;
  $('time-average').textContent = `${Math.round(o.minutes.average)} min`;
  $('time-total').textContent = o.minutes.total >= 120 ? `${Math.round(o.minutes.total / 60)} h` : `${Math.round(o.minutes.total)} min`;
  $('counts').hidden = false;
  $('costs').hidden = false;
}

function drawTable(rounds, filter) {
  const shown = filterRounds(rounds, filter).sort((a, b) => b.round - a.round);
  const body = $('rounds');
  body.replaceChildren();
  for (const round of shown) {
    const row = element('tr');
    row.dataset.round = String(round.round);
    const head = element('th', 'table__round');
    head.scope = 'row';
    head.append(Object.assign(element('a', 'table__link', `Kolo ${round.round}`), { href: `#kolo-${round.round}` }));
    const result = element('td', 'table__result');
    result.append(badge(round));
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

function fact(list, term, value) {
  const row = element('div', 'detail__fact');
  const description = element('dd');
  description.append(value);
  row.append(element('dt', 'card__label', term), description);
  list.append(row);
}

// The detail opens from the address #kolo-N, so a link to one round can be shared.
function drawDetail(rounds, play) {
  const number = roundFromHash(location.hash);
  const section = $('detail');
  if (number === null) {
    section.hidden = true;
    return;
  }
  const round = rounds.find((r) => r.round === number);
  section.hidden = false;
  $('detail-title').textContent = `Kolo ${number}`;
  const facts = $('detail-facts');
  facts.replaceChildren();
  if (!round) {
    $('detail-sentence').textContent = `Kolo č. ${number} tu není. Kola mají čísla 1 až ${Math.max(...rounds.map((r) => r.round))}.`;
    $('detail-play').hidden = true;
  } else {
    $('detail-sentence').textContent = sentence(round);
    fact(facts, 'Výsledek', badge(round));
    fact(facts, 'Datum', day(round.date));
    fact(facts, 'Cena', `${usd.format(round.costUsd)} USD`);
    fact(facts, 'Doba', `${round.minutes} min`);
    const playable = (round.state === 'caught' || round.state === 'not_caught') && round.disputed !== true;
    $('detail-play').hidden = !playable;
    $('detail-play').onclick = () => {
      document.querySelector('.hero').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      play(round);
    };
  }
  section.scrollIntoView();
  $('detail-title').focus({ preventScroll: true });
}

export function drawBelow(rounds, play) {
  drawOverview(rounds);
  let filter = 'all';
  drawTable(rounds, filter);
  for (const button of document.querySelectorAll('.filter__button')) {
    button.addEventListener('click', () => {
      filter = button.dataset.filter;
      drawTable(rounds, filter);
    });
  }
  addEventListener('hashchange', () => drawDetail(rounds, play));
  drawDetail(rounds, play);
}
