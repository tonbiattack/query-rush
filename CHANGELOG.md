# Changelog

このプロジェクトの主な変更点を記録します。
形式は [Keep a Changelog](https://keepachangelog.com/ja/1.1.0/) に従い、
バージョニングは [Semantic Versioning](https://semver.org/lang/ja/) に準拠します。

## [Unreleased]

### Added

- サイトアイコン（favicon / apple-touch-icon / PWAアイコン）、OGP画像、Webマニフェストを追加
- 誤答時に「選んだ条件だとどうなったか」を展開式で表示（#23）。正解との差分（増えた行・足りない行）を色分けし、原因を1行で示す
- 問題数を200問から320問へ拡充（#22）。Aggregate 6→30問、Pipeline 6→30問
- Aggregate に3データセット追加（来店・成績・チケット）。`COUNT(*)` と `COUNT(列)` のNULL差、`HAVING`、`MAX`/`MIN`/`AVG` を収録
- Pipeline に4データセット追加（商品・イベント・講座・会議室）。1段・2段CTEを収録
- Filter に2データセット追加（書籍・便）
- 問題データの偏り検証（#22）。1データセットへの集中と正解ラベルのバリエーションを検査

### Fixed

- 集計モードの誤答プレビューが列名の不一致で NULL になっていた不具合
- 誤答の理由が「GROUP と COUNT の列の取り違え」のように不自然になる不具合

### Changed

- 集計のラベルに `GROUP BY` の対象列を含め、表示と実態を一致させた

### Fixed（既存）

- Pipeline Rush で段の条件（`team = 'a'` など）が画面に出て答えが分かってしまう不具合。段の条件と中間結果を表示せず、「何段の処理を通ったか」だけを示すようにした
- Pipeline Rush で中間結果と最終結果が同じになり、段を追う意味がなかった不具合。最終段で必ず行が減る問題だけを出題するようにした
- パイプラインの段の条件が累積で効いていなかった不具合（前の段で消えた行が後の段で復活していた）

## [0.3.0] - 2026-11-18

### Added

- 選択肢のSQLを句の区切りで改行する整形処理（`public/format.js`）。`CASE` は `WHEN` / `ELSE` を字下げし、`THEN` の後で改行する
- 6つのモード（Filter / Advanced / Logic / Aggregate / Pipeline / Master）
- 安全なSQL式パーサー（`src/sql.js`）。字句解析 → 構文解析 → AST検証 → AST再生成
- 自己ベストと直近20件の履歴を `localStorage` に保存
- 静的ビルドとGitHub Pagesデプロイ
- 出題の偏り防止（同じデータセットの連続抑制、直前セッションの問題を後回し）
- OSS向けドキュメント（README / CONTRIBUTING / SECURITY / CODE_OF_CONDUCT / Issue・PRテンプレート）

### Fixed

- 正誤表示中に60秒タイマーが止まらない不具合

### Changed

- 問題数を53問から202問へ拡充
- データセットを4から8へ拡充

## [0.2.0] - 2026-11-17

### Added

- 4択で選ぶ認識ゲームとして再設計（v2）。絞り込み前後のテーブルを見て条件を当てる形式
- スコア減衰（基本100＋速度0〜100＋ストリーク0〜100）
- 正誤表示中のタイマー停止と1行解説

### Removed

- チップを並べてクエリを組み立てる形式（v1）

## [0.1.0] - 2026-11-16

### Added

- 初版。チップを並べてSQLを組み立てる形式（v1）
- SQLite読み取り専用の実行基盤
