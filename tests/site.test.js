// The public page (docs/plans/results-page/plan.md): the scene shows the 13 parts of the application by their public names.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';

const html = readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');
const areas = JSON.parse(readFileSync(new URL('../config/areas.json', import.meta.url), 'utf8'));

test('the scene names every part of the application as config/areas.json does, in the same order', () => {
  const original = html.slice(html.indexOf('layer--original'), html.indexOf('layer--copy'));
  const names = [...original.matchAll(/class="part[^"]*">([^<]+)</g)].map((m) => m[1].trim());
  assert.deepEqual(names, areas.map((a) => a.name));
});
