# no01 — チャットで頼むと、AI がその場で画面を組んで返す

架空のお店予約アプリ「ずんだ予約」のチャット窓口です。
チャットに「金曜の夜、2人で和食」のように書くと、Claude が **A2UI** の画面（お店のカード・日付と人数の選択・空き時間のボタンなど）を組んで返し、ブラウザがそれを部品として描きます。
画面のボタンを押すと、その操作（action）がまた Claude に届き、画面が更新されます。

- A2UI 公式: https://a2ui.org/
- 店・空き時間・口コミ・予約はすべて **架空** です。予約の仕組みも簡易なもので、本物の予約はどこにも入りません。

## 必要な物

- **Node.js 22.12 以上**（試した版は下の「試した時点」）
- **Claude Code** が入っていて、端末で `claude -p "こんにちは"` が返事を返すこと（ログイン済み）
  - バックエンドは返事のたびに `claude -p` を1回呼びます。使った分は Claude Code の利用枠（または API の料金）から引かれます。

## 起動

```bash
git clone https://github.com/zun-tools/a2ui-sample.git
cd a2ui-sample/no01
npm install
```

ターミナルを2つ開き、それぞれで起動します。

```bash
# 1つ目: バックエンド（http://127.0.0.1:8787）
npm run backend
```

```bash
# 2つ目: フロントエンド（http://127.0.0.1:5173）
npm run frontend
```

ブラウザで http://127.0.0.1:5173/ を開きます。

## 頼んでみる例

1. 入力欄に **「金曜の夜、2人で和食」** と書いて送る
   → 条件に合う店のカードが並んだ画面が返ってきます（返事まで数十秒かかることがあります）。
2. 店のカードの予約ボタンを押す
   → 新しい吹き出しに、その店の予約画面（日付と人数を選ぶチップ・「空き時間を見る」ボタン）が出ます。
3. 日付と人数を選んで「空き時間を見る」を押す
   → 同じ画面に、空いている時間のボタンが並びます。
4. 時間のボタンを押す
   → バックエンドが予約を受け付けて予約番号を出し、同じ画面が確定の表示に変わります。

画面の上の「テーマ a / b」で、同じ画面の見た目（色・角の丸み・字の大きさ）を切り替えられます。

「今日」は台帳の中で **2026-11-30（月）** に固定してあります（`backend/data/calendar.txt`）。空き時間の台帳には 2026年12月の日付だけが入っています。

## フロントエンドとバックエンドの役目

```
ブラウザ（frontend/）                     バックエンド（backend/）                Claude
  チャット欄に書く ── POST /api/chat ──▶  頼みの文を組み立てる ── claude -p ──▶ 画面を Express で返す
  画面を描く      ◀── 画面の JSON ──────  JSON に直す（@a2ui/agent）
  ボタンを押す   ── POST /api/action ──▶  action を検査する
                                           （時間を選んだら予約を入れて予約番号を出す）
                                           頼みの文を組み立てる ── claude -p ──▶ 画面の更新を返す
  画面を更新     ◀── 画面の JSON ──────
```

### フロントエンド（`frontend/`）

- `src/main.jsx` — チャット欄と吹き出し。返事の中の画面（A2UI のメッセージ）を `@a2ui/react` で描き、ボタンの action をバックエンドへ送ります。
- `src/shop_catalog.jsx` — お店用の部品（ShopCard・StarRating・ReviewCard・SortTabs・SlotChips・ChoiceChips）の React の実装。
- `src/shop.css`・`public/themes/a.css`・`public/themes/b.css` — 見た目。部品は色や角の値を変数（`--zy-*`）からだけ読むので、テーマの CSS を差し替えると全体の見た目が変わります。

### バックエンド（`backend/`）

- `server.mjs` — `/api/chat` と `/api/action` を受ける小さなサーバー。頼みの種類ごとにプロンプトを組み立て、Claude を呼び、画面の JSON を返します。
- `claude.mjs` — `claude -p` を1回呼びます（道具は使わせない・1ターンで終える・空の作業フォルダで呼ぶ）。
- `a2ui.mjs` — `@a2ui/agent` で、カタログからシステムプロンプトを作り、Claude の返事（A2UI Express）を画面の JSON に直し、届いた action を `RendererToAgentMessageProcessor` で検査します。返事の書き方に誤りがあれば、誤りを添えて1回だけ頼み直します。
- `reservations.mjs` — 予約の処理。手書きの台帳（`data/slots.json`）で空きを確かめ、予約番号（`ZY-月日-連番`）を出し、その時間を台帳から外します。予約はメモリに持つだけで、バックエンドを止めると消えます。
- `catalogs/` — 使ってよい部品の一覧（カタログ）。`basic_catalog.json` は A2UI の基本カタログ、`shop_catalog.json` はお店用のカスタムカタログです。
- `prompts/` — 頼みの種類ごとのプロンプトの型（チャット・予約へ進む・空き時間を見る・時間を選ぶ）と、台帳・守ってほしいことの共通部分。
- `data/` — 店・空き時間・口コミの台帳と、日付の早見。

### Claude を呼ばずに試すとき

`claude.mjs` は環境変数 `CLAUDE_CMD` があれば `claude` の代わりにその命令を呼びます（`-p` 以下の引数と標準入力の頼みはそのまま渡り、`{"result": "..."}` の JSON を標準出力に返す必要があります）。決まった返事を返す命令を用意すれば、Claude を呼ばずに画面の流れだけを確かめられます。

```bash
CLAUDE_CMD="node /path/to/your-fake-claude.mjs" npm run backend
```

## 試した時点

- 2026-11-30。Claude Code 2.1.332（`claude -p` の既定のモデル）・Node.js 26.13.0
- このリポの形に整えたあと、Node.js 22.22.1 で `npm install` から起動・1往復（チャット → 画面 → action → 更新）までを確かめています（このときは `CLAUDE_CMD` で決まった返事を返す命令に差し替え）
- `@a2ui/agent` 0.2.1・`@a2ui/web_core` 0.16.1・`@a2ui/react` 0.16.1・`@a2ui/markdown-it` 0.2.4・React 19.3.1・Vite 8.4.0（`package.json` に版を固定）
- A2UI はまだ版が若く、版が変わると書き方や API が変わることがあります。追う場合は固定した版を使ってください。

## ライセンス

このサンプルは MIT です（リポジトリ直下の `LICENSE`）。
`backend/catalogs/basic_catalog.json` は A2UI 公式リポジトリ（https://github.com/a2ui-project/a2ui 、commit `36725eee`）の `catalogs/basic/v1/catalog.json` の写しで、Apache License 2.0 です（`backend/catalogs/LICENSE-basic_catalog.txt`）。
