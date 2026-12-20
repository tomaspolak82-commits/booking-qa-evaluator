import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MARKER, checkRun, countMarker, roundCheck } from '../runner/log-check.mjs';

const job = (id, name, conclusion = 'success') => ({ id, name, conclusion });

// logs: id of a job → text, or a list of answers for repeated downloads (null = 404).
async function check(jobs, logs, { listStatus = 200, prepared = null, generated = false, keep = 'skipped', measure = 'success', record = 'skipped', hidden = [] } = {}) {
  const urls = [];
  const fetch = async (url) => {
    urls.push(url);
    if (url.includes('/jobs?')) return Response.json({ jobs }, { status: listStatus });
    const id = url.match(/jobs\/(\d+)\/logs$/)[1];
    const answer = Array.isArray(logs[id]) ? logs[id].shift() : logs[id];
    return typeof answer === 'string' ? new Response(answer) : new Response('', { status: 404 });
  };
  const round = roundCheck({ prepared, generated, results: { keep, measure, record }, hidden });
  const code = await checkRun({ api: 'https://api.test', repo: 'o/r', runId: '7', token: 't', fetch, wait: async () => {}, ...round });
  return { code, urls };
}

test('countMarker counts every occurrence', () => {
  assert.equal(MARKER, 'QA-TRIAL-MARKER-5c1e');
  assert.equal(countMarker('clean log', MARKER), 0);
  assert.equal(countMarker(`a ${MARKER} b`, MARKER), 1);
  assert.equal(countMarker(`${MARKER}\n${MARKER}`, MARKER), 2);
});

test('clean logs of the jobs pass, other jobs are not read', async () => {
  const jobs = [job(1, 'round / measure'), job(2, 'round / record'), job(3, 'round / log-check', null), job(4, 'round / start'), job(5, 'round / keep')];
  const { code, urls } = await check(jobs, { 1: 'round: caught', 2: 'stored', 4: 'start: ok', 5: 'keep: ok' });
  assert.equal(code, 0);
  assert.equal(urls.length, 5);
});

test('a marker in any log fails the check', async () => {
  const jobs = ['start', 'keep', 'measure', 'record'].map((name, i) => job(i + 1, `round / ${name}`));
  for (const id of [1, 2, 3, 4]) assert.equal((await check(jobs, { 1: 'x', 2: 'x', 3: 'x', 4: 'x', [id]: MARKER })).code, 1);
});

test('R4: a text of a bug, its rationale, the prompt or a key in a log fails the check, only a count is printed', async (t) => {
  const rationale = { change: 'the planted change', situation: 'the planted situation', consequence: 'the planted consequence' };
  const mutant = { file: 'src/garden.ts', original: 'return days > 3;', replacement: '{\n  return days > "planted";\n}', rationale };
  // Also a bug that was rejected: it was made and stays secret.
  const options = { prepared: { candidates: [{ state: 'rejected', mutant, checkReason: 'the planted reason' }] }, hidden: ['the planted prompt', 'planted-key-1', undefined] };
  const jobs = [job(1, 'round / start'), job(2, 'round / measure')];
  const printed = [];
  t.mock.method(process.stdout, 'write', (text) => printed.push(text));
  const codes = [];
  const planted = [
    ...Object.values(rationale), '2026-12-20T09:00:00Z   return days > "planted";', JSON.stringify(mutant.replacement), 'the planted prompt', 'planted-key-1', 'the planted reason',
  ];
  for (const text of planted) codes.push((await check(jobs, { 1: 'start: ok', 2: `a line\n${text}\n` }, options)).code);
  const clean = (await check(jobs, { 1: 'start: ok', 2: 'round: caught {' }, options)).code;
  t.mock.restoreAll();
  assert.deepEqual([codes, clean], [planted.map(() => 1), 0]);
  const lines = printed.filter((text) => text.startsWith('log-check'));
  assert.equal(lines.length, planted.length + 1);
  for (const line of lines) assert.match(line, /^log-check: done logs=2 markers=\d+\n$/);
});

test('a round that ended before the tests is checked without the job measure', async () => {
  const jobs = [job(1, 'round / start', 'failure'), job(2, 'round / keep'), job(3, 'round / measure', 'skipped')];
  assert.equal((await check(jobs, { 1: 'prepare: config_error', 2: 'keep: ok' }, { keep: 'success', measure: 'skipped' })).code, 0);
  assert.equal((await check(jobs, { 1: MARKER, 2: 'keep: ok' }, { keep: 'success', measure: 'skipped' })).code, 1);
  await assert.rejects(check(jobs, { 1: 'x', 2: 'x' }), /measure/);
});

test('a skipped job record has no log and is left out', async () => {
  const { code } = await check([job(1, 'round / measure'), job(2, 'round / record', 'skipped'), job(3, 'round / start')], { 1: 'round: skipped', 3: 'x' });
  assert.equal(code, 0);
});

test('when the round is cancelled, the job that did not start is left out and the others are still checked', async () => {
  const waiting = { ...job(3, 'round / record', 'cancelled'), steps: [] };
  const stopped = { ...job(2, 'round / measure', 'cancelled'), steps: [{ name: 'Set up job' }] };
  const jobs = [job(1, 'round / start'), stopped, waiting];
  const results = { measure: 'cancelled', record: 'cancelled' };
  assert.equal((await check(jobs, { 1: 'start: ok', 2: 'x' }, results)).code, 0);
  assert.equal((await check(jobs, { 1: 'start: ok', 2: MARKER }, results)).code, 1);
  // A cancelled job that ran has a log, and so has a job whose steps are not known.
  await assert.rejects(check(jobs, { 1: 'start: ok' }, results), /nothing to read/);
  await assert.rejects(check([job(1, 'round / start'), stopped, job(3, 'round / record', 'cancelled')], { 1: 'x', 2: 'x' }, results), /nothing to read/);
});

test('a log that is ready later is read again', async () => {
  assert.equal((await check([job(1, 'measure'), job(2, 'start')], { 1: [null, '', 'text'], 2: 'x' })).code, 0);
});

test('what cannot be read is an error, not zero markers', async () => {
  // Each job that ran must be in the list, also one that failed.
  const both = [job(1, 'round / start'), job(2, 'round / measure')];
  await assert.rejects(check(both, { 1: 'x', 2: 'x' }, { keep: 'success' }), /keep/);
  await assert.rejects(check(both, { 1: 'x', 2: 'x' }, { record: 'failure' }), /record/);
  // The models were asked and their bugs did not get here.
  await assert.rejects(check(both, { 1: 'x', 2: 'x' }, { generated: true }), /the bugs of the round are missing/);
  await assert.rejects(check([job(1, 'round / start'), job(2, 'round / record')], { 1: 'x', 2: 'x' }), /measure/);
  await assert.rejects(check([job(1, 'round / measure')], { 1: 'x' }), /start/);
  const jobs = [job(1, 'round / start'), job(2, 'round / measure')];
  await assert.rejects(check(jobs, { 1: 'x' }), /404/);
  await assert.rejects(check(jobs, { 1: 'x', 2: '' }), /nothing to read/);
  await assert.rejects(check([], {}, { listStatus: 403 }), /403/);
});
