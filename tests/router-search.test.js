import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolveRoute, ROUTES } from '../js/router.js';
import { buildIndex, search } from '../js/search.js';

test('sin sesión todo redirige a login', () => {
  assert.deepEqual(resolveRoute('#/perfil', { authenticated: false }), { route: 'login', param: null, redirect: '#/login' });
  assert.equal(resolveRoute('#/login', { authenticated: false }).redirect, null);
});

test('rutas válidas, desconocidas y parámetro por defecto', () => {
  assert.equal(resolveRoute('#/perfil', { authenticated: true }).route, 'perfil');
  assert.equal(resolveRoute('#/aula-interactiva', { authenticated: true }).param, 'pentesting-101');
  assert.equal(resolveRoute('#/nada', { authenticated: true }).redirect, '#/mis-cursos');
  assert.equal(resolveRoute('', { authenticated: true }).route, 'mis-cursos');
});

test('el panel de admin exige rol admin', () => {
  const denied = resolveRoute('#/panel-admin', { authenticated: true, admin: false });
  assert.equal(denied.route, 'mis-cursos');
  assert.equal(denied.denied, true);
  assert.equal(resolveRoute('#/panel-admin', { authenticated: true, admin: true }).route, 'panel-admin');
});

test('búsqueda: sin tildes, por comando y oculta admin a alumnos', () => {
  const idx = buildIndex({ admin: false });
  assert.ok(search(idx, 'deteccion versiones').some(r => r.kind === 'Lección'));
  assert.equal(search(idx, 'netstat')[0].title, 'netstat.exe');
  assert.ok(!search(idx, 'administracion').some(r => r.href === '#/panel-admin'));
  assert.ok(search(buildIndex({ admin: true }), 'administracion').some(r => r.href === '#/panel-admin'));
});

test('la ruta de la comunidad existe con sesión y redirige al acceso sin ella', () => {
  assert.equal(resolveRoute('#/comunidad', { authenticated: true }).route, 'comunidad');
  assert.equal(resolveRoute('#/comunidad', { authenticated: false }).route, 'login');
});

test('404.html reconoce todas las rutas válidas de ROUTES más login', () => {
  const html = readFileSync(new URL('../404.html', import.meta.url), 'utf8');
  const match = html.match(/var validRoutes = (\[[^\]]+\]);/);
  assert.ok(match, 'validRoutes en 404.html');
  const list = JSON.parse(match[1].replace(/'/g, '"'));
  for (const r of ROUTES) {
    assert.ok(list.includes(r), `404.html debe incluir la ruta ${r}`);
  }
  assert.ok(list.includes('login'), '404.html debe incluir la ruta login');
});
