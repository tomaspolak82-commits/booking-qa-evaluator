import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MARKER, checkRun, countMarker } from '../runner/log-check.mjs';

const job = (id, name, conclusion = 'success') => ({ id, name, conclusion });

// logs: id of a job → text, or a list of answers for repeated downloads (null = 404).
async function check(jobs, logs, { listStatus = 200 } = {}) {
  const urls = [];
  const fetch = async (url) => {
    urls.push(url);
    if (url.includes('/jobs?')) return Response.json({ jobs }, { status: listStatus });
    const id = url.match(/jobs\/(\d+)\/logs$/)[1];
    const answer = Array.isArray(logs[id]) ? logs[id].shift() : logs[id];
    return typeof answer === 'string' ? new Response(answer) : new Response('', { status: 404 });
  };
  const code = await checkRun({ api: 'https://api.test', repo: 'o/r', runId: '7', token: 't', fetch, wait: async () => {} });
  return { code, urls };
}

test('countMarker counts every occurrence', () => {
  assert.equal(MARKER, 'QA-TRIAL-MARKER-5c1e');
  assert.equal(countMarker('clean log', MARKER), 0);
  assert.equal(countMarker(`a ${MARKER} b`, MARKER), 1);
  assert.equal(countMarker(`${MARKER}\n${MARKER}`, MARKER), 2);
});

test('clean logs of the jobs pass, other jobs are not read', async () => {
  const jobs = [job(1, 'round / measure'), job(2, 'round / record'), job(3, 'round / log-check', null), job(4, 'round / start')];
  const { code, urls } = await check(jobs, { 1: 'round: caught', 2: 'stored', 4: 'start: ok' });
  assert.equal(code, 0);
  assert.equal(urls.length, 4);
});

test('a marker in any log fails the check', async () => {
  const jobs = [job(1, 'round / measure'), job(2, 'round / record')];
  assert.equal((await check(jobs, { 1: MARKER, 2: 'x' })).code, 1);
  assert.equal((await check(jobs, { 1: 'x', 2: MARKER })).code, 1);
  assert.equal((await check([...jobs, job(3, 'round / start')], { 1: 'x', 2: 'x', 3: MARKER })).code, 1);
});

test('a skipped job record has no log and is left out', async () => {
  const { code } = await check([job(1, 'round / measure'), job(2, 'round / record', 'skipped')], { 1: 'round: skipped' });
  assert.equal(code, 0);
});

test('a log that is ready later is read again', async () => {
  assert.equal((await check([job(1, 'measure')], { 1: [null, '', 'text'] })).code, 0);
});

test('what cannot be read is an error, not zero markers', async () => {
  await assert.rejects(check([job(2, 'round / record')], { 2: 'x' }), /measure/);
  await assert.rejects(check([job(1, 'round / measure')], {}), /404/);
  await assert.rejects(check([job(1, 'round / measure')], { 1: '' }), /nothing to read/);
  await assert.rejects(check([], {}, { listStatus: 403 }), /403/);
});
