// Plantilla de las portadas sociales. Las teclas laterales son decorativas.
// El título, la marca y el pie deben caber en el recorte central de 630 × 630.
import { esc } from '../js/lib/html.js';
import { courseLogo } from '../js/lib/course-logos.js';

const headings = {
  inicio: ['Ciberseguridad', 'en español'],
  explicado: ['OWASP Top 10', 'en video'],
  linux: ['Linux', 'desde cero'],
  redes: ['Redes', 'desde cero'],
  'pentesting-nmap': ['Nmap', 'en Windows'],
  'git-github': ['Git y GitHub', 'desde cero'],
  shodan: ['Shodan', 'en la práctica'],
  osint: ['OSINT', 'defensivo'],
  'seguridad-desarrolladores': ['Código', 'seguro'],
  'seguridad-web-defensiva': ['Seguridad web', 'defensiva'],
  'web-hacking': ['Web Hacking', 'OWASP Top 10'],
  'seguridad-ia': ['Seguridad', 'en IA'],
  'respuesta-incidentes': ['Respuesta a', 'incidentes'],
  'busqueda-avanzada': ['Búsqueda', 'avanzada']
};

const circuit = `
  <defs>
    <pattern id="grid" width="25" height="25" patternUnits="userSpaceOnUse">
      <circle cx="12" cy="12" r="1.65" fill="#d3cec5"/>
    </pattern>
    <g id="side">
      <rect width="275" height="630" fill="url(#grid)"/>
      <g fill="none" stroke="#a6b9aa" stroke-width="3">
        <path d="M-5 100H70L162 192V300 M-5 137H56L128 209V300 M-5 174H42L94 226V300
          M162 0V75L237 150 M200 300V216L287 129H350 M-5 312H90 M-5 344H90
          M125 380V462L55 532H-5 M162 380V480L95 547V630 M200 380V480L262 542H360 M237 400V455L287 505"/>
        <circle cx="237" cy="150" r="8"/><circle cx="350" cy="129" r="8"/>
        <circle cx="360" cy="542" r="8"/><circle cx="287" cy="505" r="8"/>
      </g>
      <g fill="#005c38">
        <circle cx="162" cy="192" r="6"/><circle cx="125" cy="462" r="6"/>
        <path d="M63 389l6 18 18 6-18 6-6 18-6-18-18-6 18-6z"/>
      </g>
      <path fill="#d6a64a" d="M90 25l7 23 23 7-23 7-7 23-7-23-23-7 23-7z"/>
    </g>
  </defs>
  <use href="#side"/><use href="#side" transform="rotate(180 600 315)"/>`;

const symbols = {
  terminal: '<path d="m4 6 6 6-6 6m9 0h7"/>',
  explicado: '<path d="M6 3v18l15-9z"/>',
  'busqueda-avanzada': '<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',
  shield: '<path d="M12 2 3.5 5v6c0 5 3.5 9 8.5 11 5-2 8.5-6 8.5-11V5z"/><path d="m8.5 12 2.5 2.5 5-5"/>'
};

function keycap(left, logo, slug) {
  const icon = logo ? `<img src="/${esc(logo)}" width="100" height="100" alt="">`
    : `<svg width="106" height="106" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${left ? 2.5 : 1.7}" stroke-linecap="round" stroke-linejoin="round">${symbols[slug] || symbols.shield}</svg>`;
  return `<div style="position:absolute;top:218px;${left ? 'left' : 'right'}:69px;transform:rotate(${left ? -10 : 10}deg);width:164px;height:164px;border-radius:38px;background:${left ? '#161b22' : '#005c38'};color:${left ? '#9ffdd3' : '#fdfcf9'};border:3px solid ${left ? '#0c0d0e' : '#003f27'};box-shadow:inset 0 3px 0 #ffffff30,0 15px 0 ${left ? '#0c0d0e' : '#003f27'},0 28px 26px #0c0d0e30;display:grid;place-items:center">${icon}</div>`;
}

export function socialCard({ slug, id, short, free, duration }) {
  const [first, second] = headings[slug] || [short, 'en español'];
  const caption = slug === 'inicio' ? 'Practica en tu navegador'
    : slug === 'explicado' ? '10 videos gratis'
    : `Curso ${free ? 'gratis' : 'premium'} · ${duration.toLowerCase()}`;
  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <link rel="stylesheet" href="/css/fonts.css">
</head>
<body style="margin:0;background:#f3f0ea;color:#0c0d0e;font-family:'Bricolage Grotesque',sans-serif">
  <svg width="1200" height="630" style="position:absolute;inset:0">${circuit}</svg>
  ${keycap(true, '', 'terminal')}
  ${keycap(false, courseLogo(id), slug)}
  <main style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:49px;white-space:nowrap">
    <header style="display:flex;align-items:center;gap:15px;font-weight:750;font-size:43px;letter-spacing:-2px">
      <img src="/assets/icon-192.png" alt="" width="64" height="64" style="border-radius:15px;image-rendering:pixelated">
      <span>Dev<span style="color:#005c38">101x</span></span>
    </header>
    <h1 style="margin:0;font-weight:800;text-align:center;line-height:1;letter-spacing:-.055em;font-size:108px">
      <span>${esc(first)}</span><span style="display:block;color:#005c38">${esc(second)}</span>
    </h1>
    <footer style="font:500 27px 'DM Mono',monospace;color:#282b29">${esc(caption)}</footer>
  </main>
</body>
</html>`;
}

// Se ejecuta en Chromium antes de capturar. No se publican imágenes con fuentes de
// sustitución, logos rotos ni texto que quedaría fuera de una miniatura cuadrada.
export async function fitSocialCard() {
  await Promise.all([...document.images].map(img => img.decode()));
  await document.fonts.ready;
  for (const font of ['800 108px "Bricolage Grotesque"', '500 27px "DM Mono"']) {
    if (!(await document.fonts.load(font)).length) throw new Error('Falta la fuente ' + font);
  }
  const heading = document.querySelector('h1');
  const width = Math.max(...Array.from(heading.children, child => child.getBoundingClientRect().width));
  heading.style.fontSize = Math.min(108, Math.floor(108 * 556 / width)) + 'px';
  for (const item of document.querySelector('main').children) {
    const { left, right, top, bottom } = item.getBoundingClientRect();
    if (left < 310 || right > 890 || top < 40 || bottom > 590) throw new Error('Revisar recorte de ' + item.textContent);
  }
}
