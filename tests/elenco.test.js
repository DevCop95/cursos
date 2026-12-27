// Figuras de plastilina: el personaje de cada curso (de pie y de busto), las escenas de cada pestaña y los objetos. Cada una
// tiene estilo e imagen, ninguna imagen sobra y todas son decorativas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { COURSE_CAST, COURSE_THING, castFigure, thingFigure, courseBust, bustSrc } from '../js/lib/course-cast.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFileSync(join(ROOT, f), 'utf8');
const courses = JSON.parse(read('scripts/course-pages.json')).courses;

test('personajes: cada curso publicado tiene el suyo en su página, decorativo para un lector de pantalla', () => {
  for (const c of courses.filter(x => x.published !== false)) {
    assert.ok(COURSE_CAST[c.id], `falta el personaje de ${c.id}`);
    assert.ok(read(`${c.slug}/index.html`).includes(castFigure(c.id, 'cabecera')), `/${c.slug}/ no lo muestra (npm run pages)`);
    assert.match(castFigure(c.id, 'cabecera'), /aria-hidden="true"/);
    assert.ok(COURSE_THING[c.id] && read(`${c.slug}/index.html`).includes(thingFigure(c.id)), `/${c.slug}/ no muestra su objeto (npm run pages)`);
    assert.match(courseBust(c.id), /alt=""/);
  }
});

test('personajes: un curso sin personaje no pinta nada', () => {
  for (const html of [castFigure('no-existe', 'aula'), thingFigure('no-existe'), courseBust('no-existe'), bustSrc('no-existe')]) assert.equal(html, '');
});

test('figuras: cada una tiene estilo e imagen, no sobra ninguna y pesan poco', () => {
  const css = read('css/app.css');
  const styled = re => [...css.matchAll(re)].map(m => m[1]).sort();
  const views = readdirSync(join(ROOT, 'js/views')).map(f => read(`js/views/${f}`));
  const markup = [...views, read('js/lib/course-cast.js'), read('explicado/index.html')].join('\n');
  const people = [...new Set([...Object.values(COURSE_CAST), 'devia-busto'])].sort();
  const scenes = [...new Set([...markup.matchAll(/class="mesa mesa-([a-z]+)/g)].map(m => m[1]))].sort();
  const things = [...new Set([...Object.values(COURSE_THING), 'trofeo', 'pato'])].sort();
  assert.deepEqual(styled(/\.pj-([a-z-]+) \{ (?:--pie: [\d.]+; )?--figura: url\('\.\.\/assets\/elenco\/\1\.webp\?v=\d+'\)/g), people);
  assert.deepEqual(styled(/\.mesa-([a-z]+) \{ (?:--prop: [\d.]+; )?--figura: url\('\.\.\/assets\/elenco\/mesa-\1\.webp\?v=\d+'\)/g), scenes);
  assert.deepEqual(styled(/\.cosa-([a-z]+) \{ --pie: [\d.]+; --figura: url\('\.\.\/assets\/elenco\/cosa-\1\.webp\?v=\d+'\)/g), things);
  const expected = [...people, ...scenes.map(n => `mesa-${n}`), ...things.map(n => `cosa-${n}`), ...new Set(Object.values(COURSE_CAST).map(n => `busto-${n}`))].map(n => `${n}.webp`);
  // Las animadas (todo menos los bustos) llevan además su copia AVIF, con la misma versión que el WebP.
  const light = [...people, ...scenes.map(n => `mesa-${n}`), ...things.map(n => `cosa-${n}`)];
  assert.deepEqual(readdirSync(join(ROOT, 'assets/elenco')).sort(), [...expected, ...light.map(n => `${n}.avif`), 'oficina.webp', 'oficina.mp4'].sort());
  for (const n of light) {
    const v = css.match(new RegExp(`--figura: url\\('\\.\\./assets/elenco/${n}\\.webp\\?v=(\\d+)'\\)`))[1];
    assert.ok(css.includes(`image-set(url('../assets/elenco/${n}.avif?v=${v}') type('image/avif'), url('../assets/elenco/${n}.webp?v=${v}') type('image/webp'))`), `${n}: falta su AVIF en css/app.css (videos-src/clay/ligeras.py)`);
    assert.ok(statSync(join(ROOT, 'assets/elenco', `${n}.avif`)).size < statSync(join(ROOT, 'assets/elenco', `${n}.webp`)).size, `${n}: el AVIF no ahorra nada`);
  }
  for (const f of expected) assert.ok(statSync(join(ROOT, 'assets/elenco', f)).size < 260 * 1024, `${f} pesa demasiado`);
  assert.ok(statSync(join(ROOT, 'assets/elenco/oficina.mp4')).size < 1024 * 1024, 'el video de la portada pesa menos de 1 MB');
});

test('figuras: cada pestaña tiene su escena y es decorativa para un lector de pantalla', () => {
  for (const [f, scene] of [['js/views/courses.js', 'cursos'], ['js/views/courses.js', 'catalogo'], ['js/views/comunidad.js', 'comunidad'], ['js/views/perfil.js', 'perfil'], ['js/views/admin.js', 'admin'], ['js/views/login.js', 'consola'], ['js/views/login.js', 'fiesta'], ['explicado/index.html', 'videos']]) {
    assert.match(read(f), new RegExp(`<span class="mesa mesa-${scene}[^"]*" aria-hidden="true"></span>`), `${f}: ${scene}`);
  }
});

test('portada: el video de la oficina no arranca solo, no suena y se puede pausar', () => {
  const src = read('js/views/login.js'), [tag] = src.match(/<video data-oficina[^>]*>/);
  assert.match(tag, / muted /);
  assert.match(tag, / playsinline /);
  assert.match(tag, /preload="none"/);
  assert.doesNotMatch(tag, /autoplay| src=/);
  assert.match(src, /data-oficina-pausa/);
  assert.match(src, /prefers-reduced-motion: reduce/);
});

test('mensajes: la ventana deja claro que responde el administrador y no Devia', () => {
  const src = read('js/views/messages.js');
  assert.match(src, /pj-devia-busto pj-ayuda" aria-hidden="true"/);
  assert.match(src, /el administrador te responde aquí/);
});
