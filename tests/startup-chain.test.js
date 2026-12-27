// La primera pantalla pide todos sus módulos a la vez: main.js nombra también los que importan los demás.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startupChain, withStartupChain } from '../scripts/startup-chain.mjs';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const main = read('js/main.js');
const version = read('sw.js').match(/const VERSION = '(dev101x-v\d+)'/)[1];

test('arranque: main.js nombra los módulos que faltan, con la versión actual (npm run release)', () => {
  assert.equal(withStartupChain(main, version), main);
  assert.ok(startupChain().length > 5);
});

test('arranque: no adelanta las pantallas que se cargan al abrirlas', () => {
  const lazy = [...main.matchAll(/import\('\.\/([^'?]+)/g)].map(m => `js/${m[1]}`);
  assert.ok(lazy.length >= 4);
  for (const f of lazy) assert.ok(!startupChain().includes(f), `${f} se descargaría al entrar`);
});
