import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { CONFIG } from '../src/config.js';
import { allDatasets } from '../src/data.js';
import { createDatabase, openEngine, signatureOf } from '../src/engine.js';
import { MODES, MODE_ORDER, isModeId, modeOf } from '../src/modes.js';
import { buildModeBank, buildQuestionBank } from '../src/questions.js';

let dir;
let engine;
let bank;

before(() => {
  dir = mkdtempSync(join(tmpdir(), 'query-rush-questions-'));
  const dbPath = join(dir, 'test.db');
  createDatabase(dbPath);
  engine = openEngine(dbPath);
  bank = buildQuestionBank(engine);
});

after(() => {
  engine.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('modes', () => {
  test('全モードが定義されている', () => {
    for (const id of [
      'filter',
      'advanced',
      'logic',
      'aggregate',
      'pipeline',
      'join',
      'window',
      'reverse',
      'master',
      'review',
    ]) {
      assert.ok(MODES[id], id);
      assert.equal(MODES[id].id, id);
    }
  });

  test('不明なモードは既定にフォールバックする', () => {
    assert.equal(isModeId('nope'), false);
    assert.equal(modeOf('nope').id, 'filter');
    assert.equal(modeOf('logic').id, 'logic');
  });

  test('モードごとに制限時間が設定されている', () => {
    for (const id of MODE_ORDER) {
      assert.ok(MODES[id].questionSeconds > 0, id);
    }
  });
});

describe('buildQuestionBank', () => {
  test('全モードで問題が生成される', () => {
    for (const id of MODE_ORDER) {
      assert.ok(bank[id].length > 0, `${id} に問題がない`);
    }
  });

  test('問題IDはモード内で一意', () => {
    for (const id of MODE_ORDER) {
      const ids = bank[id].map((q) => q.id);
      assert.equal(new Set(ids).size, ids.length, id);
    }
  });

  test('Master は他モードの問題をすべて含む', () => {
    const others = ['filter', 'advanced', 'logic', 'aggregate', 'pipeline', 'join', 'window']
      .flatMap((id) => bank[id].map((q) => q.id));
    const masterIds = new Set(bank.master.map((q) => q.id));
    for (const id of others) {
      assert.ok(masterIds.has(id), `${id} が Master に無い`);
    }
  });
});

describe('問題の生成条件', () => {
  test('表示は最大8行に収まる', () => {
    for (const id of MODE_ORDER) {
      for (const question of bank[id]) {
        assert.ok(question.before.length <= CONFIG.maxTableRows, `${question.id}: 前が多い`);
        assert.ok(question.after.length <= CONFIG.maxTableRows, `${question.id}: 後が多い`);
      }
    }
  });

  test('選択肢は4つ（正解1＋不正解3）', () => {
    for (const id of MODE_ORDER) {
      for (const question of bank[id]) {
        assert.equal(question.distractors.length, CONFIG.choiceCount - 1, question.id);
      }
    }
  });

  test('不正解は正解と同じIDでない', () => {
    for (const id of MODE_ORDER) {
      for (const question of bank[id]) {
        for (const distractor of question.distractors) {
          assert.notEqual(distractor.id, question.correct.id, question.id);
        }
      }
    }
  });

  test('解説が1行で用意されている', () => {
    for (const id of MODE_ORDER) {
      for (const question of bank[id]) {
        assert.equal(typeof question.explanation, 'string', question.id);
        assert.ok(question.explanation.length > 0, question.id);
        assert.ok(!question.explanation.includes('\n'), `${question.id}: 複数行`);
      }
    }
  });

  test('Filter は行が実際に減っている', () => {
    for (const question of bank.filter) {
      assert.ok(question.after.length < question.before.length, question.id);
      assert.ok(question.after.length > 0, question.id);
    }
  });

  test('Filter の正解は実際にその結果を生む', () => {
    for (const question of bank.filter) {
      const dataset = allDatasets().find((d) => d.id === question.datasetId);
      const result = engine.runWhere(dataset, question.correct.label);
      assert.equal(result.ok, true, question.id);
      assert.equal(
        signatureOf(result.rows, question.columns),
        signatureOf(question.after, question.columns),
        question.id,
      );
    }
  });

  test('Filter の不正解は正解と違う結果になる（一意性）', () => {
    for (const question of bank.filter) {
      const dataset = allDatasets().find((d) => d.id === question.datasetId);
      const signature = signatureOf(question.after, question.columns);
      for (const distractor of question.distractors) {
        const other = engine.runWhere(dataset, distractor.label);
        assert.equal(other.ok, true, `${question.id}: ${distractor.id}`);
        assert.notEqual(
          signatureOf(other.rows, question.columns),
          signature,
          `${question.id}: ${distractor.id} が正解と同じ結果`,
        );
      }
    }
  });

  test('Advanced は複合条件・IN・BETWEEN を含む', () => {
    const labels = bank.advanced.map((q) => q.correct.label).join(' ');
    assert.match(labels, /AND|OR/);
    assert.match(labels, /IN/);
    assert.match(labels, /BETWEEN/);
  });

  test('Advanced は LIKE または NULL 三値論理を含む', () => {
    const labels = bank.advanced.map((q) => q.correct.label).join(' ');
    assert.ok(/LIKE/.test(labels) || /IS NULL/.test(labels), labels);
  });

  test('Logic は CASE / COALESCE / NULLIF を含む', () => {
    const labels = bank.logic.map((q) => q.correct.label).join(' ');
    assert.match(labels, /CASE/);
    assert.match(labels, /COALESCE/);
    assert.match(labels, /NULLIF/);
  });

  test('Aggregate は GROUP BY と HAVING を含む', () => {
    const labels = bank.aggregate.map((q) => q.correct.label).join(' ');
    assert.match(labels, /GROUP BY/);
    assert.match(labels, /HAVING/);
  });

  test('Pipeline は CTE を含む', () => {
    for (const question of bank.pipeline) {
      assert.match(question.correct.label, /WITH/);
      assert.ok(question.stageCount > 0, question.id);
    }
  });

  test('Pipeline は段の中身を問題に含めない（答えが漏れない）', () => {
    for (const question of bank.pipeline) {
      // 段の条件や中間結果を持たせない。持たせるとそれが答えになる
      assert.equal(question.stages, undefined, `${question.id}: stages を持っている`);
      assert.equal(typeof question.stageCount, 'number', question.id);
    }
  });

  test('Pipeline は最終段で行が変わる（段を追う意味がある）', () => {
    for (const question of bank.pipeline) {
      const dataset = allDatasets().find((d) => d.id === question.datasetId);
      const pipeline = dataset.pipelines.find((p) => `${dataset.id}:${p.id}` === question.id);
      const result = engine.runPipeline(dataset, pipeline);
      const lastStage = result.stages[result.stages.length - 1];
      assert.notEqual(
        signatureOf(lastStage.rows, question.columns),
        signatureOf(result.rows, question.columns),
        `${question.id}: 中間結果と最終結果が同じ`,
      );
    }
  });

  test('Join は INNER JOIN / LEFT JOIN を含み、正解・不正解が実際の結合結果と一致する', () => {
    const labels = bank.join.map((q) => q.correct.label).join(' ');
    assert.match(labels, /INNER JOIN/);
    assert.match(labels, /LEFT JOIN/);
    assert.match(labels, /IS NULL/);
    for (const question of bank.join) {
      const dataset = allDatasets().find((d) => d.id === question.datasetId);
      assert.ok(question.sql, question.id);
      const correct = dataset.joins.find((j) => j.id === question.correct.id);
      const result = engine.runJoin(dataset, correct);
      assert.equal(result.ok, true, question.id);
      assert.equal(
        signatureOf(result.rows, question.columns),
        signatureOf(question.after, question.columns),
        question.id,
      );
      for (const distractor of question.distractors) {
        const other = engine.runJoin(dataset, dataset.joins.find((j) => j.id === distractor.id));
        assert.equal(other.ok, true, `${question.id}: ${distractor.id}`);
        assert.notEqual(
          signatureOf(other.rows, question.columns),
          signatureOf(question.after, question.columns),
          `${question.id}: ${distractor.id} が正解と同じ結果`,
        );
      }
    }
  });

  test('Join の境界: LEFT JOIN の不一致行と、ON 条件の不一致で消える行', () => {
    const dataset = allDatasets().find((d) => d.id === 'joins');
    const left = engine.runJoin(dataset, dataset.joins.find((j) => j.id === 'jn_left'));
    assert.equal(left.rows.length, 8);
    assert.equal(left.rows.filter((row) => row.customer === null).length, 2);
    const inner = engine.runJoin(dataset, dataset.joins.find((j) => j.id === 'jn_inner'));
    assert.equal(inner.rows.length, 6);
    assert.equal(inner.rows.some((row) => row.customer === null), false);
    // ON に書いた列の値が一致しない行は、LEFT JOIN でも消える
    const leftNull = engine.runJoin(dataset, dataset.joins.find((j) => j.id === 'jn_left_null'));
    assert.deepEqual(leftNull.rows.map((row) => row.order_id), [6, 8]);
    // WHERE 条件で NULL を絞る LEFT JOIN は、一致しなかった行だけが残る
    assert.match(
      bank.join.map((q) => q.correct.label).join(' '),
      /LEFT JOIN[\s\S]*IS NULL/,
    );
  });

  test('Window は ROW_NUMBER / RANK / DENSE_RANK / LAG / フレーム集計を含み、結果が一致する', () => {
    const labels = bank.window.map((q) => q.correct.label).join(' ');
    for (const keyword of ['ROW_NUMBER', 'RANK()', 'DENSE_RANK', 'LAG', 'ROWS BETWEEN', 'RANGE BETWEEN', 'COUNT(*)', 'MAX']) {
      assert.ok(labels.includes(keyword), keyword);
    }
    for (const question of bank.window) {
      const dataset = allDatasets().find((d) => d.id === question.datasetId);
      assert.ok(question.sql, question.id);
      const correct = dataset.windows.find((w) => w.id === question.correct.id);
      const result = engine.runWindow(dataset, correct);
      assert.equal(result.ok, true, question.id);
      assert.equal(
        signatureOf(result.rows, question.columns),
        signatureOf(question.after, question.columns),
        question.id,
      );
      for (const distractor of question.distractors) {
        const other = engine.runWindow(dataset, dataset.windows.find((w) => w.id === distractor.id));
        assert.equal(other.ok, true, `${question.id}: ${distractor.id}`);
        assert.notEqual(
          signatureOf(other.rows, question.columns),
          signatureOf(question.after, question.columns),
          `${question.id}: ${distractor.id} が正解と同じ結果`,
        );
      }
    }
  });

  test('Window の境界: 同順位・パーティション先頭・ROWS と RANGE の差', () => {
    const dataset = allDatasets().find((d) => d.id === 'window_scores');
    const run = (id) => engine.runWindow(dataset, dataset.windows.find((w) => w.id === id)).rows;
    const byName = (rows, name) => rows.find((row) => row.name === name);
    // ROW_NUMBER は同順位でも別の番号
    const number = run('wn_row_number_part');
    assert.equal(byName(number, '田中').rnk, 1);
    assert.equal(byName(number, '佐藤').rnk, 2);
    // RANK は同順位を同じにして番号を飛ばす
    const rank = run('wn_rank_part');
    assert.equal(byName(rank, '田中').rnk, 1);
    assert.equal(byName(rank, '佐藤').rnk, 1);
    assert.equal(byName(rank, '鈴木').rnk, 3);
    // DENSE_RANK は同順位を同じにして番号を詰める
    const dense = run('wn_dense_part');
    assert.equal(byName(dense, '田中').rnk, 1);
    assert.equal(byName(dense, '佐藤').rnk, 1);
    assert.equal(byName(dense, '鈴木').rnk, 2);
    // LAG はパーティション先頭で NULL
    const lag = run('wn_lag_part');
    assert.equal(byName(lag, '田中').rnk, null);
    assert.equal(byName(lag, '佐藤').rnk, 80);
    assert.equal(byName(lag, '高橋').rnk, null);
    // ROWS は同値でも行ごとに進み、RANGE は同じ ORDER BY 値の行をまとめる
    const rows = run('wn_sum_rows');
    assert.equal(byName(rows, '田中').rnk, 80);
    assert.equal(byName(rows, '佐藤').rnk, 160);
    const range = run('wn_sum_range');
    assert.equal(byName(range, '田中').rnk, 160);
    assert.equal(byName(range, '佐藤').rnk, 160);
    // パーティションごとの集計は他部署の行を混ぜない
    const total = run('wn_sum_total');
    assert.equal(byName(total, '田中').rnk, 220);
    assert.equal(total.filter((row) => row.dept === 'dev').every((row) => row.rnk === 250), true);
  });

  test('Reverse は7ベースモードすべてから作られ、SQL・結果表・元問題の参照を持つ', () => {
    assert.ok(bank.reverse.length > 0);
    const sourceModes = new Set(bank.reverse.map((q) => q.sourceMode));
    for (const id of ['filter', 'advanced', 'logic', 'aggregate', 'pipeline', 'join', 'window']) {
      assert.ok(sourceModes.has(id), `${id} の逆方向問題がない`);
    }
    const sourceById = new Map(
      ['filter', 'advanced', 'logic', 'aggregate', 'pipeline', 'join', 'window'].flatMap((id) =>
        bank[id].map((q) => [q.id, q]),
      ),
    );
    for (const question of bank.reverse) {
      assert.equal(question.mode, 'reverse', question.id);
      assert.equal(question.id, `reverse:${question.sourceId}`, question.id);
      assert.ok(question.sql, question.id);
      assert.equal(question.showBefore, false, question.id);
      assert.equal(question.before.length, 0, question.id);
      assert.deepEqual(question.correct.rows, question.after, question.id);
      assert.ok(question.correct.label.startsWith('table:'), question.id);
      const source = sourceById.get(question.sourceId);
      assert.ok(source, `${question.id} の元問題がない`);
      assert.equal(question.sourceMode, source.mode, question.id);
      assert.deepEqual(question.correct.rows, source.after, question.id);
      assert.equal(question.sourceId, source.id, question.id);
      // 不正解の表は正解の表と結果が違う
      for (const distractor of question.distractors) {
        assert.ok(Array.isArray(distractor.rows), question.id);
        assert.ok(Array.isArray(distractor.columns), question.id);
        assert.notEqual(
          JSON.stringify({ c: distractor.columns, r: distractor.rows }),
          JSON.stringify({ c: question.columns, r: question.after }),
          `${question.id}: ${distractor.id}`,
        );
      }
    }
  });

  test('カテゴリが設定されている（#16）', () => {
    for (const id of MODE_ORDER) {
      for (const question of bank[id]) {
        assert.ok(question.category, question.id);
      }
    }
  });
});

describe('buildModeBank', () => {
  test('不明なモードは例外', () => {
    assert.throws(() => buildModeBank(engine, 'nope'), /不明なモード/);
  });

  test('Filter は4データセットから作られる', () => {
    const datasets = new Set(bank.filter.map((q) => q.datasetId));
    assert.ok(datasets.size >= 4);
  });
});

describe('engine', () => {
  test('読み取り専用で開くので書き込みできない', () => {
    const ro = new DatabaseSync(join(dir, 'test.db'), { readOnly: true });
    assert.throws(() => ro.exec("INSERT INTO menu (name) VALUES ('x')"), /readonly|read-only/i);
    ro.close();
  });

  test('危険な式は実行前に拒否する', () => {
    const dataset = allDatasets().find((d) => d.id === 'menu');
    for (const where of [
      'price > 1000; DROP TABLE menu',
      'price > 1000 -- x',
      'unknown_col > 1',
      'EVIL(price) > 1',
    ]) {
      const result = engine.runWhere(dataset, where);
      assert.equal(result.ok, false, where);
      assert.ok(result.error, where);
    }
  });

  test('前後差分を返す', () => {
    const dataset = allDatasets().find((d) => d.id === 'menu');
    const before = engine.baseRows(dataset);
    const after = engine.runWhere(dataset, "status = 'returned'").rows;
    const diff = engine.diffRows(before, after);
    assert.deepEqual(diff.kept, after.map((r) => r.id));
    assert.equal(diff.kept.length + diff.removed.length, before.length);
  });

  test('集計クエリを実行できる', () => {
    const dataset = allDatasets().find((d) => d.id === 'sales');
    const result = engine.runAggregate(dataset, dataset.aggregates[0]);
    assert.equal(result.ok, true);
    assert.ok(result.rows.length > 0);
    assert.ok(result.columns.includes('件数'));
  });

  test('危険な集計式は拒否する', () => {
    const dataset = allDatasets().find((d) => d.id === 'sales');
    assert.throws(
      () => engine.runAggregate(dataset, {
        groupBy: 'category',
        select: [{ expr: 'EVIL(amount)', as: 'x' }],
      }),
      /許可されていない集計式/,
    );
  });

  test('パイプラインを実行して中間段を返す', () => {
    const dataset = allDatasets().find((d) => d.id === 'members');
    const result = engine.runPipeline(dataset, dataset.pipelines[0]);
    assert.equal(result.ok, true);
    assert.ok(result.stages.length > 0);
    assert.ok(result.rows.length > 0);
  });

  test('パイプラインの段の条件は累積で効く', () => {
    const dataset = allDatasets().find((d) => d.id === 'members');
    const pipeline = dataset.pipelines.find((p) => p.id === 'mb_cte_two_step');
    const result = engine.runPipeline(dataset, pipeline);
    assert.equal(result.ok, true);
    // 2段目は1段目の結果を引き継ぐ（active = 1 の行だけが対象）
    const stage2 = result.stages[1];
    assert.ok(stage2.rows.every((row) => row.active === 1), '1段目の条件が引き継がれていない');
    assert.ok(stage2.rows.every((row) => row.score >= 70), '2段目の条件が効いていない');
    // 最終段はさらに絞られる
    assert.ok(result.rows.length < stage2.rows.length, '最終段で行が減っていない');
    assert.ok(result.rows.every((row) => row.plan === 'pro'), '最終条件が効いていない');
  });

  test('取得上限を超えたら打ち切る', () => {
    const bigPath = join(dir, 'big.db');
    createDatabase(bigPath);
    const writable = new DatabaseSync(bigPath);
    writable.exec(
      `WITH RECURSIVE seq(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM seq WHERE n < 150)
       INSERT INTO menu (name, price, list_price, status, stock)
       SELECT '追加' || n, 100, 100, 'served', 1 FROM seq`,
    );
    writable.close();

    const bigEngine = openEngine(bigPath);
    try {
      const dataset = allDatasets().find((d) => d.id === 'menu');
      const result = bigEngine.runWhere(dataset, 'price > 0');
      assert.equal(result.truncated, true);
      assert.equal(result.ok, false);
      assert.ok(result.rows.length <= CONFIG.maxRows);
    } finally {
      bigEngine.close();
    }
  });
});
