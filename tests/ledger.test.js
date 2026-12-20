// The list of all the bugs ever made (spec rules R5, R10, R14, R20). The bugs in these tests are invented.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { earlierIn, historyOf, roundBugs, startingLedger, trialBugs, usedIn, withBugs } from '../src/ledger.js';

const rationale = { change: 'a', situation: 'b', consequence: 'c' };
const by = (family) => ({ family, model: `~x/${family}`, version: `${family}-1` });
const entry = (number, change = {}) => ({
  origin: 'live', round: number, number: 1, area: 'watering', fingerprint: `print ${number}`, rationale, madeBy: by('one'), used: true, ...change,
});
const attempt = (id, change = {}) => ({ id, area: 'pruning', mutant: { file: 'f', original: 'o', replacement: 'r', rationale }, fingerprint: `trial ${id}`, madeBy: by('two'), ...change });
const trials = [{ trial: 1, attempts: [attempt(1), attempt(2, { mutant: null, fingerprint: null, madeBy: null })] }];
const first = { mode: 'rehearsal', roundId: 1 };

test('R14 every-generated-mutant-is-recorded: the bugs of the trials of models are in the ledger from the first round on', () => {
  const ledger = startingLedger({ ledger: undefined, trials, round: first, prepared: null });
  assert.deepEqual(ledger, { bugs: [{ origin: 'model-trial', round: 1, number: 1, area: 'pruning', fingerprint: 'trial 1', rationale, madeBy: by('two'), used: false }] });
  assert.deepEqual(startingLedger({ ledger, trials, round: { mode: 'live', roundId: 7 }, prepared: null }), ledger);
});

test('a missing ledger means empty only before the first bug of the first rehearsal', () => {
  const start = (change) => startingLedger({ ledger: undefined, trials, round: first, prepared: null, ...change });
  assert.ok(start({ prepared: { candidates: [] } }));
  assert.equal(start({ prepared: { candidates: [{}] } }), null);
  assert.equal(start({ round: { mode: 'rehearsal', roundId: 2 } }), null);
  assert.equal(start({ round: { mode: 'live', roundId: 1 } }), null);
  assert.equal(start({ trials: [] }), null);
});

test('a damaged ledger is never taken for an empty one', () => {
  const damaged = [null, [], {}, { bugs: {} }, ...['origin', 'round', 'number', 'area', 'fingerprint', 'madeBy', 'used'].map((key) => ({ bugs: [entry(1, { [key]: undefined })] }))];
  for (const ledger of damaged) assert.equal(startingLedger({ ledger, trials, round: first, prepared: null }), null, JSON.stringify(ledger));
});

test('R5: a bug is used up for every area, the model gets only the bugs of its area', () => {
  const ledger = { bugs: [entry(1), entry(2, { area: 'pruning' }), entry(3, { origin: 'model-trial', used: false })] };
  assert.deepEqual(usedIn(ledger), ['print 1', 'print 2', 'print 3']);
  assert.deepEqual(earlierIn(ledger, 'watering'), [{ fingerprint: 'print 1', rationale }, { fingerprint: 'print 3', rationale }]);
});

test('R10 and R20: only the used bugs of live rounds count for the turns', () => {
  const ledger = { bugs: [entry(1), entry(2, { used: false }), entry(3, { origin: 'rehearsal' }), entry(4, { area: 'pruning', madeBy: by('two') })] };
  assert.deepEqual(historyOf(ledger), [{ area: 'watering', family: 'one' }, { area: 'pruning', family: 'two' }]);
});

test('storing a round again changes nothing, keeps the used bug used and adds what is new', () => {
  const candidate = (number, print) => ({ number, state: 'confirmed', mutant: { rationale }, fingerprint: print, madeBy: by('one') });
  const prepared = { mode: 'live', roundId: 5, area: 'watering', candidates: [candidate(1, 'x'), candidate(2, null)] };
  const once = withBugs({ bugs: [entry(1)] }, roundBugs(prepared));
  assert.deepEqual(once.bugs.map(({ origin, round, number, fingerprint, used }) => [origin, round, number, fingerprint, used]),
    [['live', 1, 1, 'print 1', true], ['live', 5, 1, 'x', false]]);
  assert.deepEqual(withBugs(once, roundBugs(prepared)), once);
  const used = { bugs: once.bugs.map((bug) => ({ ...bug, used: true })) };
  const more = withBugs(used, roundBugs({ ...prepared, candidates: [candidate(1, 'x'), candidate(2, 'y')] }));
  assert.deepEqual(more.bugs.map(({ fingerprint, used: was }) => [fingerprint, was]), [['print 1', true], ['x', true], ['y', false]]);
});

test('a rehearsal and a live round of the same number do not replace each other', () => {
  const ledger = withBugs({ bugs: [entry(1)] }, [entry(1, { origin: 'rehearsal', used: false })]);
  assert.equal(ledger.bugs.length, 2);
  assert.equal(trialBugs(trials).length, 1);
});
