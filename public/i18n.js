/**
 * UI 文字列の日本語 / 英語辞書（Issue #30）。
 *
 * SQL の識別子・選択肢・表データ・正解判定は翻訳対象にしない。
 * ここには画面の見出し・説明・ボタン・状態表示だけを置く。
 * 未翻訳キーは日本語へフォールバックし、validateTranslations で検出する。
 */

export const LANGUAGES = ['ja', 'en'];
export const DEFAULT_LANGUAGE = 'ja';

const ja = {
  'app.title': 'QUERY RUSH — SQL認識ゲーム',
  'nav.home': 'ホーム',
  'nav.homeAria': 'ホームへ戻る',
  'nav.language': 'English',
  'nav.languageAria': 'Switch to English',

  'hud.score': 'スコア',
  'hud.streak': 'ストリーク',
  'hud.correct': '正解',
  'hud.end': '終了',
  'hud.endTitle': 'セッションを終了して結果を表示',
  'hud.untimed': '時間制限なし',

  'table.before': '絞り込み前',
  'table.after': '絞り込み後',
  'table.original': '元の行',
  'table.aggregated': '集計後',
  'table.joined': '結合後',
  'table.windowed': '関数適用後',
  'stage.note': 'CTE {count}段 → 最終結果',
  'sql.title': 'SQL',

  'ask.filter': 'どの WHERE でこうなった？',
  'ask.reverse': 'この SQL の結果はどれ？',
  'ask.aggregate': 'どの集計でこうなった？',
  'ask.join': 'どの JOIN でこうなった？',
  'ask.window': 'どのウィンドウ関数でこうなった？',
  'ask.generic': 'この変化を起こしたクエリはどれ？',

  'potential.label': 'いま正解なら',
  'potential.labelUntimed': '正解なら',
  'potential.unit': '点',

  'meta.difficulty': '難易度',
  'meta.tags': '構文',
  'meta.dialect': 'SQLite 3',
  'difficulty.1': '入門',
  'difficulty.2': '基礎',
  'difficulty.3': '応用',
  'difficulty.4': '発展',

  'reveal.correct': '正解 +{points}',
  'reveal.incorrect': '不正解',
  'reveal.timeout': '時間切れ',
  'reveal.next': '次へ',
  'reveal.wrongDefault': '選んだ条件だとどうなったか',
  'reveal.wrongCaption': '選んだ条件での結果',
  'reveal.extra': '正解にない行が {count} 行',
  'reveal.missing': '正解にある行が {count} 行足りない',
  'reveal.same': '行は同じだが中身が違う',
  'reveal.noDiff': '行数は同じだが中身が違う',

  'start.eyebrow': 'SQL認識ゲーム',
  'start.title': 'どの WHERE で、<br />こうなった？',
  'start.lead': '上に「絞り込み前」と「絞り込み後」のテーブルが出ます。下の4択から、その変化を起こした条件を選んでください。正誤と解説が出ている間はタイマーが止まります。',
  'start.mode': 'モード',
  'start.limit': '1問の制限時間',
  'start.untimed': '時間制限なしで練習',
  'start.start': 'はじめる',
  'start.clear': '記録を消す',
  'start.reviewEmpty': '復習する誤答がありません。まず各モードで遊んでください。',
  'start.dialect': '実行環境: SQLite 3（PostgreSQL / MySQL 固有の構文は扱いません）',
  'start.stats': 'ユニーク {unique}問 / 延べ {total}問（Reverse・Master を含む）',
  'start.weak': '苦手分野',
  'start.noHistory': '学習履歴はまだありません。',
  'start.wrongCount': '誤答 {count}問',
  'start.count': '{count}問',
  'start.best': '自己ベスト {score}',
  'start.reviewTitle': '誤答の復習',
  'start.reviewDesc': '間違えた問題を時間制限なしで復習',
  'home.modes': 'モードを選ぶ',
  'home.weakTitle': '苦手な構文',
  'home.historyTitle': '最近のプレイ',
  'home.historyEmpty': 'まだプレイしていません。',
  'weak.empty': 'まだ分析できる記録がありません。',
  'history.entry': '{mode} · {score}点 · 正答率 {accuracy}%',
  'weak.item': '{tag} 正答率 {accuracy}%（{correct}/{total}）',
  'review.remaining': '残り {count}問',
  'meta.description': 'SQLの実行結果から、どのクエリがその変化を起こしたかを4択で当てるSQL認識ゲーム。ユニーク182問（延べ537問）をSQLite 3で自動検証。JOIN・ウィンドウ関数・逆方向問題・復習・時間無制限・英語表示に対応。',
  'choice.resultTable': '結果テーブル {n}',
  'reveal.wrongReason': '選んだ条件では別の結果になる。',

  'mode.review': 'Review',
  'mode.reviewDesc': '間違えた問題を時間制限なしで復習',

  'untimed.notice': '時間制限なし',
  'confirm.leave': 'プレイ中です。ホームへ戻りますか？',
  'confirm.leaveYes': 'ホームへ',
  'confirm.leaveNo': '続ける',
  'confirm.clear': '学習記録と自己ベスト・履歴を消しますか？',
  'confirm.clearYes': '消去する',
  'confirm.no': 'やめる',

  'result.eyebrow': 'TIME UP',
  'result.eyebrowUntimed': 'SESSION COMPLETE',
  'result.title': 'おあいそ。',
  'result.score': '点',
  'result.bestFirst': 'はじめての記録です',
  'result.best': '自己ベスト更新（前回 {previous}）',
  'result.average': '平均 {average} との差 {diff}',
  'result.correct': '正解',
  'result.misses': 'ミス',
  'result.maxStreak': '最大ストリーク',
  'result.accuracy': '正答率',
  'result.retry': 'もう一度',
  'result.back': 'モード選択',
  'result.review': '誤答を復習',
  'result.home': 'ホームへ',
  'result.byCategory': 'カテゴリ別',
  'result.bySyntax': '構文タグ別',
  'result.noSyntax': 'タグ別の記録はありません。',
  'result.reviewEmpty': '復習する誤答がありません。',

  'verdict.empty': 'まずは1問。見て選ぶだけなので、迷ったら押してみてください。',
  'verdict.great': '見る速さがそのまま点になっています。この調子。',
  'verdict.accurate': '正確です。次はもっと速く。',
  'verdict.streak': '連続で取れています。ミスを減らせば、まだ上があります。',
  'verdict.mid': '半分は取れています。境界（> と >=）と NULL の行に注目してみてください。',
  'verdict.low': 'まずは正解を増やすこと。速さは後からついてきます。',

  'footer.related': '関連作品',
  'footer.portfolio': 'ポートフォリオ',
  'footer.github': 'GitHub',
  'work.typeDuel': 'Type Duel',
  'work.algoPatterns': 'Algo Patterns',
  'work.sqlDetective': 'SQL Detective',
  'work.securityVisualizer': 'Security Visualizer',
  'work.uiRush': 'UI Rush',
  'work.typeRush': 'Type Rush',
  'footer.portfolioDesc': '作者の作品一覧',
  'footer.githubDesc': 'ソースコードとIssue',
  'footer.typeDuelDesc': 'TypeScript 型パズル',
  'footer.algoDesc': 'アルゴリズム図鑑',
  'footer.sqlDetectiveDesc': 'SQL 探偵推理ゲーム',
  'footer.securityDesc': 'セキュリティ図解教材',
  'footer.uiRushDesc': 'UI 4択クイズ',
  'footer.typeRushDesc': 'タイピングゲーム',

  'error.server': 'サーバーに接続できません。再読み込みしてください。',
  'error.boot': '起動に失敗しました: {message}',
  'error.questions': '問題データを読み込めません。',
};

const en = {
  'app.title': 'QUERY RUSH — SQL recognition game',
  'nav.home': 'Home',
  'nav.homeAria': 'Back to home',
  'nav.language': '日本語',
  'nav.languageAria': '日本語に切り替える',

  'hud.score': 'Score',
  'hud.streak': 'Streak',
  'hud.correct': 'Correct',
  'hud.end': 'Finish',
  'hud.endTitle': 'Finish the session and show the result',
  'hud.untimed': 'No timer',

  'table.before': 'Before filtering',
  'table.after': 'After filtering',
  'table.original': 'Original rows',
  'table.aggregated': 'Aggregated',
  'table.joined': 'After join',
  'table.windowed': 'After window function',
  'stage.note': 'CTE {count} stages → final result',
  'sql.title': 'SQL',

  'ask.filter': 'Which WHERE caused this?',
  'ask.reverse': 'Which table is the result of this SQL?',
  'ask.aggregate': 'Which aggregation produced this?',
  'ask.join': 'Which JOIN produced this?',
  'ask.window': 'Which window function produced this?',
  'ask.generic': 'Which query caused this change?',

  'potential.label': 'If correct now',
  'potential.labelUntimed': 'If correct',
  'potential.unit': 'pts',

  'meta.difficulty': 'Difficulty',
  'meta.tags': 'Syntax',
  'meta.dialect': 'SQLite 3',
  'difficulty.1': 'Intro',
  'difficulty.2': 'Basics',
  'difficulty.3': 'Applied',
  'difficulty.4': 'Advanced',

  'reveal.correct': 'Correct +{points}',
  'reveal.incorrect': 'Incorrect',
  'reveal.timeout': 'Time up',
  'reveal.next': 'Next',
  'reveal.wrongDefault': 'What your choice produces',
  'reveal.wrongCaption': 'Result with your choice',
  'reveal.extra': '{count} row(s) not in the correct result',
  'reveal.missing': '{count} row(s) missing from the correct result',
  'reveal.same': 'Same rows, different values',
  'reveal.noDiff': 'Same number of rows, different contents',

  'start.eyebrow': 'SQL RECOGNITION GAME',
  'start.title': 'Which WHERE caused<br />this result?',
  'start.lead': 'The table before and after filtering appears above. Pick the condition that caused the change from the four choices. The timer pauses while the verdict and explanation are shown.',
  'start.mode': 'Mode',
  'start.limit': 'Seconds per question',
  'start.untimed': 'Practice without a timer',
  'start.start': 'Start',
  'start.clear': 'Reset records',
  'start.reviewEmpty': 'There are no missed questions to review. Play a mode first.',
  'start.dialect': 'SQL engine: SQLite 3 (PostgreSQL / MySQL-specific syntax is not used)',
  'start.stats': '{unique} unique questions / {total} questions across all modes (including Reverse and Master)',
  'start.weak': 'Weak areas',
  'start.noHistory': 'No learning history yet.',
  'start.wrongCount': '{count} missed',
  'start.count': '{count} questions',
  'start.best': 'Best {score}',
  'start.reviewTitle': 'Review missed questions',
  'start.reviewDesc': 'Review the questions you missed, with no timer',
  'home.modes': 'Choose a mode',
  'home.weakTitle': 'Weak syntax tags',
  'home.historyTitle': 'Recent plays',
  'home.historyEmpty': 'No plays yet.',
  'weak.empty': 'No data to analyze yet.',
  'history.entry': '{mode} · {score} pts · accuracy {accuracy}%',
  'weak.item': '{tag}: {accuracy}% ({correct}/{total})',
  'review.remaining': '{count} questions left',
  'meta.description': 'A SQL recognition game: read the result and pick which query caused it from four choices. 182 unique questions (537 across modes), verified with SQLite 3. Includes JOIN, window functions, reverse questions, review mode and English UI.',
  'choice.resultTable': 'Result table {n}',
  'reveal.wrongReason': 'Your choice gives a different result.',

  'mode.review': 'Review',
  'mode.reviewDesc': 'Review the questions you missed, with no timer',

  'untimed.notice': 'No timer',
  'confirm.leave': 'You are playing. Return to home?',
  'confirm.leaveYes': 'Home',
  'confirm.leaveNo': 'Keep playing',
  'confirm.clear': 'Clear your learning records, best scores and history?',
  'confirm.clearYes': 'Clear records',
  'confirm.no': 'Cancel',

  'result.eyebrow': 'TIME UP',
  'result.eyebrowUntimed': 'SESSION COMPLETE',
  'result.title': "That's a wrap.",
  'result.score': 'pts',
  'result.bestFirst': 'First record',
  'result.best': 'New best (previous {previous})',
  'result.average': '{diff} vs average {average}',
  'result.correct': 'Correct',
  'result.misses': 'Misses',
  'result.maxStreak': 'Max streak',
  'result.accuracy': 'Accuracy',
  'result.retry': 'Play again',
  'result.back': 'Choose a mode',
  'result.review': 'Review misses',
  'result.home': 'Home',
  'result.byCategory': 'By category',
  'result.bySyntax': 'By syntax tag',
  'result.noSyntax': 'No per-tag records yet.',
  'result.reviewEmpty': 'There are no missed questions to review.',

  'verdict.empty': 'Start with one question. It is just look and pick, so try a choice if unsure.',
  'verdict.great': 'Your reading speed is turning into points. Keep going.',
  'verdict.accurate': 'Accurate. Now try to be faster.',
  'verdict.streak': 'You are on a streak. Fewer misses will raise your score.',
  'verdict.mid': 'You are getting half of them. Watch the boundaries (> vs >=) and NULL rows.',
  'verdict.low': 'First increase correct answers. Speed will come later.',

  'footer.related': 'Related works',
  'footer.portfolio': 'Portfolio',
  'footer.github': 'GitHub',
  'work.typeDuel': 'Type Duel',
  'work.algoPatterns': 'Algo Patterns',
  'work.sqlDetective': 'SQL Detective',
  'work.securityVisualizer': 'Security Visualizer',
  'work.uiRush': 'UI Rush',
  'work.typeRush': 'Type Rush',
  'footer.portfolioDesc': "The author's works",
  'footer.githubDesc': 'Source code and issues',
  'footer.typeDuelDesc': 'TypeScript type puzzle',
  'footer.algoDesc': 'Algorithm visual guide',
  'footer.sqlDetectiveDesc': 'SQL detective game',
  'footer.securityDesc': 'Security visual lessons',
  'footer.uiRushDesc': 'UI multiple-choice quiz',
  'footer.typeRushDesc': 'Typing game',

  'error.server': 'Cannot reach the server. Reload the page.',
  'error.boot': 'Failed to start: {message}',
  'error.questions': 'Could not load question data.',
};

const DICTIONARIES = { ja, en };

/** 翻訳を取得する。未登録キーは日本語→キー文字列の順にフォールバックする */
export function translate(lang, key, vars = {}) {
  const dictionary = DICTIONARIES[lang] ?? DICTIONARIES[DEFAULT_LANGUAGE];
  const template = dictionary[key] ?? DICTIONARIES[DEFAULT_LANGUAGE][key] ?? key;
  if (!vars || typeof template !== 'string') return template;
  return template.replace(/\{(\w+)\}/g, (match, name) =>
    Object.hasOwn(vars, name) ? String(vars[name]) : match,
  );
}

/** 両言語のキー差分を返す。翻訳漏れを CI / テストで検出する */
export function validateTranslations() {
  const problems = [];
  const allKeys = new Set([...Object.keys(ja), ...Object.keys(en)]);
  for (const key of allKeys) {
    if (!(key in ja)) problems.push(`ja missing: ${key}`);
    if (!(key in en)) problems.push(`en missing: ${key}`);
  }
  for (const [language, dictionary] of Object.entries(DICTIONARIES)) {
    for (const [key, value] of Object.entries(dictionary)) {
      if (typeof value !== 'string' || value.trim().length === 0) {
        problems.push(`${language} empty: ${key}`);
      }
    }
  }
  return problems;
}

export function dictionaryKeys(language) {
  return Object.keys(DICTIONARIES[language] ?? {});
}
