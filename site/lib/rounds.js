// Overview of all rounds for the public page (docs/roadmap.md, "Obsah veřejné stránky"): counts, reasons, cost, time.
// Pure functions without the page, so tests/rounds-overview.test.js can check them.
import { score } from './score.js';

// Why a round has no result, in words for people outside IT (docs/architecture.md, "Stavy kola").
export const REASON = {
  invalid: 'nepodařilo se připravit použitelnou chybu',
  infra_fail: 'selhalo prostředí, ve kterém testy běží',
  baseline_test_fail: 'testy selhaly už na původní aplikaci',
  baseline_build_fail: 'původní aplikace nešla sestavit',
  api_unavailable: 'umělá inteligence neodpověděla',
  config_error: 'chyba v nastavení měření',
  budget_stop: 'kolo narazilo na cenový strop',
};

export const FILTERS = ['all', 'caught', 'not_caught', 'other'];

// Which group of the filter a round belongs to: a disputed round is "other" whatever its state.
export function group(round) {
  if (round.disputed === true) return 'other';
  return round.state === 'caught' || round.state === 'not_caught' ? round.state : 'other';
}

export function filterRounds(rounds, filter) {
  if (!FILTERS.includes(filter)) throw new Error(`unknown filter ${filter}`);
  return filter === 'all' ? rounds : rounds.filter((round) => group(round) === filter);
}

// The review by a person has two answers, the one by an AI has one (docs/live-rounds.md, "Posouzení platných kol").
const isConfirmed = (review) => (review.by === 'ai' ? review.confirmed === true : review.realistic === true && review.agrees === true);
export const isUnconfirmed = ({ review }) => review !== undefined && !isConfirmed(review);

export function overview(rounds) {
  if (rounds.length === 0) return null;
  const { valid } = score(rounds);
  const disputed = rounds.filter((r) => r.disputed === true);
  const without = rounds.filter((r) => r.disputed !== true && !valid.includes(r));
  const reasons = Object.entries(REASON)
    .map(([state, text]) => ({ state, text, count: without.filter((r) => r.state === state).length }))
    .filter((reason) => reason.count > 0);
  const dates = rounds.map((r) => r.date).sort();
  const sum = (key) => rounds.reduce((total, r) => total + r[key], 0);
  const last = rounds.reduce((a, b) => (b.round > a.round ? b : a));
  const missed = valid.filter((r) => r.state === 'not_caught').length;
  // Disputed rounds are not in `valid`, a round that the review did not confirm stays there.
  const reviewed = valid.filter((r) => r.review !== undefined);
  const byAi = reviewed.filter((r) => r.review.by === 'ai').length;
  // A clean run of the tests on the app without a bug: it passed in every round with a verdict (disputed ones too) and
  // failed in a baseline_test_fail round. Other states end before the clean run or say nothing about it.
  const cleanPassed = rounds.filter((r) => r.state === 'caught' || r.state === 'not_caught').length;
  const cleanFailed = rounds.filter((r) => r.state === 'baseline_test_fail').length;
  return {
    total: rounds.length,
    valid: valid.length,
    caught: valid.length - missed,
    missed,
    reviews: { person: reviewed.length - byAi, ai: byAi, unconfirmed: reviewed.filter(isUnconfirmed).length },
    cleanRuns: { passed: cleanPassed, total: cleanPassed + cleanFailed },
    // What one bug the tests missed cost, counting every round run, since each was paid for. Null until one is missed.
    costPerMissed: missed > 0 ? sum('costUsd') / missed : null,
    disputed: disputed.length,
    withoutResult: without.length,
    reasons,
    from: dates[0],
    to: dates.at(-1),
    last: last.round,
    cost: { total: sum('costUsd'), average: sum('costUsd') / rounds.length },
    minutes: { total: sum('minutes'), average: sum('minutes') / rounds.length },
  };
}

// The Wilson score interval of a share k of n at 95 % (z = 1.96): where the true share lies, if the rounds were
// independent draws. On the page it is only a rough guide, because the area of a round depends on earlier rounds.
export function wilson(k, n, z = 1.96) {
  if (!Number.isInteger(k) || !Number.isInteger(n) || n <= 0 || k < 0 || k > n) throw new Error(`wilson: bad ${k} of ${n}`);
  const p = k / n;
  const z2 = z * z;
  const centre = (p + z2 / (2 * n)) / (1 + z2 / n);
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / (1 + z2 / n);
  return { low: Math.max(0, centre - half), high: Math.min(1, centre + half) };
}

// The result of one round in one sentence.
export function sentence(round) {
  if (round.disputed === true) return 'Kolo je ručně vyřazené ze skóre, protože bylo vadné.';
  if (round.state === 'caught') return 'Testy chybu chytily: na kopii s chybou aspoň jeden test selhal.';
  if (round.state === 'not_caught') return 'Chyba unikla: všechny testy prošly i na kopii s chybou.';
  if (!Object.hasOwn(REASON, round.state)) throw new Error(`round ${round.round} has an unknown state`);
  return `Kolo skončilo bez výsledku: ${REASON[round.state]}.`;
}

// The round a page address points at, e.g. #kolo-5; null for any other address.
export function roundFromHash(hash) {
  const match = /^#kolo-([1-9]\d*)$/.exec(hash);
  return match ? Number(match[1]) : null;
}
