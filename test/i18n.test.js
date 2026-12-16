import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_LANGUAGE,
  LANGUAGES,
  dictionaryKeys,
  translate,
  validateTranslations,
} from '../public/i18n.js';

test('ja/en の翻訳キーは完全に一致し、空文字がない', () => {
  assert.deepEqual(LANGUAGES, ['ja', 'en']);
  assert.equal(DEFAULT_LANGUAGE, 'ja');
  assert.deepEqual(validateTranslations(), []);
  assert.deepEqual(dictionaryKeys('ja').sort(), dictionaryKeys('en').sort());
  assert.ok(dictionaryKeys('ja').length > 50);
});

test('translate は変数を差し込み、未登録キーは日本語→キーへフォールバックする', () => {
  assert.equal(translate('ja', 'start.count', { count: 12 }), '12問');
  assert.equal(translate('en', 'start.count', { count: 12 }), '12 questions');
  assert.equal(translate('en', 'unknown.key', { a: 1 }), 'unknown.key');
  assert.equal(translate('xx', 'nav.home'), 'ホーム');
});

test('SQL 識別子や選択肢の文字列は翻訳辞書に含めない', () => {
  const keys = new Set(dictionaryKeys('en'));
  assert.equal(keys.has('SELECT * FROM'), false);
  assert.equal(keys.has('WHERE'), false);
});

test('主要な画面とモードの翻訳が両言語に存在する', () => {
  const keyed = [
    'app.title', 'nav.home', 'nav.language', 'start.title', 'start.start',
    'ask.filter', 'ask.reverse', 'ask.join', 'ask.window', 'reveal.next',
    'hud.end', 'result.retry', 'result.review', 'result.home',
    'mode.review', 'confirm.leave', 'confirm.clear', 'untimed.notice',
  ];
  for (const key of keyed) {
    assert.equal(typeof translate('ja', key), 'string');
    assert.equal(typeof translate('en', key), 'string');
    assert.notEqual(translate('en', key), '');
  }
});
