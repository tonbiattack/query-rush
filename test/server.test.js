import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDatabase, openEngine } from '../src/engine.js';
import { createApp } from '../src/server.js';
import { computeStats } from '../src/stats.js';

const POST = (base, path, body) =>
  fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: base },
    body: JSON.stringify(body),
  });

test('HTTP APIでゲームを進められ、クロスオリジンは拒否する', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'query-rush-http-'));
  const dbPath = join(dir, 'test.db');
  createDatabase(dbPath);
  const { server, engine } = createApp({ dbPath });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;

  try {
    const boot = await (await fetch(`${base}/api/bootstrap`)).json();
    assert.ok(boot.questionCount >= 20);
    assert.equal(boot.state.status, 'idle');
    assert.equal(boot.config.choiceCount, 4);
    assert.equal((await fetch(base)).status, 200);

    const start = await fetch(`${base}/api/start`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: base },
      body: JSON.stringify({ questionSeconds: 5 }),
    });
    const started = await start.json();
    assert.equal(started.status, 'playing');
    assert.equal(started.choices.length, 4);
    assert.equal(started.questionLimitMs, 5000);

    // 正解を選ぶと得点が入る
    const correctId = started.choices[0].id;
    const answered = await (
      await fetch(`${base}/api/answer`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: base },
        body: JSON.stringify({ choiceId: correctId }),
      })
    ).json();
    assert.equal(answered.phase, 'revealed');
    assert.ok(['correct', 'incorrect'].includes(answered.reveal.outcome));

    const next = await (
      await fetch(`${base}/api/next`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: base },
        body: '{}',
      })
    ).json();
    assert.equal(next.phase, 'answering');

    // クロスオリジンは拒否
    const badOrigin = await fetch(`${base}/api/next`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'https://example.com' },
      body: '{}',
    });
    assert.equal(badOrigin.status, 403);

    // Content-Type が JSON でない POST は拒否
    const badContentType = await fetch(`${base}/api/answer`, { method: 'POST', body: '{}' });
    assert.equal(badContentType.status, 403);

    // 大きすぎるボディは 413
    const tooLarge = await fetch(`${base}/api/answer`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: 'x'.repeat(5000),
    });
    assert.equal(tooLarge.status, 413);

    // ディレクトリトラバーサルは拒否
    const traversal = await fetch(`${base}/../package.json`);
    assert.notEqual(traversal.status, 200);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    engine.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

async function withServer(run) {
  const dir = mkdtempSync(join(tmpdir(), 'query-rush-http-'));
  const dbPath = join(dir, 'test.db');
  createDatabase(dbPath);
  const { server, engine, bank } = createApp({ dbPath });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    await run({ base, bank });
  } finally {
    await new Promise((resolve) => server.close(resolve));
    engine.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

test('bootstrap はモード・集計・メタ情報を返し、questions で全問題を引ける', async () => {
  await withServer(async ({ base, bank }) => {
    const boot = await (await fetch(`${base}/api/bootstrap`)).json();
    const stats = computeStats(bank);
    assert.deepEqual(boot.stats, stats);
    // モード一覧: 採用モード＋Review がすべて入り、説明と問題数を持つ
    assert.equal(boot.modes.length, 10);
    const review = boot.modes.find((mode) => mode.id === 'review');
    assert.equal(review.untimed, true);
    assert.equal(review.kind, 'review');
    assert.ok(review.descriptionEn.length > 0);
    const join = boot.modes.find((mode) => mode.id === 'join');
    assert.equal(join.questionCount, bank.join.length);
    assert.equal(join.questionCount, 12);
    assert.ok(join.descriptionEn.includes('JOIN'));
    const reverse = boot.modes.find((mode) => mode.id === 'reverse');
    assert.equal(reverse.questionCount, 173);
    assert.equal(reverse.kind, 'reverse');
    assert.equal(boot.questionCount, stats.allBankQuestions);
    assert.equal(boot.stats.timedQuestions, 537);
    assert.equal(boot.stats.uniqueQuestions, 182);

    const questions = await (await fetch(`${base}/api/questions`)).json();
    // Master の重複を除いた ID 一意な問題が引ける（ユニーク + Reverse）
    assert.equal(questions.questions.all.length, stats.uniqueQuestions + stats.reverseQuestions);
    const filterQuestion = questions.questions.all.find((q) => q.mode === 'filter');
    assert.ok(filterQuestion.explanationEn);
    assert.ok(filterQuestion.syntaxTags.length > 0);
    assert.equal(filterQuestion.dialect, 'SQLite 3');
    const reverseQuestion = questions.questions.all.find((q) => q.mode === 'reverse');
    assert.ok(reverseQuestion);
    assert.ok(reverseQuestion.sql);
    assert.equal(reverseQuestion.showBefore, false);
    assert.equal(reverseQuestion.correct.rows.length, reverseQuestion.after.length);
  });
});

test('サーバーで時間無制限・復習・終了を操作できる', async () => {
  await withServer(async ({ base }) => {
    // 時間無制限: 問題の制限時間はそのまま、セッション残りは減らない
    const untimed = await (await POST(base, '/api/start', { mode: 'filter', untimed: true })).json();
    assert.equal(untimed.status, 'playing');
    assert.equal(untimed.untimed, true);
    assert.equal(untimed.questionLimitMs, 5000);
    assert.equal(untimed.remainingSessionMs, 60_000);
    await new Promise((resolve) => setTimeout(resolve, 20));
    const ticked = await (await POST(base, '/api/tick', {})).json();
    assert.equal(ticked.status, 'playing');
    assert.equal(ticked.remainingSessionMs, 60_000);

    // 終了操作で結果画面へ
    const finished = await (await POST(base, '/api/finish', {})).json();
    assert.equal(finished.status, 'over');
    assert.equal(finished.phase, 'over');

    // 復習: 指定した問題IDだけで有限キューを作る
    const questions = await (await fetch(`${base}/api/questions`)).json();
    const picked = questions.questions.all.filter((q) => q.mode === 'filter').slice(0, 2);
    const review = await (await POST(base, '/api/start', {
      mode: 'review',
      questionIds: picked.map((q) => q.id),
    })).json();
    assert.equal(review.status, 'playing');
    assert.equal(review.mode, 'review');
    assert.equal(review.untimed, true);
    assert.equal(review.queued, 1);
    assert.ok(picked.some((q) => q.id === review.question.id));
    assert.ok(review.question.title);
    assert.ok(Array.isArray(review.question.syntaxTags));

    // 誤答は再出題される（上限1回）
    const current = picked.find((q) => q.id === review.question.id);
    const wrong = review.choices.find((c) => c.id !== current.correct.id);
    const answered = await (await POST(base, '/api/answer', { choiceId: wrong.id })).json();
    assert.equal(answered.phase, 'revealed');
    assert.equal(answered.reveal.outcome, 'incorrect');
    assert.ok(answered.bySyntaxTag);

    // 存在しないIDだけの復習はエラー
    const emptyReview = await POST(base, '/api/start', { mode: 'review', questionIds: ['nope'] });
    assert.notEqual(emptyReview.status, 200);
    assert.match((await emptyReview.json()).error, /復習する誤答がありません/);

    // 通常モードでは questionSeconds の上書きが効く
    const custom = await (await POST(base, '/api/start', { mode: 'join', questionSeconds: 3 })).json();
    assert.equal(custom.mode, 'join');
    assert.equal(custom.questionLimitMs, 3000);
    assert.equal(custom.question.sql.includes('JOIN'), true);
    assert.ok(custom.question.syntaxTags.includes('JOIN'));
    assert.equal(typeof custom.question.difficulty, 'number');
  });
});
