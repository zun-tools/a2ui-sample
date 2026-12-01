// A2UI の道具（@a2ui/agent）をまとめた所。
// - catalog（使ってよい部品の一覧）から、Claude に渡すシステムプロンプトを作る
// - Claude の返事（A2UI Express）を、画面の JSON（A2UI のメッセージ）に直す
// - 画面から届いた action を、catalog に照らして検査する
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {
  A2uiGenerator, CatalogConfig, ComponentPruningTransformer,
  RendererToAgentMessageProcessor, ExpressDecompiler, A2uiError,
} from '@a2ui/agent';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BASIC_ID = 'https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json';
const SHOP_ID = 'https://zunda.example/catalogs/shop/v2/catalog.json';
// 基本の catalog からは、この6つの部品だけを使わせる
const KEEP = ['Column', 'Row', 'List', 'Text', 'Image', 'Button'];

const gen = new A2uiGenerator([
  CatalogConfig.fromPath(path.join(HERE, 'catalogs/basic_catalog.json'), [new ComponentPruningTransformer(KEEP)]),
  CatalogConfig.fromPath(path.join(HERE, 'catalogs/shop_catalog.json'), []),
]);
const proc = gen.createProcessor({'1.0': {supportedCatalogIds: [BASIC_ID, SHOP_ID]}});

const ROLE = 'あなたはお店予約アプリ『ずんだ予約』（架空）のチャット窓口のエージェントです。利用者の頼みに、A2UI の画面で答えます。短い一言の文を添えてもかまいません。';
// 役目の1文 ＋ A2UI の書き方と catalog の部品一覧（@a2ui/agent が作る）
export const SYSTEM_PROMPT = `${ROLE}\n\n${proc.promptSnippet}`;

// 画面の状態。前の返事で作った画面を、次の返事が更新できるように持っておく
const state = proc.createState();

// Claude の返事を、添えた文（texts）と画面の JSON（messages）に分ける。
// 書き方の誤りは A2uiError で投げられる（そのときは state に積まれない）
export function parseReply(result) {
  const parts = proc.parseResponse(result, {state});
  return {
    texts: parts.filter(p => p.type === 'text').map(p => p.text),
    messages: parts.filter(p => p.type === 'a2ui').flatMap(p => p.a2ui),
  };
}
export {A2uiError};

// 画面の JSON を、プロンプトに載せるための Express の文に戻す（前に出した画面を Claude に見せる）
const dec = new ExpressDecompiler(proc.catalogs, '1.0');
export function toExpress(messages) {
  return dec.wrap([{type: 'a2ui', a2uiRaw: dec.decompile(messages), isFinal: true}]);
}

// 画面から届いた action を catalog に照らして検査する。形がおかしければ投げる
const checker = new RendererToAgentMessageProcessor({catalogs: proc.catalogs, onAction: () => false});
export async function checkAction(message) {
  await checker.processMessage(message);
}
