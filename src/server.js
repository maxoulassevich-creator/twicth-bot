import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

import { config } from './config.js';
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

// --- Статика: раздаём оверлей из public/ ---
const server = http.createServer((req, res) => {
  let urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  if (urlPath === '/') urlPath = '/index.html';
  const safe = path.normalize(urlPath).replace(/^(\.\.[/\\])+/, '');
  const filePath = path.join(PUBLIC_DIR, safe);
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream' });
    res.end(data);
  });
});

// --- WebSocket: пушим состояние в оверлей ---
const wss = new WebSocketServer({ server });
const configMsg = JSON.stringify({
  type: 'config',
  title: config.title,
  segments: config.segments,
  colors: config.colors,
});

wss.on('connection', (ws) => {
  ws.send(configMsg);
  ws.send(JSON.stringify(engine.getState()));
});

function broadcast(obj) {
  const msg = JSON.stringify(obj);
  for (const ws of wss.clients) if (ws.readyState === 1) ws.send(msg);
}

setInterval(() => engine.tick(), config.tickMs);
setInterval(() => broadcast(engine.getState()), config.broadcastMs);

server.listen(config.port, () => {
  log(`оверлей запущен: http://localhost:${config.port}`);
  log('добавь этот адрес как Browser Source в OBS (фон прозрачный)');

  if (config.demo) {
    startDemo(engine, log);
  } else if (config.channel) {
    startTwitch(config, engine, log);
  } else {
    log('⚠ канал не задан. Пропиши TWITCH_CHANNEL в .env — или запусти демо: npm run demo');
  }
});
