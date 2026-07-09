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
const isDataImage = (v) => typeof v === 'string' && /^data:image\/(png|jpe?g|gif|webp|svg\+xml);base64,/.test(v) && v.length < 6_000_000;
const isDataAudio = (v) => typeof v === 'string' && /^data:audio\/(mpeg|mp3|wav|x-wav|ogg|webm|aac|mp4);base64,/.test(v) && v.length < 4_000_000;
const SOUND_PRESETS = ['airhorn', 'vineboom', 'sadtrombone', 'siren', 'buzzer', 'custom'];

const HEAT_BASE = num(process.env.HEAT_PER_EMOTE, 14); // внутренняя база, не редактируется в панели
const defColors = list(process.env.COLORS, '#22c55e,#84cc16,#eab308,#f97316,#ef4444,#ec1e63');

// Настройки по умолчанию (можно переопределить в .env)
export const DEFAULTS = {
  title: process.env.TITLE || 'КРИНЖОМЕТР',
  channel: cleanChannel(process.env.TWITCH_CHANNEL),
  sensitivity: num(process.env.SENSITIVITY, 1),
  segments: list(process.env.SEGMENTS, 'База,Норм,Спорно,Испанский стыд,Зашквар,КРИНЖ'),
  colors: defColors,
  fills: defColors.map((c) => ({ type: 'solid', color: c })),
  halfLifeSec: num(process.env.HALF_LIFE_SEC, 5),
  userDamping: num(process.env.USER_DAMPING, 0.4),
  perMessageCap: num(process.env.PER_MESSAGE_CAP, 40),
  // внешний вид / анимация
  fontScale: num(process.env.FONT_SCALE, 1),
  needleSmoothing: num(process.env.NEEDLE_SMOOTHING, 0.05), // меньше = плавнее/медленнее
  shakeOnMax: true,
  particlesOnMax: true,
  flyingEmojis: ['😂', '💀', '🗿', '🤡', '🔥', '😭', '📉', '🚩'],
  // звук на «КРИНЖ»
  soundEnabled: true,
  soundPreset: 'airhorn',
  customSound: '',
  soundVolume: 0.7,
  soundRepeatMode: 'once', // 'once' — раз при входе (пере-взвод при выходе) | 'repeat' — пока в «КРИНЖ»
  soundRepeatEverySec: 4,
  // учитывать кастомные эмоуты 7TV / BTTV / FFZ
  thirdPartyEmotes: true,
};

const colorOf = (fill, i) =>
  fill && fill.type === 'gradient' ? fill.from : (fill && fill.color) || defColors[i % defColors.length];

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
  fills: DEFAULTS.fills.map((f) => ({ ...f })),
  colors: [...DEFAULTS.colors],
  halfLifeSec: DEFAULTS.halfLifeSec,
  userDamping: DEFAULTS.userDamping,
  perMessageCap: DEFAULTS.perMessageCap,
  fontScale: DEFAULTS.fontScale,
  needleSmoothing: DEFAULTS.needleSmoothing,
  shakeOnMax: DEFAULTS.shakeOnMax,
  particlesOnMax: DEFAULTS.particlesOnMax,
  flyingEmojis: [...DEFAULTS.flyingEmojis],
  soundEnabled: DEFAULTS.soundEnabled,
  soundPreset: DEFAULTS.soundPreset,
  customSound: DEFAULTS.customSound,
  soundVolume: DEFAULTS.soundVolume,
  soundRepeatMode: DEFAULTS.soundRepeatMode,
  soundRepeatEverySec: DEFAULTS.soundRepeatEverySec,
  thirdPartyEmotes: DEFAULTS.thirdPartyEmotes,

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
    fills: config.fills.map((f) => ({ ...f })),
    colors: [...config.colors],
    halfLifeSec: config.halfLifeSec,
    userDamping: config.userDamping,
    perMessageCap: config.perMessageCap,
    fontScale: config.fontScale,
    needleSmoothing: config.needleSmoothing,
    shakeOnMax: config.shakeOnMax,
    particlesOnMax: config.particlesOnMax,
    flyingEmojis: [...config.flyingEmojis],
    soundEnabled: config.soundEnabled,
    soundPreset: config.soundPreset,
    customSound: config.customSound,
    soundVolume: config.soundVolume,
    soundRepeatMode: config.soundRepeatMode,
    soundRepeatEverySec: config.soundRepeatEverySec,
    thirdPartyEmotes: config.thirdPartyEmotes,
  };
}

function sanitizeFill(f, i) {
  const type = f && f.type;
  if (type === 'gradient') {
    return {
      type: 'gradient',
      from: isHex(f.from) ? f.from.toLowerCase() : defColors[i % defColors.length],
      to: isHex(f.to) ? f.to.toLowerCase() : '#111111',
      angle: clamp(num(f.angle, 90), 0, 360),
      color: isHex(f.from) ? f.from.toLowerCase() : defColors[i % defColors.length],
    };
  }
  if (type === 'image' && isDataImage(f.src)) {
    return {
      type: 'image',
      src: f.src,
      color: isHex(f.color) ? f.color.toLowerCase() : defColors[i % defColors.length],
    };
  }
  return { type: 'solid', color: isHex(f && f.color) ? f.color.toLowerCase() : defColors[i % defColors.length] };
}

// Применяем patch к живому конфигу (с валидацией). Массивы заменяем целиком.
function applyPatch(patch = {}) {
  if (typeof patch.title === 'string') config.title = patch.title.trim().slice(0, 40) || DEFAULTS.title;
  if (patch.channel !== undefined) config.channel = cleanChannel(patch.channel);
  if (patch.sensitivity !== undefined) config.sensitivity = clamp(num(patch.sensitivity, config.sensitivity), 0.2, 4);
  if (patch.halfLifeSec !== undefined) config.halfLifeSec = clamp(num(patch.halfLifeSec, config.halfLifeSec), 1, 30);
  if (patch.userDamping !== undefined) config.userDamping = clamp(num(patch.userDamping, config.userDamping), 0, 2);
  if (patch.perMessageCap !== undefined) config.perMessageCap = clamp(num(patch.perMessageCap, config.perMessageCap), 5, 100);
  if (patch.fontScale !== undefined) config.fontScale = clamp(num(patch.fontScale, config.fontScale), 0.5, 2);
  if (patch.needleSmoothing !== undefined) config.needleSmoothing = clamp(num(patch.needleSmoothing, config.needleSmoothing), 0.02, 0.3);
  if (patch.shakeOnMax !== undefined) config.shakeOnMax = !!patch.shakeOnMax;
  if (patch.particlesOnMax !== undefined) config.particlesOnMax = !!patch.particlesOnMax;

  if (Array.isArray(patch.flyingEmojis)) {
    const em = patch.flyingEmojis.map((e) => String(e ?? '').trim().slice(0, 12)).filter(Boolean).slice(0, 40);
    config.flyingEmojis = em.length ? em : [...DEFAULTS.flyingEmojis];
  }

  if (patch.soundEnabled !== undefined) config.soundEnabled = !!patch.soundEnabled;
  if (typeof patch.soundPreset === 'string' && SOUND_PRESETS.includes(patch.soundPreset)) config.soundPreset = patch.soundPreset;
  if (patch.customSound !== undefined) config.customSound = patch.customSound === '' ? '' : isDataAudio(patch.customSound) ? patch.customSound : config.customSound;
  if (patch.soundVolume !== undefined) config.soundVolume = clamp(num(patch.soundVolume, config.soundVolume), 0, 1);
  if (patch.soundRepeatMode !== undefined) config.soundRepeatMode = patch.soundRepeatMode === 'repeat' ? 'repeat' : 'once';
  if (patch.soundRepeatEverySec !== undefined) config.soundRepeatEverySec = clamp(num(patch.soundRepeatEverySec, config.soundRepeatEverySec), 1, 30);
  if (patch.thirdPartyEmotes !== undefined) config.thirdPartyEmotes = !!patch.thirdPartyEmotes;

  if (Array.isArray(patch.segments) && patch.segments.length >= 2) {
    config.segments = patch.segments.slice(0, 10).map((s, i) => {
      const name = String(s ?? '').trim().slice(0, 24);
      return name || DEFAULTS.segments[i] || '•';
    });
  }

  if (Array.isArray(patch.fills) && patch.fills.length >= 2) {
    config.fills = patch.fills.slice(0, 10).map((f, i) => sanitizeFill(f, i));
  } else if (Array.isArray(patch.colors) && patch.colors.length >= 2) {
    // обратная совместимость: пришли только цвета -> сплошная заливка
    config.fills = patch.colors.slice(0, 10).map((c, i) => sanitizeFill({ type: 'solid', color: c }, i));
  }

  // держим colors в синхроне с fills (для .env-совместимости и подсветки)
  config.colors = config.fills.map((f, i) => colorOf(f, i));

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
  return updateSettings({
    ...DEFAULTS,
    segments: [...DEFAULTS.segments],
    fills: DEFAULTS.fills.map((f) => ({ ...f })),
    flyingEmojis: [...DEFAULTS.flyingEmojis],
  });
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
