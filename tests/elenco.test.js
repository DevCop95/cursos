// Personajes de los cursos y Devia en los mensajes: cada curso tiene el suyo, con estilo e imagen, y ninguna imagen sobra.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { COURSE_CAST, castFigure } from '../js/lib/course-cast.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFileSync(join(ROOT, f), 'utf8');
const courses = JSON.parse(read('scripts/course-pages.json')).courses;

test('personajes: cada curso publicado tiene el suyo en su página, decorativo para un lector de pantalla', () => {
  for (const c of courses.filter(x => x.published !== false)) {
    assert.ok(COURSE_CAST[c.id], `falta el personaje de ${c.id}`);
    assert.ok(read(`${c.slug}/index.html`).includes(castFigure(c.id, 'cabecera')), `/${c.slug}/ no lo muestra (npm run pages)`);
    assert.match(castFigure(c.id, 'cabecera'), /aria-hidden="true"/);
  }
});

test('personajes: un curso sin personaje no pinta nada', () => {
  assert.equal(castFigure('no-existe', 'aula'), '');
});

test('personajes: cada uno tiene estilo e imagen, no sobra ninguna y pesan poco', () => {
  const styled = [...read('css/app.css').matchAll(/\.pj-([a-z-]+) \{ (?:--pie: [\d.]+; )?--figura: url\('\.\.\/assets\/elenco\/([a-z-]+)\.webp\?v=\d+'\)/g)];
  const used = [...new Set([...Object.values(COURSE_CAST), 'devia-busto'])].sort();
  const files = readdirSync(join(ROOT, 'assets/elenco')).sort();
  assert.deepEqual(styled.map(m => m[1]).sort(), used);
  assert.deepEqual(styled.map(m => `${m[2]}.webp`).sort(), files);
  for (const f of files) assert.ok(statSync(join(ROOT, 'assets/elenco', f)).size < 260 * 1024, `${f} pesa demasiado`);
});

test('mensajes: la ventana deja claro que responde el administrador y no Devia', () => {
  const src = read('js/views/messages.js');
  assert.match(src, /pj-devia-busto pj-ayuda" aria-hidden="true"/);
  assert.match(src, /el administrador te responde aquí/);
});
