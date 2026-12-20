// Architecture rules A1, A2, A3, A5, A9 and A14 from docs/architecture.md.
// Every check is a pure function over [{ path, text }] that returns findings;
// each rule has a test on the real repo and a test with a planted violation.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { builtinModules } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

// --- Parts (table "Díly") -------------------------------------------------

const ROOT_FILES = ['README.md', 'package.json', 'package-lock.json', '.gitignore', 'LICENSE'];

// Order matters: the first matching prefix wins.
const PARTS = [
  { name: 'logic', prefix: 'src/' },
  { name: 'runner', prefix: 'runner/' },
  { name: 'n8n-code', prefix: 'n8n/code/' },
  { name: 'n8n', prefix: 'n8n/' },
  { name: 'site', prefix: 'site/' },
  { name: 'config', prefix: 'config/' },
  { name: 'workflows', prefix: '.github/workflows/' },
  { name: 'runs-repo', prefix: 'runs-repo/' },
  { name: 'scripts', prefix: 'scripts/' },
  { name: 'claude', prefix: '.claude/' },
  { name: 'tests', prefix: 'tests/' },
  { name: 'docs', prefix: 'docs/' },
];

const SDK = '@anthropic-ai/sdk';
const PARSER = '@babel/parser';
const GENERATOR_FILE = 'runner/generate.mjs';
const CRITIC_FILE = 'runner/critic.mjs';

export function partOf(file) {
  if (ROOT_FILES.includes(file)) return 'root';
  const part = PARTS.find((p) => file.startsWith(p.prefix));
  return part ? part.name : null;
}

// What a part may import, besides files of its own part ("Smí používat").
// Returns null when allowed, otherwise a reason.
function importRule(file, part, target) {
  switch (part) {
    case 'tests':
      return null;
    case 'logic':
      if (target.kind === 'package' && target.name === PARSER) return null;
      return 'src/ may import only src/ and @babel/parser';
    case 'runner':
      if (target.kind === 'builtin') return null;
      if (target.kind === 'local' && ['logic', 'config'].includes(target.part)) return null;
      if (target.kind === 'package' && target.name === SDK && file === CRITIC_FILE) return null;
      return 'runner/ may import only src/, config/, Node built-ins and the SDK in critic';
    case 'n8n-code':
      return 'n8n/code/ may not import anything (n8n cannot import)';
    case 'n8n':
      if (file === 'n8n/deploy.mjs' && target.kind === 'builtin') return null;
      return 'n8n/ may import only Node built-ins in deploy.mjs';
    case 'scripts':
      if (target.kind === 'builtin') return null;
      if (target.kind === 'local' && target.part === 'logic') return null;
      return 'scripts/ may import only src/ and Node built-ins';
    case 'site':
      return 'site/ may import only site/';
    default:
      return `${part} may not import anything`;
  }
}

// --- Import parsing --------------------------------------------------------

const CODE_EXT = /\.(m?js|cjs)$/;

const IMPORT_PATTERNS = [
  /\bimport\s+[^'"`;]*?\bfrom\s*['"]([^'"]+)['"]/g, // import x from 'a'
  /\bexport\s+[^'"`;]*?\bfrom\s*['"]([^'"]+)['"]/g, // export x from 'a'
  /\bimport\s*['"]([^'"]+)['"]/g, // import 'a'
  /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g, // import('a')
  /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g, // require('a')
];

export function importsOf(text) {
  const found = new Set();
  for (const pattern of IMPORT_PATTERNS) {
    for (const match of text.matchAll(pattern)) found.add(match[1]);
  }
  return [...found];
}

const BUILTINS = new Set(builtinModules);

function packageName(spec) {
  const parts = spec.split('/');
  return spec.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0];
}

export function classify(file, spec) {
  if (spec.startsWith('node:') || BUILTINS.has(spec) || BUILTINS.has(spec.split('/')[0])) {
    return { kind: 'builtin', name: spec.replace(/^node:/, '') };
  }
  if (spec.startsWith('.') || spec.startsWith('/')) {
    const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(file), spec));
    return { kind: 'local', path: resolved, part: partOf(resolved) };
  }
  return { kind: 'package', name: packageName(spec) };
}

// --- Checks ----------------------------------------------------------------

// A1: location of every file and imports between parts.
export function checkA1(files) {
  const findings = [];
  for (const { path: file, text } of files) {
    const part = partOf(file);
    if (part === null) {
      findings.push(`A1: ${file} is outside the parts listed in docs/architecture.md`);
      continue;
    }
    if (!CODE_EXT.test(file)) continue;
    for (const spec of importsOf(text)) {
      const target = classify(file, spec);
      if (target.kind === 'local' && target.part === part && part !== 'n8n-code') continue;
      if (target.kind === 'local' && target.part === null) {
        findings.push(`A1: ${file} imports ${spec}, which is outside every part`);
        continue;
      }
      const reason = importRule(file, part, target);
      if (reason) findings.push(`A1: ${file} imports ${spec}: ${reason}`);
    }
  }
  return findings;
}

// A2: src/ and site/lib/ have no file system, processes or network.
const A2_FORBIDDEN = ['fs', 'child_process', 'net', 'http', 'https'];

export function checkA2(files) {
  const findings = [];
  for (const { path: file, text } of files) {
    if (!(file.startsWith('src/') || file.startsWith('site/lib/')) || !CODE_EXT.test(file)) continue;
    for (const spec of importsOf(text)) {
      const base = spec.replace(/^node:/, '').split('/')[0];
      if (A2_FORBIDDEN.includes(base)) findings.push(`A2: ${file} imports ${spec}`);
    }
    if (/\bfetch\s*\(/.test(text)) findings.push(`A2: ${file} calls fetch(`);
  }
  return findings;
}

// A3: the address of every service only in its own file. The names of the secrets are only
// in runner/generate.mjs and in the workflows that pass them on. No bug comes from a model of Claude or from the company DeepSeek.
const MODELS_FILE = 'config/models.json';
const SECRETS = ['GENERATOR_PROMPT', 'OPENROUTER_API_KEY', 'GEMINI_API_KEY'];
const ADDRESSES = {
  'api.anthropic.com': CRITIC_FILE,
  'openrouter.ai': 'runner/openrouter.mjs',
  'generativelanguage.googleapis.com': 'runner/gemini.mjs',
};
const FAMILY = { openrouter: /^~.+-latest$/, gemini: /^gemini-.+-latest$/ };
const isWorkflow = (file) => /^(runs-repo\/)?\.github\/workflows\//.test(file);

export function checkA3(files) {
  const findings = [];
  for (const { path: file, text } of files) {
    if (file.startsWith('tests/') || file.startsWith('docs/')) continue;
    if (file !== CRITIC_FILE && CODE_EXT.test(file) && importsOf(text).some((s) => packageName(s) === SDK)) {
      findings.push(`A3: ${file} imports ${SDK}`);
    }
    for (const [address, only] of Object.entries(ADDRESSES)) {
      if (file !== only && text.includes(address)) findings.push(`A3: ${file} contains ${address}`);
    }
    if (file !== GENERATOR_FILE) {
      for (const name of SECRETS) {
        if (text.includes(name) && !isWorkflow(file)) findings.push(`A3: ${file} contains ${name}`);
      }
    }
    if (file === MODELS_FILE) findings.push(...modelFindings(JSON.parse(text)));
  }
  return findings;
}

function modelFindings(models) {
  return models.flatMap(({ id, family, route, providers }) => {
    const found = [];
    if (/claude|anthropic/i.test(`${id} ${family}`)) found.push(`A3: ${MODELS_FILE} has the model ${id}`);
    if (!Object.hasOwn(FAMILY, route)) return [...found, `A3: ${MODELS_FILE}: ${id} has an unknown route`];
    if (!FAMILY[route].test(id)) found.push(`A3: ${MODELS_FILE}: ${id} is one version, not a family`);
    if (route !== 'openrouter') return found;
    if (!Array.isArray(providers) || providers.length === 0) found.push(`A3: ${MODELS_FILE}: ${id} has no providers`);
    else if (providers.some((p) => /^deepseek\b/i.test(p))) found.push(`A3: ${MODELS_FILE}: ${id} goes to the company DeepSeek`);
    return found;
  });
}

// A5: in runner/ only log.mjs writes output and only exec.mjs starts processes; src/ does neither.
// [pattern, the only file that may use it]
const A5_FORBIDDEN = [
  [/\bconsole\./, null],
  [/\bprocess\.stdout\b/, 'runner/log.mjs'],
  [/\bprocess\.stderr\b/, null],
  [/child_process/, 'runner/exec.mjs'],
];

export function checkA5(files) {
  const findings = [];
  for (const { path: file, text } of files) {
    if (!file.startsWith('runner/') && !file.startsWith('src/')) continue;
    for (const [pattern, allowed] of A5_FORBIDDEN) {
      if (file !== allowed && pattern.test(text)) findings.push(`A5: ${file} uses ${pattern.source.replace(/\\[b.]/g, '')}`);
    }
  }
  return findings;
}

// A9: only the two allowed dependencies, pinned to an exact version.
const A9_ALLOWED = [SDK, PARSER];

export function checkA9(files) {
  const pkg = files.find((f) => f.path === 'package.json');
  if (!pkg) return ['A9: package.json is missing'];
  const json = JSON.parse(pkg.text);
  const findings = [];
  for (const field of ['dependencies', 'devDependencies']) {
    for (const [name, version] of Object.entries(json[field] ?? {})) {
      if (!A9_ALLOWED.includes(name)) findings.push(`A9: ${field} has ${name}, which is not allowed`);
      if (!/^\d+\.\d+\.\d+$/.test(version)) findings.push(`A9: ${name} has version ${version}, not exact`);
    }
  }
  for (const field of ['optionalDependencies', 'peerDependencies', 'bundleDependencies', 'bundledDependencies']) {
    if (json[field] && Object.keys(json[field]).length) findings.push(`A9: package.json has ${field}`);
  }
  return findings;
}

// A14: the repository is public, so it has no paths from a PC: a drive letter, a home folder, a drive in Git Bash.
// A letter before the drive letter means an address such as https://.
const A14_PATHS = [/(?<![a-z])[a-z]:[\\/]/i, /~[\\/]/, /\/(home|Users)\/\w/, /(?<![\w.])\/[a-z]\/(git|Users)\b/i, /%USERPROFILE[%]/i];

// Fonts and pictures are not text, a match in their bytes means nothing.
const BINARY_EXT = /\.(woff2|webp|png|jpg)$/;

export function checkA14(files) {
  return files.filter(({ path: file }) => !BINARY_EXT.test(file)).flatMap(({ path: file, text }) =>
    text.split('\n').flatMap((line, i) =>
      A14_PATHS.some((pattern) => pattern.test(line)) ? [`A14: ${file}:${i + 1} has a path from a PC`] : [],
    ),
  );
}

// --- Real repository ------------------------------------------------------

function repoFiles() {
  const out = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  return out
    .split('\0')
    .filter(Boolean)
    .filter((file) => existsSync(path.join(ROOT, file)))
    .map((file) => ({ path: file, text: readFileSync(path.join(ROOT, file), 'utf8') }));
}

const files = repoFiles();

test('repo file list is not empty and contains package.json', () => {
  assert.ok(files.some((f) => f.path === 'package.json'));
  assert.ok(files.some((f) => f.path === 'tests/architecture.test.js'));
});

for (const [rule, check] of Object.entries({ A1: checkA1, A2: checkA2, A3: checkA3, A5: checkA5, A9: checkA9, A14: checkA14 })) {
  test(`${rule}: the repository follows the rule`, () => {
    assert.deepEqual(check(files), []);
  });
}

// --- Planted violations ----------------------------------------------------

const f = (p, text = '') => ({ path: p, text });

test('A1 catches a file outside the parts', () => {
  assert.equal(checkA1([f('notes.txt')]).length, 1);
  assert.equal(checkA1([f('.github/dependabot.yml')]).length, 1);
  assert.deepEqual(checkA1([f('README.md'), f('docs/x.md'), f('.claude/settings.json')]), []);
});

test('A1 catches forbidden imports between parts', () => {
  assert.equal(checkA1([f('src/verdict.js', "import { run } from '../runner/exec.mjs';")]).length, 1);
  assert.equal(checkA1([f('src/verdict.js', "import { readFileSync } from 'node:fs';")]).length, 1);
  assert.equal(checkA1([f('site/app.js', "import x from '../src/score.js';")]).length, 1);
  assert.equal(checkA1([f('n8n/code/tick.js', "const x = require('./helper.js');")]).length, 1);
  assert.equal(checkA1([f('scripts/compare.mjs', "import x from '../runner/log.mjs';")]).length, 1);
  assert.equal(checkA1([f('runner/round.mjs', "import Anthropic from '@anthropic-ai/sdk';")]).length, 1);
  assert.equal(checkA1([f('runner/round.mjs', "const m = await import('left-pad');")]).length, 1);
});

test('A1 allows imports permitted by the table', () => {
  const ok = [
    f('src/verdict.js', "import { parse } from '@babel/parser';\nimport { x } from './state.js';"),
    f('runner/round.mjs', "import { verdict } from '../src/verdict.js';\nimport fs from 'node:fs';"),
    f('runner/critic.mjs', "import Anthropic from '@anthropic-ai/sdk';"),
    f('runner/round.mjs', "import limits from '../config/limits.json' with { type: 'json' };"),
    f('n8n/deploy.mjs', "import { readFileSync } from 'node:fs';"),
    f('site/app.js', "import { score } from './lib/score.js';"),
    f('tests/x.test.js', "import { run } from '../runner/exec.mjs';"),
  ];
  assert.deepEqual(checkA1(ok), []);
});

test('A2 catches file system, processes and network in src/ and site/lib/', () => {
  assert.equal(checkA2([f('src/a.js', "import fs from 'fs';")]).length, 1);
  assert.equal(checkA2([f('src/a.js', "import { readFile } from 'node:fs/promises';")]).length, 1);
  assert.equal(checkA2([f('src/a.js', "import { spawn } from 'node:child_process';")]).length, 1);
  assert.equal(checkA2([f('site/lib/score.js', "import https from 'https';")]).length, 1);
  assert.equal(checkA2([f('site/lib/score.js', "const r = await fetch('/x');")]).length, 1);
  assert.deepEqual(checkA2([f('site/app.js', "const r = await fetch('data/rounds.json');")]), []);
});

test('A3 catches the Claude API outside critic.mjs', () => {
  assert.equal(checkA3([f('runner/generate.mjs', "import Anthropic from '@anthropic-ai/sdk';")]).length, 1);
  assert.equal(checkA3([f('runner/round.mjs', "import Anthropic from '@anthropic-ai/sdk';")]).length, 1);
  assert.equal(checkA3([f('n8n/code/tick.js', "const u = 'https://api.anthropic.com/v1/messages';")]).length, 1);
  assert.equal(checkA3([f('n8n/workflow.json', '{"url": "https://api.anthropic.com/v1"}')]).length, 1);
  assert.deepEqual(checkA3([f('runner/critic.mjs', "import Anthropic from '@anthropic-ai/sdk';")]), []);
});

test('A3 catches the address of a service and the secrets of the generator outside their files', () => {
  assert.equal(checkA3([f('runner/round.mjs', "const u = 'https://openrouter.ai/api/v1';")]).length, 1);
  assert.equal(checkA3([f('n8n/workflow.json', '{"url": "https://openrouter.ai/api/v1"}')]).length, 1);
  assert.equal(checkA3([f('runner/round.mjs', 'const p = process.env.GENERATOR_PROMPT;')]).length, 1);
  assert.equal(checkA3([f('config/limits.json', '{"GENERATOR_PROMPT": "text"}')]).length, 1);
  assert.equal(checkA3([f('runner/round.mjs', 'const k = process.env.OPENROUTER_API_KEY;')]).length, 1);
  assert.equal(checkA3([f('runner/gemini.mjs', 'const k = process.env.GEMINI_API_KEY;')]).length, 1);
  assert.equal(checkA3([f('runner/generate.mjs', "const u = 'https://openrouter.ai/api/v1';")]).length, 1);
  assert.equal(checkA3([f('runner/openrouter.mjs', "const u = 'https://generativelanguage.googleapis.com/v1beta';")]).length, 1);
  assert.equal(checkA3([f('n8n/workflow.json', '{"url": "https://generativelanguage.googleapis.com/v1beta"}')]).length, 1);
  assert.deepEqual(checkA3([
    f('runner/openrouter.mjs', "const u = 'https://openrouter.ai/api/v1';"),
    f('runner/gemini.mjs', "const u = 'https://generativelanguage.googleapis.com/v1beta';"),
    f('runner/generate.mjs', 'const { GENERATOR_PROMPT, OPENROUTER_API_KEY, GEMINI_API_KEY } = process.env;'),
    f('.github/workflows/round.yml', 'GENERATOR_PROMPT: x'),
    f('runs-repo/.github/workflows/round.yml', 'OPENROUTER_API_KEY: x, GEMINI_API_KEY: y'),
  ]), []);
});

test('A3 catches a model of Claude, one version, a model without providers and the company DeepSeek', () => {
  const list = (model) => [f('config/models.json', JSON.stringify([{ route: 'openrouter', ...model }]))];
  const bad = [
    { id: '~anthropic/claude-latest', providers: ['anthropic'] },
    { id: '~x/y-latest', family: 'claude-opus', providers: ['x'] },
    { id: '~google/x-latest', providers: [] },
    { id: '~google/x-latest' },
    { id: '~deepseek/x-latest', providers: ['together/us', 'deepseek'] },
    { id: 'google/x-4', providers: ['google-vertex/global'] },
    { id: 'gemini-3.8-flash', route: 'gemini' },
    { id: '~google/gemini-flash-latest', route: 'gemini' },
    { id: '~x/y-latest', route: 'other', providers: ['x'] },
  ];
  for (const model of bad) assert.equal(checkA3(list(model)).length, 1, JSON.stringify(model));
  assert.deepEqual(checkA3(list({ id: '~deepseek/x-latest', providers: ['together/us'] })), []);
  assert.deepEqual(checkA3(list({ id: 'gemini-flash-latest', route: 'gemini' })), []);
});

test('A5 catches output and processes in runner/ outside log.mjs and exec.mjs', () => {
  assert.equal(checkA5([f('runner/tmp-violation.mjs', "console.log('x');")]).length, 1);
  assert.equal(checkA5([f('runner/round.mjs', "process.stdout.write('x');")]).length, 1);
  assert.equal(checkA5([f('runner/round.mjs', "process.stderr.write('x');")]).length, 1);
  assert.equal(checkA5([f('runner/round.mjs', "import { spawn } from 'node:child_process';")]).length, 1);
  assert.equal(checkA5([f('src/verdict.js', "console.log('x');")]).length, 1);
  assert.equal(checkA5([f('src/verdict.js', "process.stdout.write('x');")]).length, 1);
  assert.deepEqual(checkA5([f('runner/log.mjs', "process.stdout.write('x');")]), []);
  assert.deepEqual(checkA5([f('runner/exec.mjs', "import { spawn } from 'node:child_process';")]), []);
});

test('A9 catches other dependencies and loose versions', () => {
  const pkg = (deps) => [f('package.json', JSON.stringify(deps))];
  assert.equal(checkA9(pkg({ dependencies: { 'left-pad': '1.3.0' } })).length, 1);
  assert.equal(checkA9(pkg({ dependencies: { '@anthropic-ai/sdk': '^1.0.0' } })).length, 1);
  assert.equal(checkA9(pkg({ devDependencies: { '@babel/parser': '~8.1.7' } })).length, 1);
  assert.deepEqual(checkA9(pkg({ dependencies: { '@anthropic-ai/sdk': '1.2.3', '@babel/parser': '8.1.7' } })), []);
});

test('A14 catches paths from a PC, not addresses and relative paths', () => {
  // Put together here, so that this file follows the rule too.
  const paths = [['C:', 'git', 'x'].join('\\'), ['d:', 'x'].join('/'), ['~', '.claude'].join('/'), ['', 'home', 'me'].join('/'), ['', 'c', 'git'].join('/')];
  for (const p of paths) assert.equal(checkA14([f('docs/x.md', `text ${p} text`)]).length, 1, p);
  assert.deepEqual(checkA14([f('site/fonts/a.woff2', `text ${paths[0]} text`)]), []);
  for (const ok of ['https://github.com/a/b', 'node:fs', '../scripts/ci', '/trials/1/verdict.json']) assert.deepEqual(checkA14([f('docs/x.md', ok)]), []);
});
