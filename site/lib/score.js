// Score of the page (docs/architecture.md, A12; spec R3, R6, P10): caught / valid rounds that nobody disputed.
export const SCORE_FROM = 10;

const VALID = ['caught', 'not_caught'];
const WITHOUT_RESULT = [
  'invalid', 'infra_fail', 'baseline_test_fail', 'baseline_build_fail', 'api_unavailable', 'budget_stop', 'config_error',
];

export function score(rounds) {
  for (const { round, state } of rounds) {
    if (![...VALID, ...WITHOUT_RESULT].includes(state)) throw new Error(`round ${round} has an unknown state`);
  }
  const valid = rounds.filter((r) => VALID.includes(r.state) && r.disputed !== true);
  return {
    valid,
    caught: valid.filter((r) => r.state === 'caught').length,
    shown: valid.length >= SCORE_FROM,
  };
}
