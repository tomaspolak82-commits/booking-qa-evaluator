// Public summary of a round, the only thing n8n reads (docs/architecture.md, A4). Every value comes from a closed list
// or has a fixed format, so no text about the bug can get through.
import { STATES } from './verdict.js';

// A round that ended before the tests because it has no bug. api_unavailable may run again; config_error and budget_stop need a person.
export const PREPARATION_STATES = ['api_unavailable', 'config_error', 'budget_stop'];
const SUMMARY_STATES = [...STATES, ...PREPARATION_STATES];
// What such a round may not know: the area is picked after the check of the setup, the date of the suite is read by the job measure.
const MAY_BE_MISSING = ['area', 'suiteDate'];

const isDate = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  // The round trip refuses days that do not exist, e.g. 2026-02-30.
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
};
const isAmount = (value) => Number.isFinite(value) && value >= 0;

const FIELDS = {
  round: { valid: (v) => Number.isInteger(v) && v >= 1, format: 'a whole number from 1' },
  date: { valid: isDate, format: 'a date YYYY-MM-DD' },
  area: { valid: (v, { areas }) => areas.includes(v), format: 'one of the allowed areas' },
  suiteCommit: { valid: (v) => typeof v === 'string' && /^[0-9a-f]{40}$/.test(v), format: '40 characters 0-9a-f' },
  suiteDate: { valid: isDate, format: 'a date YYYY-MM-DD' },
  state: { valid: (v) => SUMMARY_STATES.includes(v), format: 'a state of a round' },
  costUsd: { valid: isAmount, format: 'a number from 0' },
  minutes: { valid: isAmount, format: 'a number from 0' },
};

export function buildSummary({ round, date, area, suiteCommit, suiteDate, state, costUsd, minutes }) {
  return { round, date, area, suiteCommit, suiteDate, state, costUsd, minutes };
}

// Problems of a summary, empty when it may be written. The texts never repeat a value or the name of an extra field,
// because they may be logged.
export function summaryProblems(summary, { areas }) {
  if (summary === null || typeof summary !== 'object' || Array.isArray(summary)) return ['summary is not an object'];
  const problems = [];
  const extra = Object.keys(summary).filter((key) => !Object.hasOwn(FIELDS, key));
  if (extra.length > 0) problems.push(`summary has ${extra.length} extra field(s)`);
  for (const [field, { valid, format }] of Object.entries(FIELDS)) {
    const optional = MAY_BE_MISSING.includes(field) && PREPARATION_STATES.includes(summary.state);
    if (optional && !Object.hasOwn(summary, field)) continue;
    if (!Object.hasOwn(summary, field)) problems.push(`${field} is missing`);
    else if (!valid(summary[field], { areas })) problems.push(`${field} is not ${format}`);
  }
  return problems;
}
