// Telegram-мост и API рейтинга (лучший круг).
// В браузере работает в dev-режиме (случайный ID + имя), в Telegram — по initData.

type TgWebApp = {
  initData?: string;
  initDataUnsafe?: { user?: { id: number; first_name?: string; last_name?: string; username?: string }; start_param?: string };
  colorScheme?: string;
  ready?: () => void;
  expand?: () => void;
  setHeaderColor?: (c: string) => void;
  setBackgroundColor?: (c: string) => void;
  openInvoice?: (url: string, callback?: (status: string) => void) => void;
  openTelegramLink?: (url: string) => void;
  HapticFeedback?: { impactOccurred: (s: 'light' | 'medium' | 'heavy') => void; notificationOccurred: (t: 'success' | 'error' | 'warning') => void };
};

const tg = (window as { Telegram?: { WebApp?: TgWebApp } }).Telegram?.WebApp;
export const initData: string = tg?.initData || '';
// Внутри Telegram initData — непустая подписанная строка; вне Telegram её нет.
export const inTelegram = initData.length > 0;

const LS = { devId: 'street-empire.dev-id', name: 'street-empire.name' };
function lsGet(key: string) { try { return localStorage.getItem(key); } catch { return null; } }
function lsSet(key: string, value: string) { try { localStorage.setItem(key, value); } catch { /* noop */ } }

let devId = lsGet(LS.devId);
if (!devId) { devId = 'u' + Math.random().toString(36).slice(2, 10); lsSet(LS.devId, devId); }
let playerName = lsGet(LS.name) ?? '';
if (!playerName && !inTelegram) {
  try { playerName = prompt('Ваше имя для рейтинга:') || ''; } catch { /* noop */ }
  if (!playerName) playerName = 'Гость-' + devId.slice(0, 5);
  lsSet(LS.name, playerName);
}

export function telegramInit() {
  if (!tg) return;
  try {
    tg.ready?.();
    tg.expand?.();
    // Подстраиваем фон под тёмную палитру игры, чтобы в Telegram не было белой рамки.
    tg.setHeaderColor?.('#11181a');
    tg.setBackgroundColor?.('#182225');
  } catch { /* noop */ }
}

export function haptic(kind: 'light' | 'medium' | 'heavy' | 'success' | 'error' | 'warning') {
  try {
    const fb = tg?.HapticFeedback;
    if (!fb) return;
    if (kind === 'light' || kind === 'medium' || kind === 'heavy') fb.impactOccurred(kind);
    else fb.notificationOccurred(kind);
  } catch { /* noop */ }
}

export function myId(): string {
  const id = tg?.initDataUnsafe?.user?.id;
  return id != null ? String(id) : 'dev:' + devId;
}

export interface LeaderboardRow { rank: number; id: string; name: string; username: string | null; bestLapMs: number }

function baseBody(): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  if (initData) body.initData = initData;
  if (!inTelegram && devId) { body.devId = devId; body.name = playerName; }
  return body;
}

export async function submitLap(lapMs: number) {
  try {
    const res = await fetch('/api/lap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...baseBody(), lapMs: Math.max(0, Math.round(lapMs)) }),
    });
    return await res.json();
  } catch { return null; }
}

export async function loadLeaderboard(limit = 50): Promise<LeaderboardRow[]> {
  try {
    const res = await fetch('/api/leaderboard?limit=' + limit);
    const data = await res.json();
    return Array.isArray(data?.top) ? data.top : [];
  } catch { return []; }
}

export async function loadMe(): Promise<{ bestLapMs: number | null; rank: number | null; duelPasses: number }> {
  try {
    const params = new URLSearchParams();
    if (initData) params.set('initData', initData);
    if (!inTelegram && devId) { params.set('devId', devId); params.set('name', playerName); }
    const res = await fetch('/api/me?' + params.toString());
    const data = await res.json();
    return { bestLapMs: data?.bestLapMs ?? null, rank: data?.rank ?? null, duelPasses: Number(data?.duelPasses) || 0 };
  } catch { return { bestLapMs: null, rank: null, duelPasses: 0 }; }
}

// Покупка пропуска на 5 дуэлей за Telegram Stars. В dev-режиме выдаётся сразу.
export async function buyDuelPass(): Promise<{ ok: boolean; invoiceUrl?: string; duelPasses?: number }> {
  try {
    const res = await fetch('/api/duel/buy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(baseBody()),
    });
    const data = await res.json();
    if (data?.invoiceUrl) {
      try {
        if (tg?.openInvoice) tg.openInvoice(data.invoiceUrl);
        else if (tg?.openTelegramLink) tg.openTelegramLink(data.invoiceUrl);
        else window.open(data.invoiceUrl, '_blank');
      } catch { /* noop */ }
      return { ok: true, invoiceUrl: data.invoiceUrl };
    }
    return { ok: Boolean(data?.ok), duelPasses: Number(data?.duelPasses) || 0 };
  } catch { return { ok: false }; }
}

// --- Дуэли (комнаты) ---
export interface DuelState {
  id: string; code: string; status: 'waiting' | 'ready' | 'racing' | 'done';
  creatorName: string; joinerName: string | null;
  winnerId: string | null; finished: number; reward: number;
}

async function duelPost(path: string, extra: Record<string, unknown> = {}) {
  try {
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...baseBody(), ...extra }),
    });
    return await res.json();
  } catch { return { ok: false }; }
}

export const createDuel = () => duelPost('/api/duel/create');
export const joinDuel = (code: string) => duelPost('/api/duel/join', { code });
export const startDuel = (duelId: string) => duelPost('/api/duel/start', { duelId });
export const finishDuel = (duelId: string, finishTimeMs: number) => duelPost('/api/duel/finish', { duelId, finishTimeMs });
export const cancelDuel = (duelId: string) => duelPost('/api/duel/cancel', { duelId });

export async function getDuelState(duelId: string): Promise<DuelState | null> {
  try {
    const res = await fetch('/api/duel/state?id=' + encodeURIComponent(duelId));
    const data = await res.json();
    return data?.duel ?? null;
  } catch { return null; }
}

// Живое соединение дуэли (ретрансляция состояния машин через сервер).
export function connectDuelSocket(duelId: string, onMessage: (m: any) => void): WebSocket {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const params = new URLSearchParams({ duel: duelId });
  if (initData) params.set('initData', initData);
  if (!inTelegram && devId) { params.set('devId', devId); params.set('name', playerName); }
  const ws = new WebSocket(proto + '://' + location.host + '/ws?' + params.toString());
  ws.onmessage = (ev) => { try { onMessage(JSON.parse(ev.data)); } catch { /* ignore */ } };
  return ws;
}

// Код дуэли из стартового параметра t.me/<бот>?startapp=duel_<код> (читается один раз).
let launchConsumed = false;
export function launchDuelCode(): string | null {
  if (launchConsumed) return null;
  const sp = tg?.initDataUnsafe?.start_param;
  if (typeof sp === 'string' && sp.startsWith('duel_')) {
    launchConsumed = true;
    return sp.slice('duel_'.length);
  }
  return null;
}

let botUsername: string | null = null;
export async function getBotUsername(): Promise<string | null> {
  if (botUsername) return botUsername;
  try {
    const res = await fetch('/api/health');
    const data = await res.json();
    botUsername = data?.botUsername || null;
    return botUsername;
  } catch { return null; }
}

export async function duelShareUrl(code: string): Promise<string | null> {
  const uname = await getBotUsername();
  if (!uname) return null;
  return 'https://t.me/' + uname + '?startapp=duel_' + code;
}
