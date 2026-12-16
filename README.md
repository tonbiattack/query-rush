# QUERY RUSH

**SQL の実行結果を見て、どのクエリ・条件・JOIN・ウィンドウ関数がその結果を生んだかを4択で当てる SQL 認識ゲーム。**

クエリを書くのではなく、データの変化を読んで選ぶ。60秒タイムアタックで何問正解できるかを競い、誤答の復習や時間無制限の学習もできます。日本語 / English 表示に対応。

[![CI](https://github.com/tonbiattack/query-rush/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/tonbiattack/query-rush/actions/workflows/deploy-pages.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-22.16%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![GitHub Pages](https://img.shields.io/badge/demo-live-brightgreen)](https://tonbiattack.github.io/query-rush/)

**[▶ 遊ぶ](https://tonbiattack.github.io/query-rush/)** — インストール不要、ブラウザで開くだけ。

---

## これは何か

SQLの学習というと「正しいクエリを書く」形式になりがちですが、それでは試験や仕事の作業になります。QUERY RUSH は逆の発想で、**すでに実行された結果を見て、原因となった条件を当てる**ゲームです。

```
絞り込み前                    絞り込み後
┌──────┬───────┬───────┐      ┌──────┬───────┬───────┐
│ item │ qty   │ total │  →   │ item │ qty   │ total │
├──────┼───────┼───────┤      ├──────┼───────┼───────┤
│ まぐろ│   2   │   960 │      │ うに │   1   │ 1,200 │
│ サーモン│  1  │   380 │      │ 中とろ│   2   │ 2,000 │
│ えび │   3   │   960 │      │ 大とろ│   1   │ 1,600 │
│ ...  │       │       │      │ 穴子 │   4   │ 2,240 │
└──────┴───────┴───────┘      └──────┴───────┴───────┘

どの WHERE でこうなった？
[1] total > 2000   [2] total < 1000
[3] total > 1000   [4] total >= 960
```

判断材料はデータの見た目だけ。列名を読み比べるのではなく、**どの行が消えてどの行が残ったか**で答えます。

## 特徴

- **書かない、選ぶだけ** — キーボード入力はゼロ。4択をタップするか数字キー `1`〜`4` を押すだけ
- **10のモード** — `WHERE` の基本から `CASE`、集計、CTE、JOIN、ウィンドウ関数、逆方向問題（SQL→結果）、誤答復習まで学べる
- **ユニーク182問（延べ537問）を自動検証** — 全問が「4択のうち正解でだけその結果になる」ことを SQLite 3 実行で機械的に確認済み
- **間違いに寛容** — 正誤表示中はタイマーが止まり、1行解説を読んでから次へ進める。ミスしてもゲームは止まらず、誤答は復習に回せる
- **スコアが生きている** — 「いま正解したら何点か」が残り時間とともに減る。速く押すか、確かめてから押すかの判断が生まれる
- **データ側の罠で難しくする** — 選択肢や行数を増やさず、似た列名・NULL・重複行で判断を難しくする
- **学習を記録** — 誤答の復習、時間無制限モード、構文タグ別の正答率（苦手分野）、履歴を端末内に保存（リセット可能）
- **日英対応** — UI・解説を日本語 / English で切り替え。SQL の識別子や正解判定は翻訳しない
- **オフラインで動く** — サーバー不要。GitHub Pages の静的サイトとして配信

## モード

| モード | 内容 | 制限時間 | 問題数 |
| --- | --- | ---: | ---: |
| **Filter Rush** | `WHERE` で行がどう絞られるか | 5秒 | 65 |
| **Advanced** | `AND` / `OR` / `IN` / `BETWEEN` / `LIKE` / NULL の三値論理 | 8秒 | 18 |
| **Logic Rush** | `CASE` / `COALESCE` / `NULLIF` / `EXISTS` の評価結果 | 8秒 | 17 |
| **Aggregate Rush** | `GROUP BY` / `HAVING` / 集計関数の結果 | 8秒 | 30 |
| **Pipeline Rush** | CTE（`WITH`）・JOIN を段階的に追う | 15秒 | 30 |
| **Join Rush** | `INNER JOIN` / `LEFT JOIN` で行がどう変わるか（NULL・重複に注意） | 12秒 | 12 |
| **Window Rush** | `ROW_NUMBER` / `RANK` / `LAG` / `SUM OVER` / `PARTITION BY` / フレーム | 12秒 | 10 |
| **Reverse Rush** | SQL を見て、結果の表を4択から当てる逆方向問題 | 12秒 | 173 |
| **Master Rush** | 全カテゴリ混合 | 8秒 | 182 |
| **Review** | 間違えた問題を時間制限なしで復習（端末に保存した誤答から出題） | なし | 最大300 |

- **ユニーク問題数: 182問**（Filter〜Window の元問題）／**延べ 537問**（Reverse 173問・Master 182問を含む、時間制限ありの全モード合計）
- Reverse は元問題から派生した逆方向問題で、既存問題と重複する内容は「SQLを読んで結果を選ぶ」という問い方の差分があります
- 制限時間は開始画面で 3／5／8／15 秒（モード既定値を含む）から選べ、**時間制限なし**の練習トグルもあります
- スコアはモードと制限時間（または時間無制限）の組み合わせごとに分けて記録します
- SQL の実行環境は **SQLite 3** です。PostgreSQL / MySQL 固有の構文は扱いません（各問題に方言を表示）
- Review はローカル保存の誤答 ID から出題し、誤答は最大1回まで再出題します（正解すると復習対象から外れます）

## 遊び方

1. 上段に「絞り込み前」と「絞り込み後」のテーブルが出る（最大8行。消える行は打ち消し線、残る行はハイライト）
2. 下段の固定4択から、その変化を起こした条件を選ぶ
3. 正誤表示中はタイマーが止まり、1行解説が出る（構文タグ・難易度も表示）。正解でも不正解でも「次へ」で進む。English では英語解説が出る
4. 60秒タイムアタックで、スコア・正解数・最大ストリークを競う。時間無制限では「終了」で結果へ進む

### 操作

| 操作 | マウス／タッチ | キーボード |
| --- | --- | --- |
| 回答する | チップを押す | `1`〜`4` |
| 次へ進む | 「次へ」を押す | `Enter` |

### スコア

1問あたり最大300点。

| 内訳 | 点数 | 条件 |
| --- | ---: | --- |
| 基本点 | 100 | 正解なら常に |
| 速度ボーナス | 0〜100 | 残り時間の割合に比例 |
| ストリークボーナス | 0〜100 | 連続正解1つにつき +20 |

不正解・時間切れは0点でストリークがリセットされます。ただしゲームは止まりません。

自己ベストと直近20件の履歴を `localStorage` に保存します（匿名・端末内のみ）。開始画面の「記録を消す」で削除できます。

## はじめかた

### 遊ぶだけ

**[https://tonbiattack.github.io/query-rush/](https://tonbiattack.github.io/query-rush/)** を開く。以上です。

### ローカルで動かす

Node.js 22.16 以上が必要です（`node:sqlite` の `statement.columns()` を使うため）。**依存パッケージはゼロ**です。

```bash
git clone https://github.com/tonbiattack/query-rush.git
cd query-rush
npm start
# → http://127.0.0.1:4173
```

起動時に固定データから一時SQLiteデータベースを生成し、読み取り専用で開きます。問題の生成と一意性検証をサーバー側で行います。

### スタティックモード（GitHub Pages と同じ構成）

```bash
npm run build    # dist/ に静的サイトを出力
npm run preview  # → http://127.0.0.1:4174
```

ビルド時にSQLiteで問題を生成・検証し、`dist/questions.json` へ書き出します。ブラウザ内でゲームが完結するので、サーバーは不要です。

## 開発

### スクリプト

| コマンド | 内容 |
| --- | --- |
| `npm start` | サーバーモードで起動（ポート4173） |
| `npm test` | ユニットテスト（151件以上） |
| `npm run check:questions` | 問題データの検証（延べ537問・集計と表示の整合も確認） |
| `npm run build` | 静的サイトを `dist/` へ出力 |
| `npm run preview` | 静的ビルドをプレビュー（ポート4174） |

### 問題データの検証

`npm run check:questions` は全データセットの候補を実際にSQLiteで実行し、各問題が次を満たすことを機械的に確かめます。

1. **一意性** — 4択のうち、正解でだけ目標の結果になる
2. **惜しさ** — 不正解は同じ列・似た列名・同じ種類の式から選ばれている（ランダムなダミーなし）
3. **行数** — 表示は最大8行に収まる
4. **変化** — 行が実際に減っている
5. **コスト** — 100ms / 100行を超えない
6. **メタ情報** — 構文タグ・難易度・方言（SQLite 3）・日英解説が付いている

`npm run check:questions` は問題数の集計（ユニーク182問 / 延べ537問）と、README・仕様書・公開サイト・翻訳辞書・package.json の表示が一致しているかも確認します。問題データを追加・変更したら必ず通してください。CIでも同じ検証を実行しています。

### 構成

```
src/
  config.js     調整用パラメーター（【】付きの名前でSPECから参照）
  data.js       テーブルと候補（罠を仕込んだ素材）
  sql.js        安全なSQL式パーサー（字句解析→構文解析→AST検証→再生成）
  engine.js     SQLite読み取り専用の実行基盤（WHERE/集計/パイプライン）
  modes.js      モード定義（10モード）
  meta.js       構文タグ・難易度・逆方向問題・英語解説の生成
  stats.js      問題数の集計（ユニーク / 延べ）と検証
  questions.js  問題生成と一意性検証
  game.js       コアループ（4択／スコア減衰／ストリーク／60秒／タイマー停止／時間無制限・復習キュー）
  server.js     静的配信とJSON API
public/
  index.html    4択UI（ホーム・プレイ・結果の3画面、日英切替）
  styles.css
  app.js        クライアント（サーバー／スタティック両対応）
  engine.js     ブラウザ側のゲームエンジン（スタティックモード用）
  format.js     選択肢ラベルの整形（長いSQLを句の区切りで改行）
  records.js    自己ベスト・履歴・誤答復習・苦手分析・言語設定（localStorage）
  i18n.js       日本語 / English 辞書と翻訳ヘルパー
  favicon.svg / favicon.ico / favicon-*.png / apple-touch-icon.png / icon-*.png / og-image.png / site.webmanifest
                サイトアイコン・OGP画像・Webマニフェスト
scripts/
  check-questions.js  問題データの検証
  build-static.js     静的ビルド
  preview-static.js   静的ビルドのプレビュー
test/           ユニットテスト（records / i18n / stats を含む）
docs/SPEC.md    仕様書
```

### 設計上の絶対条件

`docs/SPEC.md` の3点を守っています。実装で崩さないでください。

1. **問題は常時1問だけ** — 同時処理の忙しさを入れない
2. **4択スロットの位置は固定** — 探す時間ではなく選ぶ時間で勝負させる
3. **テーブルは最大8行・選択肢は4つ** — 難化は行数や選択肢ではなくデータ側の罠で行う

### セキュリティ

候補の条件式は文字列のままSQLへ流しません。`src/sql.js` で字句解析 → 構文解析 → AST検証 → ASTからの再生成を行い、許可したノード・関数・列だけを実行します。セミコロン・コメント・許可外の関数は実行前に拒否します。

### デプロイ

`main` へマージすると GitHub Actions が次を実行します。

1. `npm test` と `npm run check:questions` で検証
2. `npm run build` で静的サイトを生成
3. GitHub Pages へデプロイ

初回のみ、リポジトリ設定の Pages で Source を **GitHub Actions** にする必要があります。

## コントリビュート

Issue・Pull Request を歓迎します。詳しくは [CONTRIBUTING.md](CONTRIBUTING.md) を参照してください。

- バグ報告・機能提案は [Issues](https://github.com/tonbiattack/query-rush/issues) へ
- 問題データの追加は `src/data.js` に素材を足すだけで、生成と検証は自動です
- セキュリティ上の問題は公開Issueではなく、リポジトリの Security タブから非公開で報告してください

## English

QUERY RUSH is a SQL recognition game: read the table before/after filtering, or a SQL statement, and pick the matching result or query from four choices. It has 10 modes (Filter, Advanced, Logic, Aggregate, Pipeline, Join, Window, Reverse, Master, Review), 182 unique questions (537 across timed modes), verified with SQLite 3. Switch the UI and explanations to English with the button in the header; your language choice is saved. Scores, missed-question review, weak-tag analytics and history stay in localStorage and can be reset from home.

- Play: https://tonbiattack.github.io/query-rush/
- Source / issues: https://github.com/tonbiattack/query-rush

## 関連作品

- [ポートフォリオ](https://tonbiattack.github.io/)
- [GitHub](https://github.com/tonbiattack)
- [Type Duel](https://tonbiattack.github.io/type-duel/) — TypeScript 型パズル
- [Algo Patterns](https://tonbiattack.github.io/algo-patterns/) — アルゴリズム図鑑
- [SQL Detective](https://github.com/tonbiattack/sql-detective) — SQL 探偵推理ゲーム
- [Security Visualizer](https://tonbiattack.github.io/security-visualizer/) — セキュリティ図解教材
- [UI Rush](https://tonbiattack.github.io/ui-rush/) — UI 4択クイズ
- [Type Rush](https://tonbiattack.github.io/type-rush/) — タイピングゲーム

## ライセンス

[MIT](LICENSE) © 2026 tonbiattack

## 謝辞

UI Rush / Type Rush の設計（見て選ぶ・間違いに寛容・解説は答えた後・スコアが残り時間と一緒に減る）を土台にしています。

- [UI Rush](https://tonbiattack.github.io/ui-rush/) — UIコンポーネント名を4択で答えるクイズ
- [Type Rush](https://tonbiattack.github.io/type-rush/) — ひらがな短文のタイピングゲーム
