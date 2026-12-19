// The area and the model of the next bug. `history` is [{ area, family }] of the bugs used in live rounds, the oldest first.
const BLOCKED_ROUNDS = 5; // rule R10

function uses(history, key) {
  const counts = new Map();
  for (const entry of history) {
    if (typeof entry[key] !== 'string') throw new Error(`the history has an entry without ${key}`);
    counts.set(entry[key], (counts.get(entry[key]) ?? 0) + 1);
  }
  return (id) => counts.get(id) ?? 0;
}

function least(ids, count) {
  const min = Math.min(...ids.map(count));
  return ids.filter((id) => count(id) === min);
}

// R10: none of the areas of the last five bugs. R20: the least used of the others, a tie is decided by chance.
export function pickArea({ areas, history, random }) {
  const count = uses(history, 'area');
  const blocked = new Set(history.slice(-BLOCKED_ROUNDS).map(({ area }) => area));
  const allowed = areas.map(({ id }) => id).filter((id) => !blocked.has(id));
  if (allowed.length === 0) throw new Error('no area is allowed');
  const tied = least(allowed, count);
  return tied[Math.floor(random() * tied.length)];
}

// One of the main models, the item of config/models.json; a backup only steps in when they do not answer. Counted by the
// family, because a backup may be the same family by another route.
// The model less used in this area, then the one less used overall. Counting only overall could leave an area to one model.
export function pickModel({ models, area, history }) {
  const main = models.filter(({ backup }) => !backup);
  if (main.length === 0) throw new Error('no model to pick');
  const inArea = least(main.map(({ family }) => family), uses(history.filter((entry) => entry.area === area), 'family'));
  const picked = least(inArea, uses(history, 'family'))[0];
  return main.find(({ family }) => family === picked);
}
