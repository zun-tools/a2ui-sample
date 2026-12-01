// フロントエンド: チャット欄と吹き出し。返事の中の A2UI の画面（JSON）を、そのまま部品として描く。
// 画面のボタンが押されると action が出るので、それをバックエンドの /api/action へ送る。
import React, {useState, useEffect, useRef} from 'react';
import {createRoot} from 'react-dom/client';
import {MessageProcessor} from '@a2ui/web_core';
import {basicCatalog} from '@a2ui/web_core/catalogs/basic/v1';
import {A2uiSurface, MarkdownContext} from '@a2ui/react';
import {renderMarkdown} from '@a2ui/markdown-it';
import 'material-symbols/outlined.css';
import {shopCatalog} from './shop_catalog.jsx';

// バックエンドへ送る action（それ以外の操作は画面の中だけで済む）
const SERVER_ACTIONS = new Set(['start_reservation', 'check_availability', 'select_slot']);

// テーマ: public/themes/a.css・b.css を差し替える
const params = new URLSearchParams(location.search);
const themeLink = document.createElement('link');
themeLink.rel = 'stylesheet';
const setThemeCss = t => { themeLink.href = `/themes/${t}.css`; };
setThemeCss(params.get('theme') === 'b' ? 'b' : 'a');
document.head.appendChild(themeLink);

let send = null;   // App が入れる。action を受けてバックエンドへ送る

// A2UI のメッセージを受け取り、画面（surface）の状態を持つ。基本の catalog とお店の catalog の両方を使う
const processor = new MessageProcessor([basicCatalog, shopCatalog], undefined, {
  version: 'v1_0',
  unifiedOutbound: true,
  outboundListener: msg => {
    if (msg && msg.action && SERVER_ACTIONS.has(msg.action.name)) send('/api/action', msg);
  },
});

function Surface({id}) {
  const s = processor.model.surfacesMap.get(id);
  return s ? <div className="zy-surface" data-surface={id}><A2uiSurface surface={s} /></div> : null;
}

function App() {
  const [bubbles, setBubbles] = useState([]);   // {role:'user', text} か {role:'ai', texts, surfaceIds, metas}
  const [pendingSince, setPendingSince] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [text, setText] = useState('');
  const [theme, setTheme] = useState(params.get('theme') === 'b' ? 'b' : 'a');
  const [, rerender] = useState(0);
  const idRef = useRef(0);
  const busy = useRef(false);
  const endRef = useRef(null);

  const addBubble = b => setBubbles(list => [...list, {id: ++idRef.current, ...b}]);

  // 返事を描く。新しい画面なら新しい吹き出し、既存の画面の更新ならその画面がある吹き出しに足す
  const applyReply = reply => {
    const msgs = reply.messages || [];
    const errors = processor.processMessagesWithErrors(msgs);
    if (errors.length) console.error('A2UI のメッセージを適用できなかった', errors);
    const created = msgs.filter(m => m.createSurface).map(m => m.createSurface.surfaceId);
    const touched = msgs.map(m => (m.updateComponents || m.updateDataModel || {}).surfaceId).filter(Boolean);
    const meta = `返事まで ${(reply.seconds || 0).toFixed(1)} 秒`;
    setBubbles(list => {
      if (!created.length) {
        const idx = list.findLastIndex(b => b.role === 'ai' && b.surfaceIds.some(s => touched.includes(s)));
        if (idx >= 0) {
          const next = list.slice();
          next[idx] = {...list[idx], texts: [...list[idx].texts, ...(reply.texts || [])], metas: [...list[idx].metas, meta]};
          return next;
        }
      }
      return [...list, {id: ++idRef.current, role: 'ai', texts: reply.texts || [], surfaceIds: created, metas: [meta]}];
    });
  };

  send = async (url, body) => {
    if (busy.current) return;
    busy.current = true; setPendingSince(Date.now());
    try {
      const res = await fetch(url, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(body)});
      if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
      applyReply(await res.json());
    } catch (e) {
      console.error(e);
      addBubble({role: 'ai', texts: ['返事を受け取れませんでした'], surfaceIds: [], metas: []});
    } finally {
      busy.current = false; setPendingSince(null);
    }
  };

  useEffect(() => {
    const a = processor.onSurfaceCreated(() => rerender(x => x + 1));
    const b = processor.onSurfaceDeleted(() => rerender(x => x + 1));
    return () => { a.unsubscribe(); b.unsubscribe(); };
  }, []);
  useEffect(() => {
    if (!pendingSince) return;
    const iv = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(iv);
  }, [pendingSince]);
  useEffect(() => { endRef.current?.scrollIntoView({behavior: 'smooth', block: 'end'}); }, [bubbles, pendingSince]);

  const submit = () => {
    const t = text.trim();
    if (!t || busy.current) return;
    setText('');
    addBubble({role: 'user', text: t});
    send('/api/chat', {text: t});
  };
  const pickTheme = t => { setTheme(t); setThemeCss(t); };

  return (
    <div className="a2ui-container a2ui-light">
      <div id="chat-band"><span>ずんだ予約（架空）</span>
        <span className="zy-theme"><span>テーマ</span>
          {['a', 'b'].map(t => <button key={t} type="button" className={theme === t ? 'is-on' : ''} onClick={() => pickTheme(t)}>{t}</button>)}
        </span>
      </div>
      <MarkdownContext.Provider value={renderMarkdown}>
        <div id="chat-col">
          {bubbles.map(b => b.role === 'user'
            ? <div key={b.id} className="zy-msg zy-msg-user"><div className="zy-bubble-user">{b.text}</div></div>
            : <div key={b.id} className="zy-msg zy-msg-ai"><div className="zy-bubble-ai">
                {b.texts.map((t, i) => <p key={i} className="zy-bubble-text">{t}</p>)}
                {b.surfaceIds.map(id => <Surface key={id} id={id} />)}
                {b.metas.map((m, i) => <div key={i} className="zy-bubble-meta">{m}</div>)}
              </div></div>)}
          {pendingSince && <div className="zy-msg zy-msg-ai"><div className="zy-bubble-ai zy-pending">考え中… {Math.floor((now - pendingSince) / 1000)}秒</div></div>}
          <div ref={endRef} style={{scrollMarginBottom: 96}} />
        </div>
      </MarkdownContext.Provider>
      <div id="chat-input"><div className="in">
        <input type="text" placeholder="お店探しや予約を、文章でどうぞ" value={text}
          onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) submit(); }} />
        <button type="button" onClick={submit}>送る</button>
      </div></div>
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);
