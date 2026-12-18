// Spawned by tests/exec.test.js: runs a child that prints the trial marker
// through runner/exec.mjs and reports only the result as JSON.
import { run } from '../../runner/exec.mjs';

const [logFile, mode] = process.argv.slice(2);
let result;
if (mode === 'env') {
  result = await run(process.execPath, ['-e', "console.log(JSON.stringify({s: process.env.GITHUB_STEP_SUMMARY ?? null, o: process.env.GITHUB_OUTPUT ?? null}))"], { logFile });
} else if (mode === 'fail') {
  result = await run(process.execPath, ['-e', 'process.exit(3)'], { logFile });
} else if (mode === 'missing') {
  result = await run('definitely-not-a-program-5c1e', [], { logFile });
} else {
  result = await run(process.execPath, ['-e', "console.log('QA-TRIAL-MARKER-5c1e'); console.error('QA-TRIAL-MARKER-5c1e')"], { logFile });
}
process.stdout.write(JSON.stringify(result) + '\n');
