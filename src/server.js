import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

import { config, editableSettings, updateSettings, resetSettings, DEFAULTS } from './config.js';
import { CringeEngine } from './scoring.js';
import { startTwitch } from './twitch.js';
import { startDemo } from './demo.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, '..', 'public');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
};

const log = (m) => console.log(`[кринжометр] ${m}`);
const engine = new CringeEngine(config);

let twitch = null; // текущий Twitch-клиент (в боевом режиме)

const buildConfigMsg = () =>
  JSON.stringify({
    type: 'config',
    title: config.title,
    segments: config.segments,
    colors: config.colors,
    fills: config.fills,
    fontScale: config.fontScale,
    needleSmoothing: config.needleSmoothing,
    shakeOnMax: config.shakeOnMax,
    particlesOnMax: config.particlesOnMax,
    flyingEmojis: config.flyingEmojis,
    soundEnabled: config.soundEnabled,
    soundPreset: config.soundPreset,
    customSound: config.customSound,
    soundVolume: config.soundVolume,
    soundRepeatMode: config.soundRepeatMode,
    soundRepeatEverySec: config.soundRepeatEverySec,
  });

function sendJson(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(obj));
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => {
      data += c;
      if (data.length > 12e6) {
        reject(new Error('payload too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
}

function connectTwitch() {
  if (config.demo) return;
  if (twitch) {
    try {
      twitch.disconnect();
    } catch {}
    twitch = null;
  }
  if (config.channel) {
    twitch = startTwitch(config, engine, log);
  } else {
    log(`⚠ канал не задан — открой панель настроек: http://localhost:${config.port}/settings`);
  }
}

// --- HTTP: статика + API ---
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const pathname = url.pathname;

  // API настроек
  if (pathname === '/api/config') {
    if (req.method === 'GET') return sendJson(res, 200, { settings: editableSettings(), defaults: DEFAULTS });
    if (req.method === 'POST') {
      try {
        const body = await readJson(req);
        const oldChannel = config.channel;
        const settings = body && body.__reset ? resetSettings() : updateSettings(body);
        broadcast(buildConfigMsg()); // живое обновление оверлея и превью
        if (!config.demo && config.channel !== oldChannel) connectTwitch();
        return sendJson(res, 200, { ok: true, settings });
      } catch (e) {
        return sendJson(res, 400, { ok: false, error: e.message });
      }
    }
    res.writeHead(405);
    return res.end('Method not allowed');
  }

  // статические файлы
  let urlPath = decodeURIComponent(pathname);
  if (urlPath === '/') urlPath = '/index.html';
  if (urlPath === '/settings') urlPath = '/settings.html';
  const safe = path.normalize(urlPath).replace(/^(\.\.[/\\])+/, '');
  const filePath = path.join(PUBLIC_DIR, safe);
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404);
      return res.end('Not found');
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream' });
    res.end(data);
  });
});

// --- WebSocket: пушим состояние и конфиг в оверлей/панель ---
const wss = new WebSocketServer({ server });

function broadcast(obj) {
  const msg = typeof obj === 'string' ? obj : JSON.stringify(obj);
  for (const ws of wss.clients) if (ws.readyState === 1) ws.send(msg);
}

wss.on('connection', (ws) => {
  ws.send(buildConfigMsg());
  ws.send(JSON.stringify(engine.getState()));
});

setInterval(() => engine.tick(), config.tickMs);
setInterval(() => broadcast(engine.getState()), config.broadcastMs);

server.listen(config.port, () => {
  log(`оверлей:   http://localhost:${config.port}`);
  log(`настройки: http://localhost:${config.port}/settings`);

  if (config.demo) {
    startDemo(engine, log);
  } else {
    connectTwitch();
  }
});
