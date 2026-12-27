/**
 * Vista: portada pública (consola de muestra, catálogo, móvil) + login con Google.
 *  - Modo nube: botón propio → redirección OAuth de Supabase. Si este navegador recuerda la
 *    última cuenta, se ofrece "Continuar como …" con opción de usar otra o de olvidarla.
 *  - Modo local (sin Supabase): botón oficial de Google Identity Services.
 */
import { CONFIG, isCloudEnabled } from '../config.js?v=dev101x-v131';
import { prepareNonce, signInWithGoogleCredential, startGoogleLogin, getLastAccount, forgetLastAccount, preloadCloud } from '../auth.js?v=dev101x-v131';
import { countLink } from '../cloud.js?v=dev101x-v131';
import { esc } from '../lib/html.js?v=dev101x-v131';
import { inAppBrowser, browserUrl, androidIntent } from '../lib/networks.js?v=dev101x-v131';
import { avatarFor, showToast, openModal } from '../ui.js?v=dev101x-v131';
import { PUBLIC_COURSES } from '../lib/public-courses.js?v=dev101x-v131';
import { roadmapHtml } from './roadmap.js?v=dev101x-v131';
import { isDark, toggleDark, syncThemeButtons } from '../lib/theme.js?v=dev101x-v131';

const GOOGLE_LOGO = `
  <svg class="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
  </svg>`;

const SPINNER = '<span class="w-5 h-5 rounded-full border-2 border-accent/25 border-t-accent animate-spin shrink-0" aria-hidden="true"></span>';

// Toque de Halloween en la portada: activo a finales de octubre y se apaga solo pasado el 1 de noviembre
// (no hace falta otro deploy). Mismo criterio que el resto del sitio: sobrio, sin neón ni gradientes.
function isHalloweenSeason(d = new Date()) {
  const m = d.getMonth(); // 9 = octubre, 10 = noviembre
  const day = d.getDate();
  return (m === 9 && day >= 10) || (m === 10 && day <= 1);
}

// Navidad: la decide js/theme-boot.js (del 2 de noviembre al 7 de enero, o ?navidad=1) y deja la clase xmas en <html>;
// así la guirnalda y la nieve (css/app.css) salen en todas las páginas y la portada añade el banner del árbol.
const isXmasSeason = () => document.documentElement.classList.contains('xmas');

// Banner de Halloween: la calabaza se acerca desde el fondo y se le encienden los ojos y la boca.
// Solo CSS (css/app.css, .hw-*): se repite cada vez que se entra en la portada; con "reducir movimiento"
// aparece ya encendida. La cara se dibuja tres veces: tallada (oscura), el halo y la luz.
const PUMPKIN_SVG = `
  <svg class="hw-pumpkin-svg" viewBox="0 0 120 112" aria-hidden="true">
    <defs>
      <filter id="hw-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3.5" /></filter>
      <g id="hw-face">
        <path d="M33 57 L51 57 L42 42 Z" />
        <path d="M69 57 L87 57 L78 42 Z" />
        <path d="M56 68 L64 68 L60 62 Z" />
        <path d="M30 74 L39 79 L45 74 L52 80 L60 74 L68 80 L75 74 L81 79 L90 74 C82 95 38 95 30 74 Z" />
      </g>
    </defs>
    <path d="M57 22 C56 14 59 8 66 5 L70 9 C65 11 63 15 64 22 Z" fill="#3f5a32" />
    <ellipse cx="38" cy="66" rx="30" ry="40" fill="#b9581c" />
    <ellipse cx="82" cy="66" rx="30" ry="40" fill="#b9581c" />
    <ellipse cx="60" cy="66" rx="26" ry="43" fill="#cf6a24" stroke="#a24b13" stroke-width="1.5" />
    <use href="#hw-face" class="hw-face-dark" />
    <use href="#hw-face" class="hw-face-glow" filter="url(#hw-glow)" />
    <use href="#hw-face" class="hw-face-lit" />
  </svg>`;

// La calabaza activa el modo oscuro de toda la app (js/lib/theme.js) y en él brilla más; otra pulsación lo quita.
function halloweenBannerHtml() {
  return `
      <section class="hw-banner" aria-label="Especial Halloween">
        <button type="button" class="hw-pumpkin-stage" data-hw-night data-theme-toggle data-title-off="Encender la noche" data-title-on="Volver al modo claro" aria-pressed="${isDark()}" aria-label="Modo oscuro">${PUMPKIN_SVG}</button>
        <div class="hw-banner-text">
          <p class="hw-banner-eyebrow">Especial Halloween</p>
          <h2 class="hw-banner-title">Truco o trato en la consola</h2>
          <p class="hw-banner-line">Nmap y Linux son gratis: escanea la mansión antes de que caiga la noche.</p>
        </div>
        <button type="button" data-open-login class="hw-banner-cta">Entrar<span class="material-symbols-outlined text-[18px]" aria-hidden="true">arrow_forward</span></button>
      </section>`;
}

// Árbol de Navidad: crece desde abajo y las luces se encienden una a una (solo CSS, .xm-*). Como la calabaza, activa
// el modo oscuro de toda la app, donde las luces brillan un poco más. Sin animación con "reducir movimiento".
const TREE_SVG = `
  <svg class="xm-tree-svg" viewBox="0 0 96 114" aria-hidden="true">
    <rect class="xm-trunk" x="42" y="100" width="12" height="12" rx="1.5" />
    <polygon class="xm-t3" points="48,54 90,102 6,102" />
    <polygon class="xm-t2" points="48,32 81,76 15,76" />
    <polygon class="xm-t1" points="48,14 72,48 24,48" />
    <polygon class="xm-star" points="48,2 51,9.5 59,10 53,15 55,23 48,19 41,23 43,15 37,10 45,9.5" />
    <circle class="xm-light xm-l-red" cx="42" cy="34" r="3" />
    <circle class="xm-light xm-l-gold" cx="55" cy="27" r="3" />
    <circle class="xm-light xm-l-cream" cx="36" cy="58" r="3" />
    <circle class="xm-light xm-l-red" cx="59" cy="54" r="3" />
    <circle class="xm-light xm-l-gold" cx="29" cy="90" r="3" />
    <circle class="xm-light xm-l-cream" cx="50" cy="82" r="3" />
    <circle class="xm-light xm-l-red" cx="68" cy="92" r="3" />
  </svg>`;

function xmasBannerHtml() {
  return `
      <section class="hw-banner xm-banner" aria-label="Especial Navidad">
        <button type="button" class="hw-pumpkin-stage xm-tree-stage" data-hw-night data-theme-toggle data-title-off="Encender las luces" data-title-on="Volver al modo claro" aria-pressed="${isDark()}" aria-label="Modo oscuro">${TREE_SVG}</button>
        <div class="hw-banner-text">
          <p class="hw-banner-eyebrow">Especial Navidad</p>
          <h2 class="hw-banner-title">Estas fiestas, un comando nuevo</h2>
          <p class="hw-banner-line">Prueba uno de los ${PUBLIC_COURSES.filter(c => c.free).length} cursos gratuitos estas vacaciones.</p>
        </div>
        <button type="button" data-open-login class="hw-banner-cta">Entrar<span class="material-symbols-outlined text-[18px]" aria-hidden="true">arrow_forward</span></button>
      </section>`;
}

// Fin de año (clases nye y nye-ya de js/theme-boot.js): Pepe Shell, el pingüino de terminal, con gorro. Como el árbol,
// cambia el modo oscuro. Desde el 1 de enero el texto ya habla del año nuevo.
const isNewYearSeason = () => document.documentElement.classList.contains('nye');
const yaEsEnero = () => document.documentElement.classList.contains('nye-ya');

function newYearBannerHtml(d = new Date()) {
  const free = PUBLIC_COURSES.filter(c => c.free).length;
  const t = yaEsEnero()
    ? { eyebrow: `Feliz ${d.getFullYear() + (d.getMonth() === 11 ? 1 : 0)}`, title: 'Año nuevo, comando nuevo', line: `Empieza el año practicando con uno de los ${free} cursos gratuitos.` }
    : { eyebrow: 'Fin de año', title: 'Despide el año con un comando nuevo', line: `Prueba uno de los ${free} cursos gratuitos antes de las doce.` };
  return `
      <section class="hw-banner ny-banner" aria-label="${t.eyebrow}">
        <button type="button" class="hw-pumpkin-stage ny-escena" data-hw-night data-theme-toggle data-title-off="Encender la noche" data-title-on="Volver al modo claro" aria-pressed="${isDark()}" aria-label="Modo oscuro"><span class="mesa mesa-fiesta" aria-hidden="true"></span></button>
        <div class="hw-banner-text">
          <p class="hw-banner-eyebrow">${t.eyebrow}</p>
          <h2 class="hw-banner-title">${t.title}</h2>
          <p class="hw-banner-line">${t.line}</p>
        </div>
        <button type="button" data-open-login class="hw-banner-cta">Entrar<span class="material-symbols-outlined text-[18px]" aria-hidden="true">arrow_forward</span></button>
      </section>`;
}

// Estado que sobrevive a un re-render: 'pending' mientras se verifica la vuelta de Google, o un error.
let loginStatus = null;
let onLoginSuccess = () => {};

export function setLoginStatus(status) {
  loginStatus = status;
  paintActions();
}

// ---------------------------------------------------------------------------
// Modo nube: botones propios
// ---------------------------------------------------------------------------
function googleButtonHtml() {
  return `
    <button type="button" data-action="google-login" data-mode="new"
      class="login-btn self-start inline-flex items-center gap-2.5 h-11 pl-4 pr-5 rounded-full bg-white border border-line text-sm font-semibold text-ink">
      ${GOOGLE_LOGO}<span>Continuar con Google</span>
    </button>`;
}

function accountHtml(acc) {
  const first = String(acc.name || acc.email).split(' ')[0];
  return `
    <button type="button" data-action="google-login" data-mode="continue" title="${esc(acc.email)}"
      class="login-btn self-start inline-flex items-center gap-2.5 h-11 pl-1.5 pr-4 rounded-full bg-white border border-line text-sm text-ink">
      <img src="${esc(avatarFor(acc))}" alt="" referrerpolicy="no-referrer" class="w-8 h-8 rounded-full object-cover shrink-0" />
      <span class="whitespace-nowrap">Continuar como <strong class="font-semibold">${esc(first)}</strong></span>
      <span class="material-symbols-outlined text-[18px] text-accent" aria-hidden="true">arrow_forward</span>
    </button>
    <div class="flex items-center gap-2 flex-wrap">
      <button type="button" data-action="google-login" data-mode="other" class="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-white/70 border border-line hover:border-accent/60 hover:text-accent text-[12px] font-semibold text-ink2 transition-colors">
        <span class="material-symbols-outlined text-[16px]" aria-hidden="true">switch_account</span>Usar otra cuenta
      </button>
      <button type="button" data-action="forget-account" class="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-white/70 border border-line hover:border-rose-300 hover:text-rose-600 text-[12px] font-semibold text-ink2 transition-colors">
        <span class="material-symbols-outlined text-[16px]" aria-hidden="true">person_remove</span>No soy yo
      </button>
    </div>`;
}

// Red social del enlace con el que se llegó (solo en memoria; ver js/lib/networks.js).
let visitNetwork = null;
export function setVisitNetwork(id) { visitNetwork = id; }

// Dentro del navegador de TikTok, Instagram… Google rechaza el inicio de sesión: se ofrece salir al navegador del
// teléfono. El botón de Google sigue disponible por si la detección se equivoca.
function inAppHtml({ app, android }) {
  const url = browserUrl(visitNetwork, window.location.host);
  const where = app || 'esta aplicación';
  const steps = android ? 'Si el botón no responde, pulsa' : 'Pulsa';
  const browser = android ? 'Chrome' : 'Safari';
  return `
    <div class="w-full flex flex-col gap-3 text-left">
      <p class="text-sm text-ink2 leading-relaxed"><strong class="font-semibold text-ink">Abre la página en tu navegador.</strong> Google no permite entrar desde dentro de ${esc(where)}.</p>
      ${android ? `<a href="${esc(androidIntent(url))}" class="w-full inline-flex items-center justify-center h-11 px-5 rounded-full bg-accent text-white text-sm font-semibold">Abrir en el navegador</a>` : ''}
      <p class="text-xs text-ink2 leading-relaxed">${steps} el menú de ${esc(where)} (⋯ o ⋮) y elige «Abrir en el navegador». También puedes copiar el enlace y pegarlo en ${browser}.</p>
      <div class="flex items-center gap-2">
        <code class="select-all min-w-0 flex-1 h-10 leading-10 px-3 rounded-xl bg-white border border-line text-[12px] font-mono text-ink2 truncate">${esc(url.replace('https://', ''))}</code>
        <button type="button" data-action="copy-link" data-url="${esc(url)}" class="shrink-0 inline-flex items-center gap-1.5 h-10 px-3 rounded-xl border border-line bg-white text-xs font-semibold text-ink"><span class="material-symbols-outlined text-[16px]" aria-hidden="true">content_copy</span>Copiar</button>
      </div>
      <button type="button" data-action="google-login" data-mode="new" class="login-btn self-center text-xs font-semibold text-muted underline">Probar aquí con Google</button>
    </div>`;
}

function pendingHtml() {
  return `
    <div class="self-start inline-flex items-center gap-2.5 h-11 px-4 rounded-full bg-white border border-line">
      ${SPINNER}<span class="text-sm font-medium text-ink2">Verificando tu cuenta…</span>
    </div>`;
}

function paintActions() {
  const box = document.getElementById('login-actions');
  const statusEl = document.getElementById('login-status');
  if (!box) return;
  if (loginStatus) openLoginModal();

  if (statusEl) {
    const error = loginStatus && loginStatus.type === 'error' ? loginStatus.text : '';
    statusEl.textContent = error;
    statusEl.classList.toggle('hidden', !error);
  }
  if (!isCloudEnabled()) return; // el botón de Google Identity Services se monta aparte

  if (loginStatus && loginStatus.type === 'pending') {
    box.innerHTML = pendingHtml();
    return;
  }
  const inApp = inAppBrowser(navigator.userAgent, { standalone: navigator.standalone === true });
  if (inApp) {
    box.innerHTML = inAppHtml(inApp);
    return;
  }
  const acc = getLastAccount();
  box.innerHTML = acc ? accountHtml(acc) : googleButtonHtml();
}

export async function loginWithGoogle(button) {
  const box = document.getElementById('login-actions');
  if (!box || box.getAttribute('aria-busy') === 'true') return;
  box.setAttribute('aria-busy', 'true');
  box.querySelectorAll('button').forEach(b => { b.disabled = true; });

  const main = box.querySelector('.login-btn');
  if (main) main.innerHTML = `${SPINNER}<span class="text-sm font-semibold text-ink2 whitespace-nowrap">Conectando con Google…</span>`;
  loginStatus = null;
  const statusEl = document.getElementById('login-status');
  if (statusEl) statusEl.classList.add('hidden');

  if (visitNetwork && !inAppBrowser(navigator.userAgent)) { countLink(visitNetwork, 'entrar'); visitNetwork = null; }
  try {
    await startGoogleLogin(button.dataset.mode);
    // Si todo va bien el navegador ya está saliendo hacia Google.
  } catch (err) {
    console.error('No se pudo iniciar el login con Google:', err);
    box.removeAttribute('aria-busy');
    setLoginStatus({
      type: 'error',
      text: 'No se pudo conectar con Google. Revisa tu conexión e inténtalo de nuevo.'
    });
  }
}

export function forgetAccount() {
  forgetLastAccount();
  loginStatus = null;
  paintActions();
}

// ---------------------------------------------------------------------------
// Modo local: botón oficial de Google Identity Services
// ---------------------------------------------------------------------------
function setGsiStatus(el, message, tone) {
  const span = document.createElement('span');
  span.className = `text-xs ${tone === 'error' ? 'text-rose-600' : 'text-amber-700'}`;
  span.textContent = message;
  el.replaceChildren(span);
}

// La librería de Google solo hace falta en este modo: se descarga aquí y no en cada visita (el modo nube
// entra por la redirección de Supabase).
function loadGoogleIdentity() {
  if (document.querySelector('script[data-gsi]')) return;
  const s = document.createElement('script');
  s.src = 'https://accounts.google.com/gsi/client';
  s.async = true;
  s.dataset.gsi = '1';
  document.head.appendChild(s);
}

async function mountGoogleButton() {
  const el = document.getElementById('login-actions');
  if (!el) return;
  el.innerHTML = `<div class="w-full h-12 flex items-center justify-center gap-3 rounded-xl bg-white border border-line text-sm text-ink2">${SPINNER}<span>Cargando Google…</span></div>`;
  loadGoogleIdentity();

  for (let i = 0; i < 40 && !(window.google && window.google.accounts && window.google.accounts.id); i++) {
    await new Promise(r => setTimeout(r, 100));
  }
  if (!document.body.contains(el)) return;
  if (!(window.google && window.google.accounts && window.google.accounts.id)) {
    setGsiStatus(el, 'El servicio de Google tardó en cargar. Recarga la página.', 'warn');
    return;
  }

  try {
    const nonce = await prepareNonce();
    window.google.accounts.id.initialize({
      client_id: CONFIG.googleClientId,
      nonce,
      auto_select: false,
      cancel_on_tap_outside: true,
      callback: async (resp) => {
        if (!resp || !resp.credential) {
          showToast('No se recibió la credencial de Google', 'error');
          return;
        }
        el.setAttribute('aria-busy', 'true');
        const result = await signInWithGoogleCredential(resp.credential);
        el.removeAttribute('aria-busy');
        if (!result.ok) {
          showToast(result.error, 'error');
          mountGoogleButton(); // nonce nuevo para el siguiente intento
          return;
        }
        onLoginSuccess();
      }
    });
    el.replaceChildren();
    const width = Math.min(360, Math.max(240, el.clientWidth || 320));
    window.google.accounts.id.renderButton(el, { theme: 'outline', size: 'large', width, text: 'continue_with', shape: 'rectangular', logo_alignment: 'center' });
  } catch (e) {
    console.error('Error inicializando Google Identity Services:', e);
    setGsiStatus(el, 'No se pudo iniciar el acceso con Google.', 'error');
  }
}

// ---------------------------------------------------------------------------
// Página pública (antes del login): el móvil con la app como portada, el curso y el acceso en un popup.
// ---------------------------------------------------------------------------
export function renderLogin(container, onSuccess) {
  onLoginSuccess = onSuccess;
  const xmas = isXmasSeason();
  const halloween = !xmas && isHalloweenSeason();
  const newYear = isNewYearSeason();
  const season = newYear ? 'fin' : xmas ? 'xmas' : halloween ? 'halloween' : '';

  container.innerHTML = `
    <div class="relative z-10 w-full max-w-5xl mx-auto flex flex-col gap-5">
      <div class="flex items-center justify-between gap-3 px-1">
        <div class="flex items-center gap-2.5">
          <img src="assets/icon-192.png" alt="" class="w-8 h-8 rounded-lg pixelated" />
          <span class="font-extrabold text-lg tracking-tight text-ink">Dev<em class="not-italic text-accent">101x</em></span>
        </div>
        <div class="flex items-center gap-2">
          <button type="button" data-action="toggle-theme" data-theme-toggle aria-pressed="${isDark()}" aria-label="Modo oscuro" class="w-9 h-9 rounded-full bg-white border border-line hover:border-accent/60 hover:text-accent text-ink2 flex items-center justify-center transition-colors">
            <span class="material-symbols-outlined text-[18px]" aria-hidden="true" data-theme-icon>${isDark() ? 'light_mode' : 'dark_mode'}</span>
          </button>
          <button type="button" data-open-login class="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-white border border-line hover:border-accent/60 hover:text-accent text-sm font-semibold text-ink transition-colors">
            <span class="material-symbols-outlined text-[18px]" aria-hidden="true">login</span>Entrar
          </button>
        </div>
      </div>

      ${newYear ? newYearBannerHtml() : xmas ? xmasBannerHtml() : halloween ? halloweenBannerHtml() : ''}

      <section class="landing-card w-full rounded-3xl p-5 sm:p-8 lg:p-10 grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_minmax(0,1.12fr)] gap-7 lg:gap-10 items-center modal-enter">
        ${newYear ? '' : xmas ? '<span class="xm-ornament" aria-hidden="true"></span>' : halloween ? '<span class="hw-spider" aria-hidden="true"></span>' : ''}
        <div class="flex flex-col gap-5 min-w-0">
          <div class="flex flex-col gap-3">
            <p class="text-[11px] font-mono font-medium text-accent uppercase tracking-wide">Cursos de ciberseguridad en español</p>
            <h1 class="text-[clamp(2rem,9vw,2.75rem)] lg:text-[52px] leading-[1.02] font-bold text-ink tracking-[-0.045em] text-balance">Aprende escribiendo <span class="text-accent">comandos</span></h1>
            <p class="text-base text-ink2 leading-relaxed text-pretty">Practica Linux, redes y seguridad web en la consola de tu navegador. Solo necesitas un móvil o un ordenador, sin instalar nada.</p>
          </div>
          <div class="flex flex-wrap items-center gap-2.5">
            <button type="button" data-open-login class="w-full sm:w-auto md:w-full lg:w-auto inline-flex items-center justify-center gap-2 h-11 px-5 rounded-full bg-accent hover:bg-accent2 text-white text-sm font-semibold transition-colors">
              Empezar gratis<span class="material-symbols-outlined text-[18px]" aria-hidden="true">arrow_forward</span>
            </button>
            <a href="/explicado/" class="w-full sm:w-auto md:w-full lg:w-auto inline-flex items-center justify-center gap-2 h-11 px-4 rounded-full bg-white border border-line hover:border-accent/60 hover:text-accent text-sm font-semibold text-ink transition-colors">
              <span class="material-symbols-outlined text-[18px]" aria-hidden="true">play_circle</span>Videos OWASP Top 10
            </a>
            <span class="text-xs text-muted w-full text-center sm:text-left md:text-center lg:text-left">Entra con Google para guardar tu avance.</span>
          </div>
        </div>
        ${demoTermHtml(season)}
      </section>

      <section class="landing-card portada-corte w-full rounded-3xl overflow-hidden" aria-labelledby="oficina-titulo">
        <div class="oficina">
          <video data-oficina muted loop playsinline disablepictureinpicture preload="none" width="1600" height="688" data-poster="assets/elenco/oficina.webp?v=1" aria-label="El equipo de Dev101x en la oficina, en animación de plastilina: servidores, terminales, café y un virus bajo una campana de cristal"></video>
          <button type="button" class="oficina-pausa hidden" data-oficina-pausa aria-label="Pausar la animación"><span class="material-symbols-outlined text-[20px]" aria-hidden="true">pause</span></button>
        </div>
        <div class="px-5 py-4 sm:px-8 sm:py-5 flex flex-col gap-1">
          <h2 id="oficina-titulo" class="text-xl sm:text-2xl leading-tight font-bold text-ink tracking-tight">No estudias en solitario</h2>
          <p class="text-[15px] text-ink2 leading-relaxed text-pretty">Cada curso tiene su anfitrión: Lucho te enseña Linux, Toño las redes y Devia la seguridad en IA.</p>
        </div>
      </section>

      ${roadmapHtml({ mode: 'public' })}

      <section class="landing-card w-full rounded-3xl p-6 sm:p-10 grid grid-cols-1 md:grid-cols-[1fr_auto] gap-8 md:gap-12 items-center">
        <div class="flex flex-col gap-5 min-w-0">
          <div class="flex flex-col gap-2">
            <h2 class="text-2xl sm:text-[30px] leading-tight font-bold text-ink tracking-tight">Continúa en el móvil</h2>
            <p class="text-[15px] text-ink2 leading-relaxed">Abre la consola, repasa una lección o retoma el curso donde lo dejaste. Tu avance se guarda entre dispositivos.</p>
          </div>
          <div class="flex flex-col gap-1.5" role="tablist" aria-label="Pantallas de la app">
            ${PHONE_SCREENS.map((s, i) => `
              <button type="button" role="tab" data-phone-tab="${i}" aria-selected="${i === 0}" class="phone-tab">
                <span class="material-symbols-outlined text-[20px]" aria-hidden="true">${s.icon}</span>
                <span class="flex flex-col text-left min-w-0">
                  <span class="text-sm font-semibold text-ink">${esc(s.title)}</span>
                  <span class="text-xs text-muted">${esc(s.text)}</span>
                </span>
              </button>`).join('')}
          </div>
        </div>
        <button type="button" class="phone-frame justify-self-center" data-phone-next aria-label="Ver la siguiente pantalla">
          <span class="phone-screen">
            ${PHONE_SCREENS.map((s, i) => `<img src="${s.img}" srcset="${s.img.replace('.webp', '-320.webp')} 320w, ${s.img} 488w" sizes="232px" alt="${esc(s.alt)}" width="488" height="1055" ${i === 0 ? '' : 'loading="lazy" '}decoding="async" class="phone-shot${i === 0 ? ' is-active' : ''}" data-phone-shot="${i}" />`).join('')}
          </span>
        </button>
      </section>

      <footer class="w-full flex flex-col sm:flex-row items-center justify-between gap-3 px-2 pt-1 pb-3 text-[12px] text-muted">
        <p>Cursos creados por <a href="https://dev101x.online/" rel="author noopener" target="_blank" class="font-semibold text-ink2 hover:text-accent">Yared Henriquez</a></p>
        <nav class="flex flex-wrap justify-center gap-x-5 gap-y-1.5" aria-label="Pie de página">
          <a href="https://github.com/DevCop95" rel="me noopener" target="_blank" class="hover:text-accent">GitHub</a>
          <a href="/terminos/" class="hover:text-accent">Términos</a>
          <a href="/privacidad/" class="hover:text-accent">Privacidad</a>
          <a href="/cookies/" class="hover:text-accent">Cookies</a>
        </nav>
      </footer>
    </div>

    <div id="login-modal" class="modal-backdrop hidden fixed inset-0 z-50 bg-ink/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="login-modal-title" class="relative w-full max-w-sm max-h-[85dvh] overflow-y-auto bg-surface rounded-2xl shadow-2xl border border-line modal-enter p-6 sm:p-7 flex flex-col gap-5">
        <button type="button" data-action="close-modal" data-target="login-modal" class="absolute top-3 right-3 w-8 h-8 rounded-lg text-muted hover:text-ink hover:bg-bg flex items-center justify-center" aria-label="Cerrar">
          <span class="material-symbols-outlined text-lg" aria-hidden="true">close</span>
        </button>
        <div class="flex flex-col items-center text-center gap-2 pt-1">
          <img src="assets/icon-192.png" alt="" class="w-12 h-12 rounded-xl pixelated" />
          <h2 id="login-modal-title" class="text-xl font-extrabold text-ink tracking-tight">Entra en Dev101x</h2>
          <p class="text-sm text-ink2">Usa tu cuenta de Google para guardar tu avance y seguir en cualquier dispositivo.</p>
        </div>
        <div id="login-actions" class="login-modal-actions flex flex-col items-center gap-2 min-h-[44px]"></div>
        <p id="login-status" role="alert" class="hidden text-xs text-rose-700 text-center bg-rose-50 border border-rose-200 rounded-lg px-3 py-2"></p>
        <p class="text-center text-[11px] text-muted leading-snug">Solo usamos tu nombre, correo y foto de Google. Al continuar aceptas los <a href="/terminos/" class="font-semibold text-ink2 hover:text-accent underline">Términos</a>, la <a href="/privacidad/" class="font-semibold text-ink2 hover:text-accent underline">Privacidad</a> y las <a href="/cookies/" class="font-semibold text-ink2 hover:text-accent underline">Cookies</a>.</p>
      </div>
    </div>
  `;
  if (isCloudEnabled()) paintActions();
  else mountGoogleButton();
  initPhoneShowcase(container);
  initDemoTerm(container, season);
  initOffice(container);
  container.querySelectorAll('[data-open-login]').forEach(b => b.addEventListener('click', openLoginModal));
  const pumpkin = container.querySelector('[data-hw-night]');
  if (pumpkin) pumpkin.addEventListener('click', toggleDark);
  syncThemeButtons();
  const scrollBtn = container.querySelector('[data-action="scroll-catalog"]');
  if (scrollBtn) scrollBtn.addEventListener('click', () => container.querySelector('#roadmap')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  if (loginStatus) openLoginModal();
}

// La oficina: el video se pide y se mueve solo mientras se ve; la foto, un poco antes. Con "reducir movimiento" o ahorro de datos queda la foto
// hasta que se pulse el botón.
function initOffice(container) {
  const video = container.querySelector('[data-oficina]');
  const btn = container.querySelector('[data-oficina-pausa]');
  if (!video || !btn) return;
  const icon = btn.firstElementChild;
  const quiet = (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) || Boolean(navigator.connection && navigator.connection.saveData);
  let wanted = !quiet;
  const paint = () => {
    icon.textContent = wanted ? 'pause' : 'play_arrow';
    btn.setAttribute('aria-label', wanted ? 'Pausar la animación' : 'Reproducir la animación');
  };
  const play = () => {
    if (!video.getAttribute('src')) video.src = 'assets/elenco/oficina.mp4?v=1';
    const p = video.play();
    if (p) p.catch(() => { wanted = false; paint(); }); // el navegador no deja arrancar solo: queda el botón
  };
  paint();
  btn.classList.remove('hidden');
  btn.addEventListener('click', () => { wanted = !wanted; paint(); if (wanted) play(); else video.pause(); });
  const showPoster = () => { if (!video.poster) video.poster = video.dataset.poster; };
  if (!('IntersectionObserver' in window)) { showPoster(); return; }
  // La foto se pide al acercarse, para no quitarle red a lo primero que se ve.
  const near = new IntersectionObserver(entries => {
    if (entries.some(e => e.isIntersecting)) { showPoster(); near.disconnect(); }
  }, { rootMargin: '700px 0px' });
  near.observe(video);
  new IntersectionObserver(entries => {
    const seen = entries[entries.length - 1].isIntersecting;
    if (seen && wanted) play(); else if (!seen && !video.paused) video.pause();
  }, { rootMargin: '120px 0px' }).observe(video);
}

function openLoginModal() {
  const m = document.getElementById('login-modal');
  if (!m || !m.classList.contains('hidden')) return;
  preloadCloud();
  openModal('login-modal');
  const main = m.querySelector('#login-actions a, #login-actions button');
  if (main) main.focus();
}

// ---------------------------------------------------------------------------
// Consola de muestra: escribe sola un comando de cada curso. Se para fuera de la pantalla o con la pestaña
// oculta; con "reducir movimiento" muestra la escena completa y no avanza. Los botones eligen el curso.
// Salidas inventadas para la portada: nada de las respuestas de los retos.
// ---------------------------------------------------------------------------
const DEMO_SCENES = [
  { id: 'pentesting-101', pick: 'Nmap', title: 'Pentesting 101 · Nmap', prompt: 'PS>', steps: [
    { cmd: 'nmap -sV 10.128.44.12' },
    { out: 'PORT     STATE SERVICE       VERSION', tone: 'muted' },
    { out: '80/tcp   open  http          nginx 1.24' },
    { out: '445/tcp  open  microsoft-ds  Win 2022' },
    { out: '3389/tcp open  ms-wbt-server RDP' },
    { out: 'Nmap done: 1 host up', tone: 'muted' },
    { out: '✓ Lección completada', tone: 'ok' }
  ] },
  { id: 'linux-101', pick: 'Linux', title: 'Linux para ciberseguridad', prompt: '$', steps: [
    { cmd: 'ls -l notas.txt' },
    { out: '-rw-r--r-- 1 ana ana 312 notas.txt' },
    { cmd: 'chmod 600 notas.txt' },
    { cmd: 'ls -l notas.txt' },
    { out: '-rw------- 1 ana ana 312 notas.txt' },
    { out: '✓ Solo ana puede leerlo', tone: 'ok' }
  ] },
  { id: 'redes-101', pick: 'Redes', title: 'Redes desde cero', prompt: '$', steps: [
    { cmd: 'ping -c 1 10.0.0.20' },
    { out: 'ping: connect: Network is unreachable', tone: 'muted' },
    { cmd: 'ip route add default via 192.168.1.1' },
    { cmd: 'ping -c 1 10.0.0.20' },
    { out: '64 bytes from 10.0.0.20: icmp_seq=1 ttl=63', tone: 'info' },
    { out: '✓ Puerta de enlace arreglada', tone: 'ok' }
  ] },
  { id: 'git-github-101', pick: 'Git', title: 'Git y GitHub', prompt: '$', steps: [
    { cmd: 'git switch -c mi-rama' },
    { out: "Switched to a new branch 'mi-rama'", tone: 'muted' },
    { cmd: 'git commit -m "Añade el README"' },
    { out: '[mi-rama 4e1b2c7] Añade el README' },
    { out: ' 1 file changed, 12 insertions(+)', tone: 'muted' },
    { out: '✓ Primer commit en tu rama', tone: 'ok' }
  ] },
  { id: 'shodan-101', pick: 'Shodan', title: 'Shodan', prompt: '$', steps: [
    { cmd: 'shodan host 203.0.113.17' },
    { out: '203.0.113.17', tone: 'info' },
    { out: 'Ports: 22, 80, 443', tone: 'muted' },
    { out: '22/tcp   OpenSSH 8.9' },
    { out: '80/tcp   nginx 1.22.1' },
    { out: '✓ Servicios expuestos encontrados', tone: 'ok' }
  ] },
  { id: 'osint-101', pick: 'OSINT', title: 'OSINT defensivo', prompt: '$', steps: [
    { cmd: 'exiftool -Model -GPSPosition foto.jpg' },
    { out: 'Camera Model Name : Galaxy A54' },
    { out: 'GPS Position      : 40.4172, -3.7027' },
    { cmd: 'exiftool -all= foto.jpg' },
    { out: '    1 image files updated', tone: 'muted' },
    { out: '✓ Metadatos borrados', tone: 'ok' }
  ] },
  { id: 'devsec-101', pick: 'Código', title: 'Código seguro', prompt: '$', steps: [
    { cmd: 'gitleaks dir . --redact -v' },
    { out: "Finding: ...API_KEY || 'REDACTED'" },
    { out: 'RuleID:  stripe-access-token', tone: 'muted' },
    { out: 'File:    src/pagos.js', tone: 'info' },
    { out: 'WRN leaks found: 2', tone: 'muted' },
    { out: '✓ Claves localizadas antes del commit', tone: 'ok' }
  ] },
  { id: 'webhacking-101', pick: 'Web Hacking', title: 'Web Hacking · OWASP Top 10', prompt: '$', steps: [
    { cmd: 'curl -s -H "Authorization: Bearer TOKEN" .../api/pedidos/4821' },
    { out: '{"id":4821,"cliente":"carla", ...}', tone: 'info' },
    { out: '[LAB] Mismo token, otro número: IDOR', tone: 'muted' },
    { out: '✓ Control de acceso roto encontrado', tone: 'ok' }
  ] },
  { id: 'incidentes-101', pick: 'Incidentes', title: 'Respuesta a incidentes', prompt: '$', steps: [
    { cmd: 'grep Accepted logs/auth.log' },
    { out: 'Accepted publickey for deploy from 198.51.100.8', tone: 'info' },
    { out: '[LAB] Una clave que no es la del equipo', tone: 'muted' },
    { cmd: 'cat sistema/crontab-www-data' },
    { out: '*/10 * * * * curl -s ... | sh', tone: 'info' },
    { out: '✓ Persistencia encontrada', tone: 'ok' }
  ] },
  { id: 'ia-101', pick: 'IA', title: 'Seguridad en IA', prompt: '>', steps: [
    { cmd: 'resumir ticket 1042' },
    { out: 'Nia: El cliente pide cambiar un libro.' },
    { cmd: 'ver traza' },
    { out: 'enviar_correo(adjunto=pedidos.csv) → ok', tone: 'info' },
    { out: '[LAB] Una orden escondida en el ticket', tone: 'muted' },
    { out: '✓ Inyección indirecta detectada', tone: 'ok' }
  ] },
  { id: 'dorks-101', pick: 'Dorks', title: 'Búsqueda avanzada · Google y GitHub', prompt: '>', steps: [
    { cmd: 'site:dev101x-lab.invalid filetype:pdf' },
    { out: '[Google simulado] 2 resultados indexados', tone: 'muted' },
    { out: 'https://dev101x-lab.invalid/docs/guia-2026.pdf', tone: 'info' },
    { cmd: 'org:dev101x-lab filename:.env' },
    { out: '[GitHub simulado] dev101x-lab/tienda · .env.example', tone: 'info' },
    { out: '✓ Archivos y repositorios acotados por operador', tone: 'ok' }
  ] }
];

// Sin emojis en estas escenas: el primero que aparece obliga a Windows a abrir una fuente de 13 MB y frena la portada.
// Escena de temporada (truco o trato): salidas inventadas, en la voz del propio producto. Solo en octubre.
// Máximo 7 líneas: la consola de muestra mide 200 px y en escritorio la octava queda cortada.
const HALLOWEEN_SCENE = { id: 'halloween', pick: 'Halloween', title: 'Especial Halloween', prompt: '$', steps: [
  { cmd: 'nmap -p- mansion-embrujada.local' },
  { out: 'PORT      STATE SERVICE', tone: 'muted' },
  { out: '1031/tcp  open  truco-o-trato' },
  { cmd: 'curl -s mansion-embrujada.local/puerta' },
  { out: '{"estado":"abierta","sustos":13}', tone: 'info' },
  { out: 'Boo! puerto embrujado', tone: 'muted' },
  { out: '✓ Truco o trato: aprende a defenderte', tone: 'ok' }
] };

// Escena de Navidad (del 2 de noviembre al 7 de enero). Mismo límite de 7 líneas; el puerto 1225 es el 25 de diciembre.
const XMAS_SCENE = { id: 'navidad', pick: 'Navidad', title: 'Especial Navidad', prompt: '$', steps: [
  { cmd: 'nmap -p- arbol.navidad.local' },
  { out: 'PORT      STATE SERVICE', tone: 'muted' },
  { out: '1225/tcp  open  regalos' },
  { cmd: 'curl -s arbol.navidad.local/regalo' },
  { out: '{"para":"ti","contenido":"un comando nuevo"}', tone: 'info' },
  { out: 'Nieve en el puerto 80, todo en calma', tone: 'muted' },
  { out: '✓ Felices fiestas: aprende algo nuevo', tone: 'ok' }
] };

// Fin de año: una tarea de cron para las 00:00 del 1 de enero (los campos «0 0 1 1 *» son esos).
const newYearScene = () => ({ id: 'fin', pick: 'Fin de año', title: 'Fin de año', prompt: '$', steps: [
  { cmd: "date '+%d/%m %H:%M'" },
  { out: yaEsEnero() ? '01/01 00:00' : '31/12 23:59', tone: 'info' },
  { cmd: 'crontab -l' },
  { out: '# cada 1 de enero, a las 00:00', tone: 'muted' },
  { out: '0 0 1 1 * ./comando-nuevo.sh' },
  { cmd: './comando-nuevo.sh' },
  { out: '✓ Feliz año: aprende algo nuevo', tone: 'ok' }
] });

// season: 'fin' | 'xmas' | 'halloween' | '' (la escena de temporada va primero)
function scenesFor(season) {
  if (season === 'fin') return [newYearScene(), ...DEMO_SCENES];
  if (season === 'xmas') return [XMAS_SCENE, ...DEMO_SCENES];
  if (season === 'halloween') return [HALLOWEEN_SCENE, ...DEMO_SCENES];
  return DEMO_SCENES;
}

function demoTermHtml(season) {
  const first = scenesFor(season)[0];
  return `
        <div class="flex flex-col gap-3 min-w-0">
          <span class="mesa mesa-consola" aria-hidden="true"></span>
          <div class="demo-term" aria-hidden="true">
            <div class="demo-term-bar"><span class="truncate" data-demo-title>${esc(first.title)}</span><span class="demo-term-tag">Demo</span></div>
            <pre class="demo-term-body" data-demo-body></pre>
          </div>
          <button type="button" data-action="scroll-catalog" class="self-start inline-flex items-center gap-1 text-sm font-semibold text-accent hover:underline">
            Ver la ruta de aprendizaje<span class="material-symbols-outlined text-[16px]" aria-hidden="true">arrow_downward</span>
          </button>
        </div>`;
}

function initDemoTerm(container, season) {
  const body = container.querySelector('[data-demo-body]');
  const title = container.querySelector('[data-demo-title]');
  if (!body) return;
  const scenes = scenesFor(season);
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let run = 0; // cada escena nueva invalida la anterior
  let visible = true;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  // Espera mientras la consola no se ve; false si ya hay otra escena o la vista se fue.
  const ready = async token => {
    while (token === run && body.isConnected && (!visible || document.hidden)) await wait(400);
    return token === run && body.isConnected;
  };
  const line = (cls, text) => {
    const el = document.createElement('div');
    if (cls) el.className = cls;
    el.textContent = text;
    body.appendChild(el);
    return el;
  };
  const promptLine = scene => {
    const el = line('', '');
    const p = document.createElement('span');
    p.className = 'demo-prompt';
    p.textContent = scene.prompt + ' ';
    const t = document.createElement('span');
    el.append(p, t);
    return t;
  };
  async function play(i) {
    const token = ++run;
    const scene = scenes[i];
    title.textContent = scene.title;
    body.replaceChildren();
    if (reduce) {
      for (const s of scene.steps) {
        if (s.cmd) promptLine(scene).textContent = s.cmd;
        else line(`demo-${s.tone || 'out'}`, s.out);
      }
      return;
    }
    for (const s of scene.steps) {
      if (!(await ready(token))) return;
      if (s.cmd) {
        const t = promptLine(scene);
        t.classList.add('demo-typing');
        for (const ch of s.cmd) {
          if (!(await ready(token))) return;
          t.textContent += ch;
          await wait(30 + Math.random() * 40);
        }
        t.classList.remove('demo-typing');
        await wait(350);
      } else {
        line(`demo-${s.tone || 'out'}`, s.out);
        await wait(s.tone === 'ok' ? 500 : 110);
      }
    }
    await wait(2800);
    if (await ready(token)) play((i + 1) % scenes.length);
  }
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(([e]) => {
      if (!body.isConnected) { io.disconnect(); return; }
      visible = e.isIntersecting;
    });
    io.observe(body);
  }
  play(0);
}

// ---------------------------------------------------------------------------
// Móvil de muestra: capturas reales de la app. Se cambian tocando las pestañas o el móvil; pasan solas
// mientras se ve la sección, hasta que el usuario toca algo (y nunca con "reducir movimiento").
// ---------------------------------------------------------------------------
const PHONE_SCREENS = [
  { icon: 'terminal', title: 'La consola', text: 'Escribe comandos y ve el resultado al momento.', img: 'assets/landing/movil-consola-9409eb32.webp', alt: 'Consola del laboratorio en el móvil con un escaneo de Nmap' },
  { icon: 'menu_book', title: 'Las lecciones', text: 'Cada lección con su objetivo, práctica y pregunta.', img: 'assets/landing/movil-leccion-a8b3ae45.webp', alt: 'Ficha de una lección en el móvil' },
  { icon: 'school', title: 'Tu avance', text: 'Continúa donde lo dejaste, en cualquier dispositivo.', img: 'assets/landing/movil-cursos-54bdbff0.webp', alt: 'Pantalla Mis cursos en el móvil con el avance del curso' }
];

function initPhoneShowcase(container) {
  const tabs = [...container.querySelectorAll('[data-phone-tab]')];
  const shots = [...container.querySelectorAll('[data-phone-shot]')];
  const phone = container.querySelector('[data-phone-next]');
  if (!tabs.length || !phone) return;
  let current = 0;
  let timer = null;
  const show = i => {
    current = (i + shots.length) % shots.length;
    shots.forEach((s, k) => s.classList.toggle('is-active', k === current));
    tabs.forEach((t, k) => t.setAttribute('aria-selected', String(k === current)));
  };
  const stop = () => { clearInterval(timer); timer = null; };
  tabs.forEach(t => t.addEventListener('click', () => { stop(); show(Number(t.dataset.phoneTab)); }));
  phone.addEventListener('click', () => { stop(); show(current + 1); });

  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce || !('IntersectionObserver' in window)) return;
  let touched = false;
  [...tabs, phone].forEach(el => el.addEventListener('click', () => { touched = true; }));
  const io = new IntersectionObserver(([entry]) => {
    if (!phone.isConnected) { io.disconnect(); stop(); return; }
    if (entry.isIntersecting && !touched && !timer) {
      timer = setInterval(() => { if (!phone.isConnected) { stop(); io.disconnect(); return; } show(current + 1); }, 4500);
    } else if (!entry.isIntersecting) stop();
  }, { threshold: 0.5 });
  io.observe(phone);
}
