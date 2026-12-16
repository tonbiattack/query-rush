/**
 * 問題のメタ情報（Issue #26 / #27 / #29 / #30）。
 *
 * - 構文タグ（学習分析・復習用） … 選択肢やSQLの形から機械的に付ける
 * - 難易度                      … 構文の組み合わせ数から段階化する
 * - 逆方向問題の正規化          … SQL → 結果 を選ぶ問題の候補を作る（#27）
 *
 * サーバー（src/questions.js）とブラウザ（public/engine.js）の両方から使える
 * 純粋な関数だけを置く。データに依存しない。
 */

/** 実行環境の方言。この問題集は SQLite で実行・検証する */
export const SQL_DIALECT = 'SQLite 3';

/** 問題のSQLラベルから構文タグを抽出する */
export function syntaxTagsOf(label, mode = 'filter') {
  const text = String(label ?? '');
  const upper = text.toUpperCase();
  const tags = new Set();

  if (mode === 'join') tags.add('JOIN');
  if (mode === 'window') tags.add('WINDOW');

  if (/\bINNER\s+JOIN\b/.test(upper)) tags.add('INNER JOIN');
  if (/\bLEFT\s+JOIN\b/.test(upper)) tags.add('LEFT JOIN');
  if (/\bON\b/.test(upper) && /JOIN/.test(upper)) tags.add('ON');
  if (/\bIS\s+NULL\b/.test(upper)) tags.add('NULL');
  if (/\bIS\s+NOT\s+NULL\b/.test(upper)) tags.add('NULL');
  if (/\bAND\b/.test(upper)) tags.add('AND');
  if (/\bOR\b/.test(upper)) tags.add('OR');
  if (/\bNOT\s+IN\b/.test(upper) || /\bIN\s*\(/.test(upper)) tags.add('IN');
  if (/\bBETWEEN\b/.test(upper)) tags.add('BETWEEN');
  if (/\bLIKE\b/.test(upper)) tags.add('LIKE');
  if (/\bCASE\b/.test(upper)) tags.add('CASE');
  if (/\bCOALESCE\b/.test(upper)) tags.add('COALESCE');
  if (/\bNULLIF\b/.test(upper)) tags.add('NULLIF');
  if (/\bEXISTS\b/.test(upper)) tags.add('EXISTS');
  if (/\bGROUP\s+BY\b/.test(upper)) tags.add('GROUP BY');
  if (/\bHAVING\b/.test(upper)) tags.add('HAVING');
  if (/\bCOUNT\s*\(/.test(upper)) tags.add('COUNT');
  if (/\bSUM\s*\(/.test(upper)) tags.add('SUM');
  if (/\bAVG\s*\(/.test(upper)) tags.add('AVG');
  // 集計ラベルは「MAX / MIN で最大最小」のように括弧なしで書くことがある
  if (/\bMIN\b/.test(upper)) tags.add('MIN');
  if (/\bMAX\b/.test(upper)) tags.add('MAX');
  if (/\bWITH\b/.test(upper)) tags.add('WITH');
  if (/\bORDER\s+BY\b/.test(upper)) tags.add('ORDER BY');
  if (/\bPARTITION\s+BY\b/.test(upper)) tags.add('PARTITION BY');
  if (/\bROW_NUMBER\s*\(/.test(upper)) tags.add('ROW_NUMBER');
  if (/\bDENSE_RANK\s*\(/.test(upper)) tags.add('DENSE_RANK');
  if (/\bRANK\s*\(/.test(upper)) tags.add('RANK');
  if (/\bLAG\s*\(/.test(upper)) tags.add('LAG');
  if (/\bOVER\s*\(/.test(upper)) tags.add('OVER');
  if (/\bROWS\s+BETWEEN\b/.test(upper)) tags.add('ROWS FRAME');
  if (/\bRANGE\s+BETWEEN\b/.test(upper)) tags.add('RANGE FRAME');
  if (/\bWHERE\b/.test(upper)) tags.add('WHERE');
  if (/\bSELECT\b/.test(upper) && mode !== 'filter' && mode !== 'advanced' && mode !== 'logic') tags.add('SELECT');

  // 比較演算子（境界の学習分析用）
  if (/>=/.test(text)) tags.add('>=');
  if (/<=/.test(text)) tags.add('<=');
  if (/(?:^|[^=<>])>(?!=)/.test(text)) tags.add('>');
  if (/(?:^|[^=<>])<(?!=)/.test(text)) tags.add('<');
  if (/!=|<>/.test(text)) tags.add('!=');
  // 等号は比較演算子の境界ではないが、誤答分析では「= だけの条件」を区別したい
  if (/(?:^|[^<>!=])=(?!=)/.test(text)) tags.add('=');

  return [...tags];
}

/** 問題の難易度（1=入門, 2=基礎, 3=応用, 4=発展） */
export function difficultyOf(label, mode = 'filter') {
  const tags = syntaxTagsOf(label, mode);
  let level = 1;
  if (mode === 'advanced' || mode === 'logic') level = 2;
  if (mode === 'aggregate' || mode === 'pipeline') level = 2;
  if (mode === 'join' || mode === 'window') level = 2;

  const complexTags = ['OR', 'BETWEEN', 'LIKE', 'CASE', 'COALESCE', 'NULLIF', 'EXISTS', 'GROUP BY', 'HAVING', 'WITH', 'JOIN', 'INNER JOIN', 'LEFT JOIN', 'WINDOW', 'OVER', 'RANK', 'DENSE_RANK', 'LAG', 'ROWS FRAME', 'RANGE FRAME', 'PARTITION BY', 'SUM', 'AVG', 'COUNT'];
  const score = tags.filter((t) => complexTags.includes(t)).length;
  if (score >= 3) level = Math.min(4, level + 2);
  else if (score >= 2) level = Math.min(4, level + 1);
  if (tags.includes('LEFT JOIN') || tags.includes('WITH') || tags.includes('RANGE FRAME')) level = Math.min(4, level + 1);
  return Math.min(4, Math.max(1, level));
}

/** 難易度のラベル（表示用） */
export const DIFFICULTY_LABELS = ['', '入門', '基礎', '応用', '発展'];

/** 英語の解説を組み立てる（#30）。日本語の解説と同じ意図を SQL から推定する */
export function englishExplanation(question) {
  const label = String(question.sql ?? question.correct?.label ?? '');
  const mode = question.mode;
  const upper = label.toUpperCase();
  const rows = question.after?.length ?? 0;

  if (mode === 'reverse') {
    return `The correct table is the result of this query. ${question.sourceExplanationEn ?? ''}`.trim();
  }
  if (mode === 'join') {
    if (/LEFT\s+JOIN/.test(upper) && /IS\s+NULL/.test(upper)) {
      return 'A LEFT JOIN keeps every left row and fills missing right columns with NULL. Filtering on a right-side NULL afterwards finds the rows with no match.';
    }
    if (/LEFT\s+JOIN/.test(upper)) {
      return 'A LEFT JOIN keeps every row from the left table and puts NULL in the right columns when there is no match.';
    }
    if (/INNER\s+JOIN/.test(upper)) {
      return 'An INNER JOIN keeps only rows that match the join condition. Unmatched rows disappear.';
    }
    return `The JOIN returns ${rows} rows.`;
  }
  if (mode === 'window') {
    if (/ROW_NUMBER/.test(upper)) {
      return 'ROW_NUMBER numbers the rows in order: 1, 2, 3... It never ties, so every row gets a different number.';
    }
    if (/DENSE_RANK/.test(upper)) {
      return 'DENSE_RANK gives tied rows the same rank and does not leave gaps in the next rank.';
    }
    if (/\bRANK\s*\(/.test(upper)) {
      return 'RANK gives tied rows the same rank and leaves a gap after ties.';
    }
    if (/LAG\s*\(/.test(upper)) {
      return 'LAG returns the value from the previous row in the same partition. The first row gets NULL.';
    }
    if (/RANGE/.test(upper)) {
      return 'A RANGE frame includes the rows with the same ORDER BY value up to the current row.';
    }
    if (/ROWS/.test(upper)) {
      return 'A ROWS frame follows the row order physically, so equal values still advance row by row.';
    }
    if (/SUM/.test(upper)) {
      return 'SUM ... OVER adds up the partition for each row. With ORDER BY the default frame is cumulative.';
    }
    if (/COUNT/.test(upper)) {
      return 'COUNT(*) OVER puts the partition row count on each row.';
    }
    if (/MAX/.test(upper)) {
      return 'MAX ... OVER puts the partition maximum on each row.';
    }
    return `The window function returns ${rows} rows.`;
  }
  if (mode === 'aggregate') {
    if (/HAVING/.test(upper)) {
      return 'HAVING filters after aggregation, so it applies to each group result rather than to individual rows.';
    }
    if (/COUNT\(\s*[A-Za-z_]/.test(label)) {
      return 'COUNT(column) skips NULLs. The difference from COUNT(*) is exactly the number of NULL values.';
    }
    if (/AVG/.test(upper)) {
      return 'AVG ignores NULL values and averages the remaining rows. Watch how many rows are counted.';
    }
    return `${rows} group(s) remained. GROUP BY collapses rows that share the same values into one row.`;
  }
  if (mode === 'pipeline') {
    const stageCount = question.stageCount ?? 0;
    if (stageCount > 2) {
      return `CTEs are evaluated step by step. Only rows that pass all ${stageCount - 1} stages reach the final result.`;
    }
    return 'The outer WHERE runs on the CTE result. A row removed inside the CTE cannot come back.';
  }
  if (mode === 'logic') {
    if (/CASE/.test(upper)) {
      if (/IS\s+NULL/.test(upper) && !/ELSE/.test(upper)) {
        return 'A CASE without ELSE returns NULL when no WHEN matches. NULL then fails normal comparisons and is dropped.';
      }
      if ((upper.match(/WHEN/g) ?? []).length > 1) {
        return 'CASE evaluates WHEN branches from top to bottom and stops at the first match. Later branches are not checked.';
      }
      return 'The CASE expression routes each row into a branch.';
    }
    if (/COALESCE/.test(upper)) {
      return 'COALESCE returns the first non-NULL value, filling in rows where the column is NULL.';
    }
    if (/NULLIF/.test(upper)) {
      return 'NULLIF(a, b) returns NULL when a = b, so equal rows are treated as NULL.';
    }
    if (/EXISTS/.test(upper)) {
      return 'EXISTS is true when the subquery has at least one row. It checks existence, not the row values themselves.';
    }
    return 'The expression evaluation dropped rows that did not pass.';
  }
  // filter / advanced
  if (/IS\s+NULL/.test(upper)) return 'Only rows where the column is NULL remain. NULL is not equal to any value, so comparisons miss it.';
  if (/IS\s+NOT\s+NULL/.test(upper)) return 'Only rows where the column has a value remain. NULL rows are dropped here.';
  if (/NOT\s+IN/.test(upper)) return 'Rows whose column is not in the set remain. NULL rows are dropped by both IN and NOT IN.';
  if (/\bIN\s*\(/.test(upper)) return 'Only rows whose column is in the set remain.';
  if (/NOT\s+BETWEEN/.test(upper)) return 'Only rows outside the range remain. Boundaries are not included.';
  if (/\bBETWEEN\b/.test(upper)) return 'Only rows inside the range remain. Both boundaries are included.';
  if (/NOT\s+LIKE/.test(upper)) return 'Only rows whose text does not match the pattern remain.';
  if (/\bLIKE\b/.test(upper)) return 'Only rows whose text matches the pattern remain.';
  if (/!=|<>/.test(upper)) return 'Only rows whose column differs from the value remain.';
  if (/>=|<=/.test(upper)) return 'The boundary is included (>= or <=). Rows exactly on the boundary stay.';
  if (/(?:^|[^=<>])>(?!=)|(?:^|[^=<>])<(?!=)/.test(label)) return 'The boundary is excluded (> or <). Rows exactly on the boundary disappear.';
  return 'Only rows that match the value remain.';
}

/** 逆方向問題（SQL → 結果）の選択肢を作る
 *
 * 方針（#27）:
 *  - 既存の「前後の表 → 条件を当てる」に対し、逆方向は「SQL → 結果の表を当てる」
 *  - 誤答は他の候補の実行結果（正解と同じ結果になる候補は除外済み）
 *  - 既存のデータ構造（correct.label に SQL 文字列が入っている）から作れる
 *  - 一意性は result signature で検証する
 */
export function buildReverseQuestion(question, config = { choiceCount: 4 }) {
  if (!question?.correct?.label || !Array.isArray(question.after)) return null;
  const columns = question.columns;
  // 列が違う結果（集計の別切り口など）も別の表として区別する
  const signatureOfRows = (rows, cols) => JSON.stringify({ columns: cols, rows });
  const correctSignature = signatureOfRows(question.after, columns);
  const count = (config?.choiceCount ?? 4) - 1;

  const seen = new Set([correctSignature]);
  const distractors = [];
  for (const distractor of question.distractors ?? []) {
    const preview = question.distractorPreviews?.[distractor.id];
    if (!preview?.rows) continue;
    const previewColumns = preview.columns ?? columns;
    const signature = signatureOfRows(preview.rows, previewColumns);
    if (seen.has(signature)) continue;
    seen.add(signature);
    distractors.push({
      id: distractor.id,
      rows: preview.rows,
      columns: preview.columns ?? columns,
      original: distractor.label,
    });
    if (distractors.length >= count) break;
  }
  if (distractors.length < count) return null;

  const rowText = (rows, cols) => rows.map((r) => cols.map((c) => r[c]).join(' | ')).join(' / ');
  const distractorPreviews = Object.fromEntries(
    distractors.map((d, index) => {
      const display = rowText(d.rows, d.columns);
      return [
        d.id,
        {
          rows: d.rows,
          columns: d.columns,
          extra: [],
          missing: [],
          order: index + 1,
          table: d.rows,
          /** 結果テーブルの表示用ラベル（正解と同じ形式） */
          display,
        },
      ];
    }),
  );

  const explanationEn =
    question.explanationEn ??
    (question.mode === 'reverse'
      ? `The correct table is the result of this query. ${englishExplanation({ ...question, mode: question.sourceMode ?? 'filter' })}`
      : englishExplanation(question));

  // 識別子（テーブル名・列名）で、問題の文法がどこまで長いかを決める。
  // 逆方向問題は「SQL → 結果」なので、条件だけでは SQL にならない。
  // 表の名前と列名から読みやすい完全な SELECT を組み立てる。
  const sourceMode = question.sourceMode ?? question.mode;
  let sql = question.sql ?? null;
  if (!sql) {
    const table = question.datasetId;
    const label = String(question.correct?.label ?? '');
    if (table && ['filter', 'advanced'].includes(sourceMode)) {
      sql = `SELECT * FROM ${table}\nWHERE ${label}`;
    } else if (table && sourceMode === 'logic') {
      sql = `SELECT *\nFROM ${table}\nWHERE ${label}`;
    } else if (table && sourceMode === 'aggregate') {
      sql = `SELECT ${(question.columns ?? []).join(', ')}\nFROM ${table}\n${label}`;
    } else if (table && sourceMode === 'pipeline') {
      sql = label;
    } else if (label) {
      sql = label;
    }
  }

  return {
    id: `reverse:${question.id}`,
    sourceId: question.id,
    sourceMode: question.mode,
    datasetId: question.datasetId,
    mode: 'reverse',
    category: 'Reverse',
    title: question.title,
    sql,
    dialect: SQL_DIALECT,
    columns,
    before: [],
    after: question.after,
    diff: { kept: [], removed: [] },
    showBefore: false,
    correct: { id: question.correct.id, label: `table:${rowText(question.after, columns)}`, rows: question.after },
    distractors: distractors.map((d) => ({
      id: d.id,
      label: `table:${rowText(d.rows, d.columns)}`,
      rows: d.rows,
      columns: d.columns,
    })),
    explanation: `このSQLの結果は正解の表。${question.explanation}`,
    explanationEn,
    distractorPreviews,
    syntaxTags: question.syntaxTags ?? [],
    difficulty: question.difficulty ?? 2,
  };
}
