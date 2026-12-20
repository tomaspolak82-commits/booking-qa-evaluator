// Mouse effects. Every move does something: a soft light follows the pointer over the whole page, in the hero
// the scene leans towards it; over the scene a laser from the scanner follows the pointer, leaves sparks,
// and the part of the application it points at lights up in both layers with its name.
// Pure decoration: hidden from screen readers, the page says everything without it.

const scene = document.getElementById('scene');
const hero = document.querySelector('.hero');
const tilt = document.getElementById('scene-tilt');
const canvas = document.getElementById('scene-fx');
const probe = document.getElementById('probe');
const context = canvas.getContext('2d');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = matchMedia('(hover: hover) and (pointer: fine)');

const HOLD_MS = 900; // the laser stays this long after the last move, then fades
const FADE_MS = 500;
const CYAN = '120, 230, 255';

let size = { width: 0, height: 0 };
let pointer = null;
let lastMove = -Infinity;
let sparks = [];
let frame = 0;
let lit = [];

function resize() {
  const box = scene.getBoundingClientRect();
  const ratio = devicePixelRatio || 1;
  size = { width: box.width, height: box.height };
  canvas.width = Math.round(box.width * ratio);
  canvas.height = Math.round(box.height * ratio);
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
}

// The same part in the original and in the copy: the one under the pointer strongly, its twin softly.
function light(part) {
  for (const node of lit) node.classList.remove('is-lit', 'is-twin');
  lit = [];
  if (!part) {
    probe.classList.remove('is-shown');
    return;
  }
  const layer = part.closest('.layer');
  const index = [...layer.querySelectorAll('.part')].indexOf(part);
  for (const other of scene.querySelectorAll('.layer')) {
    const twin = other.querySelectorAll('.part')[index];
    twin.classList.add(other === layer ? 'is-lit' : 'is-twin');
    lit.push(twin);
  }
  probe.querySelector('.probe__layer').textContent = layer.classList.contains('layer--copy') ? 'Kopie s chybou' : 'Původní aplikace';
  probe.querySelector('.probe__name').textContent = part.firstChild.textContent.trim();
  probe.classList.add('is-shown');
}

function placeProbe() {
  const left = pointer.x > size.width * 0.6;
  const x = left ? pointer.x - 18 : pointer.x + 18;
  probe.style.transform = `translate(${x}px, ${pointer.y + 18}px) translateX(${left ? '-100%' : '0'})`;
}

function addSparks(x, y, speed) {
  if (reducedMotion.matches) return;
  const count = Math.min(4, 1 + Math.floor(speed / 12));
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const velocity = 0.02 + Math.random() * 0.06;
    sparks.push({ x, y, vx: Math.cos(angle) * velocity, vy: Math.sin(angle) * velocity, born: performance.now(), life: 350 + Math.random() * 400 });
  }
  if (sparks.length > 160) sparks = sparks.slice(-160);
}

function line(from, to, width, colour, blur) {
  context.lineWidth = width;
  context.strokeStyle = colour;
  context.shadowBlur = blur;
  context.shadowColor = `rgba(${CYAN}, 0.9)`;
  context.beginPath();
  context.moveTo(from.x, from.y);
  context.lineTo(to.x, to.y);
  context.stroke();
}

function drawLaser(now, alpha) {
  const from = { x: size.width / 2, y: 14 };
  context.save();
  context.globalAlpha = alpha;
  context.lineCap = 'round';
  line(from, pointer, 7, `rgba(${CYAN}, 0.22)`, 22);
  line(from, pointer, 1.6, 'rgba(235, 255, 255, 0.95)', 8);
  // The sight at the end of the laser turns slowly, so it is alive even when the mouse stops.
  const turn = reducedMotion.matches ? 0 : now / 700;
  context.lineWidth = 1.5;
  context.strokeStyle = `rgba(${CYAN}, 0.95)`;
  context.shadowBlur = 10;
  context.beginPath();
  context.arc(pointer.x, pointer.y, 13, 0, Math.PI * 2);
  context.stroke();
  for (let i = 0; i < 4; i++) {
    const a = turn + (i * Math.PI) / 2;
    context.beginPath();
    context.moveTo(pointer.x + Math.cos(a) * 17, pointer.y + Math.sin(a) * 17);
    context.lineTo(pointer.x + Math.cos(a) * 24, pointer.y + Math.sin(a) * 24);
    context.stroke();
  }
  context.fillStyle = 'rgba(235, 255, 255, 1)';
  context.beginPath();
  context.arc(pointer.x, pointer.y, 2.2, 0, Math.PI * 2);
  context.fill();
  context.restore();
}

function drawSparks(now) {
  sparks = sparks.filter((s) => now - s.born < s.life);
  context.save();
  context.shadowBlur = 8;
  context.shadowColor = `rgba(${CYAN}, 1)`;
  for (const s of sparks) {
    const age = now - s.born;
    context.globalAlpha = 1 - age / s.life;
    context.fillStyle = 'rgba(210, 250, 255, 1)';
    context.beginPath();
    context.arc(s.x + s.vx * age, s.y + s.vy * age, 1.4, 0, Math.PI * 2);
    context.fill();
  }
  context.restore();
}

function draw(now) {
  context.clearRect(0, 0, size.width, size.height);
  const idle = now - lastMove;
  const alpha = pointer ? Math.max(0, Math.min(1, 1 - (idle - HOLD_MS) / FADE_MS)) : 0;
  if (alpha > 0) drawLaser(now, alpha);
  drawSparks(now);
  scene.dataset.laser = alpha > 0 ? 'on' : 'off';
  if (alpha > 0 || sparks.length > 0) {
    frame = requestAnimationFrame(draw);
  } else {
    frame = 0;
    pointer = null;
    light(null);
  }
}

function aim(event) {
  const box = scene.getBoundingClientRect();
  const next = { x: event.clientX - box.left, y: event.clientY - box.top };
  const speed = pointer ? Math.hypot(next.x - pointer.x, next.y - pointer.y) : 0;
  pointer = next;
  lastMove = performance.now();
  addSparks(next.x, next.y, speed);
  light(document.elementsFromPoint(event.clientX, event.clientY).find((node) => node.classList?.contains('part')) ?? null);
  placeProbe();
  if (!frame) frame = requestAnimationFrame(draw);
}

function release() {
  lastMove = performance.now() - HOLD_MS;
  light(null);
}

// Over the whole page: the light around the pointer.
function glow(event) {
  const root = document.documentElement;
  root.style.setProperty('--mx', `${event.clientX}px`);
  root.style.setProperty('--my', `${event.clientY}px`);
  root.dataset.pointer = 'in';
}

// In the hero: the lean of the scene.
function follow(event) {
  if (reducedMotion.matches) return;
  const sceneBox = scene.getBoundingClientRect();
  const x = Math.max(-1, Math.min(1, (event.clientX - sceneBox.left - sceneBox.width / 2) / sceneBox.width));
  const y = Math.max(-1, Math.min(1, (event.clientY - sceneBox.top - sceneBox.height / 2) / sceneBox.height));
  tilt.style.setProperty('--ry', `${(x * 8).toFixed(2)}deg`);
  tilt.style.setProperty('--rx', `${(-y * 6).toFixed(2)}deg`);
}

function leave() {
  tilt.style.removeProperty('--ry');
  tilt.style.removeProperty('--rx');
}

new ResizeObserver(resize).observe(scene);
scene.addEventListener('pointermove', aim);
scene.addEventListener('pointerdown', aim); // a tap on a phone aims the laser once
scene.addEventListener('pointerleave', release);
if (finePointer.matches) {
  addEventListener('pointermove', glow);
  document.documentElement.addEventListener('pointerleave', () => delete document.documentElement.dataset.pointer);
  hero.addEventListener('pointermove', follow);
  hero.addEventListener('pointerleave', leave);
}
