// What the measurement says about the bugs of a round: bugs.json = { used, failed: [{ number, problem }] }. used: the number of the
// bug the tests ran with, null when none did; failed: the confirmed bugs with which the app did not build or start (spec P4).
const PROBLEMS = ['build_failed', 'start_failed'];

const keysOf = (value) => (value !== null && typeof value === 'object' ? Object.keys(value).sort().join() : '');

// Problems of bugs.json, empty when it may be used. confirmed: the numbers of the bugs that could be measured, attemptsLeft:
// whether the round may still make another one, state: the state of the verdict, null when no test ran. The job measure runs code
// of the app, so nothing in bugs.json is trusted. The texts never repeat a value, because they may be logged.
export function bugsProblems(bugs, { confirmed, attemptsLeft, state }) {
  if (keysOf(bugs) !== 'failed,used') return ['bugs must have only used and failed'];
  const { used, failed } = bugs;
  if (!Array.isArray(failed) || !failed.every((item) => keysOf(item) === 'number,problem' && PROBLEMS.includes(item.problem))) {
    return ['failed is not a list of numbers and problems'];
  }
  const numbers = [...failed.map(({ number }) => number), ...(used === null ? [] : [used])];
  if (numbers.some((number) => !confirmed.includes(number)) || new Set(numbers).size !== numbers.length) {
    return ['a bug is not one of the confirmed ones or is there twice'];
  }
  const problems = [];
  if (used === null && ['caught', 'not_caught'].includes(state)) problems.push('the result has no bug');
  if (used !== null && (state === null || state.startsWith('baseline'))) problems.push('the state does not fit a used bug');
  if (used === null && state === 'invalid' && (attemptsLeft || failed.length < confirmed.length)) problems.push('an attempt or a bug is left');
  return problems;
}

// prepared.json with the failed bugs rejected, so that the next attempt of the round does not try them again. They stay used attempts.
export const withFailed = (prepared, failed) => ({
  ...prepared,
  candidates: prepared.candidates.map((candidate) => {
    const found = failed.find(({ number }) => number === candidate.number);
    return found ? { ...candidate, state: 'rejected', problems: [found.problem] } : candidate;
  }),
});
