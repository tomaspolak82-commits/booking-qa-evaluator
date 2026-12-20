// Screenshots and a width check of the local results page, optionally a video of the top screen with a moving mouse.
// Needs the preview running (node scripts/serve-site.mjs) and Chromium from Playwright (or CHROME=<path to chrome.exe>).
//   node scripts/shoot-site.mjs [--out <folder>]           screenshots at 360, 390, 768 and 1280 px; exit 1 if a width overflows
//   node scripts/shoot-site.mjs --video <file.mp4>         also a video and a GIF next to it (needs ffmpeg on PATH)
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const { values } = parseArgs({ options: { out: { type: 'string' }, video: { type: 'string' }, url: { type: 'string' } } });
const URL_ = values.url ?? 'http://localhost:4173';
const OUT = resolve(values.out ?? join(tmpdir(), 'booking-qa-site-shots'));
const WIDTHS = [
  { name: 'phone-360', width: 360, height: 800, mobile: true },
  { name: 'phone-390', width: 390, height: 844, mobile: true },
  { name: 'tablet-768', width: 768, height: 1024, mobile: false },
  { name: 'desktop-1280', width: 1280, height: 900, mobile: false },
];
const ANIMATION_MS = 6000;
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  const root = join(process.env.LOCALAPPDATA ?? '', 'ms-playwright');
  const builds = existsSync(root) ? readdirSync(root).filter((d) => /^chromium-\d+$/.test(d)).sort() : [];
  for (const build of builds.reverse()) {
    const exe = join(root, build, 'chrome-win64', 'chrome.exe');
    if (existsSync(exe)) return exe;
  }
  throw new Error(`Chromium not found in ${root}; set CHROME to the path of chrome.exe`);
}

// A headless Chromium driven over the DevTools protocol: a window flag cannot make it as narrow as a phone.
async function openBrowser() {
  const port = 9300 + Math.floor(Math.random() * 500);
  const profile = join(tmpdir(), `shoot-site-${port}`);
  const chrome = spawn(findChrome(), ['--headless=new', '--hide-scrollbars', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, 'about:blank']);
  let target;
  for (let i = 0; i < 50 && !target; i++) {
    await sleep(200);
    try {
      target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page');
    } catch {
      // Chromium is still starting; the loop tries again and fails below after 10 s.
    }
  }
  if (!target) throw new Error('Chromium did not start');
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((done) => socket.addEventListener('open', done));
  let id = 0;
  const pending = new Map();
  const listeners = new Map();
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (pending.has(message.id)) {
      const { done, fail } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) fail(new Error(message.error.message));
      else done(message.result);
    } else if (listeners.has(message.method)) {
      listeners.get(message.method)(message.params);
    }
  });
  const send = (method, params = {}) => new Promise((done, fail) => {
    pending.set(++id, { done, fail });
    socket.send(JSON.stringify({ id, method, params }));
  });
  const close = () => {
    socket.close();
    chrome.kill();
    setTimeout(() => rmSync(profile, { recursive: true, force: true }), 500);
  };
  return { send, on: (method, listener) => listeners.set(method, listener), close };
}

async function evaluate(browser, expression) {
  const { result, exceptionDetails } = await browser.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (exceptionDetails) throw new Error(`page: ${exceptionDetails.text}`);
  return result.value;
}

async function shoot() {
  mkdirSync(OUT, { recursive: true });
  const browser = await openBrowser();
  let failed = false;
  try {
    for (const { name, width, height, mobile } of WIDTHS) {
      await browser.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
      await browser.send('Page.navigate', { url: URL_ });
      await sleep(ANIMATION_MS);
      const wide = await evaluate(browser, 'document.documentElement.scrollWidth');
      const file = join(OUT, `${name}.png`);
      const { data } = await browser.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
      writeFileSync(file, Buffer.from(data, 'base64'));
      const ok = wide <= width;
      if (!ok) failed = true;
      console.log(`${ok ? 'PASS' : 'FAIL'} ${width} px: page is ${wide} px wide  ${file}`);
    }
  } finally {
    browser.close();
  }
  return failed;
}

// The mouse moves over the hero text, circles over the scene, then clicks the tile of round 2, which leads to its row in the table.
async function record(file) {
  const frames = join(tmpdir(), `shoot-site-frames-${Date.now()}`);
  mkdirSync(frames, { recursive: true });
  const browser = await openBrowser();
  const times = [];
  try {
    await browser.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    browser.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
      writeFileSync(join(frames, `${String(times.length).padStart(5, '0')}.jpg`), Buffer.from(data, 'base64'));
      times.push(metadata.timestamp);
      browser.send('Page.screencastFrameAck', { sessionId });
    });
    await browser.send('Page.enable');
    await browser.send('Page.startScreencast', { format: 'jpeg', quality: 85 });
    await browser.send('Page.navigate', { url: URL_ });
    await sleep(5500);
    const box = await evaluate(browser, `(() => { const s = document.getElementById('scene').getBoundingClientRect();
      const b = document.querySelector('#round-links [data-round="2"]').getBoundingClientRect();
      return { x: s.x, y: s.y, w: s.width, h: s.height, bx: b.x + b.width / 2, by: b.y + b.height / 2 }; })()`);
    const move = (x, y) => browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    for (let t = 0; t <= 1; t += 0.02) {
      await move(150 + t * (box.x - 150 + box.w * 0.3), 300 + Math.sin(t * Math.PI * 2) * 120);
      await sleep(25);
    }
    for (let t = 0; t <= 1; t += 0.006) {
      const a = t * Math.PI * 4;
      await move(box.x + box.w * (0.45 + 0.3 * Math.sin(a)), box.y + box.h * (0.5 + 0.25 * Math.sin(a * 1.5)));
      await sleep(25);
    }
    await move(box.bx, box.by);
    await sleep(300);
    await browser.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.bx, y: box.by, button: 'left', clickCount: 1 });
    await browser.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.bx, y: box.by, button: 'left', clickCount: 1 });
    await sleep(5500);
    await browser.send('Page.stopScreencast');
  } finally {
    browser.close();
  }
  if (times.length < 2) throw new Error('no frames were recorded');
  // Frames come only when the picture changes: each one lasts until the next.
  const list = times.map((time, i) => `file '${join(frames, `${String(i).padStart(5, '0')}.jpg`).replaceAll('\\', '/')}'\nduration ${((times[i + 1] ?? time + 0.5) - time).toFixed(3)}`);
  writeFileSync(join(frames, 'list.txt'), `${list.join('\n')}\n`);
  const run = (args) => {
    const result = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { stdio: 'inherit' });
    if (result.error || result.status !== 0) throw new Error(`ffmpeg failed: ${result.error?.message ?? result.status}`);
  };
  const mp4 = resolve(file);
  run(['-f', 'concat', '-safe', '0', '-i', join(frames, 'list.txt'), '-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-crf', '20', mp4]);
  const gif = mp4.replace(/\.mp4$/i, '') + '.gif';
  run(['-i', mp4, '-vf', 'fps=15,scale=900:-1:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse', gif]);
  rmSync(frames, { recursive: true, force: true });
  console.log(`video ${mp4}\ngif   ${gif}`);
}

const failed = await shoot();
if (values.video) await record(values.video);
process.exit(failed ? 1 : 0);
