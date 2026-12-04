import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

/**
 * Street Empire — бэкенд рейтинга (лучший круг).
 * Без внешних зависимостей: встроенные модули Node.js.
 *
 * В продакшене раздаёт собранный dist/ и API на одном порту.
 * В разработке Vite проксирует /api на этот сервер (см. vite.config.ts).
 *
 * Переменные окружения:
 *   BOT_TOKEN — токен бота из @BotFather (нужен для игры внутри Telegram)
 *   PORT      — порт (по умолчанию 3000)
 *   ALLOW_DEV — 1, чтобы разрешить тестовый вход без Telegram
 */

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const BOT_TOKEN = (process.env.BOT_TOKEN || '').trim();
const BOT_USERNAME = (process.env.BOT_USERNAME || '').trim();
const WEBHOOK_SECRET = (process.env.WEBHOOK_SECRET || '').trim();
const ALLOW_DEV = process.env.ALLOW_DEV === '1';

const DIST_DIR = path.join(ROOT, 'dist');
const DATA_FILE = path.join(ROOT, 'data.json');

// ---------------------------------------------------------------------------
// Хранилище: { "<id>": { id, name, username, bestLapMs, updatedAt } }
// ---------------------------------------------------------------------------
let db = { users: {} };

function loadDb() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
      if (parsed && typeof parsed === 'object' && parsed.users) db = parsed;
    }
  } catch (e) {
    console.error('Не удалось прочитать data.json:', e.message);
  }
}
function saveDb() {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2));
  } catch (e) {
    console.error('Не удалось сохранить data.json:', e.message);
  }
}
loadDb();

// ---------------------------------------------------------------------------
// Валидация initData Telegram
// ---------------------------------------------------------------------------
function safeEqual(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

function verifyInitData(initData) {
  if (!BOT_TOKEN) return { ok: false, user: null, reason: 'BOT_TOKEN не задан' };
  let params;
  try { params = new URLSearchParams(initData); }
  catch { return { ok: false, user: null, reason: 'initData повреждён' }; }

  const hash = params.get('hash');
  if (!hash) return { ok: false, user: null, reason: 'нет hash' };
  params.delete('hash');

  const dataCheckString = [...params.entries()]
    .map(([k, v]) => `${k}=${v}`).sort().join('\n');

  const secret = crypto.createHmac('sha256', 'WebAppData').update(BOT_TOKEN).digest();
  const calc = crypto.createHmac('sha256', secret).update(dataCheckString).digest('hex');
  if (!safeEqual(calc, hash)) return { ok: false, user: null, reason: 'подпись не сошлась' };

  const authDate = Number(params.get('auth_date') || 0);
  if (authDate && Date.now() / 1000 - authDate > 86400) {
    return { ok: false, user: null, reason: 'initData устарел' };
  }

  let user = null;
  try { user = JSON.parse(params.get('user') || 'null'); } catch { user = null; }
  if (!user || !user.id) return { ok: false, user: null, reason: 'нет user' };

  return {
    ok: true,
    user: {
      id: String(user.id),
      name: [user.first_name, user.last_name].filter(Boolean).join(' ') || 'Игрок',
      username: user.username || null,
    },
  };
}

function resolveUser(body) {
  if (body && body.initData) {
    const r = verifyInitData(body.initData);
    if (r.ok) return { user: r.user, verified: true };
    return { error: 401, message: r.reason };
  }
  if (ALLOW_DEV || !BOT_TOKEN) {
    return {
      user: { id: 'dev:' + String(body?.devId || 'anonymous').slice(0, 64), name: String(body?.name || 'Гость').slice(0, 64), username: null },
      verified: false,
    };
  }
  return { error: 401, message: 'initData не передан' };
}

// ---------------------------------------------------------------------------
// Логика рейтинга (меньше время = выше место)
// ---------------------------------------------------------------------------
const DUEL_PASS_COST = 15;   // Telegram Stars за пропуск
const DUEL_PASS_GRANT = 5;   // дуэлей в одном пропуске

// Единая точка создания/чтения записи игрока (сохраняет дуэльные пропуска).
function getOrCreate(user) {
  let rec = db.users[user.id];
  if (!rec) {
    rec = db.users[user.id] = { id: user.id, name: user.name, username: user.username, bestLapMs: null, duelPasses: 0, updatedAt: null };
  } else {
    if (user.name) rec.name = user.name;
    if (user.username !== undefined) rec.username = user.username;
    if (rec.duelPasses == null) rec.duelPasses = 0;
  }
  return rec;
}

function upsertLap(user, lapMs) {
  const rec = getOrCreate(user);
  const value = Math.max(0, Math.round(Number(lapMs) || 0));
  rec.bestLapMs = value > 0 ? Math.min(rec.bestLapMs ?? Infinity, value) : rec.bestLapMs;
  rec.updatedAt = new Date().toISOString();
  saveDb();
  return rec;
}

function leaderboard(limit = 50) {
  const n = Math.min(100, Math.max(1, Number(limit) || 50));
  return Object.values(db.users)
    .filter((u) => Number.isFinite(u.bestLapMs) && u.bestLapMs > 0)
    .sort((a, b) => a.bestLapMs - b.bestLapMs || (a.updatedAt < b.updatedAt ? -1 : 1))
    .slice(0, n)
    .map((u, i) => ({ rank: i + 1, id: u.id, name: u.name, username: u.username, bestLapMs: u.bestLapMs }));
}

function rankOf(id) {
  const me = db.users[id];
  if (!me || !Number.isFinite(me.bestLapMs)) return null;
  const sorted = Object.values(db.users).filter((u) => Number.isFinite(u.bestLapMs)).sort((a, b) => a.bestLapMs - b.bestLapMs);
  const idx = sorted.findIndex((u) => u.id === id);
  return idx >= 0 ? idx + 1 : null;
}

// ---------------------------------------------------------------------------
// Telegram Stars: покупка пропуска (XTR)
// ---------------------------------------------------------------------------
async function telegramCall(method, params) {
  try {
    const res = await fetch('https://api.telegram.org/bot' + BOT_TOKEN + '/' + method, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    return await res.json();
  } catch (e) {
    console.error('Telegram API ' + method + ' ошибка:', e.message);
    return null;
  }
}

async function createDuelPassInvoice(userId) {
  const data = await telegramCall('createInvoiceLink', {
    title: 'Дуэли Street Empire',
    description: 'Пропуск на ' + DUEL_PASS_GRANT + ' дуэлей с друзьями',
    payload: 'duel_pass:' + userId,
    currency: 'XTR',
    prices: [{ label: DUEL_PASS_GRANT + ' дуэлей', amount: DUEL_PASS_COST }],
  });
  return data && data.ok ? data.result : null;
}

// ---------------------------------------------------------------------------
// Дуэльные комнаты (в памяти — дуэли недолговечны)
// ---------------------------------------------------------------------------
const DUEL_REWARD = 1000; // игровая валюта $ победителю
const duels = new Map();
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // без похожих символов (0/O, 1/I)
function genCode() {
  let s = '';
  for (let i = 0; i < 6; i++) s += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  return s;
}
function publicDuel(d) {
  return {
    id: d.id, code: d.code, status: d.status,
    creatorName: d.creatorName, joinerName: d.joinerName,
    winnerId: d.winnerId, finished: Object.keys(d.finishes).length, reward: DUEL_REWARD,
  };
}
function findDuel(codeOrId) {
  const v = String(codeOrId || '').trim();
  if (duels.has(v)) return duels.get(v);
  const code = v.toUpperCase();
  return [...duels.values()].find((d) => d.code === code);
}

// ---------------------------------------------------------------------------
// Статика (dist)
// ---------------------------------------------------------------------------
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2',
};

function serveStatic(req, res, pathname) {
  let rel = pathname === '/' ? '/index.html' : pathname;
  const filePath = path.normalize(path.join(DIST_DIR, rel));
  if (!filePath.startsWith(DIST_DIR)) { res.writeHead(403); return res.end('Forbidden'); }
  fs.readFile(filePath, (err, data) => {
    if (err) {
      if (pathname === '/') {
        res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('Street Empire сервер работает. Сначала соберите игру: npm run build');
      }
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Not found');
    }
    const type = MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
    const base = { 'Content-Type': type, 'Cache-Control': 'no-cache' };
    const compressible = type.startsWith('text/') || type === 'application/json' || type === 'image/svg+xml';
    if (compressible && String(req.headers['accept-encoding'] || '').includes('gzip')) {
      zlib.gzip(data, (e2, gz) => {
        if (e2) { res.writeHead(200, base); return res.end(data); }
        res.writeHead(200, { ...base, 'Content-Encoding': 'gzip' });
        res.end(gz);
      });
    } else {
      res.writeHead(200, base);
      res.end(data);
    }
  });
}

function sendJson(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(obj));
}

function readBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (c) => { data += c; if (data.length > 1e6) req.destroy(); });
    req.on('end', () => { try { resolve(data ? JSON.parse(data) : {}); } catch { resolve({}); } });
    req.on('error', () => resolve({}));
  });
}

// ---------------------------------------------------------------------------
// Сервер
// ---------------------------------------------------------------------------
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const pathname = decodeURIComponent(url.pathname);

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }

  if (pathname.startsWith('/api/')) {
    if (pathname === '/api/health' && req.method === 'GET') {
      return sendJson(res, 200, { ok: true, botConfigured: Boolean(BOT_TOKEN), botUsername: BOT_USERNAME, devMode: ALLOW_DEV || !BOT_TOKEN });
    }
    if (pathname === '/api/leaderboard' && req.method === 'GET') {
      return sendJson(res, 200, { top: leaderboard(url.searchParams.get('limit')) });
    }
    if (pathname === '/api/me' && req.method === 'GET') {
      const r = resolveUser({ initData: url.searchParams.get('initData'), devId: url.searchParams.get('devId'), name: url.searchParams.get('name') });
      if (r.error) return sendJson(res, r.error, { error: r.message });
      const me = getOrCreate(r.user);
      return sendJson(res, 200, { user: r.user, verified: r.verified, bestLapMs: me.bestLapMs ?? null, rank: rankOf(r.user.id), duelPasses: me.duelPasses || 0 });
    }
    if (pathname === '/api/lap' && req.method === 'POST') {
      const body = await readBody(req);
      const r = resolveUser(body);
      if (r.error) return sendJson(res, r.error, { error: r.message });
      const saved = upsertLap(r.user, body.lapMs);
      return sendJson(res, 200, { ok: true, user: r.user, bestLapMs: saved.bestLapMs, rank: rankOf(r.user.id) });
    }
    if (pathname === '/api/duel/buy' && req.method === 'POST') {
      const body = await readBody(req);
      const r = resolveUser(body);
      if (r.error) return sendJson(res, r.error, { error: r.message });
      const rec = getOrCreate(r.user);
      if (BOT_TOKEN) {
        const invoiceUrl = await createDuelPassInvoice(r.user.id);
        if (!invoiceUrl) return sendJson(res, 500, { error: 'Не удалось создать счёт Telegram Stars' });
        return sendJson(res, 200, { ok: true, invoiceUrl, duelPasses: rec.duelPasses });
      }
      // dev-режим: выдаём пропуск сразу, без реальной оплаты.
      rec.duelPasses += DUEL_PASS_GRANT;
      saveDb();
      return sendJson(res, 200, { ok: true, granted: true, duelPasses: rec.duelPasses });
    }
    if (pathname === '/api/telegram/webhook' && req.method === 'POST') {
      if (WEBHOOK_SECRET && req.headers['x-telegram-bot-api-secret-token'] !== WEBHOOK_SECRET) {
        return sendJson(res, 403, { error: 'Forbidden' });
      }
      const update = await readBody(req);
      if (update && update.pre_checkout_query) {
        void telegramCall('answerPreCheckoutQuery', { pre_checkout_query_id: update.pre_checkout_query.id, ok: true });
        return sendJson(res, 200, { ok: true });
      }
      const payment = update && update.message && update.message.successful_payment;
      if (payment && typeof payment.invoice_payload === 'string' && payment.invoice_payload.startsWith('duel_pass:')) {
        const userId = payment.invoice_payload.slice('duel_pass:'.length);
        const rec = db.users[userId] || { id: userId, name: 'Игрок', username: null, bestLapMs: null, duelPasses: 0, updatedAt: null };
        rec.duelPasses = (rec.duelPasses || 0) + DUEL_PASS_GRANT;
        rec.updatedAt = new Date().toISOString();
        db.users[userId] = rec;
        saveDb();
        console.log('Пропуск зачислен игроку', userId, '— дуэлей:', rec.duelPasses);
      }
      return sendJson(res, 200, { ok: true });
    }
    if (pathname === '/api/duel/create' && req.method === 'POST') {
      const body = await readBody(req);
      const r = resolveUser(body);
      if (r.error) return sendJson(res, r.error, { error: r.message });
      const rec = getOrCreate(r.user);
      if ((rec.duelPasses || 0) < 1) return sendJson(res, 400, { error: 'Нет пропусков — купи 5 дуэлей за 15 звёзд' });
      rec.duelPasses -= 1;
      saveDb();
      const id = crypto.randomBytes(8).toString('hex');
      let code;
      do { code = genCode(); } while ([...duels.values()].some((d) => d.code === code));
      duels.set(id, { id, code, creatorId: r.user.id, creatorName: r.user.name, joinerId: null, joinerName: null, status: 'waiting', createdAt: Date.now(), startAt: null, finishes: {}, winnerId: null });
      return sendJson(res, 200, { ok: true, duel: publicDuel(duels.get(id)), duelPasses: rec.duelPasses });
    }
    if (pathname === '/api/duel/join' && req.method === 'POST') {
      const body = await readBody(req);
      const r = resolveUser(body);
      if (r.error) return sendJson(res, r.error, { error: r.message });
      const duel = findDuel(body.code);
      if (!duel || duel.status !== 'waiting') return sendJson(res, 404, { error: 'Дуэль не найдена или уже началась' });
      if (duel.creatorId === r.user.id) return sendJson(res, 400, { error: 'Нельзя сыграть с самим собой' });
      duel.joinerId = r.user.id;
      duel.joinerName = r.user.name;
      duel.status = 'ready';
      return sendJson(res, 200, { ok: true, duel: publicDuel(duel) });
    }
    if (pathname === '/api/duel/state' && req.method === 'GET') {
      const duel = findDuel(url.searchParams.get('code') || url.searchParams.get('id'));
      if (!duel) return sendJson(res, 404, { error: 'Дуэль не найдена' });
      return sendJson(res, 200, { duel: publicDuel(duel) });
    }
    if (pathname === '/api/duel/start' && req.method === 'POST') {
      const body = await readBody(req);
      const r = resolveUser(body);
      if (r.error) return sendJson(res, r.error, { error: r.message });
      const duel = duels.get(String(body.duelId || ''));
      if (!duel) return sendJson(res, 404, { error: 'Дуэль не найдена' });
      if (duel.status !== 'ready') return sendJson(res, 400, { error: 'Нужны оба игрока' });
      if (duel.creatorId !== r.user.id && duel.joinerId !== r.user.id) return sendJson(res, 403, { error: 'Не участник' });
      duel.status = 'racing';
      duel.startAt = Date.now();
      return sendJson(res, 200, { ok: true, duel: publicDuel(duel) });
    }
    if (pathname === '/api/duel/finish' && req.method === 'POST') {
      const body = await readBody(req);
      const r = resolveUser(body);
      if (r.error) return sendJson(res, r.error, { error: r.message });
      const duel = duels.get(String(body.duelId || ''));
      if (!duel) return sendJson(res, 404, { error: 'Дуэль не найдена' });
      if (duel.status !== 'racing' && duel.status !== 'done') return sendJson(res, 400, { error: 'Дуэль не идёт' });
      if (duel.creatorId !== r.user.id && duel.joinerId !== r.user.id) return sendJson(res, 403, { error: 'Не участник' });
      duel.finishes[r.user.id] = Math.max(0, Math.round(Number(body.finishTimeMs) || 0));
      if (duel.winnerId === null && duel.finishes[duel.creatorId] != null && duel.finishes[duel.joinerId] != null) {
        const c = duel.finishes[duel.creatorId], j = duel.finishes[duel.joinerId];
        duel.winnerId = c <= j ? duel.creatorId : duel.joinerId;
        duel.status = 'done';
      }
      return sendJson(res, 200, { ok: true, winnerId: duel.winnerId, reward: duel.winnerId ? DUEL_REWARD : 0, status: duel.status });
    }
    if (pathname === '/api/duel/cancel' && req.method === 'POST') {
      const body = await readBody(req);
      const r = resolveUser(body);
      if (r.error) return sendJson(res, r.error, { error: r.message });
      const duel = duels.get(String(body.duelId || ''));
      if (!duel) return sendJson(res, 404, { error: 'Дуэль не найдена' });
      if (duel.creatorId !== r.user.id) return sendJson(res, 403, { error: 'Только создатель может отменить' });
      if (duel.status === 'waiting') {
        const rec = getOrCreate(r.user);
        rec.duelPasses += 1;
        saveDb();
        duels.delete(duel.id);
        return sendJson(res, 200, { ok: true, refunded: true });
      }
      return sendJson(res, 400, { error: 'Нельзя отменить — дуэль уже началась' });
    }
    return sendJson(res, 404, { error: 'API не найден' });
  }

  if (req.method === 'GET') return serveStatic(req, res, pathname);
  res.writeHead(405); res.end('Method not allowed');
});

// ---------------------------------------------------------------------------
// WebSocket: живой заезд (дуэль) — ретрансляция сообщений между двумя игроками
// ---------------------------------------------------------------------------
const wss = new WebSocketServer({ server });
wss.on('connection', (ws, req) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname !== '/ws') { ws.close(); return; }
  const r = resolveUser({
    initData: url.searchParams.get('initData') || undefined,
    devId: url.searchParams.get('devId') || undefined,
    name: url.searchParams.get('name') || undefined,
  });
  if (r.error) { ws.close(4001, r.message); return; }
  const duel = duels.get(url.searchParams.get('duel') || '');
  if (!duel || (duel.creatorId !== r.user.id && duel.joinerId !== r.user.id)) { ws.close(4002, 'Дуэль не найдена'); return; }
  const peerId = duel.creatorId === r.user.id ? duel.joinerId : duel.creatorId;
  duel.clients = duel.clients || {};
  duel.clients[r.user.id] = ws;
  ws.on('message', (data) => {
    const peer = duel.clients[peerId];
    if (peer && peer.readyState === 1) peer.send(data.toString());
  });
  ws.on('close', () => {
    if (duel.clients) delete duel.clients[r.user.id];
    // Дисконнект во время заезда — соперник побеждает (forfeit).
    if (duel.status === 'racing' && duel.winnerId === null) {
      duel.winnerId = duel.creatorId === r.user.id ? duel.joinerId : duel.creatorId;
      duel.status = 'done';
      console.log('Дуэль', duel.code, '— дисконнект, победа', duel.winnerId);
    }
  });
});

// Чистка дуэлей: «зависшие» в ожидании возвращают пропуск, завершённые удаляются.
setInterval(() => {
  const now = Date.now();
  let changed = false;
  for (const [id, duel] of duels) {
    if (duel.status === 'waiting' && now - duel.createdAt > 15 * 60 * 1000) {
      const rec = db.users[duel.creatorId];
      if (rec) { rec.duelPasses = (rec.duelPasses || 0) + 1; changed = true; }
      duels.delete(id);
      console.log('Дуэль', duel.code, 'отменена по таймауту, пропуск возвращён');
    } else if (duel.status === 'done' && now - (duel.startAt || duel.createdAt) > 10 * 60 * 1000) {
      duels.delete(id);
    }
  }
  if (changed) saveDb();
}, 60 * 1000);

server.listen(PORT, () => {
  console.log('============================================');
  console.log(' Street Empire — сервер рейтинга');
  console.log(' http://localhost:' + PORT);
  console.log(' BOT_TOKEN: ' + (BOT_TOKEN ? 'задан ✅' : 'НЕ задан — dev-режим ⚠️'));
  console.log('============================================');
});
