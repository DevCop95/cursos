import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { PUBLIC_COURSES } from '../js/lib/public-courses.js';

const site = 'https://cursos.dev101x.online/';
const read = path => readFileSync(new URL('../' + path, import.meta.url));
const main = 'assets/og-image.jpg';
const previews = [
  ...['', 'privacidad/', 'terminos/', 'cookies/'].map(page => [page, main]),
  ...[...PUBLIC_COURSES.map(c => c.slug), 'explicado'].map(slug => [slug + '/', 'assets/og/' + slug + '.jpg'])
];

test('cada página pública apunta a su portada actual sin ejecutar JavaScript', () => {
  for (const [page, file] of previews) {
    const head = read(page + 'index.html').toString().split('</head>')[0];
    const meta = key => {
      const tags = [...head.matchAll(/<meta (?:property|name)="([^"]+)" content="([^"]*)"/g)].filter(m => m[1] === key);
      assert.equal(tags.length, 1, page + key);
      return tags[0][2];
    };
    const jpg = read(file);
    assert.equal(jpg.readUInt16BE(0), 0xffd8, file);
    const digest = createHash('sha256').update(jpg).digest('hex').slice(0, 12);
    for (const key of ['og:image', 'og:image:secure_url', 'twitter:image']) {
      assert.equal(meta(key), site + file + '?v=' + digest, page + key);
    }
    assert.equal(meta('og:url'), site + page);
    assert.equal(meta('twitter:url'), site + page);
    assert.equal(meta('twitter:card'), 'summary_large_image');
    assert.equal(meta('og:image:type'), 'image/jpeg');
    assert.equal(meta('og:image:width'), '1200');
    assert.equal(meta('og:image:height'), '630');
    assert.ok(meta('og:image:alt').trim());
    assert.equal(meta('twitter:image:alt'), meta('og:image:alt'));
  }
});
