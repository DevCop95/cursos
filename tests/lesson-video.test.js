import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extraChapterHtml, fmtTime, videoCardHtml } from '../js/views/lesson-panel.js';
import { courseFocus, lessonClip } from '../js/lib/course-focus.js';

const clip = { id: 'testvideo01', label: 'Un ejemplo', author: 'Otra fuente', duration: '1:02:30', start: 3725 };
const lesson = { id: 'a1', requires: ['a'], title: '1.1 Inicio', clip };

test('un vídeo propio funciona con o sin vídeo general y no adelanta el capítulo siguiente', () => {
  const syllabus = [{ lessons: [lesson, { id: 'b1', requires: ['b'], video: { start: 55, label: 'Dos' } }] }];
  const course = { syllabus, video: { id: 'testvideo02' } };
  for (const content of [course, { syllabus }]) {
    const focus = courseFocus(content, {});
    assert.deepEqual(focus.video, clip);
    assert.equal(focus.videoSeen, false);
  }
  assert.equal(courseFocus(course, { a: true }).video.start, 55);
  const html = videoCardHtml({ ...clip, lesson, clipLesson: lesson.id, action: 'c-video', title: clip.label });
  assert.match(html, /data-start="3725" data-clip="a1"/);
  assert.match(html, /vi\/testvideo01\//);
  assert.match(html, /Otra fuente/);
});

test('se descartan las referencias incompletas y los saltos fuera del vídeo de la lección', () => {
  for (const invalid of [{ id: '../fake' }, { id: ['testvideo01'] }, { start: 3750 }, { start: -1 }, { start: '0' }, { author: '' }, { duration: '4:61' }]) {
    assert.equal(lessonClip({ clip: { ...clip, ...invalid } }), null);
  }
  assert.equal(lessonClip({ clip: { ...clip, start: 0 } }).start, 0);
});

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
