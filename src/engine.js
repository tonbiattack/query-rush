/**
 * SQLite 読み取り専用の実行基盤（Issue #2 / #9 / #13 / #14 / #15 / #26）。
 *
 *  - 読み取り専用接続でSQLiteを開く
 *  - 式は安全なパーサー（src/sql.js）を通してから実行する
 *  - ベーステーブルに条件を適用し、結果テーブルを生成できる
 *  - 前後テーブルの差分（残った行／消えた行）を返す
 *  - 100ms / 100行を超えたらエラーとして扱い、問題として成立させない
 */
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, rmSync } from 'node:fs';
import { dirname } from 'node:path';
import { CONFIG } from './config.js';
import { allDatasets } from './data.js';
import { safeExpression } from './sql.js';

/** テーブル名として使える識別子か（データ定義由来のみ通す） */
export function assertTableName(name) {
  const text = String(name ?? '');
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(text)) {
    throw new Error(`テーブル名が不正です: ${text}`);
  }
  return text;
}

/**
 * 候補WHEREとして実行してよい式か。
 * 安全なパーサーを通し、許可されたノードだけであることを確認する。
 */
export function assertAllowedWhere(where, allowedColumns, allowedTables = []) {
  const text = String(where ?? '').trim();
  if (text.length === 0) throw new Error('WHEREが空です');
  return safeExpression(text, allowedColumns, allowedTables).sql;
}

/** データセットからテーブルを作る（開発・テスト用。既存ファイルは作り直す） */
export function createDatabase(dbPath) {
  mkdirSync(dirname(dbPath), { recursive: true });
  rmSync(dbPath, { force: true });

  const db = new DatabaseSync(dbPath);
  const tables = new Map();
  for (const dataset of allDatasets()) {
    tables.set(dataset.id, dataset);
    for (const source of dataset.sourceTables ?? []) {
      if (!tables.has(source.id)) tables.set(source.id, source);
    }
  }
  for (const dataset of tables.values()) {
    const table = assertTableName(dataset.id);
    const columns = dataset.columns.filter((column) => column !== 'id');
    const types = columns.map((column) => {
      const sample = dataset.rows.find((row) => row[column] !== null)?.[column];
      return typeof sample === 'number' ? 'INTEGER' : 'TEXT';
    });
    db.exec(
      `CREATE TABLE ${table} (id INTEGER PRIMARY KEY, ${columns
        .map((column, index) => `${column} ${types[index]}`)
        .join(', ')})`,
    );
    const insert = db.prepare(
      `INSERT INTO ${table} (id, ${columns.join(', ')}) VALUES (${['?', ...columns.map(() => '?')].join(', ')})`,
    );
    db.exec('BEGIN');
    for (const row of dataset.rows) insert.run(row.id, ...columns.map((column) => row[column]));
    db.exec('COMMIT');
  }
  db.close();
  return dbPath;
}

/**
 * 読み取り専用接続でエンジンを開く。
 * 実行結果は例外ではなく戻り値で返す（問題生成を止めないため）。
 */
export function openEngine(dbPath) {
  const db = new DatabaseSync(dbPath, { readOnly: true });

  /** テーブルの全行（絞り込み前） */
  function baseRows(dataset) {
    const table = assertTableName(dataset.id);
    return db
      .prepare(`SELECT * FROM ${table} ORDER BY id`)
      .all()
      .map((row) => ({ ...row }));
  }

  /**
   * 任意のSELECTを実行する（内部で組み立てたSQLのみ）。
   * 時間・行数の上限を守り、例外は戻り値で返す。
   */
  function runSelect(sql) {
    const startedAt = performance.now();
    let rows = [];
    let error = null;
    let truncated = false;
    let columns = [];

    try {
      const statement = db.prepare(sql);
      columns = statement.columns().map((column) => column.name);
      for (const row of statement.iterate()) {
        if (performance.now() - startedAt > CONFIG.queryTimeoutMs) {
          error = 'クエリの制限時間を超えました';
          break;
        }
        rows.push({ ...row });
        if (rows.length > CONFIG.maxRows) {
          truncated = true;
          break;
        }
      }
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause);
    }

    const durationMs = performance.now() - startedAt;
    const overBudget = durationMs > CONFIG.queryTimeoutMs;
    if (overBudget && !error) error = 'クエリの制限時間を超えました';
    if (truncated) {
      rows = rows.slice(0, CONFIG.maxRows);
      if (!error) error = '取得上限を超えました';
    }

    return { ok: error === null, rows, columns, error, durationMs, overBudget, truncated };
  }

  /**
   * 候補WHEREを1つ実行する。
   * @returns {{ok: boolean, rows: object[], error: string|null, durationMs: number, overBudget: boolean, truncated: boolean}}
   */
  function runWhere(dataset, where) {
    const table = assertTableName(dataset.id);
    let condition;
    try {
      condition = assertAllowedWhere(where, dataset.columns, [table]);
    } catch (cause) {
      return {
        ok: false,
        rows: [],
        columns: [],
        error: cause instanceof Error ? cause.message : String(cause),
        durationMs: 0,
        overBudget: false,
        truncated: false,
      };
    }
    return runSelect(`SELECT * FROM ${table} WHERE ${condition} ORDER BY id`);
  }

  /**
   * 集計クエリを実行する（Issue #14）。
   * @param {object} dataset
   * @param {object} aggregate {groupBy, select, having, orderBy}
   */
  function runAggregate(dataset, aggregate) {
    const table = assertTableName(dataset.id);
    const selectParts = aggregate.select.map((entry) => {
      if (entry.column) {
        if (!dataset.columns.includes(entry.column)) {
          throw new Error(`許可されていない列です: ${entry.column}`);
        }
        return `${entry.column} AS "${entry.as}"`;
      }
      // 集計式は許可リストの関数のみ（COUNT/SUM/AVG/MIN/MAX）
      if (!/^(COUNT|SUM|AVG|MIN|MAX)\((?:(\*)|([A-Za-z_][A-Za-z0-9_]*))\)$/.test(entry.expr)) {
        throw new Error(`許可されていない集計式です: ${entry.expr}`);
      }
      const column = entry.expr.match(/\(([A-Za-z_][A-Za-z0-9_]*)\)/)?.[1];
      if (column && !dataset.columns.includes(column)) {
        throw new Error(`許可されていない列です: ${column}`);
      }
      return `${entry.expr} AS "${entry.as}"`;
    });

    if (!dataset.columns.includes(aggregate.groupBy)) {
      throw new Error(`許可されていない列です: ${aggregate.groupBy}`);
    }

    const parts = [`SELECT ${selectParts.join(', ')}`, `FROM ${table}`, `GROUP BY ${aggregate.groupBy}`];
    if (aggregate.having) {
      // HAVING は集計式の比較のみ許可する
      if (!/^(COUNT|SUM|AVG|MIN|MAX)\(\s*(?:\*|[A-Za-z_][A-Za-z0-9_]*)\s*\)\s*(?:>=|<=|!=|<>|=|>|<)\s*-?\d+(?:\.\d+)?$/.test(aggregate.having)) {
        throw new Error(`許可されていないHAVINGです: ${aggregate.having}`);
      }
      parts.push(`HAVING ${aggregate.having}`);
    }
    parts.push(`ORDER BY ${aggregate.orderBy ?? aggregate.groupBy}`);

    return runSelect(parts.join(' '));
  }

  /**
   * パイプライン（CTE）を実行する（Issue #15）。
   * steps を順に適用し、各段の中間結果も返す。
   *
   * 段の条件は累積で効く（前の段で消えた行は後の段でも残らない）。
   * 各段の結果は「元のテーブルに、そこまでの条件をすべて AND で適用したもの」。
   */
  function runPipeline(dataset, pipeline) {
    const table = assertTableName(dataset.id);
    const stages = [];
    const conditions = [];

    try {
      for (const step of pipeline.steps) {
        conditions.push(assertAllowedWhere(step.where, dataset.columns, [table]));
        const combined = conditions.join(' AND ');
        const result = runSelect(`SELECT * FROM ${table} WHERE ${combined} ORDER BY id`);
        if (!result.ok) return { ...result, stages };
        stages.push({ name: step.name, rows: result.rows });
      }

      // 最終段の結果（steps が空なら全行）
      let finalRows = stages.length > 0 ? stages[stages.length - 1].rows : baseRows(dataset);

      if (pipeline.finalWhere) {
        conditions.push(assertAllowedWhere(pipeline.finalWhere, dataset.columns, [table]));
        const combined = conditions.join(' AND ');
        const result = runSelect(`SELECT * FROM ${table} WHERE ${combined} ORDER BY id`);
        if (!result.ok) return { ...result, stages };
        finalRows = result.rows;
      }

      return {
        ok: true,
        rows: finalRows,
        columns: dataset.columns,
        error: null,
        durationMs: 0,
        overBudget: false,
        truncated: false,
        stages,
      };
    } catch (cause) {
      return {
        ok: false,
        rows: [],
        columns: dataset.columns,
        error: cause instanceof Error ? cause.message : String(cause),
        durationMs: 0,
        overBudget: false,
        truncated: false,
        stages,
      };
    }
  }

  /**
   * JOIN クエリを実行する（Issue #26）。
   * 結合元テーブル・出力列・結合キー・追加条件をすべて検証してから SQL を組み立てる。
   * @param {object} dataset
   * @param {object} join {rightId,joinType,onLeft,onRight,onFilter,where}
   */
  function runJoin(dataset, join) {
    const table = assertTableName(dataset.id);
    const left = (dataset.sourceTables ?? []).find((t) => t.id === table);
    const right = (dataset.sourceTables ?? []).find((t) => t.id === join.rightId);
    if (!left || !right || left === right) {
      return { ok: false, rows: [], columns: [], error: '結合元のテーブルが不正です', stages: [] };
    }
    const leftAlias = 'l';
    const rightAlias = 'r';
    const columns = dataset.afterColumns;
    const joinType = join.joinType === 'left' ? 'LEFT' : join.joinType === 'inner' ? 'INNER' : null;
    if (!joinType) {
      return { ok: false, rows: [], columns: [], error: '結合の種類が不正です', stages: [] };
    }
    try {
      if (!left.columns.includes(join.onLeft)) throw new Error(`許可されていない列です: ${join.onLeft}`);
      if (!right.columns.includes(join.onRight)) throw new Error(`許可されていない列です: ${join.onRight}`);

      const selectParts = [];
      for (const entry of dataset.outputColumns ?? []) {
        const source = entry.side === 'left' ? left : entry.side === 'right' ? right : null;
        if (!source || !source.columns.includes(entry.column)) {
          throw new Error(`許可されていない列です: ${entry.column}`);
        }
        const alias = entry.side === 'left' ? leftAlias : rightAlias;
        selectParts.push(`${alias}.${entry.column} AS "${entry.as}"`);
      }
      if (selectParts.length === 0 || selectParts.length !== columns.length) {
        throw new Error('出力する列の数が不正です');
      }

      let condition = `${leftAlias}.${join.onLeft} = ${rightAlias}.${join.onRight}`;
      if (join.onFilter) {
        const filter = join.onFilter;
        const source = filter.side === 'left' ? left : filter.side === 'right' ? right : null;
        if (!source || !source.columns.includes(filter.column) || filter.value === undefined) {
          throw new Error('結合条件が不正です');
        }
        const alias = filter.side === 'left' ? leftAlias : rightAlias;
        condition += ` AND ${alias}.${filter.column} = ${sqlLiteral(filter.value)}`;
      }

      let where = '';
      if (join.where) {
        const filter = join.where;
        const source = filter.side === 'left' ? left : filter.side === 'right' ? right : null;
        if (!source || !source.columns.includes(filter.column)) throw new Error('WHERE の条件が不正です');
        const alias = filter.side === 'left' ? leftAlias : rightAlias;
        if (filter.op === 'IS NULL') {
          where = `WHERE ${alias}.${filter.column} IS NULL`;
        } else if (filter.value !== undefined) {
          const op = filter.op === 'IS NOT NULL' ? 'IS NOT NULL' : '=';
          where =
            op === 'IS NOT NULL'
              ? `WHERE ${alias}.${filter.column} IS NOT NULL`
              : `WHERE ${alias}.${filter.column} = ${sqlLiteral(filter.value)}`;
        } else {
          throw new Error('WHERE の条件が不正です');
        }
      }

      const sql = [
        `SELECT ${selectParts.join(', ')}`,
        `FROM ${left.id} ${leftAlias} ${joinType} JOIN ${right.id} ${rightAlias} ON ${condition}`,
        where,
        `ORDER BY ${leftAlias}.id, ${rightAlias}.id`,
      ]
        .filter(Boolean)
        .join(' ');
      return runSelect(sql);
    } catch (cause) {
      return {
        ok: false,
        rows: [],
        columns: [],
        error: cause instanceof Error ? cause.message : String(cause),
        durationMs: 0,
        overBudget: false,
        truncated: false,
        stages: [],
      };
    }
  }

  /**
   * ウィンドウ関数クエリを実行する（Issue #26）。
   * 列名・関数名・フレーム指定は許可リストで検証し、SQL を組み立てる。
   * @param {object} dataset
   * @param {object} window {kind,fn,argument,partitionBy,sortBy,sortDir,tie,frame}
   */
  function runWindow(dataset, window) {
    const table = assertTableName(dataset.id);
    const allowedKind = /^(ROW_NUMBER|RANK|DENSE_RANK|LAG|SUM|COUNT|MAX)$/;
    const functionName = window.fn ?? window.kind ?? 'ROW_NUMBER';
    if (!allowedKind.test(functionName) || (window.kind && window.kind !== functionName)) {
      return { ok: false, rows: [], columns: [], error: '許可されていないウィンドウ関数です', stages: [] };
    }
    const argument = window.argument ?? (functionName === 'COUNT' ? '*' : 'score');
    if (argument !== '*' && !dataset.columns.includes(argument)) {
      return { ok: false, rows: [], columns: [], error: `許可されていない列です: ${argument}`, stages: [] };
    }
    if (argument === '*' && functionName !== 'COUNT') {
      return { ok: false, rows: [], columns: [], error: '許可されていない関数引数です', stages: [] };
    }

    const clauses = [];
    try {
      if (window.partitionBy) {
        if (!dataset.columns.includes(window.partitionBy)) {
          throw new Error(`許可されていない列です: ${window.partitionBy}`);
        }
        clauses.push(`PARTITION BY ${window.partitionBy}`);
      }
      if (window.sortBy) {
        if (!dataset.columns.includes(window.sortBy)) {
          throw new Error(`許可されていない列です: ${window.sortBy}`);
        }
        const direction = window.sortDir === 'ASC' ? 'ASC' : 'DESC';
        if (window.tie && window.sortBy === 'score') {
          clauses.push(`ORDER BY ${window.sortBy} ${direction}, id`);
        } else {
          clauses.push(`ORDER BY ${window.sortBy} ${direction}`);
        }
      }
      if (window.frame) {
        const frame = String(window.frame);
        const allowedFrame =
          /^ROWS BETWEEN (UNBOUNDED PRECEDING|CURRENT ROW) AND (UNBOUNDED PRECEDING|CURRENT ROW|UNBOUNDED FOLLOWING)$/.test(frame) ||
          /^RANGE BETWEEN (UNBOUNDED PRECEDING|CURRENT ROW) AND (UNBOUNDED PRECEDING|CURRENT ROW|UNBOUNDED FOLLOWING)$/.test(frame);
        if (!allowedFrame) throw new Error('許可されていないフレーム指定です');
        clauses.push(frame);
      }
      const over = clauses.length > 0 ? `OVER (${clauses.join(' ')})` : 'OVER ()';
      const call = ['ROW_NUMBER', 'RANK', 'DENSE_RANK'].includes(functionName)
        ? `${functionName}()`
        : `${functionName}(${argument})`;
      const sql = `SELECT name, dept, score, ${call} ${over} AS rnk FROM ${table} ORDER BY dept, id`;
      return runSelect(sql);
    } catch (cause) {
      return {
        ok: false,
        rows: [],
        columns: [],
        error: cause instanceof Error ? cause.message : String(cause),
        durationMs: 0,
        overBudget: false,
        truncated: false,
        stages: [],
      };
    }
  }

  /** 文字列リテラル（単純値のみ許可） */
  function sqlLiteral(value) {
    const text = String(value).replace(/'/g, "''");
    if (!/^[^\u0000-\u001f;]*$/.test(text)) throw new Error('値が不正です');
    return `'${text}'`;
  }

  /**
   * 前後テーブルの差分。ハイライト表示に使う。
   * kept … 絞り込み後にも残った行の id
   * removed … 消えた行の id
   */
  function diffRows(before, after) {
    const afterIds = new Set(after.map((row) => row.id));
    const beforeIds = new Set(before.map((row) => row.id));
    return {
      kept: after.map((row) => row.id),
      removed: before.filter((row) => !afterIds.has(row.id)).map((row) => row.id),
      added: after.filter((row) => !beforeIds.has(row.id)).map((row) => row.id),
    };
  }

  function close() {
    db.close();
  }

  return { baseRows, runWhere, runAggregate, runPipeline, runJoin, runWindow, runSelect, diffRows, close, dbPath };
}

/** 結果行の同一性を判定する署名（列と値の両方を見る） */
export function signatureOf(rows, columns) {
  return JSON.stringify(rows.map((row) => columns.map((column) => row[column])));
}
