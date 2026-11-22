/* Хроника Монет — сервер бота (Cloudflare Worker).
 * 1) Пишешь боту «кофе 1200» → запись ждёт в ящике, приложение забирает её при открытии.
 * 2) Вечером, если за день нет ни одной записи, бот напоминает (время выбирается в приложении).
 *
 * Нужно в Cloudflare: KV-хранилище с привязкой KV, секрет BOT_TOKEN, переменная APP_URL,
 * расписание (Cron) "0 * * * *". Пошагово — bot/README.md.
 */

const MAXI = 200; // не больше записей в ящике одного человека

/* ---------- разбор сообщения ---------- */
const INC_RE = /^(\+|зарплат|зп\b|доход|аванс|получил|получила|пришл|премия|кэшбэк|кешбэк)/i;
const NUM_RE = /(\d[\d\s]*(?:[.,]\d{1,2})?)\s*(тыс\.?|т\.|к|k)?(?=\s|$|₸|тг|тенге|[.,!])/i;

export function parseLine(line, todayStr) {
  let s = String(line || '').replace(/ /g, ' ').trim();
  if (!s) return null;
  let date = todayStr;
  if (/(^|\s)вчера(\s|$)/i.test(s)) { date = addDays(todayStr, -1); s = s.replace(/(^|\s)вчера(\s|$)/i, ' ').trim(); }
  else if (/(^|\s)позавчера(\s|$)/i.test(s)) { date = addDays(todayStr, -2); s = s.replace(/(^|\s)позавчера(\s|$)/i, ' ').trim(); }
  const type = INC_RE.test(s) ? 'inc' : 'exp';
  s = s.replace(/^[+\-−]\s*/, '');
  const all = [...s.matchAll(new RegExp(NUM_RE.source, 'gi'))];
  const m = all[all.length - 1]; // если чисел несколько, сумма — последнее («2 кофе 1200»)
  if (!m) return null;
  let amount = parseFloat(m[1].replace(/\s/g, '').replace(',', '.'));
  if (m[2]) amount *= 1000;
  amount = Math.round(amount);
  if (!(amount > 0) || amount > 1e9) return null;
  let note = (s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length))
    .replace(/(₸|тг\.?|тенге)/gi, ' ').replace(/[\s,.;:!—–-]+$/g, '').replace(/^[\s,.;:—–-]+/g, '').replace(/\s+/g, ' ').trim();
  if (note.length > 60) note = note.slice(0, 60);
  if (note) note = note[0].toUpperCase() + note.slice(1);
  return { type, amount, note, date };
}

export function parseMessage(text, todayStr) {
  return String(text || '').split(/\n|;/).map(l => parseLine(l, todayStr)).filter(Boolean).slice(0, 20);
}

/* ---------- даты с учётом часового пояса человека ---------- */
function addDays(d, n) { const t = new Date(d + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); }
export function localNow(tzMin, now) { const t = new Date((now || Date.now()) + (tzMin || 0) * 60000); return { date: t.toISOString().slice(0, 10), hour: t.getUTCHours() }; }

/* ---------- проверка, что запрос пришёл из нашего Mini App ---------- */
async function hmac(key, data) {
  const k = await crypto.subtle.importKey('raw', typeof key === 'string' ? new TextEncoder().encode(key) : key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(data)));
}
const hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
export async function checkInitData(initData, token, maxAgeSec) {
  try {
    const p = new URLSearchParams(initData || '');
    const hash = p.get('hash'); if (!hash) return null;
    p.delete('hash');
    const dcs = [...p.entries()].map(([k, v]) => k + '=' + v).sort().join('\n');
    const secret = await hmac('WebAppData', token);
    if (hex(await hmac(secret, dcs)) !== hash) return null;
    const age = Date.now() / 1000 - Number(p.get('auth_date') || 0);
    if (maxAgeSec && age > maxAgeSec) return null;
    const u = JSON.parse(p.get('user') || 'null');
    return u && u.id ? u : null;
  } catch (e) { return null; }
}

/* ---------- Telegram ---------- */
async function tg(env, method, body) {
  const r = await fetch('https://api.telegram.org/bot' + env.BOT_TOKEN + '/' + method, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return r.json().catch(() => ({}));
}
const openBtn = env => ({ inline_keyboard: [[{ text: '📜 Открыть Хронику', web_app: { url: env.APP_URL } }]] });
const fmt = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' ₸';

/* ---------- хранилище ---------- */
const getU = async (env, id) => (await env.KV.get('u:' + id, 'json')) || { id, inbox: [], remind: { on: true, h: 21 }, tz: 300 };
const putU = (env, u) => env.KV.put('u:' + u.id, JSON.stringify(u));

const HELP = 'Пиши траты прямо сюда, например:\n• кофе 1200\n• такси 2 500\n• вчера продукты 8400\n• +250000 зарплата\n\nМожно несколько строк сразу. Записи попадут в Хронику, когда откроешь приложение.';

async function onMessage(env, msg) {
  if (!msg || !msg.chat || msg.chat.type !== 'private' || !msg.from) return;
  const u = await getU(env, msg.from.id);
  u.chat = msg.chat.id; u.name = msg.from.first_name || u.name || '';
  const text = (msg.text || '').trim();
  if (/^\/start/.test(text) || /^\/help/.test(text)) { await putU(env, u); return tg(env, 'sendMessage', { chat_id: u.chat, text: 'Привет, ' + (u.name || 'герой') + '! ' + HELP, reply_markup: openBtn(env) }); }
  if (/^\/stop/.test(text)) { u.remind = Object.assign({}, u.remind, { on: false }); await putU(env, u); return tg(env, 'sendMessage', { chat_id: u.chat, text: 'Напоминания выключены. Включить снова: /remind' }); }
  if (/^\/remind/.test(text)) { u.remind = Object.assign({ h: 21 }, u.remind, { on: true }); await putU(env, u); return tg(env, 'sendMessage', { chat_id: u.chat, text: 'Напоминания включены, в ' + u.remind.h + ':00, если за день нет записей.' }); }
  const today = localNow(u.tz).date;
  const items = parseMessage(text, today);
  if (!items.length) return tg(env, 'sendMessage', { chat_id: u.chat, text: 'Не нашёл сумму. ' + HELP });
  const stamp = Date.now();
  items.forEach((it, i) => { it.id = 'b' + stamp.toString(36) + i; it.ts = stamp + i; });
  u.inbox = (u.inbox || []).concat(items).slice(-MAXI);
  u.botDay = today; // писал боту сегодня — вечером не напоминаем
  await putU(env, u);
  const lines = items.map(it => (it.type === 'inc' ? '＋ ' : '− ') + fmt(it.amount) + (it.note ? ' · ' + it.note : '') + (it.date !== today ? ' (' + it.date.slice(8) + '.' + it.date.slice(5, 7) + ')' : ''));
  return tg(env, 'sendMessage', { chat_id: u.chat, text: '✍️ Записал в летопись:\n' + lines.join('\n') + '\n\nПопадёт в приложение, когда откроешь.', reply_markup: openBtn(env) });
}

/* ---------- запросы из приложения ---------- */
function cors(env, req) {
  const o = req.headers.get('origin') || '';
  const ok = !env.ALLOW_ORIGIN || env.ALLOW_ORIGIN.split(',').some(x => x.trim() === o);
  return { 'access-control-allow-origin': ok ? o || '*' : 'null', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type', 'content-type': 'application/json' };
}

async function onSync(env, body) {
  const user = await checkInitData(body.initData, env.BOT_TOKEN, 7 * 86400);
  if (!user) return { status: 401, json: { error: 'bad initData' } };
  const u = await getU(env, user.id);
  if (Array.isArray(body.ack) && body.ack.length) { const a = new Set(body.ack); u.inbox = (u.inbox || []).filter(x => !a.has(x.id)); }
  if (typeof body.tz === 'number' && Math.abs(body.tz) <= 900) u.tz = body.tz;
  if (typeof body.last === 'string') u.last = body.last.slice(0, 10);
  if (body.remind && typeof body.remind === 'object') u.remind = { on: !!body.remind.on, h: Math.min(23, Math.max(0, +body.remind.h || 21)) };
  if (!u.chat) u.chat = user.id;
  u.name = user.first_name || u.name || '';
  await putU(env, u);
  return { status: 200, json: { items: u.inbox || [] } };
}

/* ---------- вечерние напоминания (раз в час) ---------- */
export function needRemind(u, now) {
  if (!u || !u.chat || !u.remind || !u.remind.on) return false;
  const L = localNow(u.tz, now);
  if (L.hour !== u.remind.h) return false;
  if (u.last === L.date || u.botDay === L.date || u.sent === L.date) return false;
  return true;
}
async function remindAll(env) {
  let cursor;
  do {
    const r = await env.KV.list({ prefix: 'u:', cursor });
    for (const k of r.keys) {
      const u = await env.KV.get(k.name, 'json');
      if (!needRemind(u)) continue;
      const res = await tg(env, 'sendMessage', { chat_id: u.chat, text: '🌙 ' + (u.name || 'Герой') + ', в летописи за сегодня пусто. Были траты?\nНапиши прямо сюда, например: обед 2500', reply_markup: openBtn(env) });
      u.sent = localNow(u.tz).date;
      if (res && res.error_code === 403) u.remind.on = false; // бот заблокирован
      await putU(env, u);
    }
    cursor = r.list_complete ? null : r.cursor;
  } while (cursor);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors(env, req) });
    if (url.pathname === '/tg' && req.method === 'POST') {
      if (env.WEBHOOK_SECRET && req.headers.get('x-telegram-bot-api-secret-token') !== env.WEBHOOK_SECRET) return new Response('no', { status: 403 });
      const up = await req.json().catch(() => ({}));
      try { await onMessage(env, up.message); } catch (e) {}
      return new Response('ok');
    }
    if (url.pathname === '/sync' && req.method === 'POST') {
      const body = await req.json().catch(() => ({}));
      const r = await onSync(env, body);
      return new Response(JSON.stringify(r.json), { status: r.status, headers: cors(env, req) });
    }
    if (url.pathname === '/setup') {
      // один раз открыть в браузере: подключает вебхук бота к этому серверу
      if (!env.WEBHOOK_SECRET || url.searchParams.get('key') !== env.WEBHOOK_SECRET) return new Response('Нужен ?key=WEBHOOK_SECRET', { status: 403 });
      const r = await tg(env, 'setWebhook', { url: url.origin + '/tg', secret_token: env.WEBHOOK_SECRET, allowed_updates: ['message'] });
      return new Response(JSON.stringify(r), { headers: { 'content-type': 'application/json' } });
    }
    return new Response('Хроника Монет: сервер бота работает');
  },
  async scheduled(ev, env, ctx) { ctx.waitUntil(remindAll(env)); }
};
