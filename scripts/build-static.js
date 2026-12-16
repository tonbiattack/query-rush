/**
 * 静的ビルド（Issue #8）。
 *
 * SQLiteによる問題生成・一意性検証をビルド時に実行し、
 * 検証済みの問題を静的JSONへ出力する。これにより GitHub Pages のような
 * 静的ホスティングでもサーバー無しで遊べる。
 *
 * 出力:
 *   dist/index.html
 *   dist/styles.css
 *   dist/app.js
 *   dist/records.js
 *   dist/questions.json   … 検証済みの問題バンク
 *
 * 使い方: npm run build
 */
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG } from '../src/config.js';
import { createDatabase, openEngine } from '../src/engine.js';
import { MODES, MODE_ORDER, modeList } from '../src/modes.js';
import { buildQuestionBank } from '../src/questions.js';
import { computeStats, validateStats } from '../src/stats.js';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const DIST = join(ROOT, 'dist');
const PUBLIC = join(ROOT, 'public');

function main() {
  // 1. 問題を生成して検証する（ビルド時にSQLiteを実行）
  const tempDir = mkdtempSync(join(tmpdir(), 'query-rush-build-'));
  const dbPath = createDatabase(join(tempDir, 'build.db'));
  const engine = openEngine(dbPath);
  const bank = buildQuestionBank(engine);
  engine.close();

  const total = Object.values(bank).reduce((sum, list) => sum + list.length, 0);
  if (total === 0) throw new Error('問題を1問も生成できませんでした');

  // 問題数の表示（サイト・README・CI）を同じ集計から作る（Issue #29）
  const stats = computeStats(bank);
  const statProblems = validateStats(stats, bank);
  if (statProblems.length > 0) throw new Error(`問題数の集計が不正です: ${statProblems.join(' / ')}`);

  // 2. 静的JSONへ書き出す
  //    クライアントが必要とする情報だけに絞る（正解IDは含めるが、
  //    それは4択の判定に必要なため。チート防止はMVPの範囲外）
  const payload = {
    version: 1,
    builtAt: new Date().toISOString(),
    config: {
      timeAttackSeconds: CONFIG.timeAttackSeconds,
      basePoints: CONFIG.basePoints,
      speedBonusMax: CONFIG.speedBonusMax,
      streakStep: CONFIG.streakStep,
      streakBonusMax: CONFIG.streakBonusMax,
      revealSeconds: CONFIG.revealSeconds,
      maxTableRows: CONFIG.maxTableRows,
      choiceCount: CONFIG.choiceCount,
    },
    stats,
    modes: modeList().map((mode) => ({
      id: mode.id,
      name: mode.name,
      short: mode.short,
      description: mode.description,
      descriptionEn: mode.descriptionEn ?? mode.description,
      questionSeconds: mode.questionSeconds,
      tone: mode.tone,
      kind: mode.kind,
      untimed: mode.untimed === true,
      questionCount: bank[mode.id]?.length ?? 0,
    })),
    questions: Object.fromEntries(
      MODE_ORDER.map((id) => [
        id,
        bank[id].map((question) => ({
          id: question.id,
          datasetId: question.datasetId,
          mode: question.mode,
          category: question.category,
          title: question.title,
          columns: question.columns,
          beforeColumns: question.beforeColumns ?? question.columns,
          before: question.before,
          after: question.after,
          diff: question.diff,
          /** 段の数だけを渡す（段の中身は答えになるので渡さない） */
          stageCount: question.stageCount ?? 0,
          showBefore: question.showBefore ?? true,
          correct: question.correct,
          distractors: question.distractors,
          /** 誤答時に「その選択肢だとどうなったか」を見せるためのデータ（#23） */
          distractorPreviews: question.distractorPreviews ?? {},
          explanation: question.explanation,
          /** 逆方向モードの SQL と結果テーブル（#27） */
          sql: question.sql ?? null,
          syntaxTags: question.syntaxTags ?? [],
          difficulty: question.difficulty ?? 2,
          dialect: question.dialect ?? 'SQLite 3',
          sourceId: question.sourceId ?? null,
          sourceMode: question.sourceMode ?? null,
          explanationEn: question.explanationEn ?? null,
        })),
      ]),
    ),
  };

  rmSync(DIST, { recursive: true, force: true });
  mkdirSync(DIST, { recursive: true });

  // 3. 静的ファイルをコピー
  for (const file of [
    'index.html',
    'styles.css',
    'app.js',
    'records.js',
    'engine.js',
    'format.js',
    'explain.js',
    'i18n.js',
    'favicon.ico',
    'favicon.svg',
    'favicon-16x16.png',
    'favicon-32x32.png',
    'apple-touch-icon.png',
    'icon-192.png',
    'icon-512.png',
    'og-image.png',
    'site.webmanifest',
  ]) {
    cpSync(join(PUBLIC, file), join(DIST, file));
  }

  writeFileSync(join(DIST, 'questions.json'), JSON.stringify(payload), 'utf8');

  // 4. GitHub Pages 用の .nojekyll（_ で始まるファイルを無視させない）
  writeFileSync(join(DIST, '.nojekyll'), '', 'utf8');

  console.log(`ビルド完了: ${DIST}`);
  console.log(`  問題数: ${total}（ユニーク ${stats.uniqueQuestions} / 逆方向 ${stats.reverseQuestions} / 混合 ${stats.mixedQuestions} / 延べ ${stats.timedQuestions}）`);
  for (const id of MODE_ORDER) {
    console.log(`    ${MODES[id].name}: ${bank[id].length}問`);
  }
}

main();
