// The bugs of a round, made before its tests in the job start (docs/architecture.md, "Kolo v Actions"). The only script of a
// round with the keys; it reads the app as text and runs nothing of it. Whether the app builds with a bug finds out measure.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import areas from '../config/areas.json' with { type: 'json' };
import limits from '../config/limits.json' with { type: 'json' };
import models from '../config/models.json' with { type: 'json' };
import { areaProblems } from '../src/areas.js';
import { fingerprintOf } from '../src/fingerprint.js';
import { earlierIn, historyOf, roundBugs, startingLedger, usedIn, withBugs } from '../src/ledger.js';
import { pickArea, pickModel } from '../src/pick.js';
import { PREPARATION_STATES } from '../src/public-summary.js';
import { FOLDERS, checkInputs } from '../src/round-inputs.js';
import { ApiError, checkMutant, generateMutant, secretsFromEnv } from './generate.mjs';
import { guard, logStep, rounded } from './log.mjs';
import { readLedger, readPrepared, readSources, readTrials } from './read.mjs';

// round: { mode, roundId, suiteCommit }. prepared: what an earlier attempt of this round stored, or null; it keeps its area,
// model, bugs, price and calls (R15). ledger and trials: see startingLedger. save: gets the whole state after every change, so
// that what was paid for is kept also after a crash. fetch, random, now and log are replaced in tests.
// The state is { mode, roundId, suiteCommit, state, area, model, attemptsUsed, costUsd, calls, minutes, candidates, failures }:
//   state: unfinished (a crash), ready (has a confirmed bug), exhausted (no attempt and no usable bug left), or one of
//     PREPARATION_STATES, why there is no bug.
//   candidates: { number, state, mutant, fingerprint, problems, checkReason, madeBy, checkedBy, skipped } with the state unchecked,
//     confirmed or rejected. An unchecked one is no used attempt: nobody could check it, or the round crashed.
//   failures: [{ kind, skipped }], why the models made no bug.
// Returns the exit code, 0 when the tests may start.
export async function prepareRound({ round, areas, models, limits, sources, prepared, ledger, trials, prompt, keys, fetch, random, now, save, log }) {
  const start = now();
  const before = prepared?.minutes ?? 0;
  const state = {
    area: null, model: null, costUsd: 0, calls: 0, candidates: [], failures: [], ...structuredClone(prepared), ...round, state: 'unfinished',
  };
  const store = () => {
    state.attemptsUsed = state.candidates.filter((candidate) => candidate.state !== 'unchecked').length;
    state.minutes = before + (now() - start) / 60_000;
    save(state);
  };
  const usable = () => state.candidates.some((candidate) => candidate.state === 'confirmed');
  const end = (result) => {
    state.state = result;
    store();
    log('prepare', result, { attempts: state.attemptsUsed, calls: state.calls, cost: rounded(state.costUsd) });
    return PREPARATION_STATES.includes(result) ? 1 : 0;
  };

  const known = startingLedger({ ledger, trials, round, prepared });
  const otherSuite = prepared !== null && prepared.suiteCommit !== round.suiteCommit;
  if (known === null || otherSuite || areaProblems(areas, sources).length > 0) return end('config_error');
  if (usable()) return end('ready');

  const history = historyOf(known);
  state.area ??= pickArea({ areas, history, random });
  state.model ??= pickModel({ models, area: state.area, history }).id;
  const area = areas.find(({ id }) => id === state.area);
  const model = models.find(({ id }) => id === state.model);
  if (!area || !model) return end('config_error');
  store();

  const numberOf = (id) => models.findIndex((item) => item.id === id) + 1;
  const request = () => ({
    models: [model, ...models.filter((item) => item !== model)], sources, keys, fetch, limits,
    budgetUsd: limits.roundUsd - state.costUsd, callsLeft: limits.roundCalls - state.calls,
  });
  // Takes over the result of a check. Returns why nobody checked the bug, or null.
  const judge = (candidate, { problems, checked, checkReason, checkedBy, skipped }) => {
    const failure = problems.find((problem) => PREPARATION_STATES.includes(problem)) ?? null;
    if (failure === null) candidate.state = checked && problems.length === 0 ? 'confirmed' : 'rejected';
    Object.assign(candidate, { problems: failure === null ? problems : [], checkReason, checkedBy, skipped });
    store();
    for (const { role, model: id, reason } of skipped) log(`skipped ${role}`, reason, { bug: candidate.number, model: numberOf(id) });
    log('bug', failure ?? (problems.join(' ') || 'ok'), {
      bug: candidate.number, made: numberOf(candidate.madeBy.model), ...(checkedBy && { checked: numberOf(checkedBy.model) }),
    });
    return failure;
  };

  for (const candidate of state.candidates.filter((item) => item.state === 'unchecked')) {
    const result = await answerOf(checkMutant({ ...request(), area, mutant: candidate.mutant, madeBy: candidate.madeBy }));
    state.costUsd += result.costUsd;
    state.calls += result.calls;
    const failure = judge(candidate, { checked: false, checkReason: null, checkedBy: null, ...result, skipped: [...candidate.skipped, ...result.skipped] });
    if (failure !== null) return end(failure);
  }

  // One usable bug is enough. When the app does not build with it, the next attempt of the round makes another one.
  while (!usable() && state.attemptsUsed < limits.attempts) {
    const made = withBugs(known, roundBugs(state));
    const { costUsd, calls } = state;
    const add = (paid) => Object.assign(state, { costUsd: costUsd + paid.costUsd, calls: calls + paid.calls });
    let candidate = null;
    const onMade = ({ mutant, problems, checkReason, madeBy, checkedBy, skipped, ...paid }) => {
      add(paid);
      candidate = {
        number: state.candidates.length + 1, state: problems.length === 0 ? 'unchecked' : 'rejected',
        mutant, fingerprint: fingerprintOf(mutant, sources), problems, checkReason, madeBy, checkedBy, skipped,
      };
      state.candidates.push(candidate);
      store();
    };
    const result = await answerOf(generateMutant({ ...request(), area, prompt, earlier: earlierIn(made, area.id), used: usedIn(made), onMade }));
    add(result);
    if (candidate === null) {
      const [kind] = result.problems;
      state.failures.push({ kind, skipped: result.skipped });
      for (const { role, model: id, reason } of result.skipped) log(`skipped ${role}`, reason, { model: numberOf(id) });
      return end(kind);
    }
    const failure = judge(candidate, result);
    if (failure !== null) return end(failure);
  }
  return end(usable() ? 'ready' : 'exhausted');
}

// A failed call in the shape of a result.
async function answerOf(promise) {
  try {
    return await promise;
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    return { problems: [error.kind], costUsd: error.costUsd, calls: error.calls, skipped: error.skipped ?? [] };
  }
}

// What the job measure needs: it runs code of the app, so it gets only the changes to try, no reasons and no history,
// and the numbers for the summary and for the end of the attempts.
export const buildable = ({ area, attemptsUsed, costUsd, minutes, candidates }) => ({
  area, attemptsUsed, costUsd, minutes,
  candidates: candidates
    .filter(({ state }) => state === 'confirmed')
    .map(({ number, mutant: { file, original, replacement } }) => ({ number, file, original, replacement })),
});

if (import.meta.main) {
  const { ROUND_ID, ATTEMPT, SUITE_COMMIT, MODE, APP_DIR, RUNS_DIR, OUT_DIR, ERROR_FILE } = process.env;
  for (const folder of [OUT_DIR, dirname(ERROR_FILE)]) mkdirSync(folder, { recursive: true });
  const write = (name, value) => writeFileSync(join(OUT_DIR, name), `${JSON.stringify(value, null, 2)}\n`);
  process.exitCode = await guard(() => {
    const { roundId, suiteCommit, mode } = checkInputs({ roundId: ROUND_ID, attempt: ATTEMPT, suiteCommit: SUITE_COMMIT, mode: MODE });
    return prepareRound({
      round: { mode, roundId, suiteCommit },
      areas, models, limits,
      sources: readSources(APP_DIR, areas),
      prepared: readPrepared(join(RUNS_DIR, FOLDERS[mode], String(roundId), 'prepared.json')),
      ledger: readLedger(RUNS_DIR),
      trials: readTrials(RUNS_DIR),
      ...secretsFromEnv(process.env),
      fetch: globalThis.fetch,
      random: Math.random,
      now: Date.now,
      save: (state) => {
        write('prepared.json', state);
        write('candidates.json', buildable(state));
      },
      log: logStep,
    });
  }, ERROR_FILE);
}
