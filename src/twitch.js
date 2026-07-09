import tmi from 'tmi.js';
import { EmoteIndex } from './emotes.js';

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

// Вырезаем из текста диапазоны нативных эмоутов (по код-поинтам),
// чтобы их имена не посчитались повторно как сторонние.
function stripEmoteRanges(message, emotes) {
  if (!emotes) return message;
  const chars = Array.from(message);
  for (const id in emotes) {
    for (const range of emotes[id]) {
      const [s, e] = range.split('-').map(Number);
      for (let i = s; i <= e && i < chars.length; i++) chars[i] = ' ';
    }
  }
  return chars.join('');
}

// Подключаемся к чату АНОНИМНО — для чтения эмоутов токен не нужен.
export function startTwitch(config, engine, onStatus) {
  const client = new tmi.Client({
    options: { skipUpdatingEmotesets: true },
    connection: { reconnect: true, secure: true },
    channels: [config.channel],
  });

  // Индекс сторонних эмоутов 7TV/BTTV/FFZ
  const emotes = new EmoteIndex(onStatus);
  emotes
    .loadGlobal()
    .then(() => onStatus?.(`глобальные сторонние эмоуты: ${emotes.size()}`))
    .catch(() => {});

  let channelLoaded = false;
  const ensureChannelEmotes = (roomId) => {
    if (channelLoaded || !roomId) return;
    channelLoaded = true;
    emotes
      .loadChannel(roomId)
      .then(() => onStatus?.(`сторонние эмоуты 7TV/BTTV/FFZ загружены: ${emotes.size()}`))
      .catch(() => {});
  };

  client.on('roomstate', (channel, state) => ensureChannelEmotes(state['room-id']));

  client.on('message', (channel, tags, message, self) => {
    if (self) return;
    ensureChannelEmotes(tags['room-id']);

    const native = countTwitchEmotes(tags.emotes);
    const cleaned = stripEmoteRanges(message, tags.emotes);
    const emoji = countEmoji(cleaned);
    const third = config.thirdPartyEmotes ? emotes.countInMessage(cleaned) : 0;

    const total = native + emoji + third;
    if (total > 0) engine.addEmotes(tags['user-id'] || tags.username, total);
  });

  client.on('connected', () => onStatus?.(`подключено к чату #${config.channel}`));
  client.on('disconnected', (reason) => onStatus?.(`отключено (${reason || 'reconnect'})`));

  client.connect().catch((err) => onStatus?.(`ошибка подключения: ${err}`));

  // Периодическое обновление списков эмоутов (раз в 20 минут)
  const refreshTimer = setInterval(() => {
    if (channelLoaded) emotes.refresh().catch(() => {});
  }, 20 * 60 * 1000);

  const disconnect = () => {
    clearInterval(refreshTimer);
    try {
      client.disconnect();
    } catch {}
  };
  return { client, disconnect };
}
