import { Gauge } from './gauge.js';
import { playPreset } from './sounds.js';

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

// звук на «КРИНЖ»
let sound = { enabled: true, preset: 'airhorn', custom: '', volume: 0.7, repeatMode: 'once', everySec: 4 };
let customAudio = null;
let inCringe = false; // стрелка в секторе «КРИНЖ» (с гистерезисом)
let lastSoundAt = 0;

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

      sound = {
        enabled: m.soundEnabled !== false,
        preset: m.soundPreset || 'airhorn',
        custom: m.customSound || '',
        volume: typeof m.soundVolume === 'number' ? m.soundVolume : 0.7,
        repeatMode: m.soundRepeatMode === 'repeat' ? 'repeat' : 'once',
        everySec: typeof m.soundRepeatEverySec === 'number' ? m.soundRepeatEverySec : 4,
      };
      if (sound.preset === 'custom' && sound.custom) {
        if (!customAudio || customAudio._src !== sound.custom) {
          customAudio = new Audio(sound.custom);
          customAudio._src = sound.custom;
        }
      } else {
        customAudio = null;
      }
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

function playCringeSound() {
  if (!sound.enabled) return;
  try {
    if (sound.preset === 'custom' && customAudio) {
      customAudio.volume = Math.max(0, Math.min(1, sound.volume));
      customAudio.currentTime = 0;
      customAudio.play().catch(() => {});
    } else {
      playPreset(sound.preset, sound.volume);
    }
  } catch {}
}

// Триггер звука по входу в сектор «КРИНЖ» (последний), с гистерезисом и режимами повтора
function handleSound(display) {
  const n = segments.length || 6;
  const enterAt = ((n - 1) / n) * 100; // граница последнего сектора
  const exitAt = enterAt - 4; // гистерезис, чтобы дрожание не спамило
  const now = Date.now();

  if (!inCringe && display >= enterAt) {
    inCringe = true;
    playCringeSound();
    lastSoundAt = now;
  } else if (inCringe && display < exitAt) {
    inCringe = false; // вышли — звук снова «взведён»
  } else if (inCringe && sound.repeatMode === 'repeat' && now - lastSoundAt >= sound.everySec * 1000) {
    playCringeSound();
    lastSoundAt = now;
  }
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

  handleSound(display);

  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
