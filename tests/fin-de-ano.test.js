// Capa de fin de año: se enciende y se apaga sola por fecha.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFileSync(join(ROOT, f), 'utf8');
const boot = read('js/theme-boot.js');

// Clases que pone theme-boot.js en <html> para una fecha y una dirección dadas.
function classesOn(date, search = '', stored = {}, url = {}) {
  const classes = new Set();
  const session = { ...stored };
  class FakeDate extends Date { constructor() { super(`${date}T12:00:00`); } }
  vm.runInNewContext(boot, {
    Date: FakeDate,
    document: { documentElement: { classList: { add: c => classes.add(c) } } },
    location: { search, pathname: '/', hash: '', ...url },
    requestAnimationFrame: () => {},
    addEventListener: () => {},
    localStorage: { getItem: () => null },
    sessionStorage: { getItem: k => session[k] ?? null, setItem: (k, v) => { session[k] = String(v); } }
  });
  return [...classes].sort().join(' ');
}

test('fin de año: del 26 de diciembre al 7 de enero, y «ya en enero» desde el día 1', () => {
  const expected = {
    '2026-11-01': '', '2026-11-02': 'xmas', '2026-12-25': 'xmas',
    '2026-12-26': 'nye xmas', '2026-12-31': 'nye xmas',
    '2027-01-01': 'nye nye-ya xmas', '2027-01-07': 'nye nye-ya xmas',
    '2027-01-08': '', '2027-06-15': '',
    '2027-12-26': 'nye xmas' // y cada año, sin tocar nada
  };
  for (const [date, classes] of Object.entries(expected)) assert.equal(classesOn(date), classes, date);
});

test('videos: la lista espera solo al entrar por el enlace de un video', () => {
  const at = (pathname, hash) => classesOn('2027-06-15', '', {}, { pathname, hash });
  assert.equal(at('/explicado/', '#a02-fallos-criptograficos'), 'con-ancla');
  assert.equal(at('/explicado/', ''), '');
  assert.equal(at('/explicado/', '#otra-cosa'), '');
  assert.equal(at('/', '#/mis-cursos'), '');
});

test('fin de año: las direcciones de prueba la fuerzan o la apagan y se recuerdan en la pestaña', () => {
  assert.equal(classesOn('2027-06-15', '?fin=1'), 'nye xmas');
  assert.equal(classesOn('2027-06-15', '?fin=2'), 'nye nye-ya xmas');
  assert.equal(classesOn('2026-12-31', '?fin=0'), 'xmas');
  assert.equal(classesOn('2026-12-31', '?navidad=0'), '');
  assert.equal(classesOn('2027-06-15', '', { dev101x_fin: '2' }), 'nye nye-ya xmas');
  assert.equal(classesOn('2027-06-15', '?fin=7'), '');
});
