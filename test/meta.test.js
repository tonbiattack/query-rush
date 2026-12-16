import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDatabase, openEngine, signatureOf } from '../src/engine.js';
import { MODES, MODE_ORDER } from '../src/modes.js';
import { buildModeBank, buildQuestionBank } from '../src/questions.js';
import {
  SQL_DIALECT,
  DIFFICULTY_LABELS,
  buildReverseQuestion,
  difficultyOf,
  englishExplanation,
  syntaxTagsOf,
} from '../src/meta.js';

let dir;
let engine;
let bank;

before(() => {
  dir = mkdtempSync(join(tmpdir(), 'query-rush-meta-'));
  const dbPath = join(dir, 'test.db');
  createDatabase(dbPath);
  engine = openEngine(dbPath);
  bank = buildQuestionBank(engine);
});

after(() => {
  engine.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('syntaxTagsOf', () => {
  test('モードに応じて JOIN / WINDOW のタグが付く', () => {
    assert.ok(syntaxTagsOf('o.id = c.id', 'join').includes('JOIN'));
    assert.ok(syntaxTagsOf('ROW_NUMBER() OVER ()', 'window').includes('WINDOW'));
    assert.deepEqual(syntaxTagsOf('price > 1000', 'filter'), ['>']);
  });

  test('JOIN の種類・ON・NULL を区別する', () => {
    const tags = syntaxTagsOf('LEFT JOIN x ON a.id = x.id WHERE x.id IS NULL', 'join');
    for (const tag of ['JOIN', 'LEFT JOIN', 'ON', 'NULL', 'WHERE']) {
      assert.ok(tags.includes(tag), tag);
    }
    assert.ok(!tags.includes('INNER JOIN'));
    assert.ok(!tags.includes('IS NULL'));
  });

  test('ウィンドウ関数とフレームを検出する', () => {
    const tags = syntaxTagsOf(
      'SUM(score) OVER (PARTITION BY dept ORDER BY id ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)',
      'window',
    );
    for (const tag of ['WINDOW', 'SUM', 'OVER', 'PARTITION BY', 'ORDER BY', 'ROWS FRAME']) {
      assert.ok(tags.includes(tag), tag);
    }
    assert.ok(!tags.includes('RANGE FRAME'));
  });

  test('比較演算子の境界を区別する（>= は > にしない）', () => {
    assert.deepEqual(syntaxTagsOf('price >= 1000', 'filter'), ['>=']);
    assert.deepEqual(syntaxTagsOf('price > 1000', 'filter'), ['>']);
    assert.deepEqual(syntaxTagsOf('price <= 1000', 'filter'), ['<=']);
    assert.deepEqual(syntaxTagsOf('price < 1000', 'filter'), ['<']);
    assert.deepEqual(syntaxTagsOf('status != \'x\'', 'filter'), ['!=']);
  });

  test('空や不正な値でも落ちない', () => {
    assert.deepEqual(syntaxTagsOf('', 'filter'), []);
    assert.deepEqual(syntaxTagsOf(null, 'filter'), []);
    assert.deepEqual(syntaxTagsOf(undefined, undefined), []);
  });
});

describe('difficultyOf', () => {
  test('1〜4 の整数で、ラベルが4段階ぶんある', () => {
    assert.equal(DIFFICULTY_LABELS.length, 5);
    for (const mode of MODE_ORDER) {
      for (const question of bank[mode]) {
        assert.ok(Number.isInteger(question.difficulty), question.id);
        assert.ok(question.difficulty >= 1 && question.difficulty <= 4, question.id);
      }
    }
  });

  test('LEFT JOIN・WITH・フレームは難易度が上がる', () => {
    assert.ok(difficultyOf('LEFT JOIN x ON a = b', 'join') >= 3);
    assert.ok(difficultyOf('WITH c AS (a = 1) SELECT * FROM c', 'pipeline') >= 3);
    assert.ok(difficultyOf('SUM(x) OVER (RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)', 'window') >= 3);
    assert.equal(difficultyOf('price > 1000', 'filter'), 1);
  });
});

describe('englishExplanation', () => {
  test('全モードの問題に英語解説があり、日本語と別の文字列になる', () => {
    for (const mode of MODE_ORDER) {
      for (const question of bank[mode]) {
        assert.equal(typeof question.explanationEn, 'string', question.id);
        assert.ok(question.explanationEn.length > 0, question.id);
        assert.ok(/[A-Za-z]/.test(question.explanationEn), question.id);
        assert.notEqual(question.explanationEn, question.explanation, question.id);
      }
    }
  });

  test('代表的な構文で因果が分かる説明を返す', () => {
    assert.match(englishExplanation({ mode: 'join', sql: 'a LEFT JOIN b ON a.id = b.id', after: [] }), /LEFT JOIN/);
    assert.match(englishExplanation({ mode: 'window', sql: 'ROW_NUMBER() OVER (ORDER BY score)', after: [] }), /ties|ROW_NUMBER/);
    assert.match(englishExplanation({ mode: 'logic', sql: "CASE WHEN x > 1 THEN 'a' END", after: [] }), /CASE/);
    assert.match(englishExplanation({ mode: 'filter', correct: { label: 'price > 10' }, after: [] }), /boundary|excluded/i);
  });
});

describe('問題メタ情報', () => {
  test('全問題に方言・構文タグ・難易度が付く', () => {
    for (const mode of MODE_ORDER) {
      for (const question of bank[mode]) {
        assert.equal(question.dialect, SQL_DIALECT, question.id);
        assert.ok(Array.isArray(question.syntaxTags), question.id);
        assert.ok(question.syntaxTags.length > 0, `${question.id} ${question.correct?.label}`);
        assert.ok(Number.isInteger(question.difficulty), question.id);
      }
    }
  });
});

describe('buildReverseQuestion', () => {
  test('逆方向問題は正解1つ・不正解3つの結果テーブルを持ち、結果が互いに一意', () => {
    for (const id of ['filter', 'advanced', 'logic', 'aggregate', 'pipeline', 'join', 'window']) {
      const reverseQuestions = buildModeBank(engine, id)
        .map((question) => buildReverseQuestion(question))
        .filter(Boolean);
      assert.ok(reverseQuestions.length > 0, id);
      for (const reverse of reverseQuestions) {
        assert.deepEqual(reverse.before, [], reverse.id);
        assert.equal(reverse.showBefore, false, reverse.id);
        assert.ok(reverse.sql && reverse.sql.length > 0, reverse.id);
        assert.equal(reverse.choices?.length ?? reverse.distractors.length + 1, 4, reverse.id);

        const signatures = new Set([JSON.stringify({ c: reverse.columns, r: reverse.correct.rows })]);
        for (const distractor of reverse.distractors) {
          const signature = JSON.stringify({ c: distractor.columns, r: distractor.rows });
          assert.ok(!signatures.has(signature), `${reverse.id} の不正解 ${distractor.id} が正解と同じ結果`);
          signatures.add(signature);
        }
      }
    }
  });

  test('id は元問題から作られ、sourceMode と sourceId で元問題を辿れる', () => {
    const base = bank.filter[0];
    const reverse = buildReverseQuestion(base);
    assert.equal(reverse.id, `reverse:${base.id}`);
    assert.equal(reverse.sourceId, base.id);
    assert.equal(reverse.sourceMode, 'filter');
    assert.equal(reverse.mode, 'reverse');
    assert.equal(reverse.dialect, SQL_DIALECT);
    assert.equal(reverse.correct.label.startsWith('table:'), true);
  });

  test('逆方向の SQL は元問題の条件を含む完全な SELECT になる', () => {
    for (const source of bank.filter.slice(0, 10)) {
      const reverse = buildReverseQuestion(source);
      assert.match(reverse.sql, /^SELECT \* FROM /);
      assert.ok(reverse.sql.includes(source.correct.label), reverse.id);
    }
  });

  test('空や不正な問題では null を返す', () => {
    assert.equal(buildReverseQuestion(null), null);
    assert.equal(buildReverseQuestion({}), null);
    assert.equal(buildReverseQuestion({ correct: { label: 'x' }, after: [] }), null);
  });
});
