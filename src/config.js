import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CONFIG_PATH = path.join(__dirname, '..', 'config.json');

// --- helpers ---
const argv = process.argv.slice(2);
const hasFlag = (f) => argv.includes(f);
const num = (v, d) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? d : Number(v));
const list = (v, d) => (v ? String(v) : d).split(',').map((s) => s.trim()).filter(Boolean);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const cleanChannel = (v) => String(v || '').trim().replace(/^#/, '').toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 25);
const isHex = (v) => /^#[0-9a-fA-F]{6}$/.test(String(v || ''));

const HEAT_BASE = num(process.env.HEAT_PER_EMOTE, 14); // внутренняя база, не редактируется в панели

// Настройки по умолчанию (можно переопределить в .env)
export const DEFAULTS = {
  title: process.env.TITLE || 'КРИНЖОМЕТР',
  channel: cleanChannel(process.env.TWITCH_CHANNEL),
  sensitivity: num(process.env.SENSITIVITY, 1),
  segments: list(process.env.SEGMENTS, 'База,Норм,Спорно,Испанский стыд,Зашквар,КРИНЖ'),
  colors: list(process.env.COLORS, '#22c55e,#84cc16,#eab308,#f97316,#ef4444,#ec1e63'),
  halfLifeSec: num(process.env.HALF_LIFE_SEC, 5),
  userDamping: num(process.env.USER_DAMPING, 0.4),
  perMessageCap: num(process.env.PER_MESSAGE_CAP, 40),
};

// Живой объект конфига. Движок держит ссылку на него и читает поля на лету.
export const config = {
  port: num(process.env.PORT, 3000),
  demo: hasFlag('--demo') || process.env.DEMO === '1' || process.env.DEMO === 'true',
  tickMs: 50,
  broadcastMs: num(process.env.BROADCAST_MS, 80),
  userCooldownSec: num(process.env.USER_COOLDOWN_SEC, 4),
  heatBase: HEAT_BASE,

  // редактируемые в панели
  title: DEFAULTS.title,
  channel: DEFAULTS.channel,
  sensitivity: DEFAULTS.sensitivity,
  segments: [...DEFAULTS.segments],
  colors: [...DEFAULTS.colors],
  halfLifeSec: DEFAULTS.halfLifeSec,
  userDamping: DEFAULTS.userDamping,
  perMessageCap: DEFAULTS.perMessageCap,

  // производное (пересобирается из полей выше)
  scoring: {},
};

function rebuildScoring() {
  const s = config.scoring;
  s.maxHeat = 100;
  s.heatPerEmote = config.heatBase * config.sensitivity;
  s.halfLifeSec = config.halfLifeSec;
  s.userCooldownSec = config.userCooldownSec;
  s.userDamping = config.userDamping;
  s.perMessageCap = config.perMessageCap;
}

// Набор полей, который отдаём в панель и сохраняем в config.json
export function editableSettings() {
  return {
    title: config.title,
    channel: config.channel,
    sensitivity: config.sensitivity,
    segments: [...config.segments],
    colors: [...config.colors],
    halfLifeSec: config.halfLifeSec,
    userDamping: config.userDamping,
    perMessageCap: config.perMessageCap,
  };
}

// Применяем patch к живому конфигу (с валидацией). Массивы заменяем целиком.
function applyPatch(patch = {}) {
  if (typeof patch.title === 'string') config.title = patch.title.trim().slice(0, 40) || DEFAULTS.title;
  if (patch.channel !== undefined) config.channel = cleanChannel(patch.channel);
  if (patch.sensitivity !== undefined) config.sensitivity = clamp(num(patch.sensitivity, config.sensitivity), 0.2, 4);
  if (patch.halfLifeSec !== undefined) config.halfLifeSec = clamp(num(patch.halfLifeSec, config.halfLifeSec), 1, 30);
  if (patch.userDamping !== undefined) config.userDamping = clamp(num(patch.userDamping, config.userDamping), 0, 2);
  if (patch.perMessageCap !== undefined) config.perMessageCap = clamp(num(patch.perMessageCap, config.perMessageCap), 5, 100);

  if (Array.isArray(patch.segments) && patch.segments.length >= 2) {
    config.segments = patch.segments.slice(0, 10).map((s, i) => {
      const name = String(s ?? '').trim().slice(0, 24);
      return name || DEFAULTS.segments[i] || '•';
    });
  }
  if (Array.isArray(patch.colors) && patch.colors.length >= 2) {
    config.colors = patch.colors.slice(0, 10).map((c, i) => (isHex(c) ? c.toLowerCase() : DEFAULTS.colors[i % DEFAULTS.colors.length]));
  }
  rebuildScoring();
}

// Обновить + сохранить в config.json. Возвращает актуальные настройки.
export function updateSettings(patch) {
  applyPatch(patch);
  try {
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(editableSettings(), null, 2), 'utf8');
  } catch (e) {
    console.error('[кринжометр] не удалось сохранить config.json:', e.message);
  }
  return editableSettings();
}

// Сброс к значениям по умолчанию (и сохранение).
export function resetSettings() {
  return updateSettings({ ...DEFAULTS, segments: [...DEFAULTS.segments], colors: [...DEFAULTS.colors] });
}

// Загрузка сохранённых настроек при старте (config.json важнее .env-дефолтов).
function loadSaved() {
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      const saved = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
      applyPatch(saved);
      return;
    }
  } catch (e) {
    console.error('[кринжометр] config.json повреждён, использую значения по умолчанию:', e.message);
  }
  rebuildScoring();
}

loadSaved();
