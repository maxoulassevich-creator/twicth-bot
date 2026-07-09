import 'dotenv/config';

// --- helpers ---
const argv = process.argv.slice(2);
const hasFlag = (f) => argv.includes(f);
const num = (v, d) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? d : Number(v));
const list = (v, d) => (v ? String(v) : d).split(',').map((s) => s.trim()).filter(Boolean);

// Один простой регулятор «громкости» кринжа.
//  > 1  — чувствительнее (для совсем маленького чата, легче добить до пика)
//  < 1  — спокойнее (для большого чата, чтобы не залипало на максимуме)
const sensitivity = num(process.env.SENSITIVITY, 1);

export const config = {
  channel: (process.env.TWITCH_CHANNEL || '').trim().replace(/^#/, '').toLowerCase(),
  port: num(process.env.PORT, 3000),
  demo: hasFlag('--demo') || process.env.DEMO === '1' || process.env.DEMO === 'true',

  // Тайминги внутренней кухни
  tickMs: 50, // как часто пересчитываем «остывание»
  broadcastMs: num(process.env.BROADCAST_MS, 80), // как часто шлём состояние в оверлей

  // Модель «нагрева и остывания». Дефолты подобраны под МАЛЕНЬКИЙ чат (3–10 зрителей):
  // пары активных людей хватает, чтобы за несколько секунд догнать до «КРИНЖ».
  scoring: {
    sensitivity,
    maxHeat: 100,
    heatPerEmote: num(process.env.HEAT_PER_EMOTE, 14) * sensitivity, // вклад на «логарифм» эмоутов
    halfLifeSec: num(process.env.HALF_LIFE_SEC, 5), // за столько секунд тишины кринж падает вдвое
    userCooldownSec: num(process.env.USER_COOLDOWN_SEC, 4), // окно мягкого подавления спама одного зрителя
    userDamping: num(process.env.USER_DAMPING, 0.4), // насколько душим повторный спам (0 = не душим)
    perMessageCap: num(process.env.PER_MESSAGE_CAP, 40), // максимум жара с одного сообщения
  },

  // Внешний вид — единый источник правды, уходит в оверлей по WebSocket
  title: process.env.TITLE || 'КРИНЖОМЕТР',
  segments: list(process.env.SEGMENTS, 'База,Норм,Спорно,Испанский стыд,Зашквар,КРИНЖ'),
  colors: list(process.env.COLORS, '#22c55e,#84cc16,#eab308,#f97316,#ef4444,#ec1e63'),
};
