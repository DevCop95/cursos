import { VIDEOS } from './datos.js?v=dev101x-v139';

const $ = id => document.getElementById(id);
const el = {
  hub: $('hub'), video: $('video'),
  ruta: $('v-ruta'), codigo: $('v-codigo'), titulo: $('v-titulo'), resumen: $('v-resumen'),
  mp4: $('v-mp4'), fin: $('v-fin'), pasos: $('v-pasos')
};

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
// Se sube al cambiar los videos (y después, npm run pages): conservan el nombre y la CDN y el navegador los guardan.
const VERSION_VIDEOS = '?v=3';
const archivo = (s, ext) => `videos/${s.id}.${ext}${VERSION_VIDEOS}`;

function showHub() {
  el.mp4.pause();
  el.video.hidden = true;
  el.hub.hidden = false;
  document.title = 'OWASP Top 10 en video | Dev101x';
}

function showVideo(s) {
  el.hub.hidden = true;
  el.video.hidden = false;
  document.title = `${s.code} ${s.title} | OWASP Top 10 en video | Dev101x`;
  el.ruta.textContent = `${s.code} ${s.title}`;
  el.codigo.textContent = `OWASP Top 10 2021 · ${s.code}`;
  el.titulo.textContent = s.title;
  el.resumen.textContent = s.blurb;
  el.mp4.poster = archivo(s, 'jpg');
  el.mp4.src = archivo(s, 'mp4');
  const next = VIDEOS[VIDEOS.indexOf(s) + 1];
  el.fin.innerHTML = `${next ? `<a href="#${next.id}" class="h-10 px-4 rounded-xl bg-accent hover:bg-accent2 text-white text-sm font-semibold inline-flex items-center transition-colors">Siguiente: ${esc(next.code)} ${esc(next.title)}</a>` : ''}
    <a href="#" class="h-10 px-3 inline-flex items-center text-sm font-semibold text-muted hover:text-accent transition-colors">Todos los videos</a>`;
  el.pasos.innerHTML = s.steps.map(p => `
    <li><span class="font-bold text-ink">${esc(p.title)}.</span> ${esc(p.text)}${p.points ? `<ul class="mt-1 flex flex-col gap-1">${p.points.map(t => `<li class="flex gap-2"><span class="mt-[9px] h-1.5 w-1.5 shrink-0 bg-accent" aria-hidden="true"></span><span>${esc(t)}</span></li>`).join('')}</ul>` : ''}</li>`).join('');
  window.scrollTo(0, 0);
  el.titulo.focus({ preventScroll: true });
  // Con sonido, el navegador puede no dejar que arranque solo (enlace directo): queda la portada y el botón de reproducir.
  if (!reduced()) el.mp4.play().catch(() => {});
}

function route() {
  const id = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
  const s = VIDEOS.find(x => x.id === id);
  if (s) showVideo(s); else showHub();
}

window.addEventListener('hashchange', route);
route();
document.documentElement.classList.remove('con-ancla'); // la pone js/theme-boot.js al entrar por el enlace de un video
