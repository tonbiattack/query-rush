import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  bestFor,
  clearRecords,
  history,
  loadLanguage,
  loadRecords,
  recordKey,
  recordResult,
  saveLanguage,
  tagStats,
  updateWrongIds,
  weakTags,
  wrongIds,
} from '../public/records.js';

function makeStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
    clear: () => map.clear(),
  };
}

let store;

beforeEach(() => {
  store = makeStorage();
  globalThis.window = { localStorage: store };
});

test('recordKey はモードと制限時間ごとに分ける', () => {
  assert.equal(recordKey('filter', 5), 'filter:5');
  assert.notEqual(recordKey('filter', 5), recordKey('filter', 8));
  assert.notEqual(recordKey('filter', 5), recordKey('advanced', 5));
});

test('recordResult は自己ベスト・履歴・タグ成績・誤答IDを保存する', () => {
  const first = recordResult({
    mode: 'filter',
    questionSeconds: 5,
    score: 1200,
    correct: 6,
    misses: 1,
    maxStreak: 4,
    answered: 7,
    bySyntaxTag: { WHERE: { correct: 3, total: 4 }, NULL: { correct: 1, total: 2 } },
    wrongIds: ['q1'],
    untimed: false,
  });
  assert.equal(first.isBest, true);
  assert.equal(first.previousBest, null);
  assert.equal(first.saved, true);
  assert.equal(bestFor('filter', 5), 1200);

  const second = recordResult({
    mode: 'filter',
    questionSeconds: 5,
    score: 800,
    correct: 4,
    misses: 2,
    maxStreak: 2,
    answered: 6,
    bySyntaxTag: { WHERE: { correct: 1, total: 2 } },
    wrongIds: ['q2'],
  });
  assert.equal(second.isBest, false);
  assert.equal(second.previousBest, 1200);
  assert.equal(second.average, 1200);
  assert.equal(bestFor('filter', 5), 1200);

  const records = loadRecords();
  assert.equal(records.history.length, 2);
  assert.equal(records.history[0].score, 800);
  assert.deepEqual(records.tagStats.WHERE, { correct: 4, total: 6 });
  assert.deepEqual(wrongIds().sort(), ['q1', 'q2']);
  assert.equal(history().length, 2);

  const weak = weakTags(5);
  assert.equal(weak[0].tag, 'NULL');
  assert.equal(weak[0].accuracy, 0.5);
});

test('時間無制限は通常のベストと混ざらない', () => {
  recordResult({ mode: 'filter', questionSeconds: 5, score: 900, correct: 3, misses: 0, maxStreak: 3, answered: 3, untimed: true });
  assert.equal(bestFor('filter', 5, true), 900);
  assert.equal(bestFor('filter', 5, false), null);
});

test('updateWrongIds で正解した問題を復習対象から外せる', () => {
  updateWrongIds(['a', 'b'], 'add');
  assert.deepEqual(wrongIds().sort(), ['a', 'b']);
  updateWrongIds(['a'], 'remove');
  assert.deepEqual(wrongIds(), ['b']);
});

test('履歴は20件で打ち切り、記録のクリアで空になる', () => {
  for (let i = 0; i < 25; i += 1) {
    recordResult({ mode: 'logic', questionSeconds: 8, score: i, correct: 1, misses: 0, maxStreak: 1, answered: 1 });
  }
  assert.equal(history().length, 20);
  assert.equal(history()[0].score, 24);
  assert.equal(clearRecords(), true);
  assert.equal(history().length, 0);
  assert.equal(bestFor('logic', 8), null);
});

test('壊れた保存データや保存不可でも例外にならない', () => {
  store.setItem('query-rush:records:v1', '{not json');
  assert.deepEqual(loadRecords(), { bests: {}, history: [], wrongIds: [], tagStats: {} });

  globalThis.window = {
    localStorage: {
      getItem: () => { throw new Error('denied'); },
      setItem: () => { throw new Error('denied'); },
      removeItem: () => { throw new Error('denied'); },
    },
  };
  assert.equal(loadRecords().history.length, 0);
  assert.equal(updateWrongIds(['x'], 'add'), false);
});

test('言語設定を保存・読み込みできる', () => {
  assert.equal(loadLanguage(), null);
  saveLanguage('en');
  assert.equal(loadLanguage(), 'en');
  saveLanguage('ja');
  assert.equal(loadLanguage(), 'ja');
});
