/**
 * Vista: Panel de administración (datos reales desde Supabase; RLS solo los entrega a administradores).
 *  - Usuarios: actividad, progreso y nivel de acceso (Gratis / Total). El detalle de cada alumno
 *    (con las excepciones por curso) se abre en una ventana emergente.
 *  - Cursos: catálogo con los interruptores Gratis y Publicado.
 * La regla de acceso la aplica el servidor (can_access_course); lib/access.js solo la explica.
 */
import { esc, toCsv } from '../lib/html.js?v=dev101x-v137';
import { isCloudEnabled } from '../config.js?v=dev101x-v137';
import { COURSE, LAB_STEPS } from '../content.js?v=dev101x-v137';
import { computeProgress, isLabDone, TOTAL_LESSONS } from '../lab.js?v=dev101x-v137';
import { adminListStudents, fetchCourses, adminSetCourseOverride, adminSetAccessLevel, adminUpdateCourse, adminResetProgress, fetchAccessRequests, adminRejectAccessRequest, fetchMessages, adminRevokeCourse, fetchUserStats, adminLinkStats } from '../cloud.js?v=dev101x-v137';
import { rankView } from '../lib/ranks.js?v=dev101x-v137';
import { groupRequests } from '../lib/requests.js?v=dev101x-v137';
import { NETWORKS, SITE_HOST } from '../lib/networks.js?v=dev101x-v137';
import { searchUsers, groupThreads } from '../lib/admin-list.js?v=dev101x-v137';
import { courseLogo } from '../lib/course-logos.js?v=dev101x-v137';
import { PUBLIC_COURSES } from '../lib/public-courses.js?v=dev101x-v137';
import { openAdminThread } from './messages.js?v=dev101x-v137';
import { avatarFor, showToast, openDialog } from '../ui.js?v=dev101x-v137';
import { activityStatus, filterByActivity, lastActivity, relativeTime } from '../lib/activity.js?v=dev101x-v137';
import { courseAccess, ACCESS_LEVELS } from '../lib/access.js?v=dev101x-v137';

const REFRESH_MS = 60 * 1000;
const FILTERS = [
  { id: 'active', label: 'Activos' },
  { id: 'online', label: 'En línea' },
  { id: 'all', label: 'Todos' }
];
const STATUS_BADGE = {
  online: { label: 'En línea', dot: 'bg-emerald-500', text: 'text-emerald-700' },
  active: { label: 'Activo', dot: 'bg-sky-500', text: 'text-sky-700' },
  inactive: { label: 'Inactivo', dot: 'bg-[#b6b2a9]', text: 'text-muted' },
  never: { label: 'Sin actividad', dot: 'bg-[#d3cec5]', text: 'text-muted' }
};
const OVERRIDES = [
  { id: 'auto', label: 'Según su nivel' },
  { id: 'grant', label: 'Conceder' },
  { id: 'block', label: 'Bloquear' }
];

let lastRows = [];
let lastCourses = [];
let lastRequests = []; // solicitudes de acceso pendientes
let lastMessages = []; // mensajes de todas las conversaciones
let currentFilter = 'active';
// Tabla de alumnos: búsqueda y cuántas filas se ven (se amplía de PAGE en PAGE).
const PAGE = 25;
let userQuery = '';
let userLimit = PAGE;
let refreshTimer = null;

// Fecha en que el servidor registró el curso como terminado (o null).
function completedAt(row, courseId = COURSE.id) {
  const rec = (row.completions || []).find(c => c.course_id === courseId);
  return rec ? rec.completed_at : null;
}

function overrideMode(row, courseId) {
  const rec = row.access.find(a => a.course_id === courseId);
  return rec ? (rec.enabled ? 'grant' : 'block') : 'auto';
}

function accessFor(row, course) {
  return courseAccess(course, row, row.access);
}

// Progreso del alumno en cada curso al que tiene acceso (o en el que ya tiene progreso).
// Nmap se calcula con sus pasos (student_progress); los demás vienen de course_progress.
function courseProgressItems(row) {
  return lastCourses.map(c => {
    if (c.id === COURSE.id) {
      const steps = (row.progress && row.progress.steps) || {};
      const p = computeProgress(steps);
      return { course: c, percent: p.percent, done: Boolean(completedAt(row)), allowed: accessFor(row, c).allowed, started: Object.keys(steps).length > 0 };
    }
    const cp = (row.courseProgress || []).find(x => x.course_id === c.id);
    const percent = cp ? Number(cp.progress_percentage) || 0 : 0;
    return { course: c, percent, done: Boolean(cp && cp.completed_at), allowed: accessFor(row, c).allowed, started: Boolean(cp) };
  }).filter(i => i.allowed || i.started);
}

const shortTitle = title => String(title || '').split(/[\s:]+/)[0];
// Nombre corto del curso (el de la ficha pública: "Nmap", "Redes"…) o la primera palabra del título.
const shortName = c => (PUBLIC_COURSES.find(p => p.id === c.id) || {}).short || shortTitle(c.title);

// Todos los cursos del alumno (con acceso o con progreso) como etiquetas: terminado ✓, en curso %, sin empezar —.
function courseChipsHtml(row) {
  const items = courseProgressItems(row);
  if (!items.length) return '<span class="text-[11px] text-muted">Sin cursos</span>';
  const done = items.filter(i => i.done).length;
  const chip = i => {
    const tone = i.done ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
      : i.started ? 'bg-white border-line text-ink2' : 'bg-bg/60 border-line/70 text-muted';
    const value = i.done ? '✓' : i.started ? `${i.percent}%` : '—';
    return `<span class="inline-flex items-center gap-1 h-6 px-2 rounded-md border text-[11px] ${tone}" title="${esc(i.course.title)}${i.done ? ' · terminado' : i.started ? ` · ${i.percent} %` : ' · sin empezar'}">
      <span class="font-semibold">${esc(shortName(i.course))}</span><span class="font-mono tabular-nums">${value}</span></span>`;
  };
  return `
    <span class="text-[11px] font-mono text-muted mr-0.5">${items.length} ${items.length === 1 ? 'curso' : 'cursos'}${done ? ` · ${done} terminado${done === 1 ? '' : 's'}` : ''}</span>
    ${items.map(chip).join('')}`;
}

const LEGAL_LABELS = { terms: 'Términos', privacy: 'Privacidad', cookies: 'Cookies' };

function formatDate(iso) {
  if (!iso) return '—';
  try { return new Date(iso).toLocaleString('es', { dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { return '—'; }
}

function notConfiguredHtml() {
  return `
    <div class="max-w-xl mx-auto my-10 p-6 bg-surface rounded-2xl border border-line flex flex-col gap-3">
      <h1 class="text-lg font-bold text-ink">Panel de administración no disponible</h1>
      <p class="text-sm text-ink2">El panel necesita la base de datos en la nube.</p>
    </div>`;
}

const SELECT_CLS = 'h-8 pl-2 pr-7 rounded-lg border border-line bg-white text-xs font-semibold text-ink outline-none focus:border-accent cursor-pointer';

function levelSelect(row) {
  if (row.role === 'admin') return '<span class="inline-block px-2 py-1 rounded-lg bg-amber-100 text-amber-900 text-[11px] font-mono font-bold shrink-0" title="Los administradores tienen acceso a todos los cursos">Total</span>';
  return `
    <select data-action="admin-level" data-user="${esc(row.id)}" class="${SELECT_CLS}" aria-label="Nivel de acceso de ${esc(row.full_name || row.email)}">
      ${ACCESS_LEVELS.map(l => `<option value="${l.id}" ${row.access_level === l.id ? 'selected' : ''}>${l.label}</option>`).join('')}
    </select>`;
}

function toolbarHtml(rows) {
  const now = Date.now();
  const count = status => rows.filter(r => activityStatus(r, now) === status).length;
  const online = count('online');
  const active = online + count('active');
  const tabs = FILTERS.map(f => `
    <button type="button" data-action="admin-filter" data-filter="${f.id}" aria-pressed="${f.id === currentFilter}"
      class="px-3 h-8 rounded-md text-xs font-semibold transition-colors ${f.id === currentFilter ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink'}">${f.label}</button>`).join('');
  return `
    <div class="flex items-center gap-3 flex-wrap text-xs">
      <span class="inline-flex items-center gap-1.5 font-semibold text-emerald-700"><span class="w-2 h-2 rounded-full bg-emerald-500" aria-hidden="true"></span>${online} en línea</span>
      <span class="text-line" aria-hidden="true">•</span>
      <span class="text-ink2"><strong class="text-ink">${active}</strong> activos (7 días)</span>
      <span class="text-line" aria-hidden="true">•</span>
      <span class="text-ink2"><strong class="text-ink">${rows.length}</strong> registrados</span>
      <span class="text-line" aria-hidden="true">•</span>
      <span class="text-ink2"><strong class="text-ink">${rows.filter(r => r.access_level === 'full' || r.role === 'admin').length}</strong> con acceso total</span>
    </div>
    <div class="flex items-center gap-2">
      <div class="inline-flex p-0.5 rounded-lg bg-bg border border-line/70" role="group" aria-label="Filtrar usuarios por actividad">${tabs}</div>
      <button type="button" data-action="export-csv" class="h-9 w-9 rounded-lg bg-white border border-line hover:border-accent/60 flex items-center justify-center text-ink2" title="Exportar CSV" aria-label="Exportar CSV">
        <span class="material-symbols-outlined text-[18px]" aria-hidden="true">download</span>
      </button>
    </div>`;
}

function statusHtml(r, now) {
  const b = STATUS_BADGE[activityStatus(r, now)];
  return `
    <span class="inline-flex items-center gap-1.5 text-xs font-semibold ${b.text}"><span class="w-1.5 h-1.5 rounded-full ${b.dot}" aria-hidden="true"></span>${b.label}</span>
    <span class="block text-[11px] text-muted font-mono">${esc(relativeTime(lastActivity(r), now))}</span>`;
}

// En móvil, la actividad va en una línea bajo el nombre (la columna no cabe).
function statusInlineHtml(r, now) {
  const b = STATUS_BADGE[activityStatus(r, now)];
  return `<span class="inline-flex items-center gap-1.5 font-semibold ${b.text}"><span class="w-1.5 h-1.5 rounded-full ${b.dot}" aria-hidden="true"></span>${b.label}</span> <span class="text-muted font-mono">· ${esc(relativeTime(lastActivity(r), now))}</span>`;
}

function tableHtml(allRows) {
  if (!allRows.length) {
    return '<p class="p-8 text-sm text-muted text-center">Todavía no hay alumnos registrados.</p>';
  }
  const now = Date.now();
  const rows = filterByActivity(allRows, currentFilter, now);
  if (!rows.length) {
    const msg = currentFilter === 'online' ? 'No hay nadie en línea ahora mismo.' : 'Ningún usuario ha estado activo en los últimos 7 días.';
    return `<p class="p-8 text-sm text-muted text-center">${msg}</p>`;
  }
  const found = searchUsers(rows, userQuery);
  if (!found.length) {
    return `<p class="p-8 text-sm text-muted text-center">Ningún alumno coincide con «${esc(userQuery.trim())}».</p>`;
  }
  const shown = found.slice(0, userLimit);
  const rest = found.length - shown.length;
  return `
    <table class="w-full text-left border-collapse">
      <thead class="text-[11px] text-muted font-mono uppercase">
        <tr class="border-b border-line">
          <th scope="col" class="px-4 py-2.5 font-semibold">Usuario</th>
          <th scope="col" class="px-3 py-2.5 font-semibold hidden sm:table-cell">Actividad</th>
          <th scope="col" class="px-3 py-2.5 font-semibold text-right">Nivel</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-line/60">
        ${shown.map(r => {
          return `
            <tr class="hover:bg-bg/50 transition-colors">
              <td class="pl-4 pr-2 py-2.5">
                <button type="button" data-action="admin-user" data-user="${esc(r.id)}" class="flex items-center gap-2.5 text-left min-w-0 group" title="Ver detalle y cursos">
                  <img src="${esc(avatarFor({ avatar: r.avatar_url, name: r.full_name, email: r.email }))}" alt="" referrerpolicy="no-referrer" class="w-8 h-8 rounded-lg object-cover border border-line shrink-0" />
                  <span class="min-w-0">
                    <span class="flex items-center gap-1.5">
                      <span class="font-semibold text-sm text-ink group-hover:text-accent truncate">${esc(r.full_name || r.email)}</span>
                      ${r.role === 'admin' ? '<span class="px-1.5 py-px rounded bg-amber-100 text-amber-900 text-[9px] font-mono font-bold shrink-0">ADMIN</span>' : ''}
                    </span>
                    <span class="block text-[11px] text-muted font-mono truncate max-w-[180px] sm:max-w-[260px]">${esc(r.email)}</span>
                    <span class="sm:hidden block mt-0.5 text-[11px]">${statusInlineHtml(r, now)}</span>
                  </span>
                </button>
                <div class="mt-2 flex flex-wrap items-center gap-1.5">${courseChipsHtml(r)}</div>
              </td>
              <td class="px-3 py-2.5 whitespace-nowrap align-top hidden sm:table-cell">${statusHtml(r, now)}</td>
              <td class="px-3 py-2.5 text-right align-top">${levelSelect(r)}</td>
            </tr>`;
        }).join('')}
      </tbody>
    </table>
    <div class="px-4 py-2.5 border-t border-line flex items-center justify-between gap-3 text-[11px] font-mono text-muted">
      <span>Mostrando ${shown.length} de ${found.length}</span>
      ${rest > 0 ? `<button type="button" data-action="admin-more" class="h-8 px-3 rounded-lg bg-white border border-line hover:border-accent/60 text-xs font-semibold text-ink font-sans">Mostrar ${Math.min(PAGE, rest)} más · quedan ${rest}</button>` : ''}
    </div>`;
}

function coursesHtml(courses) {
  if (!courses.length) return '<p class="p-6 text-sm text-muted text-center">No hay cursos en el catálogo.</p>';
  const toggle = (c, field, label) => `
    <label class="inline-flex items-center gap-1.5 text-xs text-ink2 cursor-pointer">
      <input type="checkbox" ${c[field] ? 'checked' : ''} data-action="admin-course-flag" data-course="${esc(c.id)}" data-field="${field}" class="accent-accent w-4 h-4" />${label}
    </label>`;
  return `
    <ul class="divide-y divide-line/60">
      ${courses.map(c => `
        <li class="flex items-center justify-between gap-3 px-4 py-3 flex-wrap">
          <div class="min-w-0">
            <p class="text-sm font-semibold text-ink truncate">${esc(c.title)}</p>
            <p class="text-[11px] font-mono text-muted">${esc(c.id)}${c.id === COURSE.id || c.has_content ? '' : ' · sin contenido todavía'}</p>
          </div>
          <div class="flex items-center gap-4">${toggle(c, 'is_free', 'Gratis')}${toggle(c, 'published', 'Publicado')}</div>
        </li>`).join('')}
    </ul>`;
}

// Un enlace corto por red (js/lib/networks.js) con sus visitas. rows null = no se pudieron leer.
export function linksHtml(rows) {
  const by = Object.fromEntries((rows || []).map(r => [r.network, r]));
  const n = v => (rows ? String(Number(v) || 0) : '–');
  return `
    <ul class="divide-y divide-line/60">
      ${NETWORKS.map(({ id, name }) => `
        <li class="flex items-center justify-between gap-3 px-4 py-2.5">
          <div class="min-w-0">
            <p class="text-sm font-semibold text-ink">${esc(name)}</p>
            <p class="text-[11px] font-mono text-muted truncate"><span class="hidden sm:inline">${SITE_HOST}</span>/${id}</p>
          </div>
          <div class="flex items-center gap-3 sm:gap-5 shrink-0 text-xs text-ink2">
            <span><strong class="text-ink">${n(by[id] && by[id].visits)}</strong> visitas</span>
            <span><strong class="text-ink">${n(by[id] && by[id].logins)}</strong> entrar</span>
            <button type="button" data-action="copy-link" data-url="https://${SITE_HOST}/${id}/" aria-label="Copiar el enlace de ${esc(name)}" class="w-8 h-8 rounded-lg border border-line text-ink2 hover:text-accent flex items-center justify-center"><span class="material-symbols-outlined text-[16px]" aria-hidden="true">content_copy</span></button>
          </div>
        </li>`).join('')}
    </ul>`;
}

function paintLinks(container, rows) {
  const el = container.querySelector('#admin-links');
  if (el) el.innerHTML = linksHtml(rows);
}

export async function renderAdmin(container) {
  if (!isCloudEnabled()) {
    container.innerHTML = notConfiguredHtml();
    return;
  }
  container.innerHTML = `
    <div class="flex flex-col w-full py-4 sm:py-6 gap-3 max-w-5xl mx-auto">
      <div class="mesa-fila mesa-fila-lado">
        <div>
          <p class="text-[11px] font-mono text-muted">ADMINISTRACIÓN</p>
          <h1 class="text-xl font-extrabold text-ink tracking-tight">Usuarios y accesos</h1>
        </div>
        <span class="mesa mesa-admin mesa-de-pie mesa-junta" aria-hidden="true"></span>
        <span class="text-[11px] text-muted font-mono">Se actualiza cada minuto</span>
      </div>
      <div id="admin-requests"></div>
      <div id="admin-messages"></div>
      <section class="min-w-0 bg-surface rounded-2xl border border-line overflow-hidden">
        <div id="admin-toolbar" class="px-4 py-3 border-b border-line flex items-center justify-between gap-3 flex-wrap"></div>
        <div class="px-4 py-2.5 border-b border-line">
          <label class="relative block">
            <span class="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-muted" aria-hidden="true">search</span>
            <input id="admin-q" type="search" placeholder="Buscar alumno por nombre o correo" autocomplete="off" aria-label="Buscar alumno" class="w-full h-10 pl-9 pr-3 rounded-xl bg-white border border-line focus:border-accent outline-none text-sm" />
          </label>
        </div>
        <div id="admin-table" class="overflow-x-auto">
          <p class="p-8 text-sm text-muted text-center">Cargando alumnos…</p>
        </div>
      </section>

      <h2 class="text-base font-bold text-ink mt-4 px-1">Enlaces por red</h2>
      <section class="min-w-0 bg-surface rounded-2xl border border-line overflow-hidden">
        <div id="admin-links"><p class="p-6 text-sm text-muted text-center">Cargando…</p></div>
      </section>
      <p class="text-[11px] text-muted px-1">Últimos 30 días. «Entrar» cuenta a quien pulsó el botón de Google después de llegar por ese enlace.</p>

      <h2 class="text-base font-bold text-ink mt-4 px-1">Cursos</h2>
      <section class="min-w-0 bg-surface rounded-2xl border border-line overflow-hidden">
        <div id="admin-courses"><p class="p-6 text-sm text-muted text-center">Cargando cursos…</p></div>
      </section>
      <p class="text-[11px] text-muted px-1">Los cursos nuevos se crean en Supabase (tabla <code class="font-mono">courses</code>) y aparecen aquí para gestionarlos.</p>
    </div>`;

  userQuery = '';
  userLimit = PAGE;
  const search = container.querySelector('#admin-q');
  if (search) {
    search.addEventListener('input', () => {
      userQuery = search.value;
      userLimit = PAGE;
      const table = container.querySelector('#admin-table');
      if (table && lastRows.length) table.innerHTML = tableHtml(lastRows);
    });
  }
  clearInterval(refreshTimer);
  adminLinkStats().then(rows => paintLinks(container, rows), () => paintLinks(container, null));
  await loadRows(container);
  // Refresco periódico mientras el panel siga en pantalla.
  refreshTimer = setInterval(() => {
    if (!container.querySelector('#admin-table')) { clearInterval(refreshTimer); return; }
    if (document.visibilityState === 'visible') loadRows(container, { quiet: true });
  }, REFRESH_MS);
}

function paint(container) {
  const toolbar = container.querySelector('#admin-toolbar');
  const table = container.querySelector('#admin-table');
  const courses = container.querySelector('#admin-courses');
  if (toolbar) toolbar.innerHTML = toolbarHtml(lastRows);
  if (table) table.innerHTML = tableHtml(lastRows);
  if (courses) courses.innerHTML = coursesHtml(lastCourses);
  const requests = container.querySelector('#admin-requests');
  if (requests) requests.innerHTML = requestsHtml();
  const messages = container.querySelector('#admin-messages');
  if (messages) messages.innerHTML = messagesHtml();
}

// Conversaciones con alumnos: primero las que tienen mensajes sin leer, luego la más reciente. Se ven
// THREADS_VISIBLE; el resto, en un panel con buscador.
const THREADS_VISIBLE = 5;
function threadRowHtml(t, now) {
  const r = lastRows.find(x => x.id === t.userId) || { email: 'Alumno', full_name: '' };
  return `
    <li>
      <button type="button" data-action="admin-thread" data-user="${esc(t.userId)}" class="w-full px-4 py-2.5 flex items-center gap-3 text-left hover:bg-bg/60">
        <img src="${esc(avatarFor({ avatar: r.avatar_url, name: r.full_name, email: r.email }))}" alt="" referrerpolicy="no-referrer" class="w-8 h-8 rounded-lg object-cover border border-line shrink-0" />
        <span class="min-w-0 flex-1">
          <span class="block text-[13px] ${t.unread ? 'font-bold text-ink' : 'font-semibold text-ink2'} truncate">${esc(r.full_name || r.email)}</span>
          <span class="block text-[11px] text-muted truncate">${t.last.from_admin ? 'Tú: ' : ''}${esc(t.last.body)}</span>
        </span>
        <span class="text-[10px] font-mono text-muted shrink-0">${esc(relativeTime(Date.parse(t.last.created_at), now))}</span>
        ${t.unread ? `<span class="px-1.5 py-px rounded-md bg-rose-500 text-white text-[10px] font-mono shrink-0">${t.unread}</span>` : ''}
      </button>
    </li>`;
}

function messagesHtml() {
  const threads = groupThreads(lastMessages);
  if (!threads.length) return '';
  const now = Date.now();
  const unreadTotal = threads.reduce((n, t) => n + t.unread, 0);
  return `
    <details class="min-w-0 bg-surface rounded-2xl border border-line overflow-hidden" ${unreadTotal ? 'open' : ''}>
      <summary class="px-4 py-3 text-sm font-bold text-ink flex items-center gap-2 cursor-pointer select-none">
        <span class="material-symbols-outlined text-[18px] text-accent" aria-hidden="true">mail</span>Mensajes
        ${unreadTotal ? `<span class="px-1.5 py-px rounded-md bg-rose-500 text-white text-[10px] font-mono">${unreadTotal} sin leer</span>` : ''}
        <span class="text-[11px] font-mono text-muted font-normal">${threads.length} ${threads.length === 1 ? 'conversación' : 'conversaciones'}</span>
      </summary>
      <ul class="divide-y divide-line/60 border-t border-line">${threads.slice(0, THREADS_VISIBLE).map(t => threadRowHtml(t, now)).join('')}</ul>
      ${threads.length > THREADS_VISIBLE ? `<button type="button" data-action="admin-threads-all" class="w-full px-4 py-2.5 border-t border-line text-[12px] font-semibold text-ink2 hover:bg-bg/60">Ver todas · ${threads.length} conversaciones</button>` : ''}
    </details>`;
}

export function openAllThreads() {
  openDialog({
    title: 'Mensajes',
    kicker: `${groupThreads(lastMessages).length} CONVERSACIONES`,
    body: `
      <div class="flex flex-col gap-3">
        <input id="threads-q" type="search" placeholder="Buscar por nombre o correo" autocomplete="off" class="h-10 px-3 rounded-xl bg-white border border-line focus:border-accent outline-none text-sm" />
        <ul id="threads-list" class="divide-y divide-line/60 rounded-xl border border-line bg-surface overflow-hidden"></ul>
      </div>`
  });
  const q = document.getElementById('threads-q');
  const paintList = () => {
    const list = document.getElementById('threads-list');
    if (!list) return;
    const ids = new Set(searchUsers(lastRows, q ? q.value : '').map(r => r.id));
    const threads = groupThreads(lastMessages).filter(t => !(q && q.value.trim()) || ids.has(t.userId));
    const now = Date.now();
    list.innerHTML = threads.length ? threads.map(t => threadRowHtml(t, now)).join('') : '<li class="px-4 py-6 text-center text-sm text-muted">Ninguna conversación coincide.</li>';
  };
  if (q) q.addEventListener('input', paintList);
  paintList();
}

export async function openThread(userId) {
  const r = lastRows.find(x => x.id === userId) || {};
  await openAdminThread(userId, r.full_name || r.email);
  lastMessages = lastMessages.map(m => (m.user_id === userId && !m.from_admin && !m.read_at ? { ...m, read_at: new Date().toISOString() } : m));
  repaint();
}

// Revocar un curso con motivo: ventana con el motivo → bloquea el curso y se lo explica al alumno.
export function openRevokeDialog(btn) {
  const { user, course } = btn.dataset;
  const r = lastRows.find(x => x.id === user);
  const c = lastCourses.find(x => x.id === course);
  if (!r || !c) return;
  openDialog({
    title: 'Revocar acceso',
    kicker: String(c.title).toUpperCase(),
    body: `
      <form data-action="admin-revoke-confirm" data-user="${esc(user)}" data-course="${esc(course)}" class="flex flex-col gap-3">
        <p class="text-[13px] text-ink2">${esc(r.full_name || r.email)} dejará de tener acceso a <strong class="text-ink">${esc(c.title)}</strong>. Su progreso se conserva. Le llegará este motivo como mensaje:</p>
        <textarea name="reason" required maxlength="900" rows="3" placeholder="Ej.: el pago fue rechazado por el banco." class="w-full p-3 rounded-xl border border-line bg-white text-[13px] outline-none focus:border-accent resize-y"></textarea>
        <div class="flex items-center justify-end gap-2">
          <button type="button" data-action="admin-user" data-user="${esc(user)}" class="h-9 px-4 rounded-xl bg-white border border-line text-xs font-semibold text-ink">Cancelar</button>
          <button type="submit" class="h-9 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"><span class="material-symbols-outlined text-[16px]" aria-hidden="true">block</span>Revocar y avisar</button>
        </div>
      </form>`
  });
}

export async function confirmRevoke(form) {
  const { user, course } = form.dataset;
  const area = form.querySelector('textarea[name="reason"]');
  const reason = area ? area.value.trim() : '';
  const btn = form.querySelector('button[type="submit"]');
  if (!reason || !btn) return;
  const ok = await saving(btn, () => adminRevokeCourse(user, course, reason), 'Acceso revocado y alumno avisado');
  if (!ok) return;
  const r = lastRows.find(x => x.id === user);
  if (r) {
    r.access = r.access.filter(a => a.course_id !== course);
    r.access.push({ course_id: course, enabled: false });
  }
  lastRequests = lastRequests.filter(q => !(q.user_id === user && q.course_id === course));
  lastMessages = await fetchMessages().catch(() => lastMessages);
  repaint();
  openUserDetails(user);
}

// Solicitudes de acceso pendientes (el alumno pulsó "Solicitar acceso" en el catálogo). Una fila por alumno con sus
// cursos como chips (✓ / ✕), las más antiguas primero; se ven REQ_VISIBLE y el resto en un panel con buscador.
const REQ_VISIBLE = 5;
const REQ_OPEN_KEY = 'dev101x_admin_requests_open';
function requestsOpen() {
  try { return localStorage.getItem(REQ_OPEN_KEY) !== '0'; } catch (e) { return true; }
}

function courseChip(g, item) {
  const c = lastCourses.find(x => x.id === item.courseId) || { title: item.courseId };
  const short = (PUBLIC_COURSES.find(x => x.id === item.courseId) || {}).short || String(c.title).split(':')[0];
  const logo = courseLogo(item.courseId);
  const who = g.name || g.email;
  return `
    <span class="inline-flex items-center gap-1 h-8 pl-1 pr-0.5 rounded-lg bg-white border border-amber-200 max-w-full shrink-0" title="${esc(c.title)} · ${esc(relativeTime(Date.parse(item.createdAt), Date.now()))}">
      <span class="w-6 h-6 rounded-md bg-term flex items-center justify-center shrink-0">${logo ? `<img src="${esc(logo)}" alt="" class="w-4 h-4 object-contain" />` : '<span class="material-symbols-outlined text-emerald-400 text-[14px]" aria-hidden="true">school</span>'}</span>
      <span class="text-[12px] font-semibold text-ink truncate px-0.5">${esc(short)}</span>
      <button type="button" data-action="admin-grant-request" data-user="${esc(g.userId)}" data-course="${esc(item.courseId)}" class="w-6 h-6 rounded-md text-accent hover:bg-emerald-50 flex items-center justify-center shrink-0" title="Conceder" aria-label="Conceder ${esc(short)} a ${esc(who)}"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">check</span></button>
      <button type="button" data-action="admin-reject-request" data-user="${esc(g.userId)}" data-course="${esc(item.courseId)}" class="w-6 h-6 rounded-md text-rose-600 hover:bg-rose-50 flex items-center justify-center shrink-0" title="Rechazar" aria-label="Rechazar ${esc(short)} a ${esc(who)}"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">close</span></button>
    </span>`;
}

const REQ_VISIBLE_MOBILE = 3;
function requestRowHtml(g, index = 0) {
  return `
    <li class="px-4 py-2.5 ${index >= REQ_VISIBLE_MOBILE ? 'hidden sm:flex' : 'flex'} flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-2">
      <img src="${esc(avatarFor({ avatar: g.avatar, name: g.name, email: g.email }))}" alt="" referrerpolicy="no-referrer" class="w-8 h-8 rounded-lg object-cover border border-line shrink-0" />
      <div class="min-w-0 flex-1 sm:flex-none sm:w-52">
        <p class="text-[13px] font-semibold text-ink truncate">${esc(g.name || g.email || 'Alumno')}</p>
        <p class="text-[11px] font-mono text-muted truncate">${esc(relativeTime(Date.parse(g.oldest), Date.now()))}${g.email ? ` · ${esc(g.email)}` : ''}</p>
      </div>
      ${g.items.length > 1 ? `<button type="button" data-action="admin-grant-all" data-user="${esc(g.userId)}" class="sm:order-last h-8 px-3 rounded-lg bg-accent hover:bg-accent2 text-white text-xs font-semibold shrink-0 inline-flex items-center gap-1" aria-label="Conceder todo a ${esc(g.name || g.email)}"><span class="material-symbols-outlined text-[16px]" aria-hidden="true">done_all</span><span class="sm:hidden">Todo</span><span class="hidden sm:inline">Conceder todo</span></button>` : ''}
      <div class="flex flex-wrap items-center gap-1.5 min-w-0 flex-1 basis-full sm:basis-auto">${g.items.map(i => courseChip(g, i)).join('')}</div>
    </li>`;
}

function requestsHtml() {
  const groups = groupRequests(lastRequests, { rows: lastRows });
  if (!groups.length) return '';
  const open = requestsOpen();
  return `
    <section class="min-w-0 bg-amber-50/70 rounded-2xl border border-amber-200 overflow-hidden">
      <button type="button" data-action="admin-req-toggle" aria-expanded="${open}" class="w-full px-4 py-3 ${open ? 'border-b border-amber-200' : ''} text-sm font-bold text-amber-950 flex items-center gap-2 text-left hover:bg-amber-100/50 transition-colors">
        <span class="material-symbols-outlined text-[18px] text-amber-600" aria-hidden="true">key</span>Solicitudes de acceso
        <span class="px-1.5 py-px rounded-md bg-amber-500 text-white text-[10px] font-mono">${lastRequests.length}</span>
        <span class="text-[11px] font-mono font-normal text-amber-800/80">${groups.length} ${groups.length === 1 ? 'alumno' : 'alumnos'}</span>
        <span class="material-symbols-outlined ml-auto text-amber-700 transition-transform ${open ? 'rotate-180' : ''}" aria-hidden="true">expand_more</span>
      </button>
      ${open ? `
      <ul class="divide-y divide-amber-200/70">${groups.slice(0, REQ_VISIBLE).map((g, i) => requestRowHtml(g, i)).join('')}</ul>
      ${groups.length > REQ_VISIBLE_MOBILE ? `<button type="button" data-action="admin-req-all" class="${groups.length > REQ_VISIBLE ? '' : 'sm:hidden '}w-full px-4 py-2.5 border-t border-amber-200 text-[12px] font-semibold text-amber-900 hover:bg-amber-100/60 transition-colors">Ver todas · ${groups.length} alumnos, ${lastRequests.length} solicitudes</button>` : ''}` : ''}
    </section>`;
}

export function toggleRequests() {
  try { localStorage.setItem(REQ_OPEN_KEY, requestsOpen() ? '0' : '1'); } catch (e) { /* noop */ }
  repaint();
}

// Todas las solicitudes en un panel con scroll propio, buscador y filtro por curso.
export function openAllRequests() {
  const courses = [...new Set(lastRequests.map(q => q.course_id))];
  openDialog({
    title: 'Solicitudes de acceso',
    kicker: `${lastRequests.length} PENDIENTES`,
    size: 'lg',
    body: `
      <div class="flex flex-col gap-3" data-req-dialog>
        <div class="flex flex-wrap gap-2">
          <input id="req-q" type="search" placeholder="Buscar por nombre o correo" autocomplete="off" class="flex-1 min-w-[180px] h-10 px-3 rounded-xl bg-white border border-line focus:border-accent outline-none text-sm" />
          <select id="req-course" class="h-10 px-3 rounded-xl bg-white border border-line text-sm">
            <option value="">Todos los cursos</option>
            ${courses.map(id => `<option value="${esc(id)}">${esc(String((lastCourses.find(x => x.id === id) || { title: id }).title).split(':')[0])}</option>`).join('')}
          </select>
        </div>
        <ul id="req-list" class="divide-y divide-amber-200/70 rounded-xl border border-amber-200 bg-amber-50/70 overflow-hidden"></ul>
      </div>`
  });
  const q = document.getElementById('req-q');
  const sel = document.getElementById('req-course');
  if (q) q.addEventListener('input', refreshRequestsDialog);
  if (sel) sel.addEventListener('change', refreshRequestsDialog);
  refreshRequestsDialog();
}

function refreshRequestsDialog() {
  const list = document.getElementById('req-list');
  if (!list) return;
  const q = document.getElementById('req-q');
  const sel = document.getElementById('req-course');
  const groups = groupRequests(lastRequests, { rows: lastRows, query: q ? q.value : '', course: sel ? sel.value : '' });
  list.innerHTML = groups.length
    ? groups.map(g => requestRowHtml(g)).join('')
    : `<li class="px-4 py-6 text-center text-sm text-muted">${lastRequests.length ? 'Ninguna solicitud coincide con la búsqueda.' : 'No quedan solicitudes pendientes.'}</li>`;
}

function markGranted(user, course) {
  lastRequests = lastRequests.filter(q => !(q.user_id === user && q.course_id === course));
  const r = lastRows.find(x => x.id === user);
  if (r) {
    r.access = r.access.filter(a => a.course_id !== course);
    r.access.push({ course_id: course, enabled: true });
  }
}

export async function answerAccessRequest(btn, grant) {
  const { user, course } = btn.dataset;
  const ok = await saving(btn, () => (grant ? adminSetCourseOverride(user, course, 'grant') : adminRejectAccessRequest(user, course)),
    grant ? 'Acceso concedido' : 'Solicitud rechazada');
  if (!ok) return;
  if (grant) markGranted(user, course);
  else lastRequests = lastRequests.filter(q => !(q.user_id === user && q.course_id === course));
  repaint();
  refreshRequestsDialog();
}

// "Conceder todo": todos los cursos que pide ese alumno, uno tras otro.
export async function grantAllRequests(btn) {
  const { user } = btn.dataset;
  const courses = lastRequests.filter(q => q.user_id === user).map(q => q.course_id);
  if (!courses.length) return;
  const ok = await saving(btn, async () => {
    for (const course of courses) {
      await adminSetCourseOverride(user, course, 'grant');
      markGranted(user, course);
    }
  }, courses.length === 1 ? 'Acceso concedido' : `${courses.length} accesos concedidos`);
  repaint();
  refreshRequestsDialog();
  if (!ok) btn.disabled = false;
}

async function loadRows(container, { quiet = false } = {}) {
  try {
    let requests;
    [lastRows, lastCourses, requests, lastMessages] = await Promise.all([adminListStudents(), fetchCourses(), fetchAccessRequests().catch(() => []), fetchMessages().catch(() => [])]);
    lastRequests = requests.filter(q => !q.rejected_at);
    // No repintar si el admin está cambiando algo en este momento.
    if (container.querySelector('select:disabled, input:disabled')) return;
    paint(container);
  } catch (err) {
    console.error(err);
    const table = container.querySelector('#admin-table');
    if (table && !quiet) {
      table.innerHTML = '<p class="p-8 text-sm text-rose-700 text-center">No se pudieron cargar los datos. Comprueba que tu cuenta tiene rol de administrador.</p>';
    }
  }
}

function repaint() {
  const container = document.getElementById('app-view');
  if (container && container.querySelector('#admin-table')) paint(container);
}

export function setAdminFilter(filter) {
  if (!FILTERS.some(f => f.id === filter)) return;
  currentFilter = filter;
  userLimit = PAGE;
  repaint();
}

export function showMoreUsers() {
  userLimit += PAGE;
  const table = document.getElementById('admin-table');
  if (table) table.innerHTML = tableHtml(lastRows);
}

// ---------------------------------------------------------------------------
// Detalle del alumno
// ---------------------------------------------------------------------------
function userCoursesHtml(r) {
  return lastCourses.map(c => {
    const a = accessFor(r, c);
    const mode = overrideMode(r, c.id);
    return `
      <li class="flex items-center justify-between gap-3 py-2.5">
        <div class="min-w-0">
          <p class="text-[13px] font-semibold text-ink truncate">${esc(c.title)}</p>
          <p class="text-[11px] font-mono ${a.allowed ? 'text-accent' : 'text-rose-600'}">${a.allowed ? '✓' : '✕'} ${esc(a.label)}${c.is_free ? ' · curso gratis' : ''}</p>
        </div>
        ${r.role === 'admin' ? '' : `
        <div class="flex items-center gap-2 shrink-0">
        ${!c.is_free && a.allowed ? `<button type="button" data-action="admin-revoke" data-user="${esc(r.id)}" data-course="${esc(c.id)}" class="h-8 px-2.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-semibold" title="Retira el acceso y le explica el motivo">Revocar</button>` : ''}
        <select data-action="admin-override" data-user="${esc(r.id)}" data-course="${esc(c.id)}" class="${SELECT_CLS} shrink-0" aria-label="Acceso a ${esc(c.title)}">
          ${OVERRIDES.map(o => `<option value="${o.id}" ${mode === o.id ? 'selected' : ''}>${o.label}</option>`).join('')}
        </select>
        </div>`}
      </li>`;
  }).join('');
}

export function openUserDetails(userId) {
  const r = lastRows.find(row => row.id === userId);
  if (!r) return;
  const steps = (r.progress && r.progress.steps) || {};
  const p = computeProgress(steps);
  const now = Date.now();
  const status = STATUS_BADGE[activityStatus(r, now)];
  const row = (label, value) => `
    <div class="flex items-center justify-between gap-3 py-2">
      <dt class="text-muted">${label}</dt><dd class="text-ink font-semibold text-right">${value}</dd>
    </div>`;

  openDialog({
    title: r.full_name || r.email,
    kicker: r.role === 'admin' ? 'ADMINISTRADOR' : 'ALUMNO',
    body: `
      <div class="flex flex-col gap-5" data-user-detail="${esc(r.id)}">
        <div class="flex items-center gap-3">
          <img src="${esc(avatarFor({ avatar: r.avatar_url, name: r.full_name, email: r.email }))}" alt="" referrerpolicy="no-referrer" class="w-12 h-12 rounded-xl object-cover border border-line" />
          <div class="min-w-0 flex-1">
            <p class="text-xs font-mono text-muted truncate">${esc(r.email)}</p>
            ${r.google_name && r.google_name !== r.full_name ? `<p class="text-[11px] text-muted truncate">En Google: ${esc(r.google_name)}</p>` : ''}
            <p class="inline-flex items-center gap-1.5 text-xs font-semibold ${status.text}"><span class="w-1.5 h-1.5 rounded-full ${status.dot}" aria-hidden="true"></span>${status.label} · ${esc(relativeTime(lastActivity(r), now))}</p>
            <p id="user-rank" data-user="${esc(r.id)}" class="text-[11px] font-mono text-muted mt-0.5">&nbsp;</p>
          </div>
          <button type="button" data-action="admin-thread" data-user="${esc(r.id)}" class="h-8 w-8 rounded-lg border border-line bg-white hover:border-accent/60 text-ink2 inline-flex items-center justify-center shrink-0" title="Mensajes con este alumno" aria-label="Mensajes con este alumno"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">mail</span></button>
          ${levelSelect(r)}
        </div>
        <section class="flex flex-col gap-2">
          <h3 class="text-[11px] font-mono font-bold text-muted uppercase tracking-wide">Progreso por curso</h3>
          ${courseProgressItems(r).map(i => `
            <div class="flex items-center gap-3 text-xs">
              <span class="flex-1 min-w-0 truncate text-ink font-semibold">${esc(i.course.title)}</span>
              <span class="w-20 bg-bg h-1.5 rounded-full overflow-hidden shrink-0" aria-hidden="true"><span class="block bg-accent h-full rounded-full" style="width: ${i.percent}%"></span></span>
              <span class="w-10 text-right font-mono font-bold ${i.done ? 'text-accent' : 'text-ink2'}">${i.done ? '✓' : `${i.percent}%`}</span>
              ${i.started ? `<button type="button" data-action="admin-reset" data-user="${esc(r.id)}" data-course="${esc(i.course.id)}" class="shrink-0 px-2 py-1 rounded-lg border border-line hover:border-rose-300 hover:bg-rose-50 text-rose-600 text-[10px] font-semibold" title="Borra el progreso de este curso">Reiniciar</button>` : '<span class="w-[62px] shrink-0" aria-hidden="true"></span>'}
            </div>`).join('') || '<p class="text-xs text-muted">Sin cursos todavía.</p>'}
          <details class="rounded-xl border border-line bg-bg/40 text-xs">
            <summary class="cursor-pointer px-3 py-2 font-semibold text-ink2 select-none">Detalle de ${esc(shortTitle(COURSE.title))}: ${p.lessonsDone.length}/${TOTAL_LESSONS} lecciones · ${p.labsDone.length}/${LAB_STEPS.length} labs</summary>
            <ul class="flex flex-col gap-1.5 px-3 pb-3">
              ${LAB_STEPS.map(lab => {
                const done = isLabDone(lab, steps);
                return `<li class="flex items-center gap-2"><span class="material-symbols-outlined text-[16px] ${done ? 'text-accent' : 'text-[#b6b2a9]'}" aria-hidden="true">${done ? 'check_circle' : 'radio_button_unchecked'}</span><span class="${done ? 'text-ink font-semibold' : 'text-ink2'}">${esc(lab.title)}</span></li>`;
              }).join('')}
            </ul>
          </details>
        </section>
        <section>
          <h3 class="text-[11px] font-mono font-bold text-muted uppercase tracking-wide">Acceso a cursos</h3>
          <ul id="user-courses" class="flex flex-col divide-y divide-line/60">${userCoursesHtml(r)}</ul>
        </section>
        <dl class="flex flex-col divide-y divide-line/60 text-xs font-mono">
          ${row('Último login', esc(formatDate(r.last_login)))}
          ${row('Última actividad', esc(formatDate(r.last_seen)))}
          ${row('Registrado', esc(formatDate(r.created_at)))}
          ${row('Avisos por correo', r.email_opt_in ? `Activados · ${esc(formatDate(r.email_opt_in_at))}` : 'No')}
          ${row('Recordatorios', (r.nudges || []).length
            ? r.nudges.map(n => `<span class="block">${n.kind === 'n1' ? '1.º' : '2.º'} · ${esc(formatDate(n.created_at))}${n.email_status === 'sent' ? ' · también por correo' : n.email_status === 'pending' ? ' · correo pendiente' : ''}</span>`).join('')
            : 'Ninguno')}
          ${row('Documentos aceptados', (r.consents || []).length
            ? r.consents.map(c => `<span class="block">${esc(LEGAL_LABELS[c.document] || c.document)} v${esc(c.version)} · ${esc(formatDate(c.accepted_at))}</span>`).join('')
            : 'Pendiente')}
          ${row('Cursos terminados', (r.completions || []).length
            ? r.completions.map(c => `<span class="block text-accent">✓ ${esc((lastCourses.find(x => x.id === c.course_id) || { title: c.course_id }).title)} · ${esc(formatDate(c.completed_at))}</span>`).join('')
            : 'Ninguno')}
        </dl>
      </div>`
  });
  // Rango y puntos del alumno (calculados en el servidor).
  fetchUserStats(userId).then(stats => {
    const el = document.getElementById('user-rank');
    const v = rankView(stats);
    if (!el || !v || el.dataset.user !== userId) return;
    el.innerHTML = `<span class="inline-flex items-center gap-1 px-1.5 py-px rounded-md bg-term border ${v.tone} font-bold"><span class="material-symbols-outlined text-[13px]" aria-hidden="true">${esc(v.icon)}</span>${esc(v.name)}</span> <span class="ml-1">${v.points} pts</span>`;
  }).catch(() => {});
}

// ---------------------------------------------------------------------------
// Cambios del admin (los valida el servidor con RLS)
// ---------------------------------------------------------------------------
async function saving(el, fn, okMsg) {
  el.disabled = true;
  try {
    await fn();
    showToast(okMsg, 'success');
    return true;
  } catch (err) {
    console.error(err);
    showToast('No se pudo guardar el cambio', 'error');
    return false;
  } finally {
    el.disabled = false;
  }
}

function refreshUserDetail(userId) {
  const list = document.getElementById('user-courses');
  const r = lastRows.find(row => row.id === userId);
  if (list && r) list.innerHTML = userCoursesHtml(r);
}

export async function setAccessLevel(select) {
  const { user } = select.dataset;
  const level = select.value;
  const r = lastRows.find(row => row.id === user);
  const prev = r ? r.access_level : 'free';
  const ok = await saving(select, () => adminSetAccessLevel(user, level), `Nivel de acceso: ${level === 'full' ? 'Total' : 'Gratis'}`);
  if (!ok) { select.value = prev; return; }
  if (r) r.access_level = level;
  // Sincronizar el otro selector del mismo alumno (tabla o ventana) y los cursos del detalle.
  document.querySelectorAll(`select[data-action="admin-level"][data-user="${user}"]`).forEach(s => { s.value = level; });
  refreshUserDetail(user);
  const toolbar = document.getElementById('admin-toolbar');
  if (toolbar) toolbar.innerHTML = toolbarHtml(lastRows);
  // Con nivel 'full' el servidor borra sus solicitudes pendientes: se vuelven a leer.
  if (level === 'full') {
    const requests = await fetchAccessRequests().catch(() => null);
    if (requests) {
      lastRequests = requests.filter(q => !q.rejected_at);
      const box = document.getElementById('admin-requests');
      if (box) box.innerHTML = requestsHtml();
    }
  }
}

export async function setCourseOverride(select) {
  const { user, course } = select.dataset;
  const mode = select.value;
  const r = lastRows.find(row => row.id === user);
  const prev = r ? overrideMode(r, course) : 'auto';
  const label = OVERRIDES.find(o => o.id === mode).label.toLowerCase();
  const ok = await saving(select, () => adminSetCourseOverride(user, course, mode), `Acceso al curso: ${label}`);
  if (!ok) { select.value = prev; return; }
  if (r) {
    r.access = r.access.filter(a => a.course_id !== course);
    if (mode !== 'auto') r.access.push({ course_id: course, enabled: mode === 'grant' });
  }
  refreshUserDetail(user);
}

// Borra el progreso de un alumno en un curso. En Nmap, su navegador descarta la copia local al volver a
// sincronizar (student_progress.reset_at), así que no lo vuelve a subir.
export async function resetUserProgress(btn) {
  const { user, course } = btn.dataset;
  const r = lastRows.find(row => row.id === user);
  const c = lastCourses.find(x => x.id === course);
  if (!r || !c) return;
  const who = r.full_name || r.email;
  if (!window.confirm(`¿Reiniciar el progreso de ${who} en «${c.title}»? Se borran sus comandos, respuestas y el estado del laboratorio. No se puede deshacer.`)) return;
  const ok = await saving(btn, () => adminResetProgress(user, course), 'Progreso reiniciado');
  if (!ok) return;
  if (course === COURSE.id) r.progress = { ...(r.progress || {}), steps: {}, progress_percentage: 0, completed_at: null };
  else r.courseProgress = (r.courseProgress || []).filter(cp => cp.course_id !== course);
  r.completions = (r.completions || []).filter(x => x.course_id !== course);
  repaint();
  openUserDetails(user);
}

export async function setCourseFlag(input) {
  const { course, field } = input.dataset;
  const value = input.checked;
  const ok = await saving(input, () => adminUpdateCourse(course, { [field]: value }),
    field === 'is_free' ? (value ? 'Curso marcado como gratis' : 'Curso marcado como de pago') : (value ? 'Curso publicado' : 'Curso oculto'));
  if (!ok) { input.checked = !value; return; }
  const c = lastCourses.find(x => x.id === course);
  if (c) c[field] = value;
}

export function exportCsv() {
  if (!lastRows.length) {
    showToast('No hay datos para exportar', 'info');
    return;
  }
  const rows = lastRows.map(r => {
    const p = computeProgress((r.progress && r.progress.steps) || {});
    const last = lastActivity(r);
    const courses = lastCourses.map(c => (accessFor(r, c).allowed ? 'sí' : 'no'));
    const items = courseProgressItems(r);
    const pct = lastCourses.map(c => { const i = items.find(x => x.course.id === c.id); return i ? i.percent : ''; });
    return [r.id, r.full_name || '', r.email, r.role, r.role === 'admin' || r.access_level === 'full' ? 'total' : 'gratis', ...courses, ...pct, p.labsDone.length,
      STATUS_BADGE[activityStatus(r)].label, last ? new Date(last).toISOString() : '', r.last_login || '', completedAt(r) || '',
      ...Object.keys(LEGAL_LABELS).map(d => { const c = (r.consents || []).filter(x => x.document === d).at(-1); return c ? `${c.version} ${c.accepted_at}` : ''; })];
  });
  const csv = toCsv(['ID', 'Alumno', 'Email', 'Rol', 'Nivel', ...lastCourses.map(c => `Acceso ${c.id}`), ...lastCourses.map(c => `Progreso ${c.id} %`), `Labs ${COURSE.id}`, 'Estado', 'Última actividad', 'Último login', `Terminado ${COURSE.id}`,
    ...Object.values(LEGAL_LABELS).map(l => `Aceptó ${l}`)], rows);
  const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'dev101x_alumnos.csv';
  a.click();
  URL.revokeObjectURL(url);
  showToast('CSV descargado', 'success');
}
