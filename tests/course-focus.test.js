import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cardsForCommand, courseFocus, cardToOpen, terminalPlaceholder } from '../js/lib/course-focus.js';

// Curso inventado: una lección sin fichas, comandos con nombre compuesto, una ficha de concepto y otra suelta.
const card = (key, name, cmd, extra = {}) => ({ key, name, cmd, ...extra });
const content = {
  id: 'prueba',
  video: { id: 'x', title: 'Curso', author: 'Autor' },
  terminal: { placeholder: 'git --version · help' },
  explanations: [
    card('config', 'git config', 'git config --global user.name "Ana"'),
    card('log', 'git log · diff', 'git log --oneline'),
    card('files', 'head · tail', 'head -n 5 notas.txt'),
    card('pipes', '| (tubería)', 'cat notas.txt | wc -l', { lessons: ['p3', 'p4'] }),
    card('suelta', 'Consejo', 'algo que no pide nadie')
  ],
  steps: {
    's-ver': { text: 'Versión', command: 'git --version' },
    's-conf': { text: 'Nombre', command: 'git config --global user.name "Tu Nombre"' },
    's-log': { text: 'Historia', command: 'git log --oneline' },
    's-diff': { text: 'Cambios', command: 'git diff' },
    's-head': { text: 'Primeras líneas', command: 'head -n 3 notas.txt' },
    's-cuenta': { text: 'Contar', command: 'cat notas.txt | wc -l' },
    's-cola': { text: 'Final', command: 'cd notas && tail -n 2 notas.txt' }
  },
  quizzes: { p1: { options: ['a', 'b'] } },
  syllabus: [{
    id: 'm1', title: 'Módulo 1', lessons: [
      { id: 'p1', title: '1.1 Empezar', requires: ['s-ver', 'q-p1'] },
      { id: 'p2', title: '1.2 Configurar y mirar', requires: ['s-conf', 's-log'], video: { start: 90, label: 'Configurar' } },
      { id: 'p3', title: '1.3 Contar', requires: ['s-diff', 's-cuenta'] },
      { id: 'p4', title: '1.4 Leer', requires: ['s-head', 's-cola'], video: { start: 300, label: 'Leer' } },
      { id: 'p5', title: '1.5 Reto final', requires: ['f-1'], afterAll: true }
    ]
  }]
};
const keys = content.explanations.map(e => e.key);
const done = (...ids) => Object.fromEntries(ids.map(id => [id, true]));
const upTo = n => done(...content.syllabus[0].lessons.slice(0, n).flatMap(l => l.requires));

test('un comando encuentra su ficha por el nombre, el ejemplo o la parte de una línea compuesta', () => {
  assert.deepEqual(cardsForCommand(content, 'git diff HEAD~1'), ['log']);
  assert.deepEqual(cardsForCommand(content, 'cat a.txt | tail -n 2'), ['files']);
  assert.deepEqual(cardsForCommand(content, 'cat notas.txt | wc -l'), ['pipes']);
  assert.deepEqual(cardsForCommand(content, '  sudo  git   config --list'), ['config']);
  assert.deepEqual(cardsForCommand(content, 'headers'), [], 'un nombre que solo empieza igual no cuenta');
  assert.deepEqual(cardsForCommand(content, 'echo "git log"'), [], 'lo que va entre comillas es texto');
  assert.deepEqual(cardsForCommand(content, ''), []);
});

test('la primera lección no enseña comandos ni video de las siguientes', () => {
  const f = courseFocus(content, {});
  assert.equal(f.lesson.id, 'p1');
  assert.deepEqual([f.step, f.index, f.total], ['s-ver', 1, 2]);
  assert.deepEqual(f.current, ['suelta'], 'una ficha sin lección conocida no se esconde');
  assert.deepEqual(f.later, ['config', 'log', 'files', 'pipes']);
  assert.equal(f.video, null);
  assert.equal(f.videoSeen, false);
});

test('al avanzar aparecen las fichas y el video de cada lección, y se abre la del paso que falta', () => {
  let f = courseFocus(content, upTo(1));
  assert.deepEqual([f.lesson.id, f.activeKey], ['p2', 'config']);
  assert.deepEqual(f.current, ['config', 'log', 'suelta']);
  assert.deepEqual(f.video, { start: 90, label: 'Configurar' });
  f = courseFocus(content, { ...upTo(1), 's-conf': true });
  assert.deepEqual([f.step, f.index, f.activeKey], ['s-log', 2, 'log']);
  f = courseFocus(content, upTo(2));
  assert.deepEqual([f.lesson.id, f.activeKey], ['p3', 'pipes'], 'la ficha del concepto va antes que una ya vista');
  assert.deepEqual(f.seen, ['config']);
  assert.equal(f.video, null);
  assert.equal(f.videoSeen, true, 'el video ya visto sigue a mano');
  f = courseFocus(content, upTo(3));
  assert.deepEqual([f.activeKey, f.later], ['files', []]);
});

test('en el reto final y al acabar están todas las fichas y ninguna abierta', () => {
  for (const steps of [upTo(4), upTo(5)]) {
    const f = courseFocus(content, steps);
    assert.deepEqual([f.current, f.seen, f.later, f.activeKey], [keys, [], [], null]);
  }
  assert.equal(courseFocus(content, upTo(4)).video, null);
  assert.deepEqual(courseFocus(content, upTo(5)).video, { start: 0 });
});

test('cada ficha está en un solo grupo, vaya donde vaya el alumno', () => {
  const all = content.syllabus[0].lessons.flatMap(l => l.requires);
  for (let n = 0; n <= all.length; n++) {
    const f = courseFocus(content, done(...all.slice(0, n)));
    assert.deepEqual([...f.current, ...f.seen, ...f.later].sort(), [...keys].sort(), `con ${n} pasos`);
    assert.ok(f.activeKey === null || f.current.includes(f.activeKey), `con ${n} pasos`);
  }
});

test('un video sin partes por lección está siempre, y sin video no hay nada', () => {
  const plain = { ...content, syllabus: [{ ...content.syllabus[0], lessons: content.syllabus[0].lessons.map(({ video, ...l }) => l) }] };
  assert.deepEqual(courseFocus(plain, {}).video, { start: 0 });
  assert.equal(courseFocus({ ...plain, video: null }, upTo(5)).video, null);
});

test('un curso sin fichas ni pasos no falla', () => {
  const f = courseFocus({ syllabus: [{ lessons: [{ id: 'a', title: 'A', requires: ['x'] }] }] }, {});
  assert.deepEqual([f.current, f.activeKey, f.video], [[], null, null]);
});

test('escribir un comando abre su ficha sin cerrar la del concepto que se practica con él', () => {
  const at = courseFocus(content, upTo(2));
  assert.equal(cardToOpen(content, 'git log', 'config', at), 'log');
  assert.equal(cardToOpen(content, 'git log', 'log', at), null, 'ya está abierta');
  assert.equal(cardToOpen(content, 'ls', 'log', at), null, 'sin ficha no cambia nada');
  const idor = { ...content, explanations: [card('curl', 'curl', 'curl -i /'), card('idor', 'IDOR', 'curl /pedido/2', { lessons: ['p1'] })] };
  assert.equal(cardToOpen(idor, 'curl /pedido/1', 'idor', courseFocus(idor, {})), null);
});

test('la terminal propone el primer comando solo al empezar', () => {
  assert.equal(terminalPlaceholder(content, {}), 'git --version · help');
  assert.equal(terminalPlaceholder(content, upTo(1)), 'Escribe un comando · help');
  assert.equal(terminalPlaceholder({ syllabus: [] }, {}), 'Escribe un comando · help');
});
