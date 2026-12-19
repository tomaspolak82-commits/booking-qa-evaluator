// What to do after a failed call of a model (rules R8 and R18).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apiFailure } from '../src/api-failure.js';

test('R18 config-error-is-not-retried: a wrong key, no credit or a wrong request', () => {
  for (const status of [400, 401, 402, 403, 404]) assert.equal(apiFailure(status), 'config_error', String(status));
});

test('R8 retry-only-infra-and-api: a timeout, a rate limit, a broken server or no answer', () => {
  for (const status of [408, 429, 500, 502, 503, 504, 529, null]) assert.equal(apiFailure(status), 'api_unavailable', String(status));
});

test('a status nobody expects is an error of the setup, so it is not retried', () => {
  for (const status of [0, 302, 413, 418, 422, 600, NaN, undefined, '502']) assert.equal(apiFailure(status), 'config_error', String(status));
});
