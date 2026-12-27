/**
 * Módulos que hacen falta para la primera pantalla y que main.js no importa directamente (los importan otros).
 *
 * El navegador solo descubre un módulo cuando llega el que lo importa: sin esto se pedían en tres tandas, y en una red
 * lenta cada tanda es una espera más. main.js los nombra al final de sus imports, así que se piden todos a la vez justo
 * después de la primera pintura. No cambia el orden en que se ejecutan. Lo escribe scripts/release.mjs.
 */
import { readFileSync } from 'node:fs';
import { posix } from 'node:path';

const START = '// arranque:inicio';
const END = '// arranque:fin';
const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const block = new RegExp(`${START}[^\\n]*\\n[\\s\\S]*?${END}`);

/** Imports estáticos de un módulo; los dinámicos, import('…'), quedan fuera porque son de otras pantallas. */
const staticImports = (file, src) => [...src.matchAll(/^\s*(?:import|export)\s(?:[^'";]*?\sfrom\s*)?'(\.{1,2}\/[^'?]+\.js)[^']*'/gm)]
  .map(m => posix.join(posix.dirname(file), m[1]));

export function startupChain() {
  const own = read('js/main.js').replace(block, '');
  const direct = new Set(staticImports('js/main.js', own));
  const seen = new Set(direct);
  for (const file of seen) for (const dep of staticImports(file, read(file))) seen.add(dep);
  return [...seen].filter(f => !direct.has(f) && f !== 'js/main.js').sort();
}

export function withStartupChain(main, version) {
  if (!block.test(main)) throw new Error(`Falta ${START} … ${END} en js/main.js`);
  const nl = main.includes('\r\n') ? '\r\n' : '\n';
  const lines = startupChain().map(f => `import '${f.replace(/^js\//, './')}?v=${version}';`);
  return main.replace(block, [`${START} (lo escribe npm run release; el porqué, en scripts/startup-chain.mjs)`, ...lines, END].join(nl));
}
