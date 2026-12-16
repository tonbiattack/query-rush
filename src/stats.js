/**
 * 問題バンクの集計（Issue #29）。
 *
 * 「ユニークな問題数」と「モード横断の延べ問題数」を分けて数える。
 *  - ユニーク: filter〜window の元問題（Master の重複と Reverse の派生を含めない）
 *  - 延べ: 出題できる全モード（Reverse と Master を含む）の合計
 *
 * サーバー・静的ビルド・CI・テストで同じ数値を使うため、ここだけで計算する。
 */
export const BASE_MODES = ['filter', 'advanced', 'logic', 'aggregate', 'pipeline', 'join', 'window'];

export function computeStats(bank) {
  const baseQuestions = BASE_MODES.reduce((sum, id) => sum + (bank[id]?.length ?? 0), 0);
  const reverseQuestions = bank.reverse?.length ?? 0;
  const mixedQuestions = bank.master?.length ?? 0;
  const timedQuestions = [...BASE_MODES, 'reverse', 'master'].reduce(
    (sum, id) => sum + (bank[id]?.length ?? 0),
    0,
  );
  const allBankQuestions = Object.entries(bank).reduce((sum, [, list]) => sum + list.length, 0);
  return {
    uniqueQuestions: baseQuestions,
    reverseQuestions,
    mixedQuestions,
    timedQuestions,
    allBankQuestions,
  };
}

/** 検証用: 集計結果の整合性を確かめる */
export function validateStats(stats, bank) {
  const problems = [];
  if (stats.uniqueQuestions <= 0) problems.push('ユニーク問題数が0');
  if (stats.mixedQuestions !== stats.uniqueQuestions) {
    problems.push(`Masterの問題数(${stats.mixedQuestions})がユニーク問題数(${stats.uniqueQuestions})と一致しない`);
  }
  if (stats.timedQuestions !== stats.allBankQuestions) {
    problems.push('タイムアタック対象の合計が全バンク合計と一致しない');
  }
  const computed = computeStats(bank);
  for (const key of Object.keys(computed)) {
    if (computed[key] !== stats[key]) problems.push(`${key} の集計が一致しない`);
  }
  return problems;
}
