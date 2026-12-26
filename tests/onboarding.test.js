import { test } from 'node:test';
import assert from 'node:assert/strict';
import { START_COURSE, isFirstRun, guidedCommand } from '../js/lib/onboarding.js';
import { ROADMAP } from '../js/lib/roadmap.js';
import { PUBLIC_COURSES } from '../js/lib/public-courses.js';

const base = { role: 'student', localSteps: {}, courseProgress: [], enabledCourses: [START_COURSE] };

test('el curso inicial es el primero de la ruta y es gratis', () => {
  assert.equal(ROADMAP.base.steps[0], START_COURSE);
  assert.equal(PUBLIC_COURSES.find(c => c.id === START_COURSE).free, true);
});

test('isFirstRun: solo quien no ha hecho nada en ningún curso', () => {
  assert.equal(isFirstRun(base), true);
  assert.equal(isFirstRun({ ...base, courseProgress: [{ steps: {}, progress_percentage: 0 }] }), true);
  assert.equal(isFirstRun({ ...base, localSteps: { 'nmap-sv': 'x' } }), false);
  assert.equal(isFirstRun({ ...base, courseProgress: [{ steps: { a: 1 } }] }), false);
  assert.equal(isFirstRun({ ...base, courseProgress: [{ steps: {}, completed_at: '2026-01-01' }] }), false);
});

test('isFirstRun: ni admin, ni sin acceso, ni si el servidor no respondió', () => {
  assert.equal(isFirstRun({ ...base, role: 'admin' }), false);
  assert.equal(isFirstRun({ ...base, enabledCourses: ['pentesting-101'] }), false);
  assert.equal(isFirstRun({ ...base, courseProgress: null }), false);
});

const content = {
  id: START_COURSE,
  steps: { a: { command: 'whoami', concept: 'Quién eres.' }, b: { command: 'pwd', concept: 'Dónde estás.' }, c: { command: 'ls' } },
  syllabus: [{ module: 'M1', lessons: [{ id: 'l1', requires: ['a', 'b', 'q-l1'] }, { id: 'l2', requires: ['c'] }] }]
};

test('guidedCommand: guía cada comando de la primera lección y luego se retira', () => {
  assert.deepEqual(guidedCommand(content, {}), { command: 'whoami', concept: 'Quién eres.', index: 1, total: 3 });
  assert.equal(guidedCommand(content, { a: 1 }).command, 'pwd');
  assert.equal(guidedCommand(content, { a: 1 }).index, 2);
  assert.equal(guidedCommand(content, { a: 1, b: 1 }), null); // falta la pregunta
  assert.equal(guidedCommand(content, { a: 1, b: 1, 'q-l1': 1 }), null); // ya va por la segunda
  assert.equal(guidedCommand({ ...content, id: 'git-github-101' }, {}), null);
});
