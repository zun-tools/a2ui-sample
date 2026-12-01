// Claude を `claude -p`（Claude Code の非対話モード）で1回呼び、返事の文を返す。
// 道具は使わせない（--tools ""）・1ターンで終える（--max-turns 1）。頼みの文は標準入力で渡す。
// 環境変数 CLAUDE_CMD で呼ぶ命令を差し替えられる（例: 決まった返事を返すテスト用の命令）。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';

const [CMD, ...CMD_ARGS] = (process.env.CLAUDE_CMD || 'claude').split(' ').filter(Boolean);
const TIMEOUT_MS = 5 * 60 * 1000;

export function askClaude({system, prompt}) {
  // 空の作業フォルダで呼ぶ（このリポの中のファイルを Claude に読み込ませないため）
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'a2ui-sample-'));
  const args = [...CMD_ARGS, '-p', '--output-format', 'json', '--tools', '', '--max-turns', '1', '--system-prompt', system];
  return new Promise((resolve, reject) => {
    const child = spawn(CMD, args, {cwd});
    const out = [], err = [];
    child.stdout.on('data', d => out.push(d));
    child.stderr.on('data', d => err.push(d));
    const timer = setTimeout(() => child.kill(), TIMEOUT_MS);
    child.on('error', e => { clearTimeout(timer); reject(e); });
    child.on('close', code => {
      clearTimeout(timer);
      fs.rmSync(cwd, {recursive: true, force: true});
      const raw = Buffer.concat(out).toString();
      try {
        const res = JSON.parse(raw);
        if (res.is_error) throw new Error(res.result || 'is_error');
        resolve(res.result || '');
      } catch (e) {
        reject(new Error(`claude -p failed (exit ${code}): ${e.message}\n${Buffer.concat(err).toString()}`));
      }
    });
    child.stdin.end(prompt);
  });
}
