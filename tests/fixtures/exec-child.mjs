// Spawned by tests/exec.test.js: runs a child that prints the trial marker
// through runner/exec.mjs and reports only the result as JSON.
import { run } from '../../runner/exec.mjs';

const [logFile, mode] = process.argv.slice(2);
let result;
if (mode === 'env') {
  const probe = [
    'const e = process.env;',
    'console.log(JSON.stringify({',
    '  s: e.GITHUB_STEP_SUMMARY ?? null, o: e.GITHUB_OUTPUT ?? null,',
    '  e: e.GITHUB_ENV ?? null, p: e.GITHUB_PATH ?? null,',
    '  out: e.OUT_DIR ?? null, suite: e.SUITE_DIR ?? null,',
    '}));',
  ].join('\n');
  result = await run(process.execPath, ['-e', probe], { logFile });
} else if (mode === 'fail') {
  result = await run(process.execPath, ['-e', 'process.exit(3)'], { logFile });
} else if (mode === 'missing') {
  result = await run('definitely-not-a-program-5c1e', [], { logFile });
} else if (mode === 'timeout') {
  // The child starts its own child, as the suite starts Playwright; both must end.
  const nested = "const c = require('node:child_process').spawnSync(process.execPath, ['-e', 'setTimeout(() => console.log(\"late\"), 3000)'], { stdio: 'inherit' });";
  result = await run(process.execPath, ['-e', nested], { logFile, timeoutMs: 700 });
} else {
  result = await run(process.execPath, ['-e', "console.log('QA-TRIAL-MARKER-5c1e'); console.error('QA-TRIAL-MARKER-5c1e')"], { logFile });
}
process.stdout.write(JSON.stringify(result) + '\n');
