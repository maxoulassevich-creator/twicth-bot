import { Gauge } from './gauge.js';

const stage = document.getElementById('stage');
const gauge = new Gauge(document.getElementById('gauge'));
const elTitle = document.getElementById('title');
const elLevel = document.getElementById('level');
const elPct = document.getElementById('pct');
const elEpm = document.getElementById('epm');
const elPeak = document.getElementById('peak');

let segments = [];
let colors = [];
let latest = { cringe: 0, level: 0, emotesPerMin: 0, peak: 0 };
let target = 0; // куда стремимся (из состояния сервера)
let display = 0; // что показываем сейчас (плавно догоняет target)
let built = false;

// --- WebSocket с автопереподключением ---
function connect() {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const ws = new WebSocket(`${proto}://${location.host}`);

  ws.onopen = () => stage.classList.remove('offline-on');
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.type === 'config') {
      segments = m.segments;
      colors = m.colors;
      elTitle.textContent = m.title || 'КРИНЖОМЕТР';
      document.title = m.title || 'Кринжометр';
      gauge.build(m);
      built = true;
    } else if (m.type === 'state') {
      latest = m;
      target = m.cringe;
    }
  };
  ws.onclose = () => {
    stage.classList.add('offline-on');
    setTimeout(connect, 1200);
  };
  ws.onerror = () => ws.close();
}
connect();

// --- Частицы на пике ---
const PARTICLE_EMOJI = ['😂', '💀', '🗿', '🤡', '🔥', '😭', '📉', '🚩'];
let lastParticle = 0;
function spawnParticle() {
  const s = document.createElement('div');
  s.className = 'particle';
  s.textContent = PARTICLE_EMOJI[(Math.random() * PARTICLE_EMOJI.length) | 0];
  s.style.left = 8 + Math.random() * 84 + '%';
  s.style.fontSize = 20 + Math.random() * 26 + 'px';
  s.style.animationDuration = 1.6 + Math.random() * 1.2 + 's';
  document.getElementById('particles').appendChild(s);
  setTimeout(() => s.remove(), 3200);
}

function levelOf(c) {
  const n = segments.length || 6;
  return Math.min(n - 1, Math.floor((c / 100) * n));
}

// --- Кадровый цикл: плавно двигаем стрелку и обновляем цифры ---
function frame() {
  display += (target - display) * 0.12; // пружинное сглаживание

  // лёгкое «дыхание» на холостом ходу, затухает к пику
  const idle = 1 - Math.min(display, 100) / 140;
  const wobble = Math.sin(Date.now() / 650) * 0.6 * idle;
  const shown = Math.max(0, Math.min(100, display + wobble));
  const level = levelOf(shown);

  if (built) gauge.update(shown, level);

  if (segments.length) {
    elLevel.textContent = segments[level];
    elLevel.style.color = colors[level] || '#fff';
  }
  elPct.textContent = Math.round(display) + '%';
  elEpm.textContent = latest.emotesPerMin;
  elPeak.textContent = Math.round(latest.peak) + '%';

  const maxed = display >= 90;
  stage.classList.toggle('maxed', maxed);
  if (maxed && Date.now() - lastParticle > 110) {
    spawnParticle();
    lastParticle = Date.now();
  }

  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
