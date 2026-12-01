// バックエンド: 127.0.0.1:8787
//   POST /api/chat    {text}           チャットの文章 → Claude が新しい画面を返す
//   POST /api/action  {version, action} 画面のボタンの action → 検査して、Claude が画面を返す／更新する
// 返すのは {texts, messages, seconds}。messages が A2UI の画面の JSON で、フロントエンドがそのまま描く。
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {SYSTEM_PROMPT, parseReply, toExpress, checkAction, A2uiError} from './a2ui.mjs';
import {askClaude} from './claude.mjs';
import {ledger, book} from './reservations.mjs';

const PORT = 8787;
const PROMPTS = path.join(path.dirname(fileURLToPath(import.meta.url)), 'prompts');
const tpl = name => fs.readFileSync(path.join(PROMPTS, name), 'utf8').trimEnd();
const fill = (text, values) => Object.entries(values).reduce((s, [k, v]) => s.split(`<<${k}>>`).join(v), text);

// 台帳・守ってほしいこと（どの頼みにも付ける部分）
const common = () => {
  const l = ledger();
  return fill(tpl('common.txt'), {'shops.json': l.shops, 'slots.json': l.slots, 'reviews.json': l.reviews, 'calendar.txt': l.calendar, 'rules.txt': tpl('rules.txt')});
};

// 会話の記録（1人で使う前提の簡易なもの）
const userTexts = [];        // 利用者が書いた文章
const shown = {};            // 画面ID → これまでに出した Express の文（作ったときの物と、その後の更新）
const actions = {};          // 画面ID → 届いた action
let surfaceCount = 0;
const newSurfaceId = () => `c${++surfaceCount}`;
const userTextList = () => userTexts.map((t, i) => `${i + 1}. ${t}`).join('\n');

// Claude を呼んで返事を画面の JSON にする。書き方の誤りがあれば、誤りを添えて1回だけ頼み直す
async function runTurn(prompt) {
  const t0 = Date.now();
  let result = await askClaude({system: SYSTEM_PROMPT, prompt});
  let reply;
  try {
    reply = parseReply(result);
  } catch (e) {
    if (!(e instanceof A2uiError)) throw e;
    console.warn('返事の書き方に誤り。1回だけ頼み直す:', e.message);
    const retry = `${prompt}\n--- 前回のあなたの返事 ---\n${result}\n--- エラー ---\n${e.message}\n--- 直した全体をもう一度返して ---\n`;
    result = await askClaude({system: SYSTEM_PROMPT, prompt: retry});
    reply = parseReply(result);
  }
  // 次の頼みで「さっき出した画面」として見せるために、画面ごとに Express の文で残す
  const ids = [...new Set(reply.messages.map(m => (m.createSurface || m.updateComponents || m.updateDataModel || {}).surfaceId).filter(Boolean))];
  for (const id of ids) (shown[id] ||= []).push(toExpress(reply.messages.filter(m => (m.createSurface || m.updateComponents || m.updateDataModel || {}).surfaceId === id)));
  return {...reply, seconds: (Date.now() - t0) / 1000};
}

async function onChat({text}) {
  text = String(text || '').trim();
  if (!text) return [400, 'empty'];
  userTexts.push(text);
  const prompt = fill(tpl('chat.txt'), {NEW_SURFACE_ID: newSurfaceId(), USER_TEXT: text, COMMON: common()});
  return [200, await runTurn(prompt)];
}

async function onAction(message) {
  try { await checkAction(message); } catch (e) { return [400, 'action invalid: ' + e.message]; }
  const {name, surfaceId, context = {}} = message.action;
  const ACTION = JSON.stringify(message);
  const base = {SURFACE_ID: surfaceId, USER_TEXTS: userTextList(), ACTION, COMMON: common()};

  if (name === 'start_reservation') {   // 店のボタン → 新しい画面で予約画面（日付・人数）
    const newId = newSurfaceId();
    actions[newId] = [];
    const prompt = fill(tpl('start_reservation.txt'), {...base, NEW_SURFACE_ID: newId, SURFACE_EXPRESS: (shown[surfaceId] || []).join('\n')});
    return [200, await runTurn(prompt)];
  }
  if (name === 'check_availability') {  // 空き時間を見る → 同じ画面に時間のボタン
    (actions[surfaceId] ||= []).push(ACTION);
    const prompt = fill(tpl('check_availability.txt'), {...base, SURFACE_EXPRESS: (shown[surfaceId] || []).join('\n')});
    return [200, await runTurn(prompt)];
  }
  if (name === 'select_slot') {         // 時間を選ぶ → バックエンドが予約を入れ、予約番号を Claude に渡す
    const r = book(context);
    if (!r.ok) return [200, {texts: ['その時間は空いていませんでした。別の時間を選んでください。'], messages: [], seconds: 0}];
    const prompt = fill(tpl('select_slot.txt'), {
      ...base, RESV_NO: r.number,
      EXPRESS_HISTORY: (shown[surfaceId] || []).map((x, i) => `[${i + 1}]\n${x}`).join('\n'),
      ACTION_PREV: (actions[surfaceId] || []).join('\n') || '（なし）',
    });
    (actions[surfaceId] ||= []).push(ACTION);
    return [200, await runTurn(prompt)];
  }
  return [200, {texts: [], messages: [], seconds: 0}];   // それ以外の action は何もしない
}

let busy = false;   // 一度に1つだけ（画面の状態を1つで持っているため）
http.createServer((req, res) => {
  const reply = (code, body) => {
    res.writeHead(code, {'content-type': typeof body === 'string' ? 'text/plain; charset=utf-8' : 'application/json'});
    res.end(typeof body === 'string' ? body : JSON.stringify(body));
  };
  const route = {'/api/chat': onChat, '/api/action': onAction}[req.url];
  if (req.method !== 'POST' || !route) return reply(404, 'not found');
  if (busy) return reply(429, 'busy');
  let body = '';
  req.on('data', c => { body += c; });
  req.on('end', async () => {
    busy = true;
    try { reply(...await route(JSON.parse(body))); }
    catch (e) { console.error(e); reply(500, 'error: ' + e.message); }
    finally { busy = false; }
  });
}).listen(PORT, '127.0.0.1', () => console.log(`backend: http://127.0.0.1:${PORT}`));
