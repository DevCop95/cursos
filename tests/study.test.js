import test from 'node:test';
import assert from 'node:assert/strict';
import { glossaryHtml, wrongFeedback, practiceHelp, recapHtml } from '../js/lib/study.js';
import { COURSE, QUIZZES, LESSON_STUDY } from '../js/content.js';

test('glosario prioriza palabras completas y no inyecta el texto de la ficha', () => {
  const html = glossaryHtml({summary: 'UID, GID y DNS en equipo <img>'});
  const title = html.split('</summary>')[0];
  for (const t of ['UID','GID','DNS']) assert.ok(title.includes(t));
  assert.doesNotMatch(title,/IP/);
  assert.doesNotMatch(html,/<img/);
  assert.match(html,/HTTP/);
});

test('explicación de la opción enviada, límite de intentos y texto libre sin eco', () => {
  const aid = {why: 'repaso', choices: {b: 'opción concreta'}};
  assert.match(wrongFeedback(1, aid, 'b'), /opción concreta Te queda 1 intento/);
  assert.match(wrongFeedback(2, aid, 'c'), /repaso Te quedan 2/);
  assert.match(wrongFeedback(0, aid, 'b'), /Sin intentos/);
  assert.doesNotMatch(wrongFeedback(null, aid, 'privado', true), /privado|opción concreta|repaso/);
  assert.ok(wrongFeedback(null, null, 'a').includes('práctica'));
});

test('repaso sin formularios ni texto sin escapar y solo al final del módulo', () => {
  const modules = [{lessons:[{id:'a'},{id:'b'},{id:'c',afterAll:true}]}];
  const data = {b:{why:'<img>',example:'<script>',mistake:'<input>'}};
  const quiz = {b:{question:'<form>'}};
  for (const id of ['a','c','otro']) assert.equal(recapHtml(modules, id, data, quiz), '');
  const html = recapHtml(modules, 'b', data, quiz) + practiceHelp(data.b);
  assert.match(html, /&lt;img&gt;/);
  assert.doesNotMatch(html, /<(form|input|script|button)/);
});

test('todas las lecciones ordinarias del aula pública tienen ayuda y cada módulo tiene un repaso', () => {
  assert.deepEqual(Object.keys(LESSON_STUDY).sort(), Object.keys(QUIZZES).sort());
  for (const [id, quiz] of Object.entries(QUIZZES)) {
    const aid = LESSON_STUDY[id];
    const keys = quiz.options.map(([value]) => value);
    assert.deepEqual(Object.keys(aid.choices).sort(), keys.slice().sort(), id);
    const messages = keys.map(key => wrongFeedback(1, aid, key));
    assert.equal(new Set(messages).size, keys.length, id);
    for (const key of keys) {
      assert.ok(aid.choices[key]?.trim(), id);
      assert.ok(wrongFeedback(0, aid, key).includes(aid.choices[key]), id);
    }
  }
  for (const m of COURSE.syllabus) {
    const cards = m.lessons.map(l => recapHtml(COURSE.syllabus, l.id, LESSON_STUDY, QUIZZES));
    assert.equal(cards.filter(Boolean).length, 1);
    for (const l of m.lessons.filter(l => !l.afterAll)) assert.ok(practiceHelp(LESSON_STUDY[l.id]));
  }
});
