// Демо-режим: имитируем живой маленький чат (3–10 зрителей), чтобы посмотреть
// анимацию в OBS без реального стрима и покрутить настройки чувствительности.
// «Волны хайпа» с настоящими провалами-тишиной — стрелка наглядно гуляет
// от «Базы» до «КРИНЖа» и обратно.

export function startDemo(engine, onStatus) {
  onStatus?.('ДЕМО-режим: генерирую фейковые эмоуты (реальный чат не нужен)');

  const VIEWERS = 7; // как будто в чате ~7 человек
  let phase = 0;

  const tick = () => {
    phase += 0.05;
    const wave = 0.5 + 0.5 * Math.sin(phase); // медленная волна 0..1 (цикл ~25с)
    const hype = wave * wave; // резче: в провалах почти тишина
    const spike = Math.random() < 0.02; // редкий дружный всплеск

    if (spike || Math.random() < 0.7 * hype) {
      const talkers = spike ? VIEWERS : 1 + Math.floor(Math.random() * 3);
      for (let i = 0; i < talkers; i++) {
        const userId = 'demo_' + Math.floor(Math.random() * VIEWERS);
        const count = 1 + Math.floor(Math.random() * (spike ? 8 : 4) * (0.4 + hype));
        engine.addEmotes(userId, count);
      }
    }
    setTimeout(tick, 130 + Math.random() * 220);
  };

  tick();
}
