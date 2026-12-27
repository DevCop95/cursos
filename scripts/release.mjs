/**
 * Prepara un despliegue: pone la versión nueva en TODAS las URLs de los módulos.
 *
 * La CDN guarda los .js varias horas. Si solo main.js lleva ?v=, un despliegue puede mezclar
 * un main.js nuevo con módulos viejos y la app deja de cargar. Con ?v= en cada import (y en el
 * registro del service worker) cada versión usa URLs nuevas que la CDN aún no tiene guardadas.
 *
 * Uso: npm run release            → sube un número (dev101x-v35 → dev101x-v36)
 *      npm run release -- v40     → versión concreta
 */
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { withStartupChain } from './startup-chain.mjs';

const ROOT = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const read = f => readFileSync(join(ROOT, f), 'utf8');
const write = (f, s) => writeFileSync(join(ROOT, f), s);

const current = (read('sw.js').match(/const VERSION = 'dev101x-v(\d+)'/) || [])[1];
if (!current) throw new Error('No se encontró VERSION en sw.js');
const arg = (process.argv[2] || '').replace(/^v/, '');
const next = `dev101x-v${arg || Number(current) + 1}`;

function jsFiles(dir) {
  return readdirSync(join(ROOT, dir)).flatMap(name => {
    const rel = `${dir}/${name}`;
    if (statSync(join(ROOT, rel)).isDirectory()) return jsFiles(rel);
    return /\.js$/.test(name) && !name.startsWith('__') ? [rel] : [];
  });
}

// 1. Imports relativos de los módulos (también los dinámicos, import('./x.js')): './x.js' → './x.js?v=<versión>'.
let changed = 0;
for (const file of [...jsFiles('js'), ...jsFiles('explicado')]) {
  const before = read(file);
  const after = before.replace(/((?:from|import)\s*\(?\s*')(\.{1,2}\/[^'?]+\.js)(?:\?v=[^']*)?'/g, `$1$2?v=${next}'`);
  if (after !== before) { write(file, after); changed++; }
}

// 2. Registro del service worker con la versión (la CDN también guarda sw.js).
const main = read('js/main.js').replace(/register\('\.\/sw\.js(?:\?v=[^']*)?'/, `register('./sw.js?v=${next}'`);
write('js/main.js', withStartupChain(main, next)); // y los módulos que se piden de una vez al entrar

// 3. index.html y sw.js: versión y lista de precarga con las mismas URLs que usan los imports.
// Sin <link rel="modulepreload">: se probó en la v97 y la primera visita pintaba más tarde (0,5 s → 1,25 s),
// porque los ~30 módulos competían con el CSS y las fuentes; la carga total no mejoraba.
write('index.html', read('index.html').replace(/dev101x-v\d+/g, next));
// Páginas estáticas de cada curso (scripts/course-pages.mjs).
const { courses } = JSON.parse(read('scripts/course-pages.json'));
for (const slug of [...courses.map(c => c.slug), 'lab-linux', 'lab-red', 'privacidad', 'terminos', 'cookies']) {
  try { write(`${slug}/index.html`, read(`${slug}/index.html`).replace(/dev101x-v\d+/g, next)); } catch (e) { /* aún no generada */ }
}
// Videos "Explicado": la página y sus URLs ?v= (los imports de los .js ya se actualizaron arriba).
write('explicado/index.html', read('explicado/index.html').replace(/dev101x-v\d+/g, next));
write('lab-linux/embed.html', read('lab-linux/embed.html').replace(/dev101x-v\d+/g, next));
write('lab-linux/lab.js', read('lab-linux/lab.js').replace(/dev101x-v\d+/g, next)); // URL de lab-hook.sh
write('lab-red/lab-red.js', read('lab-red/lab-red.js').replace(/dev101x-v\d+/g, next)); // prototipo del laboratorio de redes
let sw = read('sw.js').replace(/dev101x-v\d+/g, next);
sw = sw.replace(/'(\.\/js\/[^'?]+\.js)(?:\?v=[^']*)?'/g, `'$1?v=${next}'`);
write('sw.js', sw);

console.log(`Versión ${next} (${changed} módulos actualizados). Ahora: npm run build:css && npm test`);
