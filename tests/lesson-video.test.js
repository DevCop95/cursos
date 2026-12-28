import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extraChapterHtml, fmtTime } from '../js/views/lesson-panel.js';

const chapters = [{ start: 0, label: 'Inicio' }, { start: 95, label: 'Resumen' }, { start: 3725, label: 'Ejemplo' }];
const render = also => extraChapterHtml({ start: 95, also }, chapters);

test('el segundo botón abre su propio minuto, incluso si el tema se explica antes', () => {
  const html = render({ start: 3725, label: 'Leer <datos>' });
  assert.match(html, /data-action="c-video" data-start="3725"/);
  assert.match(html, /Leer &lt;datos&gt;/);
  assert.match(html, /1:02:05/);
  assert.match(render({ start: 0 }), /data-start="0"/);
  assert.match(render({ start: 0 }), /Inicio/);
  assert.deepEqual([0, 95, 3599, 3600].map(fmtTime), ['0:00', '1:35', '59:59', '1:00:00']);
});

test('sin un segundo capítulo válido y distinto se conserva un único acceso', () => {
  for (const start of [undefined, null, -1, 95, 1234, '0', 7.5]) {
    assert.equal(render({ start }), '');
  }
  assert.equal(render(undefined), '');
  assert.equal(extraChapterHtml({ start: 95, also: { start: 0 } }, undefined), '');
});
