// Движок «кринжа»: модель нагрева и остывания.
//
//  • каждое сообщение с эмоутами добавляет «жар» (heat)
//  • вклад сообщения затухает логарифмически: дамп из 50 эмоутов != мгновенный максимум
//  • повторный спам одного и того же зрителя мягко душится (userDamping),
//    поэтому 10 РАЗНЫХ человек «кринжовее», чем один спамер — но для маленького
//    чата душение слабое, чтобы пара активных людей всё равно догнала до пика
//  • в тишине жар экспоненциально остывает (halfLifeSec) — стрелка живая

export class CringeEngine {
  constructor(config) {
    this.config = config; // держим ссылку и читаем поля на лету (для живого применения настроек)
    this.heat = 0;
    this.peak = 0;
    this.users = new Map(); // userId -> { value, t } — затухающий счётчик активности
    this.emoteWindow = []; // { t, n } за последнюю минуту (для «эмоутов/мин»)
    this.lastTick = Date.now();
  }

  // читаются на лету — правки из панели применяются без перезапуска
  get s() {
    return this.config.scoring;
  }
  get segments() {
    return this.config.segments;
  }

  // Множитель для повторной активности зрителя: 1 для «свежего», меньше при спаме.
  _userFactor(userId, now) {
    const halfLife = this.s.userCooldownSec * 1000;
    const rec = this.users.get(userId);
    let val = 0;
    if (rec) val = rec.value * Math.pow(0.5, (now - rec.t) / halfLife);
    const factor = 1 / (1 + this.s.userDamping * val);
    this.users.set(userId, { value: val + 1, t: now });
    return factor;
  }

  addEmotes(userId, count) {
    if (!count || count <= 0) return;
    const now = Date.now();
    const base = Math.log2(1 + count); // затухающий вклад: 1→1, 3→2, 7→3, 15→4 …
    const factor = this._userFactor(userId || 'anon', now);
    const add = Math.min(this.s.heatPerEmote * base * factor, this.s.perMessageCap);
    this.heat = Math.min(this.s.maxHeat, this.heat + add);
    this.emoteWindow.push({ t: now, n: count });
  }

  tick() {
    const now = Date.now();
    const dt = (now - this.lastTick) / 1000;
    this.lastTick = now;
    if (dt > 0) {
      this.heat *= Math.pow(0.5, dt / this.s.halfLifeSec); // остывание
      if (this.heat < 0.01) this.heat = 0;
    }
    // чистим окно «эмоутов/мин»
    const cutoff = now - 60000;
    while (this.emoteWindow.length && this.emoteWindow[0].t < cutoff) this.emoteWindow.shift();
    // не даём Map расти бесконечно
    if (this.users.size > 5000) this.users.clear();

    const c = this.getCringe();
    if (c > this.peak) this.peak = c;
  }

  getCringe() {
    return Math.max(0, Math.min(100, (this.heat / this.s.maxHeat) * 100));
  }

  getState() {
    const cringe = this.getCringe();
    const n = this.segments.length;
    let level = Math.floor((cringe / 100) * n);
    if (level >= n) level = n - 1;
    const emotesPerMin = this.emoteWindow.reduce((sum, e) => sum + e.n, 0);
    return {
      type: 'state',
      cringe: Math.round(cringe * 10) / 10,
      level,
      emotesPerMin,
      peak: Math.round(this.peak * 10) / 10,
    };
  }

  resetPeak() {
    this.peak = this.getCringe();
  }
}
