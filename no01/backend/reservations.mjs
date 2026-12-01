// 予約の処理（簡易）。店と空き時間は手書きの台帳（data/*.json）を読み、予約はメモリに持つだけ。
// 予約が入った時間は台帳から外す。サーバーを止めると予約は消え、台帳は元に戻る。架空の店・架空の予約です。
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const DATA = path.join(path.dirname(fileURLToPath(import.meta.url)), 'data');
const read = f => fs.readFileSync(path.join(DATA, f), 'utf8').trimEnd();

export const shops = JSON.parse(read('shops.json'));
const slots = JSON.parse(read('slots.json'));   // 店 → 日付 → 人数 → 空いている時間
const reservations = [];

// プロンプトに載せる台帳（予約で埋まった時間は消えている）
export const ledger = () => ({
  shops: read('shops.json'),
  slots: JSON.stringify(slots),
  reviews: read('reviews.json'),
  calendar: read('calendar.txt'),
});

// 予約を1件入れる。空いていれば予約番号を返し、その時間を台帳から外す
export function book({shopId, date, people, time}) {
  const times = slots[shopId]?.[date]?.[String(people)];
  if (!times || !times.includes(time)) return {ok: false};
  times.splice(times.indexOf(time), 1);
  const [, mm, dd] = String(date).split('-');
  const number = `ZY-${mm}${dd}-${String(reservations.length + 1).padStart(3, '0')}`;
  const shop = shops.find(s => s.id === shopId);
  reservations.push({number, shopId, shopName: shop?.name, date, people: String(people), time});
  console.log('予約を受け付けた', reservations.at(-1));
  return {ok: true, number};
}
