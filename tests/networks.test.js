import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NETWORKS, SITE_HOST, readNetwork, withoutNetwork, inAppBrowser, browserUrl, androidIntent } from '../js/lib/networks.js';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('?red= solo acepta las redes de la lista', () => {
  assert.deepEqual(readNetwork('?red=tiktok'), { id: 'tiktok', fromApp: false });
  assert.deepEqual(readNetwork('?red=TikTok&app=1'), { id: 'tiktok', fromApp: true });
  for (const q of ['', '?red=', '?red=otra', '?red=<b>', '?code=abc']) assert.equal(readNetwork(q), null);
});

test('al limpiar la dirección se conservan los demás parámetros (?code= de Google, ?baja=)', () => {
  assert.equal(withoutNetwork('?red=tiktok&app=1'), '');
  assert.equal(withoutNetwork('?red=tiktok&code=abc'), '?code=abc');
});

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-A546E Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36';

test('reconoce el navegador interno de cada app', () => {
  const cases = [
    [`${IPHONE} Mobile/22B83 musical_ly_37.0.0 JsSdk/2.0 NetType/WIFI Channel/App Store ByteLocale/es`, 'TikTok', false],
    [`${ANDROID} trill_370004 BytedanceWebview/d8a21c6`, 'TikTok', true],
    [`${IPHONE} Mobile/22B83 Instagram 359.0.0.27.89 (iPhone15,2; iOS 18_1; es_CO)`, 'Instagram', false],
    [`${ANDROID} Instagram 359.0.0.59.89 Android (34/14; 450dpi; samsung)`, 'Instagram', true],
    [`${ANDROID} [FB_IAB/FB4A;FBAV/490.0.0.63.82;]`, 'Facebook', true],
    [`${ANDROID} [FB_IAB/Orca-Android;FBAV/485.0.0.42.78;]`, 'Messenger', true],
    [`${IPHONE} Mobile/22B83 [LinkedInApp]/9.30.1`, 'LinkedIn', false],
    [ANDROID, '', true],
    [`${IPHONE} Mobile/22B83`, '', false]
  ];
  for (const [ua, app, android] of cases) assert.deepEqual(inAppBrowser(ua), { app, android }, ua);
});

test('los navegadores normales y la app instalada entran con Google sin aviso', () => {
  const normal = [
    `${IPHONE} Version/18.1 Mobile/15E148 Safari/604.1`,
    `${IPHONE} CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1`,
    `${IPHONE} FxiOS/133.0 Mobile/15E148 Safari/605.1.15`,
    'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
    'Mozilla/5.0 (Linux; Android 14; SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
    'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0', ''
  ];
  for (const ua of normal) assert.equal(inAppBrowser(ua), null, ua);
  assert.equal(inAppBrowser(`${IPHONE} Mobile/22B83`, { standalone: true }), null);
});

test('la dirección para el navegador conserva la red y no cuenta otra visita', () => {
  assert.equal(browserUrl(null), `https://${SITE_HOST}/`);
  const url = browserUrl('tiktok');
  assert.deepEqual(readNetwork(new URL(url).search), { id: 'tiktok', fromApp: true });
  assert.match(androidIntent(url), /^intent:\/\/cursos\.dev101x\.online\/\?red=tiktok&app=1#Intent;scheme=https;.*;end$/);
});

test('cada red tiene su enlace corto: lleva a la portada, sin indexar y fuera del sitemap', () => {
  const sitemap = read('sitemap.xml');
  for (const { id } of NETWORKS) {
    const html = read(`${id}/index.html`);
    assert.match(html, new RegExp(`http-equiv="refresh" content="0; url=/\\?red=${id}"`));
    assert.match(html, /<meta name="robots" content="noindex"/);
    assert.match(html, new RegExp(`property="og:url" content="https://${SITE_HOST}/${id}/"`));
    assert.match(html, /property="og:image" content="https/);
    assert.doesNotMatch(html, /<script/);
    assert.ok(!sitemap.includes(`/${id}/`));
  }
});

test('el servidor acepta las mismas redes que la web', t => {
  let sql;
  try { sql = read('supabase/migrations/dev101x_link_visits.sql'); } catch (e) { t.skip('el esquema no se publica'); return; }
  const lists = [...sql.matchAll(/in \(('tiktok'[^)]*)\)/g)].map(m => m[1].replace(/['\s]/g, '').split(','));
  assert.equal(lists.length, 2);
  for (const l of lists) assert.deepEqual(l, NETWORKS.map(n => n.id));
});
