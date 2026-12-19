// The result of a trial of the models: how many bugs of each main model a person accepted. The person knows only the numbers
// on the page with the rationales, the stored attempts say which model is behind a number.

// The bug was made, but the failure is not of the model that made it: nobody checked it, or nobody knows whether it builds.
const NOT_JUDGED = new Set(['api_unavailable', 'config_error', 'not_built']);

// "3, 1,10" → [3, 1, 10]; an empty text is no number. The errors never repeat the value.
export function acceptedNumbers(text) {
  if (typeof text !== 'string') throw new Error('invalid input: accepted must be a text');
  if (text.trim() === '') return [];
  const parts = text.split(',').map((part) => part.trim());
  if (!parts.every((part) => /^[1-9]\d{0,2}$/.test(part))) throw new Error('invalid input: accepted must be whole numbers with commas between them');
  if (new Set(parts).size !== parts.length) throw new Error('invalid input: a number is in accepted twice');
  return parts.map(Number);
}

// `attempts` as stored in mutants.json, `models` the ids of the main models, `accepted` the numbers from the page.
// Returns one row for each model: { model, attempts, unanswered, unjudged, usable, accepted, costUsd }. Only a bug that the
// tried model made itself is usable or accepted. The price is of all its attempts, also when another model answered.
export function trialScore({ attempts, models, accepted }) {
  const known = new Set(attempts.map(({ number }) => number).filter((number) => number !== null));
  if (!accepted.every((number) => known.has(number))) throw new Error('unknown number in accepted');
  if (!attempts.every(({ model }) => models.includes(model))) throw new Error('an attempt of an unknown model');
  return models.map((model) => {
    const tried = attempts.filter((attempt) => attempt.model === model);
    const made = tried.filter(({ madeBy }) => madeBy?.model === model);
    const usable = made.filter(({ problems }) => problems.length === 0);
    return {
      model,
      attempts: tried.length,
      unanswered: tried.length - made.length,
      unjudged: made.filter(({ problems }) => problems.some((code) => NOT_JUDGED.has(code))).length,
      usable: usable.length,
      accepted: usable.filter(({ number }) => accepted.includes(number)).length,
      costUsd: tried.reduce((sum, { costUsd }) => sum + costUsd, 0),
    };
  });
}
