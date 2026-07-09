import { Gauge } from './gauge.js';

const $ = (id) => document.getElementById(id);
const gauge = new Gauge($('gauge'));

const els = {
  channel: $('channel'),
  title: $('title'),
  sensitivity: $('sensitivity'),
  halfLifeSec: $('halfLifeSec'),
  userDamping: $('userDamping'),
  perMessageCap: $('perMessageCap'),
  segments: $('segments'),
  pvNeedle: $('pvNeedle'),
  pvTitle: $('pvTitle'),
  sensVal: $('sensVal'),
  hlVal: $('hlVal'),
  dmpVal: $('dmpVal'),
  capVal: $('capVal'),
  status: $('status'),
};

// --- сбор настроек из формы ---
function currentSegments() {
  return [...els.segments.querySelectorAll('.seg-row')].map((row) => ({
    name: row.querySelector('input[type=text]').value,
    color: row.querySelector('input[type=color]').value,
  }));
}

function collect() {
  const segs = currentSegments();
  return {
    channel: els.channel.value,
    title: els.title.value,
    sensitivity: Number(els.sensitivity.value),
    halfLifeSec: Number(els.halfLifeSec.value),
    userDamping: Number(els.userDamping.value),
    perMessageCap: Number(els.perMessageCap.value),
    segments: segs.map((s) => s.name),
    colors: segs.map((s) => s.color),
  };
}

// --- строки секторов ---
function addSegRow(name = 'Новый', color = '#888888') {
  const row = document.createElement('div');
  row.className = 'seg-row';

  const c = document.createElement('input');
  c.type = 'color';
  c.value = /^#[0-9a-fA-F]{6}$/.test(color) ? color : '#888888';

  const t = document.createElement('input');
  t.type = 'text';
  t.maxLength = 24;
  t.value = name;

  const del = document.createElement('button');
  del.type = 'button';
  del.className = 'seg-del';
  del.textContent = '✕';
  del.title = 'Удалить сектор';
  del.addEventListener('click', () => {
    if (els.segments.children.length <= 2) return; // минимум 2 сектора
    row.remove();
    renderPreview();
  });

  c.addEventListener('input', renderPreview);
  t.addEventListener('input', renderPreview);
  row.append(c, t, del);
  els.segments.appendChild(row);
}

function setSegments(names, colors) {
  els.segments.innerHTML = '';
  names.forEach((n, i) => addSegRow(n, colors[i] || '#888888'));
}

// --- живой предпросмотр ---
function levelOf(cringe, n) {
  return Math.min(n - 1, Math.floor((cringe / 100) * n));
}

function renderPreview() {
  const segs = currentSegments();
  els.pvTitle.textContent = els.title.value || 'КРИНЖОМЕТР';
  gauge.build({ segments: segs.map((s) => s.name || '•'), colors: segs.map((s) => s.color) });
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
  els.sensitivity.value = s.sensitivity;
  els.halfLifeSec.value = s.halfLifeSec;
  els.userDamping.value = s.userDamping;
  els.perMessageCap.value = s.perMessageCap;
  setSegments(s.segments, s.colors);
  els.sensVal.textContent = Number(s.sensitivity).toFixed(1);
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
bindRange(els.sensitivity, els.sensVal, (v) => Number(v).toFixed(1));
bindRange(els.halfLifeSec, els.hlVal);
bindRange(els.userDamping, els.dmpVal, (v) => Number(v).toFixed(1));
bindRange(els.perMessageCap, els.capVal);

els.title.addEventListener('input', renderPreview);
els.pvNeedle.addEventListener('input', updateNeedle);
$('addSeg').addEventListener('click', () => {
  addSegRow();
  renderPreview();
});
$('save').addEventListener('click', () => save(collect(), 'Сохранено ✓'));
$('reset').addEventListener('click', () => save({ __reset: true }, 'Сброшено к стандартным'));

load();
