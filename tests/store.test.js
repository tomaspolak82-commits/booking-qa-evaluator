// Storing the record of a round: only known files, the bug that was used, and a damaged result never gets to the private
// repository. The bugs in these tests are invented.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import areas from '../config/areas.json' with { type: 'json' };
import { buildable } from '../runner/prepare-bug.mjs';

const script = fileURLToPath(new URL('../runner/store.mjs', import.meta.url));
const MARKER = 'QA-TRIAL-MARKER-5c1e';
const COMMIT = 'a'.repeat(40);
const EVALUATOR = 'e'.repeat(40);
const VERDICT = { state: 'caught', caughtBy: ['b'] };
const SUMMARY = {
  round: 1, date: '2026-12-19', area: 'trial', suiteCommit: COMMIT, suiteDate: '2026-12-18', state: 'caught', costUsd: 0, minutes: 14,
};
const USED = { used: 1, failed: [] };
const NOT_USED = { used: null, failed: [] };
const WHOLE = { 'verdict.json': VERDICT, 'summary.json': SUMMARY, 'bugs.json': USED };
const UNFINISHED = { state: 'infra_fail', caughtBy: [] };

// files: the artifact, stored: files of the private repository before.
function store(files, { mode = 'trial', stored = {} } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'evaluator-store-'));
  mkdirSync(join(root, 'out'));
  mkdirSync(join(root, 'runs'));
  const write = (name, content) => {
    mkdirSync(dirname(join(root, name)), { recursive: true });
    writeFileSync(join(root, name), typeof content === 'string' ? content : JSON.stringify(content));
  };
  for (const [name, content] of Object.entries(files)) write(`out/${name}`, content);
  for (const [name, content] of Object.entries(stored)) write(`runs/${name}`, content);
  const result = spawnSync(process.execPath, [script], {
    encoding: 'utf8',
    env: {
      ...process.env, ROUND_ID: '1', ATTEMPT: '2', SUITE_COMMIT: COMMIT, EVALUATOR_COMMIT: EVALUATOR, MODE: mode,
      FROM_DIR: join(root, 'out'), RUNS_DIR: join(root, 'runs'), ERROR_FILE: join(root, 'error/e.log'),
    },
  });
  assert.ok(!(result.stdout + result.stderr).includes(MARKER), 'the marker leaked to the output');
  const folder = join(root, 'runs', { trial: 'trials', rehearsal: 'rehearsals', live: 'rounds' }[mode], '1');
  const entries = existsSync(folder) ? readdirSync(folder, { recursive: true, withFileTypes: true }) : [];
  const read = (name) => (existsSync(join(root, 'runs', name)) ? JSON.parse(readFileSync(join(root, 'runs', name), 'utf8')) : null);
  const text = (name) => (existsSync(join(folder, name)) ? readFileSync(join(folder, name), 'utf8') : null);
  const json = (name) => (existsSync(join(folder, name)) ? JSON.parse(readFileSync(join(folder, name), 'utf8')) : null);
  return {
    code: result.status, output: result.stdout, stored: entries.filter((entry) => entry.isFile()).map((entry) => entry.name).sort(),
    verdict: json('verdict.json'), summary: json('summary.json'), round: json('round.json'), json, read, text,
  };
}

test('a whole record is stored with the commit of the evaluator', () => {
  const names = ['baseline-record.json', 'baseline-result.json', 'mutant-record.json', 'mutant-result.json'];
  const logs = ['setup', 'suite-date', 'error', 'app-check', 'baseline', 'mutant', 'baseline-build', 'mutant-build'].map((name) => `logs/${name}.log`);
  const others = Object.fromEntries([...names, ...logs].map((name) => [name, MARKER]));
  const result = store({ ...WHOLE, ...others });
  assert.equal(result.code, 0, result.output);
  assert.equal(result.stored.length, 15);
  assert.deepEqual([result.verdict, result.summary], [VERDICT, SUMMARY]);
  assert.deepEqual(result.round, {
    mode: 'trial', round: 1, attempt: 2, suiteCommit: COMMIT, evaluatorCommit: EVALUATOR, state: 'caught', costUsd: 0, bug: { number: 1 },
  });
  assert.equal(result.read('ledger.json'), null);
});

test('a failed preparation stores the attempt and no verdict, so the round may run again', () => {
  const result = store({ 'attempts/2.json': { state: 'infra_fail', step: 'database' }, 'logs/setup.log': 'x' });
  assert.deepEqual([result.code, result.stored], [0, ['2.json', 'setup.log']]);
});

test('an unknown file is refused and the rest is stored', () => {
  for (const name of [`${MARKER}.txt`, 'logs/other.log', 'attempts/x.json', 'prepared.json', 'round.json', '.github/workflows/x.yml']) {
    const result = store({ ...WHOLE, [name]: MARKER });
    assert.deepEqual([result.code, result.stored], [1, ['round.json', 'summary.json', 'verdict.json']], name);
    assert.deepEqual(result.verdict, VERDICT);
  }
});

test('a damaged verdict, summary or list of bugs is never stored; the round ends as infra_fail, so no test runs twice', () => {
  const damaged = [
    { 'verdict.json': { state: 'caught', caughtBy: ['b'], note: MARKER } },
    { 'verdict.json': { state: 'caught', caughtBy: [] } },
    { 'verdict.json': { state: 'not_caught', caughtBy: ['b'] }, 'summary.json': { ...SUMMARY, state: 'not_caught' } },
    { 'verdict.json': { state: 'caught', caughtBy: [1] } },
    { 'verdict.json': { state: MARKER, caughtBy: [] } },
    { 'verdict.json': MARKER },
    { 'verdict.json': 'null' },
    { 'summary.json': undefined },
    { 'verdict.json': undefined },
    { 'summary.json': { ...SUMMARY, area: MARKER } },
    { 'summary.json': { ...SUMMARY, area: areas[0].id } },
    { 'summary.json': { ...SUMMARY, note: MARKER } },
    { 'summary.json': { ...SUMMARY, state: 'not_caught' } },
    { 'summary.json': { ...SUMMARY, round: 2 } },
    { 'summary.json': { ...SUMMARY, costUsd: 1 } },
    { 'summary.json': { ...SUMMARY, suiteCommit: 'b'.repeat(40) } },
    { 'bugs.json': undefined },
    { 'bugs.json': MARKER },
    { 'bugs.json': { ...USED, note: MARKER } },
    { 'bugs.json': { used: 2, failed: [] } },
    { 'bugs.json': { used: 1, failed: [{ number: 1, problem: 'build_failed' }] } },
    { 'bugs.json': { used: 1, failed: [{ number: 1, problem: MARKER }] } },
    { 'bugs.json': NOT_USED },
  ];
  damaged.forEach((change, i) => {
    const files = Object.fromEntries(Object.entries({ ...WHOLE, ...change }).filter(([, value]) => value !== undefined));
    const result = store(files);
    assert.deepEqual([result.code, result.verdict, result.summary], [1, UNFINISHED, null], `case ${i}`);
  });
});

test('R8: results of tests without a verdict and a summary are a final infra_fail', () => {
  for (const name of ['baseline-result.json', 'baseline-record.json', 'mutant-result.json', 'mutant-record.json', 'logs/baseline.log', 'logs/mutant.log']) {
    const result = store({ 'logs/setup.log': 'x', 'bugs.json': NOT_USED, [name]: '{}' });
    assert.deepEqual([result.code, result.verdict, result.summary], [1, UNFINISHED, null], name);
  }
});

test('a stored result is never replaced', () => {
  const before = { state: 'not_caught', caughtBy: [] };
  for (const [mode, folder] of [['trial', 'trials'], ['rehearsal', 'rehearsals'], ['live', 'rounds']]) {
    const result = store({ ...WHOLE, 'logs/setup.log': 'x' }, { mode, stored: { [`${folder}/1/verdict.json`]: before } });
    assert.deepEqual([result.code, result.output, result.verdict, result.stored], [0, 'round: finished\n', before, ['verdict.json']]);
  }
});

// --- Generated bugs -------------------------------------------------------------

const area = areas[0].id;
const rationale = { change: MARKER, situation: 'b', consequence: 'c' };
const madeBy = { family: 'one', model: '~x/one', version: 'one-1' };
const candidate = (number, state = 'confirmed') => ({
  number, state, mutant: { file: 'f', original: 'o', replacement: MARKER, rationale }, fingerprint: `print ${number}`,
  problems: [], madeBy, checkedBy: null, skipped: [],
});
const prepared = (mode, candidates = [candidate(1), candidate(2, 'rejected'), candidate(3)]) => ({
  mode, roundId: 1, suiteCommit: COMMIT, state: 'ready', area, model: '~x/one', attemptsUsed: candidates.length, costUsd: 0.25, calls: 6, minutes: 5,
  candidates, failures: [],
});
const entry = (origin, number) => ({ origin, round: 1, number, area, fingerprint: `print ${number}`, rationale, madeBy, used: false });
const before = (mode, candidates) => ({
  [`${mode === 'live' ? 'rounds' : 'rehearsals'}/1/prepared.json`]: prepared(mode, candidates),
  'ledger.json': { bugs: [1, 2, 3].map((number) => entry(mode, number)) },
});
const result = (state, bugs) => ({
  'verdict.json': { state, caughtBy: state === 'caught' ? ['b'] : [] }, 'summary.json': { ...SUMMARY, area, costUsd: 0.25, state }, 'bugs.json': bugs,
});

test('a generated round: the used bug is marked in the ledger, the model and the price are in the record', () => {
  for (const mode of ['live', 'rehearsal']) {
    const bugs = { used: 3, failed: [{ number: 1, problem: 'start_failed' }] };
    const { code, output, round, json, read, summary } = store(result('caught', bugs), { mode, stored: before(mode) });
    assert.equal(code, 0, output);
    assert.deepEqual(read('ledger.json').bugs.map(({ used }) => used), [false, false, true]);
    assert.deepEqual([round.mode, round.evaluatorCommit, round.costUsd, round.bug], [mode, EVALUATOR, 0.25, { number: 3, area, fingerprint: 'print 3', madeBy }]);
    const { candidates } = json('prepared.json');
    assert.deepEqual(candidates.map(({ state, problems }) => [state, problems]), [['rejected', ['start_failed']], ['rejected', []], ['confirmed', []]]);
    // n8n reads only summaries/; a rehearsal is nothing for it.
    const expected = { ...SUMMARY, area, costUsd: 0.25 };
    assert.deepEqual([read('summaries/1.json'), summary], mode === 'live' ? [expected, null] : [null, expected]);
  }
});

test('P4: a person can read what the used bug does without its code, its model and the other bugs', () => {
  const told = (number) => ({ ...candidate(number), mutant: { ...candidate(number).mutant, rationale: { ...rationale, change: `reason ${number} in \`water()\`` } } });
  for (const mode of ['live', 'rehearsal']) {
    const { text } = store(result('not_caught', { used: 3, failed: [] }), { mode, stored: before(mode, [told(1), candidate(2, 'rejected'), told(3)]) });
    const page = text('rationale.md');
    for (const part of [areas[0].name, 'reason 3 in [kód]', '**Kdy na to uživatel narazí:** b', '**Co se mu stane:** c']) assert.ok(page.includes(part), part);
    for (const part of ['reason 1', 'water', MARKER, 'x/one', 'print 3']) assert.ok(!page.includes(part), part);
  }
  assert.equal(store(WHOLE).text('rationale.md'), null);
  assert.equal(store(result('invalid', NOT_USED), { mode: 'live', stored: before('live', [1, 2, 3].map((n) => candidate(n, 'rejected'))) }).text('rationale.md'), null);
});

test('a summary with another area than the one of the round is refused', () => {
  const files = result('caught', USED);
  const other = { ...files, 'summary.json': { ...files['summary.json'], area: areas[1].id } };
  const { code, verdict, read } = store(other, { mode: 'live', stored: before('live') });
  assert.deepEqual([code, verdict, read('summaries/1.json')], [1, UNFINISHED, null]);
});

test('bugs that did not build are rejected also when the round goes on later, so nobody tries them again', () => {
  const files = { 'attempts/2.json': { state: 'infra_fail', step: 'no_bug' }, 'bugs.json': { used: null, failed: [{ number: 1, problem: 'build_failed' }] } };
  const { code, json, verdict, read } = store(files, { mode: 'live', stored: before('live', [candidate(1)]) });
  assert.deepEqual([code, verdict, read('summaries/1.json')], [0, null, null]);
  assert.deepEqual([json('prepared.json').candidates[0].state, json('prepared.json').attemptsUsed], ['rejected', 1]);
  assert.deepEqual(buildable(json('prepared.json')).candidates, []);
  assert.deepEqual(read('ledger.json').bugs.map(({ used }) => used), [false, false, false]);
});

test('a used or failed bug that is not one of the confirmed ones is refused and changes nothing', () => {
  for (const bugs of [{ used: 2, failed: [] }, { used: 4, failed: [] }, { used: '1', failed: [] }, { used: 1, failed: [{ number: 2, problem: 'build_failed' }] }]) {
    const { code, verdict, read, json } = store(result('caught', bugs), { mode: 'live', stored: before('live') });
    assert.deepEqual([code, verdict, read('summaries/1.json')], [1, UNFINISHED, null]);
    assert.deepEqual(json('prepared.json'), prepared('live'));
    assert.ok(read('ledger.json').bugs.every(({ used }) => used === false));
  }
});

test('invalid needs that no confirmed bug and no attempt is left', () => {
  const failed = (...numbers) => ({ used: null, failed: numbers.map((number) => ({ number, problem: 'build_failed' })) });
  const run = (bugs, candidates) => store(result('invalid', bugs), { mode: 'live', stored: before('live', candidates) });
  assert.deepEqual([run(failed(1, 3)).code, run(failed(1, 3)).verdict.state], [0, 'invalid']);
  assert.deepEqual([run(failed(1)).code, run(failed(1)).verdict], [1, UNFINISHED]);
  assert.deepEqual(run(failed(1), [candidate(1)]).verdict, UNFINISHED);
});

test('a missing or damaged ledger does not lose the result, the job fails', () => {
  for (const ledger of [undefined, '{"bugs": [', { bugs: [entry('live', 2)] }]) {
    const stored = { ...before('live'), 'ledger.json': ledger };
    if (ledger === undefined) delete stored['ledger.json'];
    const { code, verdict, round, read } = store(result('caught', USED), { mode: 'live', stored });
    assert.deepEqual([code, verdict, round.bug.number, read('summaries/1.json').state], [1, VERDICT, 1, 'caught']);
  }
});

test('a generated round without its stored bugs is refused', () => {
  const { code, verdict } = store(result('caught', USED), { mode: 'live' });
  assert.deepEqual([code, verdict], [1, UNFINISHED]);
});
