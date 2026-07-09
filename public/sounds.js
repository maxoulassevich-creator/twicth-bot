// Синтезированные «мегакринжовые» звуки через Web Audio API.
// Без внешних файлов и копирайта — всё генерируется на лету.

export const PRESETS = [
  { id: 'airhorn', label: 'Эйрхорн 📢' },
  { id: 'vineboom', label: 'Бас-бум (vine boom) 💥' },
  { id: 'sadtrombone', label: 'Печальный тромбон 🎺' },
  { id: 'siren', label: 'Сирена 🚨' },
  { id: 'buzzer', label: 'Зуммер (ошибка) 🔴' },
];

let ctx = null;
function ac() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

// Проиграть встроенный пресет с заданной громкостью (0..1)
export function playPreset(id, volume = 1) {
  const c = ac();
  const master = c.createGain();
  master.gain.value = Math.max(0, Math.min(1, volume));
  master.connect(c.destination);
  const t = c.currentTime + 0.02;
  ({ airhorn, vineboom, sadtrombone, siren, buzzer }[id] || vineboom)(c, master, t);
}

function airhorn(c, out, t) {
  const bursts = [
    [0, 0.5],
    [0.6, 0.28],
    [0.96, 0.75],
  ];
  for (const [st, dur] of bursts) {
    const t0 = t + st;
    const g = c.createGain();
    g.connect(out);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(0.5, t0 + 0.03);
    g.gain.setValueAtTime(0.5, t0 + dur - 0.06);
    g.gain.linearRampToValueAtTime(0, t0 + dur);
    [110, 220, 330, 440].forEach((f, i) => {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f, t0);
      const lfo = c.createOscillator();
      lfo.frequency.value = 6;
      const lg = c.createGain();
      lg.gain.value = f * 0.012;
      lfo.connect(lg);
      lg.connect(o.frequency);
      const og = c.createGain();
      og.gain.value = 0.9 / (i + 1);
      o.connect(og);
      og.connect(g);
      o.start(t0);
      o.stop(t0 + dur);
      lfo.start(t0);
      lfo.stop(t0 + dur);
    });
  }
}

function vineboom(c, out, t) {
  const o = c.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(145, t);
  o.frequency.exponentialRampToValueAtTime(42, t + 0.35);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(1.0, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.95);
  o.connect(g);
  g.connect(out);
  o.start(t);
  o.stop(t + 1.0);
}

function sadtrombone(c, out, t) {
  const notes = [233, 207, 185, 165];
  let t0 = t;
  notes.forEach((f, i) => {
    const last = i === notes.length - 1;
    const dur = last ? 0.75 : 0.32;
    const o = c.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(f * 1.03, t0);
    o.frequency.linearRampToValueAtTime(f, t0 + 0.08);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    lp.Q.value = 6;
    const lfo = c.createOscillator();
    lfo.frequency.value = 5;
    const lg = c.createGain();
    lg.gain.value = 300;
    lfo.connect(lg);
    lg.connect(lp.frequency);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.5, t0 + 0.04);
    g.gain.setValueAtTime(0.5, t0 + dur - 0.07);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(lp);
    lp.connect(g);
    g.connect(out);
    o.start(t0);
    o.stop(t0 + dur);
    lfo.start(t0);
    lfo.stop(t0 + dur);
    t0 += dur + 0.02;
  });
}

function siren(c, out, t) {
  const dur = 1.5;
  const o = c.createOscillator();
  o.type = 'square';
  o.frequency.value = 700;
  const lfo = c.createOscillator();
  lfo.type = 'sine';
  lfo.frequency.value = 4;
  const lg = c.createGain();
  lg.gain.value = 200;
  lfo.connect(lg);
  lg.connect(o.frequency);
  const g = c.createGain();
  g.gain.value = 0.22;
  o.connect(g);
  g.connect(out);
  o.start(t);
  o.stop(t + dur);
  lfo.start(t);
  lfo.stop(t + dur);
}

function buzzer(c, out, t) {
  const dur = 0.65;
  const o = c.createOscillator();
  o.type = 'square';
  o.frequency.value = 110;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.4, t + 0.01);
  g.gain.setValueAtTime(0.4, t + dur - 0.05);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g);
  g.connect(out);
  o.start(t);
  o.stop(t + dur);
}
