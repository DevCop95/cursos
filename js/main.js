/**
 * Dev101x — Punto de entrada: enrutado, cabecera/navegación y delegación de eventos.
 * No hay manejadores inline (onclick=…): todos los controles usan data-action.
 */
import { START_COURSE } from './lib/onboarding.js?v=dev101x-v139';
import { appState, isSessionValid } from './state.js?v=dev101x-v139';
import { resolveRoute } from './router.js?v=dev101x-v139';
import { isAdmin, logout, revalidateSession, takeOAuthRedirect, completeOAuthRedirect, startGoogleLogin, authFlow, takeNewCourseAccess, checkNewCourseAccess } from './auth.js?v=dev101x-v139';
import { showToast, closeModal, avatarFor, openDialog } from './ui.js?v=dev101x-v139';
import { initSearch, openSearch, closeSearch } from './search.js?v=dev101x-v139';
import { renderLogin, setLoginStatus, loginWithGoogle, forgetAccount, setVisitNetwork } from './views/login.js?v=dev101x-v139';
import { renderMisCursos, renderExplorar, openCourseDetail, openDbCourseDetail, requestAccess } from './views/courses.js?v=dev101x-v139';
import { renderPerfil, openAccountDetails, openNameDialog, submitName } from './views/perfil.js?v=dev101x-v139';
import { createHistory } from './lib/cmd-history.js?v=dev101x-v139';
import { COURSE } from './content.js?v=dev101x-v139';
import { fetchCourses, emailUnsubscribe, countLink } from './cloud.js?v=dev101x-v139';
import { readNetwork, withoutNetwork } from './lib/networks.js?v=dev101x-v139';
import { rememberLastCourse } from './views/resume.js?v=dev101x-v139';
import { openMessages, submitMessage, submitAdminReply, updateCounter, refreshUnreadMessages } from './views/messages.js?v=dev101x-v139';
import { startPresence } from './progress.js?v=dev101x-v139';
import { scheduleRankCheck } from './views/rank-notice.js?v=dev101x-v139';
import { showLoader, hideLoader } from './views/loader.js?v=dev101x-v139';
import { checkConsent, closeConsent, showCookieNotice, hideCookieNotice } from './views/consent.js?v=dev101x-v139';
import { toggleDark, syncThemeButtons } from './lib/theme.js?v=dev101x-v139';
// arranque:inicio (lo escribe npm run release; el porqué, en scripts/startup-chain.mjs)
import './config.js?v=dev101x-v139';
import './lab.js?v=dev101x-v139';
import './lib/activity.js?v=dev101x-v139';
import './lib/badges.js?v=dev101x-v139';
import './lib/course-cast.js?v=dev101x-v139';
import './lib/course-engine.js?v=dev101x-v139';
import './lib/course-logos.js?v=dev101x-v139';
import './lib/display-name.js?v=dev101x-v139';
import './lib/html.js?v=dev101x-v139';
import './lib/jwt.js?v=dev101x-v139';
import './lib/lab-shell.js?v=dev101x-v139';
import './lib/public-courses.js?v=dev101x-v139';
import './lib/ranks.js?v=dev101x-v139';
import './lib/roadmap.js?v=dev101x-v139';
import './lib/suggest.js?v=dev101x-v139';
import './lib/text-tools.js?v=dev101x-v139';
import './lib/upcoming.js?v=dev101x-v139';
import './lib/view-cache.js?v=dev101x-v139';
import './views/roadmap.js?v=dev101x-v139';
// arranque:fin

const $ = id => document.getElementById(id);

// Las vistas pesadas (aulas y panel de admin) se descargan al abrirlas, no al entrar: el login y "Mis cursos"
// cargan antes. Con la sesión iniciada se precargan en segundo plano para que el aula abra al instante.
function lazy(load) {
  let p = null;
  return () => (p = p || load().catch(err => { p = null; throw err; }));
}
const aulaView = lazy(() => import('./views/aula.js?v=dev101x-v139'));
const courseView = lazy(() => import('./views/course-aula.js?v=dev101x-v139'));
const adminView = lazy(() => import('./views/admin.js?v=dev101x-v139'));
const comunidadView = lazy(() => import('./views/comunidad.js?v=dev101x-v139'));
// Ejecuta fn(módulo) cuando está listo (dentro del aula ya lo está).
const withView = (view, fn) => view().then(fn, () => showToast('No se pudo cargar esta sección. Revisa tu conexión y recarga.', 'error'));
function prefetchViews() {
  if (!isSessionValid()) return;
  const go = () => { courseView().catch(() => {}); aulaView().catch(() => {}); if (isAdmin()) adminView().catch(() => {}); };
  if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 4000 }); else setTimeout(go, 1500);
}

// Anti-clickjacking: la app no se muestra dentro de un iframe (GitHub Pages no deja enviar X-Frame-Options
// y la meta CSP no admite frame-ancestors). Si alguien la incrusta, se intenta salir del marco y, si no, se oculta.
if (window.top !== window.self) {
  try { window.top.location = window.self.location.href; } catch (e) { document.documentElement.style.display = 'none'; }
  throw new Error('Dev101x no se puede mostrar dentro de otro sitio.');
}

function updateChrome(route) {
  const isLogin = route === 'login';
  document.documentElement.classList.toggle('login-active', isLogin);
  document.body.classList.toggle('login-active', isLogin);
  document.body.classList.toggle('has-mobile-nav', !isLogin);
  ['main-header', 'app-footer', 'mobile-nav'].forEach(id => { const el = $(id); if (el) el.classList.toggle('hidden', isLogin); });
  const water = $('water-bg-wrapper');
  if (water) water.classList.toggle('hidden', !isLogin);

  document.querySelectorAll('[data-nav]').forEach(link => {
    const match = link.dataset.nav === route || (link.dataset.nav === 'mis-cursos' && route === 'explorar-cursos');
    link.classList.toggle('nav-active', match);
    if (match) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
  });

  const admin = isAdmin();
  document.querySelectorAll('[data-admin-only]').forEach(el => el.classList.toggle('hidden', !admin));
  document.querySelectorAll('[data-student-only]').forEach(el => el.classList.toggle('hidden', admin || !appState.session));

  const user = appState.session;
  if (user) {
    const avatar = avatarFor(user);
    ['header-user-avatar', 'dropdown-user-avatar'].forEach(id => { const img = $(id); if (img) img.src = avatar; });
    ['header-user-name', 'dropdown-user-name'].forEach(id => { const el = $(id); if (el) el.textContent = user.name; });
    const email = $('dropdown-user-email');
    if (email) email.textContent = user.email;
  }
}

// Versión nueva publicada mientras la pestaña estaba abierta (ver el registro del service worker, al final).
let updatePending = false;
let updating = false;
function applyUpdate(withLoader = false) {
  // Nunca en mitad de un login con Google: la recarga perdería el código (se aplica al terminar).
  if (updating || authFlow.busy) return;
  updating = true;
  if (withLoader) showLoader('Actualizando…');
  window.location.reload();
}

let renderSeq = 0;
let lazyLoading = false; // hay una vista descargándose con su pantalla de carga programada
function render() {
  // Hay una versión nueva: se aplica al cambiar de página, tapado con la pantalla de carga.
  if (updatePending && !authFlow.busy) { applyUpdate(true); return; }
  const seq = ++renderSeq;
  if (lazyLoading) { hideLoader(); lazyLoading = false; }
  const authenticated = isSessionValid();
  const { route, param, redirect, denied } = resolveRoute(window.location.hash, { authenticated, admin: isAdmin() });
  if (redirect) history.replaceState(null, '', redirect);
  if (denied) showToast('Acceso restringido: se requieren permisos de administrador', 'error');

  const view = $('app-view');
  if (!view) return;
  toggleProfile(false);
  closeSearch();
  closeModal('app-dialog');
  updateChrome(route);
  window.scrollTo(0, 0);

  if (route === 'login') {
    view.className = 'w-full flex-1 flex flex-col px-4 py-5 sm:py-8';
    renderLogin(view, onLoggedIn);
    showCookieNotice();
    return;
  }
  hideCookieNotice();

  view.className = 'w-full pt-[76px] pb-6 sm:pt-20 sm:pb-12 max-w-[1280px] mx-auto px-gutter flex-1 flex flex-col';
  // Vista que se descarga al abrirla: se pinta solo si el usuario no ha cambiado de ruta mientras tanto.
  // Si la descarga tarda (más de 0,3 s), se muestra la pantalla de carga con la marca.
  const paintLazy = (mod, fn, text) => {
    view.innerHTML = '';
    lazyLoading = true;
    showLoader(text, { delay: 300 });
    withView(mod, m => { if (seq !== renderSeq) return; fn(m); view.focus({ preventScroll: true }); })
      .finally(() => { if (seq === renderSeq) { hideLoader(); lazyLoading = false; } });
  };
  switch (route) {
    case 'aula-interactiva':
      // El curso de Nmap vive en el código; el resto (de pago) se carga desde Supabase.
      if (appState.enabledCourses.includes(param)) rememberLastCourse(param);
      if (param === COURSE.id) paintLazy(aulaView, m => m.renderAula(view, param), 'Preparando el aula…');
      else paintLazy(courseView, m => m.renderCourseAula(view, param), 'Preparando el aula…');
      return;
    case 'panel-admin': paintLazy(adminView, m => m.renderAdmin(view), 'Cargando el panel…'); return;
    case 'comunidad': paintLazy(comunidadView, m => m.renderComunidad(view), 'Cargando la comunidad…'); return;
    case 'explorar-cursos': renderExplorar(view); break;
    case 'perfil': renderPerfil(view); break;
    default: renderMisCursos(view);
  }
  view.focus({ preventScroll: true });
  prefetchViews();
}

// Aviso de cursos nuevos (p. ej. el admin concedió una solicitud). Se comprueba al abrir la app y al volver a
// la pestaña (como mucho una vez por minuto); las vistas con la lista de cursos se repintan.
let lastAccessCheck = Date.now();
async function announceNewAccess(ids) {
  if (!ids || !ids.length) return;
  const courses = await fetchCourses().catch(() => []);
  const titles = ids.map(id => (courses.find(c => c.id === id) || { title: id }).title);
  showToast(`Ya tienes acceso a ${titles.map(t => `«${t}»`).join(' y ')}`, 'success');
  const { route } = resolveRoute(window.location.hash, { authenticated: isSessionValid(), admin: isAdmin() });
  if (['mis-cursos', 'explorar-cursos', 'perfil'].includes(route)) render();
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !isSessionValid() || Date.now() - lastAccessCheck < 60000) return;
  lastAccessCheck = Date.now();
  checkNewCourseAccess().then(announceNewAccess).catch(() => {});
  refreshUnreadMessages();
  scheduleRankCheck(500);
});

// Alumno sin ningún paso hecho: la primera vez que entra va directo a su primera lección (una sola vez por
// navegador; después entra a Mis cursos como todos).
function takeFirstRun(firstRun) {
  if (firstRun !== true || !appState.session) return false;
  const key = `dev101x_started:${appState.session.userId}`;
  try {
    if (localStorage.getItem(key)) return false;
    localStorage.setItem(key, '1');
    return true;
  } catch (e) { return false; }
}

function onLoggedIn({ firstRun } = {}) {
  takeNewCourseAccess(); // anota los cursos actuales (sin avisar de los que ya tenía)
  refreshUnreadMessages({ notify: true });
  startPresence();
  scheduleRankCheck(2500); // la primera vez solo anota el rango actual
  showToast(`Bienvenido, ${appState.session.name}`, 'success');
  // replaceState no dispara hashchange: el aula se pinta (y se pide al servidor) una sola vez.
  if (takeFirstRun(firstRun)) history.replaceState(null, '', `#/aula-interactiva/${START_COURSE}`);
  else window.location.hash = '#/mis-cursos';
  render();
  checkConsent({ onDecline: doLogout });
}

function toggleProfile(force) {
  const dd = $('profile-dropdown');
  const btn = $('user-menu-btn');
  if (!dd) return;
  const open = typeof force === 'boolean' ? force : dd.classList.contains('hidden');
  dd.classList.toggle('hidden', !open);
  if (btn) btn.setAttribute('aria-expanded', String(open));
}

function copyText(text, done = 'Comando copiado al portapapeles') {
  if (!text) return;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text)
      .then(() => showToast(done, 'success'))
      .catch(() => showToast('No se pudo copiar', 'error'));
  } else {
    showToast('Tu navegador no permite copiar automáticamente', 'info');
  }
}

async function doLogout() {
  closeConsent();
  await logout();
  showToast('Sesión cerrada correctamente', 'info');
  window.location.hash = '#/login';
  render();
}

function goToCommand(key) {
  const aula = '#/aula-interactiva/pentesting-101';
  appState.requestedCommandKey = key;
  if (window.location.hash !== aula) window.location.hash = aula;
  else withView(aulaView, m => m.selectExplanation(key, false));
  setTimeout(() => {
    const card = $('command-explanation-card');
    if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, 50);
}

const ACTIONS = {
  'toggle-profile': () => toggleProfile(),
  'close-profile': () => toggleProfile(false),
  'open-search': () => { toggleProfile(false); openSearch({ admin: isAdmin() }); },
  'toggle-theme': () => toggleDark(),
  'close-search': () => closeSearch(),
  'logout': () => { toggleProfile(false); doLogout(); },
  'open-course': el => openCourseDetail(el.dataset.id),
  'request-access': el => requestAccess(el),
  'open-lesson': el => withView(aulaView, m => m.openLesson(el.dataset.id)),
  'open-video': el => withView(aulaView, m => m.openVideo(Number(el.dataset.start) || 0)),
  'video-seek': el => withView(aulaView, m => m.seekVideo(Number(el.dataset.start) || 0)),
  'open-resources': () => withView(aulaView, m => m.openResources()),
  'open-cheatsheet': () => withView(aulaView, m => m.openCheatSheet()),
  'open-hint': el => withView(aulaView, m => m.openHint(el.dataset.step)),
  'c-run': el => withView(courseView, m => m.runCourseCmdFromUi(el)),
  'c-lesson': el => withView(courseView, m => m.openCourseLesson(el.dataset.id)),
  'c-video': el => withView(courseView, m => m.openCourseVideo(Number(el.dataset.start) || 0, el.dataset.clip)),
  'c-seek': el => withView(courseView, m => m.seekCourseVideo(Number(el.dataset.start) || 0)),
  'c-hint': el => withView(courseView, m => m.openCourseHint(el.dataset.step)),
  'c-cheat': () => withView(courseView, m => m.openCourseCheatSheet()),
  'open-db-course': el => openDbCourseDetail(el.dataset.id),
  'c-resources': () => withView(courseView, m => m.openCourseResources()),
  'c-expl': el => withView(courseView, m => m.selectCourseExplanation(el.dataset.key)),
  'c-reset': () => withView(courseView, m => m.resetCourseLab()),
  'c-mode': el => withView(courseView, m => m.setCourseTerminalMode(el.dataset.mode)),
  'c-linux-reset': () => withView(courseView, m => m.resetLinuxLab()),
  'c-net-open': el => withView(courseView, m => m.openCourseNetLab(el.dataset.dev)),
  'c-net-reset': () => withView(courseView, m => m.resetCourseNetLab()),
  'print-cheatsheet': () => withView(aulaView, m => m.printCheatSheet()),
  'open-account': () => openAccountDetails(),
  'edit-name': () => openNameDialog(),
  'admin-user': el => withView(adminView, m => m.openUserDetails(el.dataset.user)),
  'admin-thread': el => withView(adminView, m => m.openThread(el.dataset.user)),
  'admin-revoke': el => withView(adminView, m => m.openRevokeDialog(el)),
  'open-messages': () => { toggleProfile(false); openMessages(); },
  'admin-grant-request': el => withView(adminView, m => m.answerAccessRequest(el, true)),
  'admin-reject-request': el => withView(adminView, m => m.answerAccessRequest(el, false)),
  'admin-reset': el => withView(adminView, m => m.resetUserProgress(el)),
  'admin-grant-all': el => withView(adminView, m => m.grantAllRequests(el)),
  'admin-req-toggle': () => withView(adminView, m => m.toggleRequests()),
  'admin-req-all': () => withView(adminView, m => m.openAllRequests()),
  'admin-more': () => withView(adminView, m => m.showMoreUsers()),
  'admin-threads-all': () => withView(adminView, m => m.openAllThreads()),
  'close-modal': el => closeModal(el.dataset.target),
  'resume-nmap': () => {
    closeModal('app-dialog');
    const next = $('next-step');
    next?.querySelector('button')?.focus({ preventScroll: true });
    next?.scrollIntoView({ block: 'center' });
  },
  'toggle-panel': el => {
    const panel = $(el.dataset.target);
    if (!panel) return;
    const open = panel.classList.toggle('panel-open');
    el.setAttribute('aria-expanded', String(open));
    const chevron = el.querySelector('[data-chevron]');
    if (chevron) chevron.classList.toggle('rotate-180', open);
  },
  'select-cmd': el => withView(aulaView, m => m.selectExplanation(el.dataset.key, el.dataset.run === '1')),
  'run-cmd': el => {
    const guided = el.closest('#next-step');
    // Desde una ficha de lección: cerrar la ventana y llevar la vista a la terminal.
    if (el.closest('#app-dialog')) {
      closeModal('app-dialog');
      const screen = $('terminal-screen');
      if (screen) screen.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    withView(aulaView, m => m.executeCommand(el.dataset.cmd));
    if (guided) {
      $('terminal-screen')?.scrollIntoView({ block: 'center' });
      $('next-step')?.querySelector('button')?.focus({ preventScroll: true });
    }
  },
  'copy-cmd': el => copyText(el.dataset.cmd),
  'copy-link': el => copyText(el.dataset.url, 'Enlace copiado'),
  'nmap-cat': el => withView(aulaView, m => m.switchNmapCategory(el.dataset.idx)),
  'export-csv': () => withView(adminView, m => m.exportCsv()),
  'admin-filter': el => withView(adminView, m => m.setAdminFilter(el.dataset.filter)),
  'google-login': el => loginWithGoogle(el),
  'forget-account': () => forgetAccount()
};

document.addEventListener('click', e => {
  const el = e.target.closest('[data-action]');
  if (el && el.tagName !== 'FORM' && el.type !== 'checkbox' && ACTIONS[el.dataset.action]) {
    ACTIONS[el.dataset.action](el, e);
  }
  // Cerrar el menú de usuario y los modales al pulsar fuera
  const dd = $('profile-dropdown');
  if (dd && !dd.classList.contains('hidden') && !e.target.closest('#profile-dropdown, #user-menu-btn')) toggleProfile(false);
  if (e.target.classList && e.target.classList.contains('modal-backdrop')) closeModal(e.target.id);
});

document.addEventListener('change', e => {
  const el = e.target;
  const action = el.dataset && el.dataset.action;
  if (action === 'admin-level') withView(adminView, m => m.setAccessLevel(el));
  else if (action === 'admin-override') withView(adminView, m => m.setCourseOverride(el));
  else if (action === 'admin-course-flag') withView(adminView, m => m.setCourseFlag(el));
});

document.addEventListener('submit', e => {
  const form = e.target;
  if (form.dataset.action === 'set-name') {
    e.preventDefault();
    submitName(form, e.submitter);
    return;
  }
  if (form.dataset.action === 'quiz') {
    e.preventDefault();
    withView(aulaView, m => m.submitQuiz(form));
    return;
  }
  const messageForms = { 'send-message': submitMessage, 'admin-reply': submitAdminReply, 'admin-revoke-confirm': f => withView(adminView, m => m.confirmRevoke(f)) };
  if (messageForms[form.dataset.action]) {
    e.preventDefault();
    messageForms[form.dataset.action](form);
    return;
  }
  if (form.dataset.action === 'c-quiz') {
    e.preventDefault();
    withView(courseView, m => m.submitCourseQuiz(form));
    return;
  }
  if (form.dataset.action === 'c-terminal') {
    e.preventDefault();
    const input = $('c-input');
    if (input) {
      historyFor(input).push(input.value);
      const cmd = input.value;
      withView(courseView, m => m.runCourseCmd(cmd));
      input.value = '';
    }
    return;
  }
  if (form.dataset.action === 'terminal') {
    e.preventDefault();
    const input = $('terminal-input');
    if (input) {
      historyFor(input).push(input.value);
      const cmd = input.value;
      withView(aulaView, m => m.executeCommand(cmd));
      input.value = '';
    }
  }
});

// Notas de lección: guardado automático al escribir.
document.addEventListener('input', e => {
  if (e.target.matches && e.target.matches('textarea[data-note]')) withView(aulaView, m => m.onNoteInput(e.target));
  if (e.target.matches && e.target.matches('textarea[data-counter]')) updateCounter(e.target);
});

// Historial de comandos por terminal (↑ / ↓), en memoria durante la sesión.
const histories = {};
function historyFor(input) {
  if (!histories[input.id]) histories[input.id] = createHistory();
  return histories[input.id];
}

document.addEventListener('keydown', e => {
  const t = e.target;
  if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && t && (t.id === 'terminal-input' || t.id === 'c-input')) {
    const h = historyFor(t);
    const next = e.key === 'ArrowUp' ? h.up(t.value) : h.down();
    if (next !== null) {
      e.preventDefault();
      t.value = next;
      t.setSelectionRange(next.length, next.length);
    }
    return;
  }
  if (e.key === 'Escape') {
    toggleProfile(false);
    document.querySelectorAll('.modal-backdrop:not(.hidden)').forEach(m => closeModal(m.id));
  }
});

window.addEventListener('hashchange', render);

initSearch({ onSelectCommand: goToCommand, isAdmin });

// Enlace de una red social (?red=tiktok): se cuenta la visita y se limpia la dirección. La red queda en memoria, sin
// guardarse, para contar también si esta visita pulsa el botón de Google.
const network = readNetwork(window.location.search);
if (network) {
  history.replaceState(null, '', window.location.pathname + withoutNetwork(window.location.search) + window.location.hash);
  setVisitNetwork(network.id);
  if (!network.fromApp) countLink(network.id, 'visita');
}

// Vuelta de Google (?code=… o ?error=…): se muestra el login en modo "verificando" y se canjea el código.
// Sin pantalla de carga a pantalla completa: el propio botón de acceso indica "Verificando tu cuenta…".
const oauthRedirect = takeOAuthRedirect();
if (oauthRedirect) setLoginStatus(oauthRedirect.code ? { type: 'pending' } : null);
render();
syncThemeButtons();

// Baja de los avisos por correo desde el enlace de un correo (?baja=<token>): no hace falta iniciar sesión.
const unsubToken = new URLSearchParams(window.location.search).get('baja');
if (unsubToken) {
  history.replaceState(null, '', window.location.pathname + (window.location.hash || ''));
  const done = ok => openDialog({
    title: ok ? 'Te has dado de baja' : 'Enlace no válido',
    body: `<p class="text-sm text-ink2 leading-relaxed">${ok
      ? 'Ya no recibirás avisos por correo de Dev101x Cursos. Si cambias de idea, puedes activarlos de nuevo en tu perfil, en «Habilidades y cuenta».'
      : 'Este enlace de baja no es válido o ya no existe. Puedes desactivar los avisos por correo desde tu perfil, en «Habilidades y cuenta».'}</p>`
  });
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(unsubToken)) {
    emailUnsubscribe(unsubToken).then(done).catch(() => showToast('No se pudo completar la baja. Inténtalo de nuevo en un momento.', 'error'));
  } else {
    done(false);
  }
}
if (oauthRedirect) {
  completeOAuthRedirect(oauthRedirect).then(result => {
    if (!result.ok && result.retry) {
      // Un reintento automático: Google ya reconoce la cuenta y vuelve enseguida con un código nuevo.
      startGoogleLogin('continue', { auto: true }).catch(() => {
        authFlow.busy = false;
        setLoginStatus({ type: 'error', text: result.error });
      });
      return;
    }
    authFlow.busy = false;
    if (result.ok) {
      setLoginStatus(null);
      onLoggedIn({ firstRun: result.firstRun });
    } else {
      setLoginStatus({ type: 'error', text: result.error });
    }
  });
}

// Revalida la sesión contra el servidor (modo nube) sin bloquear el primer render.
revalidateSession(() => {
  // Si el servidor respondió tarde, conservar el texto que ya esté escribiendo el alumno.
  if ($('terminal-input')) {
    withView(aulaView, m => m.refreshLesson(true));
    return;
  }
  const { route } = resolveRoute(window.location.hash, { authenticated: isSessionValid(), admin: isAdmin() });
  if (['mis-cursos', 'explorar-cursos', 'perfil'].includes(route)) render();
})
  .then(changed => { if (changed) render(); checkConsent({ onDecline: doLogout }); announceNewAccess(takeNewCourseAccess()); refreshUnreadMessages({ notify: true }); scheduleRankCheck(1500); })
  .catch(err => console.warn('No se pudo revalidar la sesión:', err))
  .finally(startPresence);

// Vuelta con "Atrás" desde Google: la página sale de la caché del navegador con el login aún marcado en marcha.
window.addEventListener('pageshow', e => { if (e.persisted) authFlow.busy = false; });

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js?v=dev101x-v139').catch(() => {}));
  // Cuando se activa una versión nueva del service worker hay que recargar una vez para no mezclar archivos de
  // dos despliegues (solo si ya había uno antes: la primera visita no recarga). No se hace de golpe: se espera a
  // que la pestaña quede en segundo plano (no se ve) o al siguiente cambio de página (con la pantalla de carga).
  if (navigator.serviceWorker.controller) {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      updatePending = true;
      if (document.visibilityState === 'hidden') applyUpdate();
    });
    document.addEventListener('visibilitychange', () => {
      if (updatePending && document.visibilityState === 'hidden') applyUpdate();
    });
  }
}
