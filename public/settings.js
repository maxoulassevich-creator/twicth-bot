import { Gauge } from './gauge.js';
import { PRESETS, playPreset } from './sounds.js';

const $ = (id) => document.getElementById(id);
const gauge = new Gauge($('gauge'));

let customSoundData = ''; // data URL загруженного своего звука

const els = {
  channel: $('channel'),
  title: $('title'),
  fontScale: $('fontScale'),
  sensitivity: $('sensitivity'),
  smooth: $('smooth'),
  halfLifeSec: $('halfLifeSec'),
  userDamping: $('userDamping'),
  perMessageCap: $('perMessageCap'),
  shakeOnMax: $('shakeOnMax'),
  particlesOnMax: $('particlesOnMax'),
  flyingEmojis: $('flyingEmojis'),
  segments: $('segments'),
  thirdPartyEmotes: $('thirdPartyEmotes'),
  pvNeedle: $('pvNeedle'),
  pvTitle: $('pvTitle'),
  preview: document.querySelector('.preview'),
  soundEnabled: $('soundEnabled'),
  soundPreset: $('soundPreset'),
  soundTest: $('soundTest'),
  customSoundWrap: $('customSoundWrap'),
  customSoundFile: $('customSoundFile'),
  soundVolume: $('soundVolume'),
  soundRepeatMode: $('soundRepeatMode'),
  repeatEveryWrap: $('repeatEveryWrap'),
  soundRepeatEverySec: $('soundRepeatEverySec'),
  fsVal: $('fsVal'),
  sensVal: $('sensVal'),
  smoothVal: $('smoothVal'),
  hlVal: $('hlVal'),
  dmpVal: $('dmpVal'),
  capVal: $('capVal'),
  volVal: $('volVal'),
  everyVal: $('everyVal'),
  status: $('status'),
};

// наполняем список звуков
els.soundPreset.innerHTML =
  PRESETS.map((p) => `<option value="${p.id}">${p.label}</option>`).join('') + '<option value="custom">Свой файл…</option>';

// --- плавность: ползунок 1..10 <-> needleSmoothing 0.20..0.02 ---
const smoothToNs = (lvl) => +(0.02 + (10 - lvl) * 0.02).toFixed(3);
const nsToSmooth = (ns) => Math.max(1, Math.min(10, 10 - Math.round((ns - 0.02) / 0.02)));

const DEFAULT_COLORS = ['#22c55e', '#84cc16', '#eab308', '#f97316', '#ef4444', '#ec1e63'];

// --- одна строка сектора (карточка с выбором заливки) ---
function makeSegRow(seg, idx) {
  const fill = normalizeFill(seg.fill, idx);
  const row = document.createElement('div');
  row.className = 'seg-row';
  row._fill = fill;

  const head = document.createElement('div');
  head.className = 'seg-head';

  const type = document.createElement('select');
  type.className = 'seg-type';
  type.innerHTML =
    '<option value="solid">Цвет</option><option value="gradient">Градиент</option><option value="image">Картинка</option>';
  type.value = fill.type;

  const name = document.createElement('input');
  name.type = 'text';
  name.className = 'seg-name';
  name.maxLength = 24;
  name.value = seg.name || '';

  const del = document.createElement('button');
  del.type = 'button';
  del.className = 'seg-del';
  del.textContent = '✕';
  del.title = 'Удалить сектор';
  del.addEventListener('click', () => {
    if (els.segments.children.length <= 2) return;
    row.remove();
    renderPreview();
  });

  head.append(type, name, del);

  const fillBox = document.createElement('div');
  fillBox.className = 'seg-fill';

  row.append(head, fillBox);
  renderFillControls(row, fillBox);

  type.addEventListener('change', () => {
    row._fill.type = type.value;
    renderFillControls(row, fillBox);
    renderPreview();
  });
  name.addEventListener('input', renderPreview);

  els.segments.appendChild(row);
  return row;
}

function normalizeFill(f, i) {
  const c = DEFAULT_COLORS[i % DEFAULT_COLORS.length];
  if (!f) return { type: 'solid', color: c };
  if (f.type === 'gradient') return { type: 'gradient', from: f.from || c, to: f.to || '#111111', angle: f.angle ?? 90, color: f.from || c };
  if (f.type === 'image') return { type: 'image', src: f.src || '', color: f.color || c };
  return { type: 'solid', color: f.color || c };
}

// Рисуем поля заливки под тип
function renderFillControls(row, box) {
  const f = row._fill;
  box.innerHTML = '';

  if (f.type === 'gradient') {
    const from = colorInput(f.from, (v) => (f.from = v));
    const to = colorInput(f.to, (v) => (f.to = v));
    const dir = document.createElement('select');
    dir.className = 'seg-dir';
    dir.innerHTML =
      '<option value="90">↓ вниз</option><option value="0">→ вправо</option><option value="45">↘ по диагонали</option><option value="135">↗ по диагонали</option>';
    dir.value = String(f.angle ?? 90);
    dir.addEventListener('change', () => {
      f.angle = Number(dir.value);
      renderPreview();
    });
    box.append(labeled('от', from), labeled('к', to), labeled('направление', dir));
  } else if (f.type === 'image') {
    const file = document.createElement('input');
    file.type = 'file';
    file.accept = 'image/*';
    file.className = 'seg-file';
    const thumb = document.createElement('div');
    thumb.className = 'seg-thumb';
    if (f.src) thumb.style.backgroundImage = `url(${f.src})`;
    file.addEventListener('change', () => {
      const fl = file.files && file.files[0];
      if (!fl) return;
      const reader = new FileReader();
      reader.onload = () => {
        f.src = reader.result;
        thumb.style.backgroundImage = `url(${f.src})`;
        renderPreview();
      };
      reader.readAsDataURL(fl);
    });
    box.append(thumb, file);
  } else {
    const c = colorInput(f.color, (v) => (f.color = v));
    box.append(labeled('цвет', c));
  }
}

function colorInput(value, onChange) {
  const c = document.createElement('input');
  c.type = 'color';
  c.value = /^#[0-9a-fA-F]{6}$/.test(value) ? value : '#888888';
  c.addEventListener('input', () => {
    onChange(c.value);
    renderPreview();
  });
  return c;
}

function labeled(text, input) {
  const w = document.createElement('label');
  w.className = 'fill-item';
  const s = document.createElement('span');
  s.textContent = text;
  w.append(s, input);
  return w;
}

// --- сбор настроек из формы ---
function collectSegments() {
  return [...els.segments.querySelectorAll('.seg-row')].map((row, i) => {
    const name = row.querySelector('.seg-name').value;
    const f = row._fill;
    let fill;
    if (f.type === 'gradient') fill = { type: 'gradient', from: f.from, to: f.to, angle: Number(f.angle) || 90 };
    else if (f.type === 'image' && f.src) fill = { type: 'image', src: f.src, color: f.color || DEFAULT_COLORS[i % 6] };
    else fill = { type: 'solid', color: f.color || DEFAULT_COLORS[i % 6] };
    return { name, fill };
  });
}

function collect() {
  const segs = collectSegments();
  return {
    channel: els.channel.value,
    title: els.title.value,
    fontScale: Number(els.fontScale.value),
    sensitivity: Number(els.sensitivity.value),
    needleSmoothing: smoothToNs(Number(els.smooth.value)),
    halfLifeSec: Number(els.halfLifeSec.value),
    userDamping: Number(els.userDamping.value),
    perMessageCap: Number(els.perMessageCap.value),
    shakeOnMax: els.shakeOnMax.checked,
    particlesOnMax: els.particlesOnMax.checked,
    flyingEmojis: els.flyingEmojis.value.split(/\s+/).filter(Boolean),
    segments: segs.map((s) => s.name),
    fills: segs.map((s) => s.fill),
    soundEnabled: els.soundEnabled.checked,
    soundPreset: els.soundPreset.value,
    customSound: els.soundPreset.value === 'custom' ? customSoundData : '',
    soundVolume: Number(els.soundVolume.value),
    soundRepeatMode: els.soundRepeatMode.value,
    soundRepeatEverySec: Number(els.soundRepeatEverySec.value),
    thirdPartyEmotes: els.thirdPartyEmotes.checked,
  };
}

function syncSoundUI() {
  els.customSoundWrap.style.display = els.soundPreset.value === 'custom' ? 'block' : 'none';
  els.repeatEveryWrap.style.display = els.soundRepeatMode.value === 'repeat' ? 'block' : 'none';
}

function testSound() {
  const vol = Number(els.soundVolume.value);
  if (els.soundPreset.value === 'custom') {
    if (!customSoundData) return flash('Сначала загрузи свой звук', true);
    const a = new Audio(customSoundData);
    a.volume = vol;
    a.play().catch(() => flash('Браузер заблокировал звук — кликни по странице и попробуй ещё', true));
  } else {
    playPreset(els.soundPreset.value, vol);
  }
}

// --- предпросмотр ---
function levelOf(cringe, n) {
  return Math.min(n - 1, Math.floor((cringe / 100) * n));
}

function renderPreview() {
  const segs = collectSegments();
  els.pvTitle.textContent = els.title.value || 'КРИНЖОМЕТР';
  els.preview.style.setProperty('--fs', els.fontScale.value || 1);
  gauge.build({ segments: segs.map((s) => s.name || '•'), fills: segs.map((s) => s.fill) });
  updateNeedle();
}

function updateNeedle() {
  const n = els.segments.children.length || 1;
  const cringe = Number(els.pvNeedle.value);
  gauge.update(cringe, levelOf(cringe, n));
}

// --- подписи значений ползунков ---
function bindRange(el, out, fmt = (v) => v) {
  const upd = () => (out.textContent = fmt(el.value));
  el.addEventListener('input', upd);
  upd();
}

// --- загрузка / заполнение ---
function fill(s) {
  els.channel.value = s.channel || '';
  els.title.value = s.title || '';
  els.fontScale.value = s.fontScale ?? 1;
  els.sensitivity.value = s.sensitivity;
  els.smooth.value = nsToSmooth(s.needleSmoothing ?? 0.05);
  els.halfLifeSec.value = s.halfLifeSec;
  els.userDamping.value = s.userDamping;
  els.perMessageCap.value = s.perMessageCap;
  els.shakeOnMax.checked = s.shakeOnMax !== false;
  els.particlesOnMax.checked = s.particlesOnMax !== false;
  els.flyingEmojis.value = (s.flyingEmojis || []).join(' ');

  els.thirdPartyEmotes.checked = s.thirdPartyEmotes !== false;
  els.soundEnabled.checked = s.soundEnabled !== false;
  els.soundPreset.value = s.soundPreset || 'airhorn';
  customSoundData = s.customSound || '';
  els.soundVolume.value = s.soundVolume ?? 0.7;
  els.soundRepeatMode.value = s.soundRepeatMode === 'repeat' ? 'repeat' : 'once';
  els.soundRepeatEverySec.value = s.soundRepeatEverySec ?? 4;
  els.volVal.textContent = Math.round((s.soundVolume ?? 0.7) * 100);
  els.everyVal.textContent = s.soundRepeatEverySec ?? 4;
  syncSoundUI();

  els.segments.innerHTML = '';
  const fills = s.fills || (s.colors || []).map((c) => ({ type: 'solid', color: c }));
  s.segments.forEach((name, i) => makeSegRow({ name, fill: fills[i] }, i));

  els.fsVal.textContent = Number(s.fontScale ?? 1).toFixed(2) + '×';
  els.sensVal.textContent = Number(s.sensitivity).toFixed(1);
  els.smoothVal.textContent = els.smooth.value;
  els.hlVal.textContent = s.halfLifeSec;
  els.dmpVal.textContent = Number(s.userDamping).toFixed(1);
  els.capVal.textContent = s.perMessageCap;
  renderPreview();
}

async function load() {
  try {
    const res = await fetch('/api/config');
    const data = await res.json();
    fill(data.settings);
  } catch (e) {
    flash('Не удалось загрузить настройки: ' + e.message, true);
  }
}

// --- сохранение ---
function flash(msg, isErr = false) {
  els.status.textContent = msg;
  els.status.classList.toggle('err', isErr);
  els.status.classList.add('show');
  clearTimeout(flash._t);
  flash._t = setTimeout(() => els.status.classList.remove('show'), 2500);
}

async function save(payload, okMsg) {
  try {
    const res = await fetch('/api/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || 'ошибка');
    fill(data.settings);
    flash(okMsg);
  } catch (e) {
    flash('Не удалось сохранить: ' + e.message, true);
  }
}

// --- обвязка ---
bindRange(els.fontScale, els.fsVal, (v) => Number(v).toFixed(2) + '×');
bindRange(els.sensitivity, els.sensVal, (v) => Number(v).toFixed(1));
bindRange(els.smooth, els.smoothVal);
bindRange(els.halfLifeSec, els.hlVal);
bindRange(els.userDamping, els.dmpVal, (v) => Number(v).toFixed(1));
bindRange(els.perMessageCap, els.capVal);
bindRange(els.soundVolume, els.volVal, (v) => Math.round(Number(v) * 100));
bindRange(els.soundRepeatEverySec, els.everyVal);

els.soundPreset.addEventListener('change', syncSoundUI);
els.soundRepeatMode.addEventListener('change', syncSoundUI);
els.soundTest.addEventListener('click', testSound);
els.customSoundFile.addEventListener('change', () => {
  const f = els.customSoundFile.files && els.customSoundFile.files[0];
  if (!f) return;
  if (f.size > 4_000_000) return flash('Файл великоват (>4 МБ), возьми покороче', true);
  const reader = new FileReader();
  reader.onload = () => {
    customSoundData = reader.result;
    flash('Звук загружен — нажми «▶ Проверить»');
  };
  reader.readAsDataURL(f);
});

els.title.addEventListener('input', renderPreview);
els.fontScale.addEventListener('input', renderPreview);
els.pvNeedle.addEventListener('input', updateNeedle);
$('addSeg').addEventListener('click', () => {
  makeSegRow({ name: 'Новый', fill: { type: 'solid', color: '#888888' } }, els.segments.children.length);
  renderPreview();
});
$('save').addEventListener('click', () => save(collect(), 'Сохранено ✓'));
$('reset').addEventListener('click', () => save({ __reset: true }, 'Сброшено к стандартным'));

load();
