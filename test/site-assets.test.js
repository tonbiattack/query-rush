/**
 * サイトアイコン・OGP 画像・Web マニフェストの参照と実体を検証する。
 *
 * index.html が参照するファイルが欠けたり、画像サイズが仕様とずれたりすると
 * ブラウザや SNS のプレビューが壊れるため、テストで固定する。
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createDatabase } from '../src/engine.js';
import { createApp } from '../src/server.js';

const ROOT = resolve(import.meta.dirname, '..');
const PUBLIC = join(ROOT, 'public');
const INDEX_HTML = readFileSync(join(PUBLIC, 'index.html'), 'utf8');

/** PNG の IHDR チャンクから幅と高さを読む。 */
function pngSize(path) {
  const buffer = readFileSync(path);
  return {
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20),
  };
}

/** ICO のエントリから画像サイズ（幅・高さ）の一覧を読む。 */
function icoSizes(path) {
  const buffer = readFileSync(path);
  const count = buffer.readUInt16LE(4);
  const sizes = [];
  for (let index = 0; index < count; index += 1) {
    const offset = 6 + index * 16;
    const width = buffer[offset] ?? 0;
    sizes.push(width === 0 ? 256 : width);
  }
  return sizes;
}

const ASSET_FILES = [
  'favicon.ico',
  'favicon.svg',
  'favicon-16x16.png',
  'favicon-32x32.png',
  'apple-touch-icon.png',
  'icon-192.png',
  'icon-512.png',
  'og-image.png',
  'site.webmanifest',
];

describe('サイトアイコンと OGP 画像', () => {
  test('index.html がアイコン・マニフェスト・OGP 画像を参照する', () => {
    assert.ok(INDEX_HTML.includes('rel="icon" href="./favicon.ico" sizes="any"'));
    assert.ok(INDEX_HTML.includes('rel="icon" href="./favicon.svg" type="image/svg+xml"'));
    assert.ok(INDEX_HTML.includes('rel="icon" href="./favicon-32x32.png" sizes="32x32" type="image/png"'));
    assert.ok(INDEX_HTML.includes('rel="icon" href="./favicon-16x16.png" sizes="16x16" type="image/png"'));
    assert.ok(INDEX_HTML.includes('rel="apple-touch-icon" href="./apple-touch-icon.png"'));
    assert.ok(INDEX_HTML.includes('rel="manifest" href="./site.webmanifest"'));
    assert.ok(
      INDEX_HTML.includes(
        'property="og:image" content="https://tonbiattack.github.io/query-rush/og-image.png"',
      ),
    );
    assert.ok(INDEX_HTML.includes('name="twitter:card" content="summary_large_image"'));
    assert.ok(
      INDEX_HTML.includes(
        'name="twitter:image" content="https://tonbiattack.github.io/query-rush/og-image.png"',
      ),
    );
  });

  test('参照している画像ファイルが存在し、サイズが正しい', () => {
    for (const file of ASSET_FILES) {
      assert.ok(existsSync(join(PUBLIC, file)), file);
    }

    assert.deepEqual(pngSize(join(PUBLIC, 'favicon-16x16.png')), { width: 16, height: 16 });
    assert.deepEqual(pngSize(join(PUBLIC, 'favicon-32x32.png')), { width: 32, height: 32 });
    assert.deepEqual(pngSize(join(PUBLIC, 'apple-touch-icon.png')), { width: 180, height: 180 });
    assert.deepEqual(pngSize(join(PUBLIC, 'icon-192.png')), { width: 192, height: 192 });
    assert.deepEqual(pngSize(join(PUBLIC, 'icon-512.png')), { width: 512, height: 512 });
    assert.deepEqual(pngSize(join(PUBLIC, 'og-image.png')), { width: 1200, height: 630 });
    assert.deepEqual(icoSizes(join(PUBLIC, 'favicon.ico')), [16, 32, 48]);
  });

  test('favicon.svg がブランドマークを含む', () => {
    const svg = readFileSync(join(PUBLIC, 'favicon.svg'), 'utf8');
    assert.ok(svg.includes('viewBox="0 0 64 64"'));
    assert.ok(svg.includes('aria-label="QUERY RUSH"'));
    assert.ok(svg.includes('#d2454b'));
    assert.ok(svg.includes('#f2ede1'));
  });

  test('Web マニフェストのアイコンが実在する', () => {
    const manifest = JSON.parse(readFileSync(join(PUBLIC, 'site.webmanifest'), 'utf8'));
    assert.equal(manifest.start_url, './');
    assert.equal(manifest.scope, './');
    assert.equal(manifest.display, 'standalone');
    assert.equal(manifest.theme_color, '#14170f');
    assert.ok(manifest.icons.length > 0);
    for (const icon of manifest.icons) {
      const file = icon.src.replace(/^\.\//, '');
      assert.ok(existsSync(join(PUBLIC, file)), icon.src);
    }
  });

  test('静的ビルドがアイコンとマニフェストを dist にコピーする', () => {
    const build = readFileSync(join(ROOT, 'scripts', 'build-static.js'), 'utf8');
    for (const file of ASSET_FILES) {
      assert.ok(build.includes(`'${file}'`), file);
    }
  });

  test('サーバーがアイコンとマニフェストを正しい Content-Type で配信する', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'query-rush-assets-'));
    const dbPath = join(dir, 'test.db');
    createDatabase(dbPath);
    const { server, engine } = createApp({ dbPath });
    await new Promise((resolveListen) => server.listen(0, '127.0.0.1', resolveListen));
    const base = `http://127.0.0.1:${server.address().port}`;

    try {
      const svg = await fetch(`${base}/favicon.svg`);
      assert.equal(svg.status, 200);
      assert.equal(svg.headers.get('content-type'), 'image/svg+xml');

      const png = await fetch(`${base}/og-image.png`);
      assert.equal(png.status, 200);
      assert.equal(png.headers.get('content-type'), 'image/png');

      const manifest = await fetch(`${base}/site.webmanifest`);
      assert.equal(manifest.status, 200);
      assert.equal(manifest.headers.get('content-type'), 'application/manifest+json; charset=utf-8');
    } finally {
      await new Promise((resolveClose) => server.close(resolveClose));
      engine.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
