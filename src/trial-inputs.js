// Inputs of a trial of the models, checked before anything runs. The errors never repeat a value, because they may be logged.
import { COMMIT, NUMBER } from './round-inputs.js';

// All inputs are texts. Returns the same with the number of the trial as a number, or throws.
export function checkTrialInputs({ trialId, suiteCommit, evaluatorCommit }) {
  if (!NUMBER.test(trialId)) throw new Error('invalid input: trialId must be a whole number from 1');
  if (!COMMIT.test(suiteCommit)) throw new Error('invalid input: suiteCommit must be 40 characters 0-9a-f');
  if (!COMMIT.test(evaluatorCommit)) throw new Error('invalid input: evaluatorCommit must be 40 characters 0-9a-f');
  return { trialId: Number(trialId), suiteCommit, evaluatorCommit };
}
