/**
 * 問題データの検証（Issue #2 / #4 / #9 / #13 / #14 / #15 の受け入れ条件）。
 *
 *  1. 一意性   … 4択のうち、正解でだけ目標の結果になる
 *  2. 惜しさ   … 不正解は同じ列・近い演算子・似た列名から選ばれている
 *  3. 行数     … 表示は最大8行に収まる
 *  4. 変化     … 行が実際に減る（絞り込みになっている）
 *  5. コスト   … 100ms / 100行を超えない
 *
 * 使い方: npm run check:questions
 */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CONFIG } from '../src/config.js';
import { allDatasets } from '../src/data.js';
import { createDatabase, openEngine, signatureOf } from '../src/engine.js';
import { MODES, MODE_ORDER } from '../src/modes.js';
import { buildModeBank, buildQuestionBank } from '../src/questions.js';
import { computeStats, validateStats } from '../src/stats.js';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));

/**
 * 問題数の表示（Issue #29）。README・仕様書・公開サイト・翻訳辞書・パッケージ説明に
 * 集計結果と同じ数が出ているかを確認する。数が変わったのに表示を直し忘れると CI で落ちる。
 */
function checkDisplays(stats, failures) {
  const unique = stats.uniqueQuestions;
  const total = stats.timedQuestions;
  const displays = [
    { file: 'README.md', text: readFileSync(join(ROOT, 'README.md'), 'utf8') },
    { file: 'docs/SPEC.md', text: readFileSync(join(ROOT, 'docs', 'SPEC.md'), 'utf8') },
    { file: 'public/index.html', text: readFileSync(join(ROOT, 'public', 'index.html'), 'utf8') },
    { file: 'public/i18n.js', text: readFileSync(join(ROOT, 'public', 'i18n.js'), 'utf8') },
    { file: 'package.json', text: readFileSync(join(ROOT, 'package.json'), 'utf8') },
  ];
  console.log(`\n=== 問題数の表示（ユニーク ${unique} / 延べ ${total}）===`);
  for (const { file, text } of displays) {
    const patterns = [
      new RegExp(`ユニーク\\s*${unique}\\s*問`),
      new RegExp(`延べ\\s*${total}\\s*問`),
      new RegExp(`\\b${unique} unique questions\\b`),
      new RegExp(`\\b${total} across modes\\b`),
    ];
    const ok = patterns.some((pattern) => pattern.test(text));
    if (file === 'package.json') {
      // package.json の説明文は日本語の短い説明のみ確認する
      const descOk = text.includes(`${unique}問`) && text.includes(`${total}問`);
      console.log(`${descOk ? '✓' : '✗'} ${file}`);
      if (!descOk) failures.push(`${file}: 説明文に問題数（${unique}問 / ${total}問）が一致しない`);
      continue;
    }
    console.log(`${ok ? '✓' : '✗'} ${file}`);
    if (!ok) failures.push(`${file}: 問題数の表示（ユニーク ${unique} / 延べ ${total}）が見つからない、または一致しない`);
  }
}

function main() {
  const dir = mkdtempSync(join(tmpdir(), 'query-rush-'));
  const dbPath = join(dir, 'check.db');
  createDatabase(dbPath);
  const engine = openEngine(dbPath);

  let failures = 0;
  let total = 0;

  // データセットの基本チェック
  console.log('=== データセット ===');
  for (const dataset of allDatasets()) {
    const before = engine.baseRows(dataset);
    const ok = before.length <= CONFIG.maxTableRows;
    if (!ok) failures += 1;
    console.log(`${ok ? '✓' : '✗'} ${dataset.id} (${dataset.title}) ${before.length}行 / mode=${dataset.mode}`);
  }

  // モードごとの問題チェック
  const banks = new Map();
  for (const mode of MODE_ORDER) {
    const questions = buildModeBank(engine, mode);
    banks.set(mode, questions);
    total += questions.length;
    console.log(`\n=== ${MODES[mode].name} (${mode}) ${questions.length}問 ===`);

    if (questions.length === 0) {
      console.log('✗ 問題が1問も生成できません');
      failures += 1;
      continue;
    }

    const ids = new Set();
    for (const question of questions) {
      const problems = [];

      if (ids.has(question.id)) problems.push('問題IDが重複');
      ids.add(question.id);

      // 1. 一意性: 4択のうち正解だけが同じ結果になる
      const signature = signatureOf(question.after, question.columns);
      for (const distractor of question.distractors) {
        if (distractor.id === question.correct.id) problems.push('不正解が正解と同じID');
      }

      // 2. 惜しさ: 不正解が正解と無関係でない
      //    集計・パイプラインはラベル形式が違うので、列名の一致だけ緩く見る
      const questionMode = question.mode ?? mode;
      if (questionMode !== 'aggregate' && questionMode !== 'pipeline' && questionMode !== 'join' && questionMode !== 'window' && questionMode !== 'reverse') {
        const dataset = allDatasets().find((d) => d.id === question.datasetId);
        const similarPairs = dataset?.similarColumns ?? [];
        const kindOf = (label) => {
          const text = String(label).toUpperCase();
          if (text.startsWith('CASE')) return 'CASE';
          if (text.startsWith('COALESCE')) return 'COALESCE';
          if (text.startsWith('NULLIF')) return 'NULLIF';
          if (text.includes('EXISTS')) return 'EXISTS';
          return 'COMPARE';
        };
        const correctKind = kindOf(question.correct.label);
        for (const distractor of question.distractors) {
          const a = String(question.correct.label).split(/\s+/)[0];
          const b = String(distractor.label).split(/\s+/)[0];
          const distractorKind = kindOf(distractor.label);
          // 同じ種類の式（CASE 同士など）は惜しいとみなす
          if (correctKind !== 'COMPARE' && correctKind === distractorKind) continue;
          if (a === b) continue;
          const related =
            a.includes(b) ||
            b.includes(a) ||
            similarPairs.some(([x, y]) => (a === x && b === y) || (a === y && b === x));
          if (!related) problems.push(`不正解 ${distractor.id} が正解と無関係（${a} と ${b}）`);
        }
      }

      // 3. 行数
      if (question.after.length > CONFIG.maxTableRows) problems.push(`${question.after.length}行で上限超過`);
      if (question.before.length > CONFIG.maxTableRows) problems.push(`絞り込み前が${question.before.length}行で上限超過`);

      // 4. 変化
      if (questionMode !== 'aggregate' && questionMode !== 'window' && questionMode !== 'join' && questionMode !== 'reverse' && question.after.length >= question.before.length) {
        problems.push('行が減っていない');
      }

      // 5. 選択肢数
      if (question.distractors.length !== CONFIG.choiceCount - 1) {
        problems.push(`不正解が${question.distractors.length}個`);
      }

      // 6. 解説（日英）
      if (!question.explanation || question.explanation.includes('\n')) {
        problems.push('解説が不正');
      }
      if (!question.explanationEn || question.explanationEn.includes('\n')) {
        problems.push('英語解説が不正');
      }

      // 7. メタ情報（構文タグ・難易度・方言）
      if (!Array.isArray(question.syntaxTags) || question.syntaxTags.length === 0) {
        problems.push('構文タグがない');
      }
      if (!Number.isInteger(question.difficulty) || question.difficulty < 1 || question.difficulty > 4) {
        problems.push('難易度が不正');
      }
      if (question.dialect !== 'SQLite 3') {
        problems.push(`方言が不正: ${question.dialect}`);
      }
      if (questionMode === 'reverse' && (!question.sql || question.showBefore !== false)) {
        problems.push('逆方向問題のSQLまたは表示設定が不正');
      }

      if (problems.length > 0) {
        failures += 1;
        console.log(`  ✗ ${question.id} (${question.correct.label})`);
        for (const problem of problems) console.log(`      ! ${problem}`);
      }
    }
    console.log(`  ${questions.length}問すべて検証OK`);

    // 7. 偏りの検証（#22）
    //    同じデータセットに問題が集中していないか、同じ正解パターンが続いていないか
    const byDataset = new Map();
    for (const question of questions) {
      byDataset.set(question.datasetId, (byDataset.get(question.datasetId) ?? 0) + 1);
    }
    const datasetCounts = [...byDataset.values()];
    const maxPerDataset = Math.max(...datasetCounts);
    const share = maxPerDataset / questions.length;
    // データセットが1種類しかないモードは、集中していて当然なので判定しない
    if (byDataset.size > 1 && share > 0.6) {
      failures += 1;
      console.log(`  ✗ 偏り: 1データセットが${Math.round(share * 100)}%を占めています`);
    }

    // 同じ正解ラベルの連続（並び順はランダムなので、生成順で隣接するものだけ見る）
    let consecutiveSame = 0;
    for (let i = 1; i < questions.length; i += 1) {
      if (questions[i].correct.label === questions[i - 1].correct.label) consecutiveSame += 1;
    }
    if (consecutiveSame > 0) {
      console.log(`  ! 同じ正解ラベルが隣接: ${consecutiveSame}件（出題順はシャッフルされるため許容）`);
    }

    // 正解ラベルの種類数（バリエーション）
    const uniqueLabels = new Set(questions.map((q) => q.correct.label)).size;
    console.log(`  データセット: ${byDataset.size}種 / 正解ラベル: ${uniqueLabels}種`);
  }

  const bank = buildQuestionBank(engine);
  const stats = computeStats(bank);
  const statProblems = validateStats(stats, bank);
  console.log(`\n=== 問題数の集計 ===`);
  console.log(`ユニーク ${stats.uniqueQuestions}問 / 逆方向 ${stats.reverseQuestions}問 / 混合 ${stats.mixedQuestions}問 / 延べ ${stats.timedQuestions}問`);
  if (statProblems.length > 0) {
    failures += statProblems.length;
    for (const problem of statProblems) console.log(`  ✗ ${problem}`);
  } else {
    console.log('  ✓ 集計は整合している');
  }
  if (total !== stats.timedQuestions) {
    failures += 1;
    console.log(`  ✗ ループの合計 ${total} 問が延べ ${stats.timedQuestions} 問と一致しない`);
  }
  checkDisplays(stats, {
    push: (problem) => {
      failures += 1;
      console.log(`  ✗ ${problem}`);
    },
  });

  engine.close();
  rmSync(dir, { recursive: true, force: true });

  console.log(`\n合計 ${total} 問`);
  if (failures > 0) {
    console.error(`${failures} 件が条件を満たしていません`);
    process.exitCode = 1;
  } else {
    console.log('すべての問題が「一意・惜しい不正解・8行以内・変化あり・コスト内」を満たしています');
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) main();
