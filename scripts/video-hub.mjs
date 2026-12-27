/**
 * Página de videos (/explicado/): escribe en el HTML las diez tarjetas y junta en explicado/datos.js los textos que usa.
 *
 * Con las tarjetas ya en la página se ven antes de que cargue ningún script, no empujan lo que hay debajo y Google las lee.
 * datos.js evita pedir las diez escenas por separado (y lo que solo sirve para las pruebas).
 *
 * Fuente: explicado/escenas/*.js, explicado/videos/index.json (duraciones) y VERSION_VIDEOS de explicado/escena.js.
 * Uso: npm run pages
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { SCENES } from '../explicado/escenas/index.js';
import { iconSvg } from '../explicado/icono.js';

const url = f => new URL(`../explicado/${f}`, import.meta.url);
const read = f => readFileSync(url(f), 'utf8');
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fmt = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const durations = JSON.parse(read('videos/index.json'));
const version = read('escena.js').match(/VERSION_VIDEOS = '([^']+)'/)[1];

// Las dos primeras portadas se ven al entrar: se piden ya. Las demás, al acercarse.
const card = (s, i) => `            <li>
              <a href="#${s.id}" class="group h-full flex flex-col rounded-2xl border border-line bg-surface hover:border-accent/60 overflow-hidden transition-colors">
                <span class="relative block bg-term" style="aspect-ratio:16/9">
                  <img src="videos/${s.id}-tarjeta.webp${version}" alt="" width="800" height="450" ${i === 0 ? 'fetchpriority="high"' : i === 1 ? 'decoding="async"' : 'loading="lazy" decoding="async"'} class="w-full h-full object-cover" />
                  <span class="absolute left-3 bottom-3"><span class="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-accent text-white shadow-md group-hover:bg-accent2 transition-colors">${iconSvg('play', 'w-6 h-6')}</span></span>
                </span>
                <span class="flex flex-col gap-1.5 p-4">
                  <span class="flex items-center justify-between"><span class="font-mono text-[11px] font-bold text-accent">${esc(s.code)}</span><span class="font-mono text-[11px] text-muted">${fmt(durations[s.id])}</span></span>
                  <span class="text-[15px] font-bold leading-snug">${esc(s.title)}</span>
                  <span class="text-[13px] text-ink2 leading-relaxed">${esc(s.blurb)}</span>
                </span>
              </a>
            </li>`;

const page = read('index.html');
const nl = page.includes('\r\n') ? '\r\n' : '\n';
const next = page.replace(/(<ol id="lista"[^>]*>)[\s\S]*?(<\/ol>)/, (m, open, close) => `${open}\n${SCENES.map(card).join('\n')}\n          ${close}`.replace(/\n/g, nl));
if (!next.includes(`#${SCENES[9].id}`)) throw new Error('No se encontró <ol id="lista"> en explicado/index.html');
writeFileSync(url('index.html'), next);

const data = SCENES.map(({ id, code, title, blurb, steps }) => ({ id, code, title, blurb, steps: steps.map(({ title, text, points }) => ({ title, text, points })) }));
writeFileSync(url('datos.js'), `// Generado por scripts/video-hub.mjs (npm run pages) a partir de escenas/. No editar a mano.\nexport const VIDEOS = ${JSON.stringify(data, null, 1)};\n`);
console.log(`explicado/: ${SCENES.length} tarjetas y datos.js`);
