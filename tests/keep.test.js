// Storing the bugs of a round before its tests (spec rules R4, R14, R15, R18, R19). The bugs in these tests are invented.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import realAreas from '../config/areas.json' with { type: 'json' };
import { summaryProblems } from '../src/public-summary.js';

const script = fileURLToPath(new URL('../runner/keep.mjs', import.meta.url));
const MARKER = 'SECRET-OF-THE-TEST-9c';
const COMMIT = 'a'.repeat(40);
const area = realAreas[0].id;
const rationale = { change: MARKER, situation: 'b', consequence: 'c' };
const madeBy = { family: 'one', model: '~x/one', version: 'one-1' };
const candidate = (number, change = {}) => ({
  number, state: 'confirmed', mutant: { file: 'f', original: 'o', replacement: MARKER, rationale }, fingerprint: `${MARKER} ${number}`,
  problems: [], madeBy, checkedBy: null, skipped: [], ...change,
});
const state = (change = {}) => ({
  mode: 'live', roundId: 7, suiteCommit: COMMIT, state: 'ready', area, model: '~x/one', attemptsUsed: 1, costUsd: 0.1234567, calls: 2,
  minutes: 1.26, candidates: [candidate(1)], failures: [], ...change,
});
const old = { origin: 'live', round: 1, number: 1, area, fingerprint: 'old', rationale, madeBy, used: true };
const trial = { trial: 1, attempts: [{ id: 1, area, mutant: { rationale }, fingerprint: 'from the trial', madeBy }] };

// runs: files of the private repository. Returns what is there afterwards.
function keep(prepared, { runs = { 'ledger.json': { bugs: [old] } }, inputs = {}, root = mkdtempSync(join(tmpdir(), 'evaluator-keep-')) } = {}) {
  const write = (name, value) => {
    mkdirSync(dirname(join(root, name)), { recursive: true });
    writeFileSync(join(root, name), typeof value === 'string' ? value : JSON.stringify(value));
  };
  mkdirSync(join(root, 'runs'), { recursive: true });
  for (const [name, value] of Object.entries(runs)) write(`runs/${name}`, value);
  write('out/prepared.json', prepared);
  const { status, stdout, stderr } = spawnSync(process.execPath, [script], {
    encoding: 'utf8',
    env: {
      ...process.env, ROUND_ID: '7', ATTEMPT: '1', SUITE_COMMIT: COMMIT, MODE: 'live', PREPARED_FILE: join(root, 'out/prepared.json'),
      RUNS_DIR: join(root, 'runs'), ERROR_FILE: join(root, 'error/e.log'), ...inputs,
    },
  });
  assert.ok(!(stdout + stderr).includes(MARKER), 'the bug leaked to the output');
  const read = (name) => (existsSync(join(root, 'runs', name)) ? JSON.parse(readFileSync(join(root, 'runs', name), 'utf8')) : null);
  return { code: status, output: stdout, root, read };
}

test('R14 every-generated-mutant-is-recorded: the round and the ledger are stored, again without a double', () => {
  const first = keep(state());
  assert.deepEqual([first.code, first.output], [0, 'keep: ok bugs=1\n']);
  assert.deepEqual(first.read('rounds/7/prepared.json'), state());
  const { bugs } = first.read('ledger.json');
  assert.deepEqual(bugs.map(({ origin, round, number, used }) => [origin, round, number, used]), [['live', 1, 1, true], ['live', 7, 1, false]]);
  assert.deepEqual([bugs[1].rationale, bugs[1].madeBy, bugs[1].area], [rationale, madeBy, area]);
  assert.equal(first.read('summaries/7.json'), null);
  const again = keep(state(), { root: first.root, runs: {} });
  assert.deepEqual([again.code, again.read('ledger.json').bugs.length], [0, 2]);
});

test('the bugs of the trials of models get to the first ledger', () => {
  const inputs = { ROUND_ID: '1', MODE: 'rehearsal' };
  const prepared = state({ mode: 'rehearsal', roundId: 1, state: 'api_unavailable', candidates: [] });
  const { code, read } = keep(prepared, { runs: { 'model-trials/1/mutants.json': trial }, inputs });
  assert.equal(code, 0);
  assert.deepEqual(read('ledger.json').bugs.map(({ origin, fingerprint }) => [origin, fingerprint]), [['model-trial', 'from the trial']]);
  assert.equal(read('rehearsals/1/summary.json').state, 'api_unavailable');
  assert.equal(read('summaries/1.json'), null, 'a rehearsal has no public summary');
});

test('a round without a bug gets a summary with its state and price and nothing about the bug', () => {
  for (const kind of ['api_unavailable', 'config_error', 'budget_stop']) {
    const { code, read } = keep(state({ state: kind, candidates: [candidate(1, { state: 'unchecked' })] }));
    const summary = read('summaries/7.json');
    assert.equal(code, 0);
    assert.deepEqual([summary.state, summary.costUsd, summary.minutes, summary.round, summary.area], [kind, 0.1234567, 1.3, 7, area]);
    assert.deepEqual(summaryProblems(summary, { areas: [area] }), []);
    assert.ok(!JSON.stringify(summary).includes(MARKER));
  }
  const early = keep(state({ state: 'config_error', area: null, candidates: [] })).read('summaries/7.json');
  assert.ok(!Object.hasOwn(early, 'area'));
});

test('a missing or damaged ledger is not replaced by a new one, the bugs of the round are still stored', () => {
  for (const runs of [{}, { 'ledger.json': '{"bugs": [' }, { 'ledger.json': { bugs: [{}] } }]) {
    const { code, output, read, root } = keep(state({ state: 'config_error' }), { runs });
    assert.deepEqual([code, output], [1, 'keep: no_ledger bugs=1\n']);
    assert.equal(read('rounds/7/prepared.json').candidates.length, 1);
    assert.equal(read('summaries/7.json').state, 'config_error');
    const file = join(root, 'runs/ledger.json');
    const { 'ledger.json': before } = runs;
    if (before === undefined) assert.ok(!existsSync(file));
    else assert.equal(readFileSync(file, 'utf8'), typeof before === 'string' ? before : JSON.stringify(before));
  }
});

test('an old summary of an outage does not stay when the round goes on', () => {
  const { root } = keep(state({ state: 'api_unavailable', candidates: [] }));
  for (const next of ['ready', 'exhausted', 'unfinished']) {
    keep(state({ state: 'api_unavailable', candidates: [] }), { root, runs: {} });
    assert.equal(keep(state({ state: next }), { root, runs: {} }).read('summaries/7.json'), null, next);
  }
});

test('an older state never replaces a newer one and a finished round stays as it is', () => {
  const newer = state({ calls: 4, costUsd: 0.2, candidates: [candidate(1), candidate(2)] });
  for (const older of [state(), { ...newer, calls: 3 }, { ...newer, costUsd: 0.1 }, { ...newer, candidates: [candidate(1)] }]) {
    const { root } = keep(newer);
    const { code, output, read } = keep(older, { root, runs: {} });
    assert.deepEqual([code, output, read('rounds/7/prepared.json')], [1, 'keep: older\n', newer]);
  }
  const { root } = keep(newer);
  const done = keep({ ...newer, calls: 9 }, { root, runs: { 'rounds/7/verdict.json': { state: 'caught', caughtBy: [] } } });
  assert.deepEqual([done.code, done.output, done.read('rounds/7/prepared.json').calls], [1, 'round: finished\n', 4]);
});

test('an attempt with another version of the suite does not change for which one the bugs were made', () => {
  const other = 'b'.repeat(40);
  const { root } = keep(state());
  const inputs = { SUITE_COMMIT: other };
  const { code, read } = keep(state({ suiteCommit: other, state: 'config_error' }), { root, runs: {}, inputs });
  assert.equal(code, 0);
  assert.deepEqual(read('rounds/7/prepared.json'), state());
  assert.equal(read('summaries/7.json').state, 'config_error');
  const wrong = keep(state({ suiteCommit: other }), { root, runs: {}, inputs });
  assert.deepEqual([wrong.code, wrong.read('rounds/7/prepared.json')], [1, state()]);
});

test('bugs of the round that are in the ledger without its state are never replaced', () => {
  const kept = keep(state()).read('ledger.json');
  const { code, output, read } = keep(state({ candidates: [candidate(1, { fingerprint: 'a new one' })] }), { runs: { 'ledger.json': kept } });
  assert.deepEqual([code, output, read('ledger.json')], [1, 'keep: no_ledger bugs=1\n', kept]);
});

test('a state of another round is refused', () => {
  for (const change of [{ roundId: 8 }, { mode: 'rehearsal' }, { suiteCommit: 'b'.repeat(40) }]) {
    const { code, read } = keep(state(change));
    assert.deepEqual([code, read('rounds/7/prepared.json'), read('ledger.json').bugs.length], [1, null, 1]);
  }
  assert.equal(keep(state(), { inputs: { MODE: 'trial' } }).code, 1);
});

test('the script needs no installed package', () => {
  const seen = new Set();
  const visit = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    for (const [, from] of readFileSync(file, 'utf8').matchAll(/^import .*from '([^']+)'/gm)) {
      assert.ok(from.startsWith('node:') || from.startsWith('.'), `${file} imports ${from}`);
      if (/^\..*js$/.test(from)) visit(join(dirname(file), from));
    }
  };
  visit(script);
  assert.ok(seen.size >= 6);
});
