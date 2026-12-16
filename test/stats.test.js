import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BASE_MODES, computeStats, validateStats } from '../src/stats.js';

function makeBank({ base = 10, reverse = 5, master = base * BASE_MODES.length } = {}) {
  const bank = {};
  for (const id of BASE_MODES) bank[id] = new Array(base).fill({});
  bank.reverse = new Array(reverse).fill({});
  bank.master = new Array(master).fill({});
  return bank;
}

test('computeStats はユニーク・逆方向・混合・延べを区別する', () => {
  const bank = makeBank({ base: 10, reverse: 5 });
  const stats = computeStats(bank);
  assert.deepEqual(stats, {
    uniqueQuestions: 70,
    reverseQuestions: 5,
    mixedQuestions: 70,
    timedQuestions: 145,
    allBankQuestions: 145,
  });
  assert.equal(BASE_MODES.length, 7);
  assert.equal(BASE_MODES.includes('reverse'), false);
  assert.equal(BASE_MODES.includes('master'), false);
});

test('validateStats は Master とユニークの不一致を検出する', () => {
  const bank = makeBank({ base: 10, reverse: 5, master: 69 });
  const stats = computeStats(bank);
  const problems = validateStats(stats, bank);
  assert.ok(problems.some((problem) => problem.includes('Master')));
});

test('validateStats は正しい集計なら問題を返さない', () => {
  const bank = makeBank({ base: 10, reverse: 5 });
  assert.deepEqual(validateStats(computeStats(bank), bank), []);
});



