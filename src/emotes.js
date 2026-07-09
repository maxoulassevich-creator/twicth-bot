// Индекс сторонних эмоутов 7TV / BTTV / FFZ (глобальные + эмоуты канала).
// Их имена — обычные слова в тексте сообщения (KEKW, catJAM, Pog…), в IRC-тегах
// их нет. Поэтому подтягиваем списки по API и матчим по словам.

const TIMEOUT_MS = 8000;

async function getJson(url) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { accept: 'application/json' } });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

export class EmoteIndex {
  constructor(onStatus) {
    this.names = new Set();
    this.onStatus = onStatus;
    this.roomId = null;
  }

  size() {
    return this.names.size;
  }

  _add(arr, pick) {
    if (!Array.isArray(arr)) return;
    for (const it of arr) {
      const name = pick(it);
      if (name && typeof name === 'string') this.names.add(name);
    }
  }

  async loadGlobal() {
    const stv = await getJson('https://7tv.io/v3/emote-sets/global');
    if (stv && stv.emotes) this._add(stv.emotes, (e) => e.name);

    const bttv = await getJson('https://api.betterttv.net/3/cached/emotes/global');
    if (bttv) this._add(bttv, (e) => e.code);

    const ffz = await getJson('https://api.frankerfacez.com/v1/set/global');
    if (ffz && ffz.sets) for (const k in ffz.sets) this._add(ffz.sets[k].emoticons, (e) => e.name);
  }

  async loadChannel(twitchId) {
    if (!twitchId) return;
    this.roomId = twitchId;

    const stv = await getJson(`https://7tv.io/v3/users/twitch/${twitchId}`);
    if (stv && stv.emote_set && stv.emote_set.emotes) this._add(stv.emote_set.emotes, (e) => e.name);

    const bttv = await getJson(`https://api.betterttv.net/3/cached/users/twitch/${twitchId}`);
    if (bttv) {
      this._add(bttv.channelEmotes, (e) => e.code);
      this._add(bttv.sharedEmotes, (e) => e.code);
    }

    const ffz = await getJson(`https://api.frankerfacez.com/v1/room/id/${twitchId}`);
    if (ffz && ffz.sets) for (const k in ffz.sets) this._add(ffz.sets[k].emoticons, (e) => e.name);
  }

  // Периодически обновляем — списки эмоутов иногда меняются
  async refresh() {
    const before = this.names.size;
    this.names.clear();
    await this.loadGlobal();
    await this.loadChannel(this.roomId);
    this.onStatus?.(`сторонние эмоуты обновлены: ${this.names.size} (было ${before})`);
  }

  // Сколько сторонних эмоутов встретилось в тексте
  countInMessage(text) {
    if (!this.names.size || !text) return 0;
    let n = 0;
    for (const tok of text.split(/\s+/)) if (tok && this.names.has(tok)) n++;
    return n;
  }
}
