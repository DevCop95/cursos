// Lo que mantiene ligera la portada (lo midió Lighthouse): sin emojis al pintarla, el fondo espera al primer movimiento
// y cada captura del móvil tiene su copia de 320 px.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';

const url = f => new URL(`../${f}`, import.meta.url);
const read = f => readFileSync(url(f), 'utf8');
const login = read('js/views/login.js');

test('portada: sin emojis (Windows abre una fuente de 13 MB con el primero)', () => {
  assert.doesNotMatch(login, /\p{Extended_Pictographic}(?<![✓✔©®])/u);
});

test('portada: cada captura del móvil tiene su copia de 320 px, más ligera', () => {
  const shots = [...login.matchAll(/assets\/landing\/movil-[\w-]+\.webp/g)].map(m => m[0]);
  assert.equal(shots.length, 3);
  for (const f of shots) {
    const small = f.replace('.webp', '-320.webp');
    assert.ok(existsSync(url(small)), `falta ${small} (python videos-src/clay/capturas320.py)`);
    assert.ok(statSync(url(small)).size < statSync(url(f)).size, small);
  }
});

test('portada: la imagen del fondo no se pide hasta el primer movimiento', () => {
  const css = read('css/app.css');
  assert.equal(css.match(/mimo-bg\.webp/g).length, 1);
  assert.match(css, /\.agua #water-bg-image \{ background-image: url\('\.\.\/assets\/mimo-bg\.webp'\); \}/);
  assert.match(read('js/water-reveal.js'), /classList\.add\('agua'\)/);
});
