import tmi from 'tmi.js';

// Считаем Юникод-эмодзи (😂 💀 🔥 …). Extended_Pictographic ловит почти все
// «картиночные» символы; модификаторы тона кожи / VS16 не считаем отдельно.
const EMOJI_RE = /\p{Extended_Pictographic}/gu;

function countEmoji(text) {
  const m = text.match(EMOJI_RE);
  return m ? m.length : 0;
}

// Нативные Twitch-эмоуты приходят в метаданных сообщения (tags.emotes):
//   { "25": ["0-4"], "1902": ["6-10","12-16"] }  ->  всего 3 эмоута
function countTwitchEmotes(emotes) {
  if (!emotes) return 0;
  let total = 0;
  for (const id in emotes) total += emotes[id].length;
  return total;
}

// Подключаемся к чату АНОНИМНО — для чтения эмоутов токен не нужен.
export function startTwitch(config, engine, onStatus) {
  const client = new tmi.Client({
    options: { skipUpdatingEmotesets: true },
    connection: { reconnect: true, secure: true },
    channels: [config.channel],
  });

  client.on('message', (channel, tags, message, self) => {
    if (self) return;
    const total = countTwitchEmotes(tags.emotes) + countEmoji(message);
    if (total > 0) engine.addEmotes(tags['user-id'] || tags.username, total);
  });

  client.on('connected', () => onStatus?.(`подключено к чату #${config.channel}`));
  client.on('disconnected', (reason) => onStatus?.(`отключено (${reason || 'reconnect'})`));

  client.connect().catch((err) => onStatus?.(`ошибка подключения: ${err}`));
  return client;
}
