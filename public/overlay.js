import { Gauge } from './gauge.js';

const stage = document.getElementById('stage');
const gauge = new Gauge(document.getElementById('gauge'));
const elTitle = document.getElementById('title');
const elLevel = document.getElementById('level');
const elPct = document.getElementById('pct');
const elEpm = document.getElementById('epm');
const elPeak = document.getElementById('peak');

let segments = [];
let sectorColors = [];
let latest = { cringe: 0, level: 0, emotesPerMin: 0, peak: 0 };
let target = 0; // куда стремимся (из состояния сервера)
let display = 0; // что показываем сейчас (плавно догоняет target)
let built = false;

// настройки внешнего вида/анимации (приходят с сервера)
let easing = 0.05; // плавность стрелки: меньше = плавнее/медленнее
let shakeOnMax = true;
let particlesOnMax = true;
let flyingEmojis = ['😂', '💀', '🗿', '🤡', '🔥', '😭', '📉', '🚩'];

// --- WebSocket с автопереподключением ---
function connect() {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const ws = new WebSocket(`${proto}://${location.host}`);

  ws.onopen = () => stage.classList.remove('offline-on');
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.type === 'config') {
      segments = m.segments;
      sectorColors = (m.fills || []).map((f, i) => (f.type === 'gradient' ? f.from : f.color) || (m.colors && m.colors[i]) || '#fff');
      elTitle.textContent = m.title || 'КРИНЖОМЕТР';
      document.title = m.title || 'Кринжометр';
      easing = typeof m.needleSmoothing === 'number' ? m.needleSmoothing : easing;
      shakeOnMax = m.shakeOnMax !== false;
      particlesOnMax = m.particlesOnMax !== false;
      if (Array.isArray(m.flyingEmojis) && m.flyingEmojis.length) flyingEmojis = m.flyingEmojis;
      stage.style.setProperty('--fs', typeof m.fontScale === 'number' ? m.fontScale : 1);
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
let lastParticle = 0;
function spawnParticle() {
  const s = document.createElement('div');
  s.className = 'particle';
  s.textContent = flyingEmojis[(Math.random() * flyingEmojis.length) | 0];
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
  display += (target - display) * easing; // пружинное сглаживание (настраивается)

  // лёгкое «дыхание» на холостом ходу, затухает к пику
  const idle = 1 - Math.min(display, 100) / 140;
  const wobble = Math.sin(Date.now() / 650) * 0.6 * idle;
  const shown = Math.max(0, Math.min(100, display + wobble));
  const level = levelOf(shown);

  if (built) gauge.update(shown, level);

  if (segments.length) {
    elLevel.textContent = segments[level];
    elLevel.style.color = sectorColors[level] || '#fff';
  }
  elPct.textContent = Math.round(display) + '%';
  elEpm.textContent = latest.emotesPerMin;
  elPeak.textContent = Math.round(latest.peak) + '%';

  const maxed = display >= 90;
  stage.classList.toggle('maxed', maxed);
  stage.classList.toggle('shake', maxed && shakeOnMax);
  if (maxed && particlesOnMax && Date.now() - lastParticle > 110) {
    spawnParticle();
    lastParticle = Date.now();
  }

  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
