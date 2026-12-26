// Capa de fin de año: se enciende y se apaga sola por fecha, y cada figura que se usa existe y pesa poco.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFileSync(join(ROOT, f), 'utf8');
const boot = read('js/theme-boot.js');

// Clases que pone theme-boot.js en <html> para una fecha y una dirección dadas.
function classesOn(date, search = '', stored = {}) {
  const classes = new Set();
  const session = { ...stored };
  class FakeDate extends Date { constructor() { super(`${date}T12:00:00`); } }
  vm.runInNewContext(boot, {
    Date: FakeDate,
    document: { documentElement: { classList: { add: c => classes.add(c) } } },
    location: { search },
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

test('fin de año: las direcciones de prueba la fuerzan o la apagan y se recuerdan en la pestaña', () => {
  assert.equal(classesOn('2027-06-15', '?fin=1'), 'nye xmas');
  assert.equal(classesOn('2027-06-15', '?fin=2'), 'nye nye-ya xmas');
  assert.equal(classesOn('2026-12-31', '?fin=0'), 'xmas');
  assert.equal(classesOn('2026-12-31', '?navidad=0'), '');
  assert.equal(classesOn('2027-06-15', '', { dev101x_fin: '2' }), 'nye nye-ya xmas');
  assert.equal(classesOn('2027-06-15', '?fin=7'), '');
});

test('fin de año: cada figura que se usa tiene su estilo y su imagen, y ninguna sobra', () => {
  const files = readdirSync(join(ROOT, 'assets/fin')).sort();
  const css = read('css/app.css');
  const views = readdirSync(join(ROOT, 'js/views')).map(f => read(`js/views/${f}`));
  const markup = [...views, read('explicado/index.html'), read('scripts/course-pages.mjs')].join('\n');
  const used = [...new Set([...markup.matchAll(/class="ny ny-([a-z]+)/g)].map(m => m[1]))].sort();
  const styled = [...css.matchAll(/\.ny-([a-z]+) \{ --pie: [\d.]+; --figura: url\('\.\.\/assets\/fin\/([a-z]+)\.webp\?v=\d+'\)/g)];
  assert.ok(used.length >= 8, 'una figura por pestaña');
  assert.deepEqual(styled.map(m => m[1]).sort(), used);
  assert.deepEqual(styled.map(m => `${m[2]}.webp`).sort(), files);
  for (const f of files) assert.ok(statSync(join(ROOT, 'assets/fin', f)).size < 200 * 1024, `${f} pesa menos de 200 KB`);
});

test('fin de año: las figuras son decorativas para un lector de pantalla y están en todas las páginas de curso', () => {
  const pages = JSON.parse(read('scripts/course-pages.json')).courses.map(c => `${c.slug}/index.html`);
  assert.ok(pages.length > 0);
  for (const f of [...pages, 'explicado/index.html']) assert.match(read(f), /<span class="ny ny-[a-z]+ [^"]*" aria-hidden="true"><\/span>/, f);
  for (const f of readdirSync(join(ROOT, 'js/views'))) for (const [tag] of read(`js/views/${f}`).matchAll(/<span class="ny [^>]*>/g)) assert.match(tag, /aria-hidden="true"/, f);
});
