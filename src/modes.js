/**
 * モード定義（Issue #9 / #12 / #13 / #14 / #15 / #16）。
 *
 * 各モードは「どんな問題を出すか」と「どう見せるか」を持つ。
 * 問題生成の共通部分は questions.js が担い、モードは素材と表示だけを決める。
 *
 * スコアはモードごとに分離する（難度間の直接比較をしない。#12 共通原則）。
 */

/** モードの種類 */
export const MODES = {
  filter: {
    id: 'filter',
    name: 'Filter Rush',
    short: 'Filter',
    description: 'WHERE で行がどう絞られるかを見る',
    descriptionEn: 'See how WHERE filters the rows',
    /** 1問の制限時間（秒） */
    questionSeconds: 5,
    /** 出題形式 */
    kind: 'filter',
    /** 結果画面で使う色 */
    tone: 'wasabi',
  },
  advanced: {
    id: 'advanced',
    name: 'Advanced',
    short: 'Advanced',
    description: 'AND / OR / IN / BETWEEN / LIKE / NULL の三値論理',
    descriptionEn: 'AND / OR / IN / BETWEEN / LIKE and NULL three-valued logic',
    questionSeconds: 8,
    kind: 'filter',
    tone: 'ochre',
  },
  logic: {
    id: 'logic',
    name: 'Logic Rush',
    short: 'Logic',
    description: 'CASE / COALESCE / NULLIF / EXISTS の評価結果',
    descriptionEn: 'What CASE / COALESCE / NULLIF / EXISTS evaluate to',
    questionSeconds: 8,
    kind: 'logic',
    tone: 'plum',
  },
  aggregate: {
    id: 'aggregate',
    name: 'Aggregate Rush',
    short: 'Aggregate',
    description: 'GROUP BY / HAVING / 集計関数の結果',
    descriptionEn: 'GROUP BY / HAVING and aggregate function results',
    questionSeconds: 8,
    kind: 'aggregate',
    tone: 'maguro',
  },
  pipeline: {
    id: 'pipeline',
    name: 'Pipeline Rush',
    short: 'Pipeline',
    description: 'CTE / JOIN を段階的に追う',
    descriptionEn: 'Follow CTEs step by step',
    questionSeconds: 15,
    kind: 'pipeline',
    tone: 'shari',
  },
  join: {
    id: 'join',
    name: 'Join Rush',
    short: 'Join',
    description: 'INNER JOIN / LEFT JOIN で行がどう変わるか',
    descriptionEn: 'How INNER JOIN and LEFT JOIN change the rows',
    questionSeconds: 12,
    kind: 'join',
    tone: 'wasabi',
  },
  window: {
    id: 'window',
    name: 'Window Rush',
    short: 'Window',
    description: 'ROW_NUMBER / RANK / LAG / ウィンドウ集計',
    descriptionEn: 'ROW_NUMBER / RANK / LAG and window aggregates',
    questionSeconds: 12,
    kind: 'window',
    tone: 'plum',
  },
  reverse: {
    id: 'reverse',
    name: 'Reverse Rush',
    short: 'Reverse',
    description: 'SQLを見て、結果の表を当てる',
    descriptionEn: 'Read the SQL and pick the resulting table',
    questionSeconds: 12,
    kind: 'reverse',
    tone: 'maguro',
  },
  review: {
    id: 'review',
    name: 'Review',
    short: 'Review',
    description: '間違えた問題を時間制限なしで復習',
    descriptionEn: 'Review the questions you missed, with no timer',
    questionSeconds: 8,
    kind: 'review',
    untimed: true,
    tone: 'shari',
  },
  master: {
    id: 'master',
    name: 'Master Rush',
    short: 'Master',
    description: '全カテゴリ混合',
    descriptionEn: 'All categories mixed together',
    questionSeconds: 8,
    kind: 'mixed',
    tone: 'ochre',
  },
};

/** モードの並び（開始画面の表示順） */
export const MODE_ORDER = [
  'filter',
  'advanced',
  'logic',
  'aggregate',
  'pipeline',
  'join',
  'window',
  'reverse',
  'master',
];

/** ユーザーごとの誤答復習モード（問題バンクは持たない） */
export const REVIEW_MODE = 'review';

/**
 * 画面に出すモードの並び。Review は固定バンクを持たないため、
 * バンクを走査する MODE_ORDER とは分ける（Issue #27）。
 */
export const DISPLAY_MODE_ORDER = [...MODE_ORDER, REVIEW_MODE];

/** 既定モード */
export const DEFAULT_MODE = 'filter';

/** モードIDとして妥当か */
export function isModeId(value) {
  return typeof value === 'string' && Object.hasOwn(MODES, value);
}

/** モードを取得する（不明なら既定） */
export function modeOf(value) {
  return isModeId(value) ? MODES[value] : MODES[DEFAULT_MODE];
}

/** 開始画面用の一覧（Review を含む表示順） */
export function modeList() {
  return DISPLAY_MODE_ORDER.map((id) => MODES[id]);
}

/** SQL の実行環境（問題検証・表示で共通に使う） */
export const DIALECT = 'SQLite 3';
