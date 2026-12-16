/**
 * ローカル記録（Issue #11 / #27 / #30）。
 *
 * localStorage に自己ベスト・履歴・誤答問題・構文タグ別の成績・言語設定を保存する。
 * 匿名・端末内のみ。保存できない環境（プライベートモード等）や壊れたデータでも
 * 通常プレイを止めない。
 */

const STORAGE_KEY = 'query-rush:records:v1';
const LANGUAGE_KEY = 'query-rush:language:v1';
const HISTORY_LIMIT = 20;
const WRONG_LIMIT = 300;

/** localStorage が使えるか（例外を握りつぶして判定） */
function storage() {
  try {
    const test = '__qr_test__';
    window.localStorage.setItem(test, '1');
    window.localStorage.removeItem(test);
    return window.localStorage;
  } catch {
    return null;
  }
}

function emptyRecords() {
  return { bests: {}, history: [], wrongIds: [], tagStats: {} };
}

function normalizeRecords(parsed) {
  if (!parsed || typeof parsed !== 'object') return emptyRecords();
  return {
    bests: parsed.bests && typeof parsed.bests === 'object' ? parsed.bests : {},
    history: Array.isArray(parsed.history) ? parsed.history.filter(isValidRecord) : [],
    wrongIds: Array.isArray(parsed.wrongIds)
      ? parsed.wrongIds.filter((id) => typeof id === 'string').slice(0, WRONG_LIMIT)
      : [],
    tagStats: parsed.tagStats && typeof parsed.tagStats === 'object' ? parsed.tagStats : {},
  };
}

/** 保存データを読む。壊れていれば空で返す */
export function loadRecords() {
  const store = storage();
  if (!store) return emptyRecords();
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return emptyRecords();
    return normalizeRecords(JSON.parse(raw));
  } catch {
    return emptyRecords();
  }
}

function isValidRecord(record) {
  return (
    record &&
    typeof record === 'object' &&
    typeof record.mode === 'string' &&
    typeof record.score === 'number' &&
    Number.isFinite(record.score)
  );
}

/** 保存する。失敗しても例外を投げない */
function saveRecords(records) {
  const store = storage();
  if (!store) return false;
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(records));
    return true;
  } catch {
    return false;
  }
}

/**
 * モードごとのキー。難度と制限時間が違うスコアを混ぜない（#11 受け入れ条件）。
 */
export function recordKey(mode, questionSeconds) {
  return `${mode}:${questionSeconds}`;
}

/** 構文タグ別の正誤を累積する */
function mergeTagStats(current, bySyntaxTag) {
  const next = { ...current };
  for (const [tag, stat] of Object.entries(bySyntaxTag ?? {})) {
    const prev = next[tag] ?? { correct: 0, total: 0 };
    next[tag] = {
      correct: prev.correct + (stat.correct ?? 0),
      total: prev.total + (stat.total ?? 0),
    };
  }
  return next;
}

/**
 * プレイ結果を記録する。
 * @returns {{isBest: boolean, previousBest: number|null, average: number|null, saved: boolean}}
 */
export function recordResult({
  mode,
  questionSeconds,
  score,
  correct,
  misses,
  maxStreak,
  answered,
  bySyntaxTag = {},
  wrongIds = [],
  untimed = false,
}) {
  const records = loadRecords();
  const key = untimed ? `${mode}:untimed` : recordKey(mode, questionSeconds);
  const previousBest = typeof records.bests[key] === 'number' ? records.bests[key] : null;
  const isBest = previousBest === null || score > previousBest;

  const sameKey = records.history.filter(
    (entry) => entry.mode === mode && entry.questionSeconds === questionSeconds && entry.untimed === untimed,
  );
  const average = sameKey.length > 0
    ? Math.round(sameKey.reduce((sum, entry) => sum + entry.score, 0) / sameKey.length)
    : null;

  if (isBest) records.bests[key] = score;

  records.history.unshift({
    mode,
    questionSeconds,
    untimed,
    score,
    correct,
    misses,
    maxStreak,
    answered,
    at: Date.now(),
  });
  records.history = records.history.slice(0, HISTORY_LIMIT);

  records.tagStats = mergeTagStats(records.tagStats, bySyntaxTag);

  // 誤答の記録（#27）。正解した問題は未復習から外す。
  const wrong = new Set(records.wrongIds);
  for (const id of wrongIds) wrong.add(id);
  records.wrongIds = [...wrong].slice(-WRONG_LIMIT);

  const saved = saveRecords(records);
  return { isBest, previousBest, average, saved };
}

/** 記録済みの誤答IDを追加 / 正解で除去する */
export function updateWrongIds(ids, delta) {
  const records = loadRecords();
  const wrong = new Set(records.wrongIds);
  for (const id of ids) {
    if (delta === 'add') wrong.add(id);
    else wrong.delete(id);
  }
  records.wrongIds = [...wrong].slice(-WRONG_LIMIT);
  return saveRecords(records);
}

/** 誤答問題のID一覧 */
export function wrongIds() {
  return loadRecords().wrongIds;
}

/** 構文タグ別の累積成績（苦手分析） */
export function tagStats() {
  return loadRecords().tagStats;
}

/** 弱点順（正答率が低い順、同率は試行回数の多い順）にタグを並べる */
export function weakTags(limit = 5) {
  return Object.entries(tagStats())
    .map(([tag, stat]) => ({
      tag,
      correct: stat.correct,
      total: stat.total,
      accuracy: stat.total > 0 ? stat.correct / stat.total : 0,
    }))
    .filter((entry) => entry.total >= 1)
    .sort((a, b) => a.accuracy - b.accuracy || b.total - a.total)
    .slice(0, limit);
}

/** 指定モードの自己ベストを取得する */
export function bestFor(mode, questionSeconds, untimed = false) {
  const records = loadRecords();
  const key = untimed ? `${mode}:untimed` : recordKey(mode, questionSeconds);
  const value = records.bests[key];
  return typeof value === 'number' ? value : null;
}

/** 履歴を消す */
export function clearRecords() {
  const store = storage();
  if (!store) return false;
  try {
    store.removeItem(STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

/** 履歴の一覧（新しい順） */
export function history() {
  return loadRecords().history;
}

/** 言語設定（#30）。未保存なら null */
export function loadLanguage() {
  const store = storage();
  if (!store) return null;
  try {
    const value = store.getItem(LANGUAGE_KEY);
    return value === 'ja' || value === 'en' ? value : null;
  } catch {
    return null;
  }
}

export function saveLanguage(language) {
  const store = storage();
  if (!store) return false;
  try {
    store.setItem(LANGUAGE_KEY, language);
    return true;
  } catch {
    return false;
  }
}
