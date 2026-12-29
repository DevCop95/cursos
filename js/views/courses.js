/**
 * Vistas: Mis Cursos y Catálogo.
 */
import { esc } from '../lib/html.js?v=dev101x-v139';
import { courseBust } from '../lib/course-cast.js?v=dev101x-v139';
import { appState } from '../state.js?v=dev101x-v139';
import { COURSE, COURSE_OBJECTIVES, COURSE_VIDEO, LAB_STEPS, NMAP_RESOURCES } from '../content.js?v=dev101x-v139';
import { TOTAL_LESSONS, savedStepsLabel } from '../lab.js?v=dev101x-v139';
import { currentProgress, fetchStreak } from '../progress.js?v=dev101x-v139';
import { fetchCourses, fetchCourseProgress, fetchCourseContent, requestCourseAccess, fetchAccessRequests } from '../cloud.js?v=dev101x-v139';
import { computeCourseProgress } from '../lib/course-engine.js?v=dev101x-v139';
import { openDialog, showToast } from '../ui.js?v=dev101x-v139';
import { UPCOMING } from '../lib/upcoming.js?v=dev101x-v139';
import { paintResume } from './resume.js?v=dev101x-v139';
import { courseLogo } from '../lib/course-logos.js?v=dev101x-v139';
import { readViewCache, writeViewCache } from '../lib/view-cache.js?v=dev101x-v139';
import { PUBLIC_COURSES } from '../lib/public-courses.js?v=dev101x-v139';
import { roadmapHtml, repaintRoadmap } from './roadmap.js?v=dev101x-v139';

// Enlace a los videos gratuitos de OWASP Top 10 (página pública /explicado/): así también se llega desde dentro de la app.
const owaspStrip = `
  <a href="/explicado/" class="rounded-2xl bg-surface border border-line hover:border-accent/60 p-4 flex items-center gap-3 transition-colors group">
    <span class="material-symbols-outlined text-[22px] text-accent shrink-0" aria-hidden="true">play_circle</span>
    <span class="flex flex-col min-w-0">
      <span class="text-[14px] font-bold text-ink group-hover:text-accent transition-colors">OWASP Top 10 en video</span>
      <span class="text-xs text-muted leading-relaxed">Diez videos cortos y gratis: el ataque y la defensa de cada vulnerabilidad.</span>
    </span>
    <span class="material-symbols-outlined text-[18px] text-muted ml-auto shrink-0" aria-hidden="true">arrow_forward</span>
  </a>`;

// Logo de la herramienta del curso (o su icono, si no tiene) en la cabecera oscura de la tarjeta.
function cardLogo(id, icon) {
  const src = courseLogo(id);
  return src
    ? `<img src="${esc(src)}" alt="" height="36" loading="lazy" decoding="async" class="h-9 w-auto max-w-[64px] object-contain object-left" />`
    : `<span class="material-symbols-outlined text-white text-3xl" aria-hidden="true">${esc(icon)}</span>`;
}

const COURSES = [COURSE];
// Contenido de los cursos de pago ya descargado (solo llega si el servidor da acceso).
const dbContent = new Map();
// Filas de la tabla courses (con la ficha pública `summary`, que ven también quienes no tienen acceso).
const dbCourses = new Map();

// Ficha común de un curso de la base de datos: del contenido si hay acceso, si no de `summary`.
function dbInfo(id) {
  const row = dbCourses.get(id) || {};
  const sum = row.summary || {};
  const c = dbContent.get(id);
  if (c) {
    return {
      title: c.title || row.title, category: c.categoryLabel, duration: c.duration, description: c.description,
      objectives: c.objectives || [], labs: (c.labs || []).length, videoAuthor: c.video && c.video.author,
      modules: (c.syllabus || []).map(m => ({ title: m.module, lessons: m.lessons.length })),
      lessons: (c.syllabus || []).reduce((n, m) => n + m.lessons.length, 0)
    };
  }
  return {
    title: row.title, category: sum.category, duration: sum.duration, description: sum.description,
    objectives: sum.objectives || [], labs: Number(sum.labs) || 0, videoAuthor: sum.video_author,
    modules: sum.modules || [], lessons: Number(sum.lessons) || 0
  };
}
const rememberCourses = list => (list || []).forEach(c => dbCourses.set(c.id, c));
const TOTAL_LINKS = NMAP_RESOURCES.reduce((n, c) => n + c.items.length, 0);

function courseMeta(c) {
  const lessons = c.syllabus.reduce((n, m) => n + m.lessons.length, 0);
  return `${c.syllabus.length} módulos · ${lessons} lecciones · ${LAB_STEPS.length} labs · ${esc(c.duration)}`;
}

// Anillo de progreso (SVG) para la portada de la tarjeta.
function ringHtml(percent) {
  const c = 150.8; // 2πr con r = 24
  return `
    <span class="relative block w-16 h-16 shrink-0">
      <svg class="w-16 h-16 -rotate-90" viewBox="0 0 56 56" aria-hidden="true">
        <circle cx="28" cy="28" r="24" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="5" />
        <circle cx="28" cy="28" r="24" fill="none" stroke="#34d399" stroke-width="5" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${(c * (1 - percent / 100)).toFixed(1)}" />
      </svg>
      <span class="absolute inset-0 flex items-center justify-center text-sm font-extrabold text-white tabular-nums">${percent}%</span>
    </span>`;
}

// Resumen de la tarjeta de un curso de pago: lo justo para pintarla (se guarda para la próxima visita).
function tileData(c, progress, content) {
  const steps = (progress && progress.steps) || {};
  const p = content ? computeCourseProgress(content, steps) : null;
  return {
    id: c.id,
    title: c.title,
    free: Boolean(c.is_free),
    category: (content && content.categoryLabel) || '',
    pct: p ? p.percent : (progress ? Number(progress.progress_percentage) || 0 : 0),
    hasContent: Boolean(p),
    complete: Boolean(p && p.complete) || Boolean(progress && progress.completed_at),
    next: p && !p.complete && p.nextLesson ? p.nextLesson.title : '',
    lessonsDone: p ? p.lessonsDone.length : 0,
    lessonsTotal: p ? p.lessons.length : 0,
    labsDone: p ? p.labsDone.length : 0,
    labsTotal: content && Array.isArray(content.labs) ? content.labs.length : 0,
    video: Boolean(content && content.video)
  };
}

// Mientras llega el servidor (primera visita): misma forma que la tarjeta real, con el título y el logo que ya
// se conocen y huecos grises en lo demás, para que nada se mueva al llegar los datos.
function placeholderData(id) {
  const pub = PUBLIC_COURSES.find(c => c.id === id) || {};
  return { id, title: pub.title || '', free: Boolean(pub.free), category: pub.category || '', placeholder: true };
}

const bone = w => `<span class="inline-block h-3 ${w} rounded bg-line/70 animate-pulse align-middle"></span>`;

// Tarjeta de un curso de pago en Mis Cursos: misma forma que la de Nmap.
function dbTile(d) {
  const cta = d.pct === 100 ? 'Repasar' : d.pct > 0 ? 'Continuar' : 'Empezar';
  return `
    <article data-db-course="${esc(d.id)}" class="min-w-0 bg-surface rounded-2xl border border-line hover:border-accent/60 overflow-hidden flex flex-col card-lift">
      <div class="relative bg-term px-4 py-4 flex items-center justify-between gap-3 overflow-hidden">
        ${courseBust(d.id, true)}
        <div class="relative flex flex-col gap-2 min-w-0">
          <span class="flex items-center gap-1.5 flex-wrap">
            ${d.category ? `<span class="px-2 py-0.5 rounded-md bg-white/10 text-slate-200 border border-white/20 font-mono text-[10px] font-bold">${esc(d.category)}</span>` : ''}
            <span class="px-2 py-0.5 rounded-md bg-white/10 text-slate-200 border border-white/20 font-mono text-[10px] font-bold">${d.free ? 'GRATIS' : 'PREMIUM'}</span>
          </span>
          ${cardLogo(d.id, 'code')}
        </div>
        <div class="relative">${d.placeholder ? '<span class="block w-16 h-16 rounded-full border-[5px] border-white/10 animate-pulse"></span>' : ringHtml(d.pct)}</div>
      </div>
      <div class="p-4 flex flex-col gap-3 flex-1">
        <div class="flex flex-col gap-1">
          <h3 class="text-[15px] font-bold text-ink leading-snug line-clamp-2">${esc(d.title)}</h3>
          ${d.placeholder ? `<p class="h-4 flex items-center">${bone('w-3/4')}</p>` : d.hasContent ? `<p class="text-xs text-muted truncate h-4 leading-4">${d.complete ? '✓ Curso completado' : `Siguiente: ${esc(d.next)}`}</p>` : ''}
        </div>
        ${d.placeholder ? `
        <div class="h-5 flex items-center gap-3">${bone('w-12')}${bone('w-16')}${bone('w-12')}</div>` : d.hasContent ? `
        <div class="h-5 flex items-center gap-3 text-[11px] font-mono text-muted">
          <span class="inline-flex items-center gap-1"><span class="material-symbols-outlined text-[14px]" aria-hidden="true">menu_book</span>${d.lessonsDone}/${d.lessonsTotal}</span>
          ${d.labsTotal ? `<span class="inline-flex items-center gap-1" title="Laboratorios superados"><span class="material-symbols-outlined text-[14px]" aria-hidden="true">science</span>${d.labsDone}/${d.labsTotal} labs</span>` : ''}
          ${d.video ? '<span class="inline-flex items-center gap-1"><span class="material-symbols-outlined text-[14px] text-ink2" aria-hidden="true">smart_display</span>Video</span>' : ''}
        </div>` : ''}
        <div class="mt-auto flex items-center gap-2">
          <a href="#/aula-interactiva/${esc(d.id)}" class="flex-1 h-10 bg-accent hover:bg-accent2 text-white rounded-xl text-[13px] font-semibold transition-colors inline-flex items-center justify-center gap-1.5">
            <span class="material-symbols-outlined text-[18px]" aria-hidden="true">play_arrow</span><span>${d.placeholder ? 'Abrir' : cta}</span>
          </a>
          ${d.hasContent || d.placeholder ? `<button type="button" data-action="open-db-course" data-id="${esc(d.id)}" class="h-10 px-3 rounded-xl bg-white border border-line hover:border-accent/60 text-xs font-semibold text-ink transition-colors" title="Ver temario">Temario</button>` : ''}
        </div>
      </div>
    </article>`;
}

export function renderMisCursos(container) {
  const user = appState.session;
  const firstName = String(user.name || '').split(' ')[0] || 'estudiante';
  const enrolled = COURSES.filter(c => appState.enabledCourses.includes(c.id));
  const p = currentProgress();
  const cta = p.complete ? 'Repasar' : p.started ? 'Continuar' : 'Empezar';
  // Cursos de pago habilitados: se pintan ya, con lo último que se vio o con su hueco (sin saltos al llegar).
  const premiumIds = appState.enabledCourses.filter(id => !COURSES.some(l => l.id === id));
  const cached = (readViewCache('mis-cursos', user) || []).filter(d => d && premiumIds.includes(d.id));
  const firstTiles = cached.length ? cached : premiumIds.filter(id => PUBLIC_COURSES.some(c => c.id === id)).map(placeholderData);
  const hasAny = enrolled.length + firstTiles.length > 0;
  const doneCount = tiles => (p.complete ? 1 : 0) + tiles.filter(d => d.complete).length;

  const tile = c => `
    <article class="min-w-0 bg-surface rounded-2xl border border-line hover:border-accent/60 overflow-hidden flex flex-col card-lift">
      <div class="relative bg-term px-4 py-4 flex items-center justify-between gap-3 overflow-hidden">
        ${courseBust(c.id, true)}
        <div class="relative flex flex-col gap-2 min-w-0">
          <span class="self-start px-2 py-0.5 rounded-md bg-white/10 text-slate-200 border border-white/20 font-mono text-[10px] font-bold">${esc(c.categoryLabel)}</span>
          ${cardLogo(c.id, 'terminal')}
        </div>
        <div class="relative">${ringHtml(p.percent)}</div>
      </div>
      <div class="p-4 flex flex-col gap-3 flex-1">
        <div class="flex flex-col gap-1">
          <h3 class="text-[15px] font-bold text-ink leading-snug line-clamp-2">${esc(c.title)}</h3>
          <p class="text-xs text-muted truncate h-4 leading-4">${p.complete ? '✓ Curso completado' : p.started && !p.percent
            ? `${savedStepsLabel(p)} · Sigue en la ${esc(p.nextLesson.title.split(' ')[0])}` : `Siguiente: ${esc(p.nextLesson.title)}`}</p>
        </div>
        <div class="h-5 flex items-center gap-3 text-[11px] font-mono text-muted">
          <span class="inline-flex items-center gap-1"><span class="material-symbols-outlined text-[14px]" aria-hidden="true">menu_book</span>${p.lessonsDone.length}/${TOTAL_LESSONS}</span>
          <span class="inline-flex items-center gap-1" title="Laboratorios superados"><span class="material-symbols-outlined text-[14px]" aria-hidden="true">science</span>${p.labsDone.length}/${LAB_STEPS.length} labs</span>
          <span class="inline-flex items-center gap-1"><span class="material-symbols-outlined text-[14px] text-ink2" aria-hidden="true">smart_display</span>Video</span>
        </div>
        <div class="mt-auto flex items-center gap-2">
          <a href="#/aula-interactiva/${esc(c.id)}" class="flex-1 h-10 bg-accent hover:bg-accent2 text-white rounded-xl text-[13px] font-semibold transition-colors inline-flex items-center justify-center gap-1.5">
            <span class="material-symbols-outlined text-[18px]" aria-hidden="true">play_arrow</span><span>${cta}</span>
          </a>
          <button type="button" data-action="open-course" data-id="${esc(c.id)}" class="h-10 px-3 rounded-xl bg-white border border-line hover:border-accent/60 text-xs font-semibold text-ink transition-colors" title="Ver temario">Temario</button>
        </div>
      </div>
    </article>`;

  const exploreTile = `
    <a href="#/explorar-cursos" class="rounded-2xl border-2 border-dashed border-line hover:border-accent/60 hover:bg-surface/60 flex flex-col items-center justify-center gap-2 p-6 min-h-[220px] text-center text-muted hover:text-accent transition-colors">
      <span class="material-symbols-outlined text-3xl" aria-hidden="true">add_circle</span>
      <span class="text-sm font-semibold">Explorar catálogo</span>
      <span class="text-[11px]">Más cursos próximamente</span>
    </a>`;

  container.innerHTML = `
    <div class="flex flex-col w-full py-4 sm:py-6 gap-5 max-w-5xl mx-auto">
      <section class="mesa-fila mesa-fila-lado">
        <div>
          <p class="text-[11px] font-mono text-muted">MIS CURSOS</p>
          <h1 class="text-xl sm:text-2xl font-extrabold text-ink tracking-tight">Hola, ${esc(firstName)} 👋</h1>
        </div>
        <span class="mesa mesa-cursos mesa-de-pie" aria-hidden="true"></span>
        <div class="flex flex-wrap items-center gap-2 font-mono text-[11px]">
          <span class="px-2.5 py-1 rounded-lg bg-surface border border-line"><strong id="stat-courses" class="text-ink">${enrolled.length + firstTiles.length}</strong> <span class="text-muted">cursos</span></span>
          <span class="px-2.5 py-1 rounded-lg bg-surface border border-line"><strong id="stat-done" class="text-accent">${doneCount(firstTiles.filter(d => !d.placeholder))}</strong> <span class="text-muted">terminados</span></span>
          <span id="streak-chip" class="hidden px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-900" title="Días seguidos con actividad"></span>
        </div>
      </section>

      <div id="resume-card" class="hidden"></div>

      <section id="my-courses-grid" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        ${enrolled.map(tile).join('')}${firstTiles.map(dbTile).join('')}
        ${hasAny ? exploreTile : `
          <div id="no-courses" class="p-6 bg-surface rounded-2xl border border-line text-center text-sm text-muted sm:col-span-2 lg:col-span-3">
            No tienes cursos habilitados. <a href="#/explorar-cursos" class="text-accent font-semibold hover:underline">Ver catálogo</a>
          </div>`}
      </section>

      ${owaspStrip}
    </div>
  `;
  paintResume(document.getElementById('resume-card'));
  // Al entrar la vista se pinta más de una vez: cada carga solo escribe en SU rejilla (si ya se reemplazó, se descarta).
  const myGrid = document.getElementById('my-courses-grid');
  // Cursos de pago (contenido en Supabase) a los que el alumno tiene acceso: se sustituyen las tarjetas solo
  // si cambió algo respecto a lo que ya se ve.
  const shown = JSON.stringify(firstTiles);
  Promise.all([fetchCourses(), fetchCourseProgress().catch(() => [])]).then(([courses, progress]) => {
    rememberCourses(courses);
    if (!myGrid.isConnected) return null;
    const mine = courses.filter(c => c.has_content && !COURSES.some(l => l.id === c.id) && appState.enabledCourses.includes(c.id));
    return Promise.all(mine.map(c => dbContent.has(c.id)
      ? dbContent.get(c.id)
      : fetchCourseContent(c.id).then(ct => { if (ct) dbContent.set(c.id, ct); return ct; }).catch(() => null)
    )).then(contents => {
      if (!myGrid.isConnected) return;
      const tiles = mine.map((c, i) => tileData(c, (progress || []).find(r => r.course_id === c.id), contents[i]));
      writeViewCache('mis-cursos', user, tiles);
      if (JSON.stringify(tiles) === shown) return;
      myGrid.querySelectorAll('[data-db-course]').forEach(el => el.remove());
      const html = tiles.map(dbTile).join('');
      const explore = myGrid.querySelector('a[href="#/explorar-cursos"]');
      if (explore) explore.insertAdjacentHTML('beforebegin', html);
      else if (tiles.length) {
        const empty = document.getElementById('no-courses');
        if (empty) empty.remove();
        myGrid.insertAdjacentHTML('beforeend', html + exploreTile);
      }
      const set = (id, n) => { const el = document.getElementById(id); if (el) el.textContent = String(n); };
      set('stat-courses', enrolled.length + tiles.length);
      set('stat-done', doneCount(tiles));
    });
  }).catch(() => {});
  fetchStreak().then(streak => {
    const chip = document.getElementById('streak-chip');
    if (!chip || streak.current < 1) return;
    chip.innerHTML = `🔥 <strong>${streak.current}</strong> ${streak.current === 1 ? 'día' : 'días'}`;
    chip.classList.remove('hidden');
  });
}

// Solicitudes de acceso del alumno (course_id → 'pending' | 'rejected'). El botón se desactiva al pulsarlo
// y el servidor solo guarda una por curso, así que repetir clics no genera más solicitudes.
let myRequests = new Map();
const ACCESS_BTN = 'flex-1 h-10 rounded-xl text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors';

function accessButton(courseId) {
  const st = myRequests.get(courseId);
  if (st === 'pending') return `<span class="${ACCESS_BTN} bg-emerald-50 border border-emerald-200 text-emerald-900" data-access="${esc(courseId)}"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">schedule_send</span>Solicitud enviada</span>`;
  if (st === 'rejected') return `<span class="${ACCESS_BTN} bg-bg border border-line text-muted" title="Podrás pedirlo de nuevo pasadas 24 horas"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">block</span>Solicitud rechazada</span>`;
  return `<button type="button" data-action="request-access" data-id="${esc(courseId)}" class="${ACCESS_BTN} bg-ink hover:bg-accent text-white"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">key</span>Solicitar acceso</button>`;
}

export async function requestAccess(btn) {
  const id = btn.dataset.id;
  if (!id || btn.disabled) return;
  btn.disabled = true;
  btn.classList.add('opacity-60');
  try {
    await requestCourseAccess(id);
    myRequests.set(id, 'pending');
    btn.outerHTML = accessButton(id);
    showToast('Solicitud enviada. El administrador la revisará.', 'success');
  } catch (err) {
    console.error(err);
    btn.disabled = false;
    btn.classList.remove('opacity-60');
    const msg = String((err && err.message) || '');
    showToast(/rechazada|Ya tienes/.test(msg) ? msg : 'No se pudo enviar la solicitud. Inténtalo de nuevo.', 'error');
  }
}

export function renderExplorar(container) {
  const tile = c => {
    const enrolled = appState.enabledCourses.includes(c.id);
    const lessons = c.syllabus.reduce((n, m) => n + m.lessons.length, 0);
    return `
      <article class="min-w-0 bg-surface rounded-2xl border border-line hover:border-accent/60 overflow-hidden flex flex-col card-lift">
        <div class="relative bg-term px-4 py-4 flex items-start justify-between gap-3 overflow-hidden">
          ${courseBust(c.id)}
          <div class="relative flex flex-col gap-2 min-w-0">
            <span class="self-start px-2 py-0.5 rounded-md bg-white/10 text-slate-200 border border-white/20 font-mono text-[10px] font-bold">${esc(c.categoryLabel)}</span>
            ${cardLogo(c.id, 'terminal')}
          </div>
          <span class="relative px-2 py-0.5 rounded-md bg-white/10 text-slate-200 font-mono text-[10px] shrink-0">${esc(c.duration)}</span>
        </div>
        <div class="p-4 flex flex-col gap-3 flex-1">
          <div class="flex flex-col gap-1">
            <h3 class="text-[15px] font-bold text-ink leading-snug line-clamp-2">${esc(c.title)}</h3>
            <p class="text-xs text-muted leading-relaxed line-clamp-2">${esc(c.description)}</p>
          </div>
          <div class="flex items-center gap-3 text-[11px] font-mono text-muted flex-wrap">
            <span class="inline-flex items-center gap-1"><span class="material-symbols-outlined text-[14px]" aria-hidden="true">menu_book</span>${lessons} lecciones</span>
            <span class="inline-flex items-center gap-1" title="Laboratorios prácticos"><span class="material-symbols-outlined text-[14px]" aria-hidden="true">science</span>${LAB_STEPS.length} labs</span>
            <span class="inline-flex items-center gap-1"><span class="material-symbols-outlined text-[14px] text-ink2" aria-hidden="true">smart_display</span>Video</span>
          </div>
          <div class="mt-auto flex items-center gap-2">
            ${enrolled
              ? `<a href="#/aula-interactiva/${esc(c.id)}" class="flex-1 h-10 bg-accent hover:bg-accent2 text-white rounded-xl text-[13px] font-semibold transition-colors inline-flex items-center justify-center gap-1.5">
                   <span class="material-symbols-outlined text-[18px]" aria-hidden="true">play_arrow</span><span>Ir al aula</span>
                 </a>
                 <button type="button" data-action="open-course" data-id="${esc(c.id)}" class="h-10 px-3 rounded-xl bg-white border border-line hover:border-accent/60 text-xs font-semibold text-ink transition-colors">Temario</button>`
              : `${accessButton(c.id)}
                 <button type="button" data-action="open-course" data-id="${esc(c.id)}" class="h-10 px-3 rounded-xl bg-white border border-line hover:border-accent/60 text-xs font-semibold text-ink transition-colors">Temario</button>`}
          </div>
        </div>
      </article>`;
  };

  // Cursos del catálogo guardados en Supabase: misma tarjeta que Nmap, con la ficha pública.
  const upcomingTile = c => {
    if (!c.has_content) return soonDbTile(c);
    const ok = appState.enabledCourses.includes(c.id);
    const info = dbInfo(c.id);
    return `
      <article class="min-w-0 bg-surface rounded-2xl border border-line hover:border-accent/60 overflow-hidden flex flex-col card-lift">
        <div class="relative bg-term px-4 py-4 flex items-start justify-between gap-3 overflow-hidden">
          ${courseBust(c.id)}
          <div class="relative flex flex-col gap-2 min-w-0">
            <span class="flex items-center gap-1.5 flex-wrap">
              ${info.category ? `<span class="px-2 py-0.5 rounded-md bg-white/10 text-slate-200 border border-white/20 font-mono text-[10px] font-bold">${esc(info.category)}</span>` : ''}
              <span class="px-2 py-0.5 rounded-md bg-white/10 text-slate-200 border border-white/20 font-mono text-[10px] font-bold">${c.is_free ? 'GRATIS' : 'PREMIUM'}</span>
            </span>
            ${cardLogo(c.id, 'code')}
          </div>
          ${info.duration ? `<span class="relative px-2 py-0.5 rounded-md bg-white/10 text-slate-200 font-mono text-[10px] shrink-0">${esc(info.duration)}</span>` : ''}
        </div>
        <div class="p-4 flex flex-col gap-3 flex-1">
          <div class="flex flex-col gap-1">
            <h3 class="text-[15px] font-bold text-ink leading-snug line-clamp-2">${esc(info.title)}</h3>
            ${info.description ? `<p class="text-xs text-muted leading-relaxed line-clamp-2">${esc(info.description)}</p>` : ''}
          </div>
          <div class="flex items-center gap-3 text-[11px] font-mono text-muted flex-wrap">
            ${info.lessons ? `<span class="inline-flex items-center gap-1"><span class="material-symbols-outlined text-[14px]" aria-hidden="true">menu_book</span>${info.lessons} lecciones</span>` : ''}
            ${info.labs ? `<span class="inline-flex items-center gap-1" title="Laboratorios prácticos"><span class="material-symbols-outlined text-[14px]" aria-hidden="true">science</span>${info.labs} labs</span>` : ''}
            ${info.videoAuthor ? '<span class="inline-flex items-center gap-1"><span class="material-symbols-outlined text-[14px] text-ink2" aria-hidden="true">smart_display</span>Video</span>' : ''}
          </div>
          <div class="mt-auto flex items-center gap-2">
            ${ok
              ? `<a href="#/aula-interactiva/${esc(c.id)}" class="flex-1 h-10 bg-accent hover:bg-accent2 text-white rounded-xl text-[13px] font-semibold transition-colors inline-flex items-center justify-center gap-1.5"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">play_arrow</span><span>Ir al aula</span></a>`
              : `${accessButton(c.id)}`}
            ${info.modules.length ? `<button type="button" data-action="open-db-course" data-id="${esc(c.id)}" class="h-10 px-3 rounded-xl bg-white border border-line hover:border-accent/60 text-xs font-semibold text-ink transition-colors">Temario</button>` : ''}
          </div>
        </div>
      </article>`;
  };
  const soonDbTile = c => `
    <article class="min-w-0 rounded-2xl border border-line bg-surface/70 flex flex-col gap-3 p-4 min-h-[220px]">
      <div class="flex items-center justify-between gap-2">
        <span class="px-2 py-0.5 rounded-md font-mono text-[10px] font-bold bg-bg2 text-ink2 border border-line">${c.is_free ? 'GRATIS' : 'ACCESO TOTAL'}</span>
        <span class="material-symbols-outlined text-[20px] text-muted" aria-hidden="true">hourglass_top</span>
      </div>
      <h3 class="text-[15px] font-bold text-ink leading-snug line-clamp-2">${esc(c.title)}</h3>
      <p class="mt-auto text-xs text-muted">Próximamente</p>
    </article>`;

  // Próximo lanzamiento (si lo hay): misma tarjeta que los demás, con el icono de la herramienta y sin botón de acceso.
  const soonTile = !UPCOMING ? '' : `
    <article class="min-w-0 bg-surface rounded-2xl border border-line overflow-hidden flex flex-col">
      <div class="relative bg-term px-4 py-4 flex items-start justify-between gap-3 overflow-hidden">
        <div class="relative flex flex-col gap-2 min-w-0">
          <span class="self-start px-2 py-0.5 rounded-md bg-white/10 text-slate-200 border border-white/20 font-mono text-[10px] font-bold">PRÓXIMO LANZAMIENTO</span>
          <img src="${UPCOMING.icon}" alt="" width="30" height="30" class="w-[30px] h-[30px] rounded-md" loading="lazy" />
        </div>
      </div>
      <div class="p-4 flex flex-col gap-3 flex-1">
        <div class="flex flex-col gap-1">
          <h3 class="text-[15px] font-bold text-ink leading-snug line-clamp-2">${esc(UPCOMING.title)}</h3>
          <p class="text-xs text-muted leading-relaxed line-clamp-2">${esc(UPCOMING.description)}</p>
        </div>
        <span class="mt-auto h-10 rounded-xl bg-bg border border-line text-[13px] font-semibold text-muted inline-flex items-center justify-center gap-1.5"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">hourglass_top</span>Próximamente</span>
      </div>
    </article>`;

  container.innerHTML = `
    <div class="flex flex-col w-full py-4 sm:py-6 gap-5 max-w-5xl mx-auto">
      <section class="mesa-fila mesa-fila-lado">
        <div>
          <p class="text-[11px] font-mono text-muted">CATÁLOGO</p>
          <h1 class="text-xl sm:text-2xl font-extrabold text-ink tracking-tight">Explorar cursos</h1>
        </div>
        <span class="mesa mesa-catalogo mesa-de-pie" aria-hidden="true"></span>
        <div class="flex flex-wrap items-center gap-2 font-mono text-[11px]">
          <span id="catalog-count" class="px-2.5 py-1 rounded-lg bg-surface border border-line"><strong class="text-ink">${COURSES.length}</strong> <span class="text-muted">${COURSES.length === 1 ? 'curso' : 'cursos'}</span></span>
          <span class="px-2.5 py-1 rounded-lg bg-surface border border-line"><strong class="text-ink">${TOTAL_LINKS}</strong> <span class="text-muted">recursos</span></span>
        </div>
      </section>

      ${roadmapHtml({ mode: 'app' })}

      <section id="catalog-grid" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        ${COURSES.map(tile).join('')}
        ${soonTile}
      </section>

      ${owaspStrip}
    </div>
  `;

  // Progreso de cada curso (Nmap sale del estado local; el resto, de Supabase) para marcar la ruta.
  const catalogGrid = container.querySelector('#catalog-grid');
  const courses = fetchCourses().then(list => {
    rememberCourses(list);
    return list;
  });
  const nmap = currentProgress();
  const progress = { 'pentesting-101': { percent: nmap.percent, complete: nmap.complete, started: nmap.started } };
  Promise.all([courses.catch(() => []), fetchCourseProgress().catch(() => [])]).then(([list, rows]) => {
    if (container.querySelector('#catalog-grid') !== catalogGrid) return;
    (rows || []).forEach(r => { progress[r.course_id] = { percent: Number(r.progress_percentage) || 0, complete: Boolean(r.completed_at) }; });
    repaintRoadmap(progress, list);
  });

  // El catálogo real está en Supabase: añade los cursos que aún no tienen contenido.
  Promise.all([courses, fetchAccessRequests().catch(() => [])]).then(([list, requests]) => {
    if (container.querySelector('#catalog-grid') !== catalogGrid) return;
    myRequests = new Map(requests.map(r => [r.course_id, r.rejected_at ? 'rejected' : 'pending']));
    const upcoming = list.filter(c => c.published && !COURSES.some(local => local.id === c.id));
    catalogGrid.innerHTML = COURSES.map(tile).join('') + upcoming.map(upcomingTile).join('') + soonTile;
    const count = document.getElementById('catalog-count');
    if (count) count.innerHTML = `<strong class="text-ink">${COURSES.length + upcoming.length}</strong> <span class="text-muted">cursos</span>`;
  }).catch(() => {});
}

export function openCourseDetail(courseId) {
  const course = COURSES.find(c => c.id === courseId) || COURSE;
  const enrolled = appState.enabledCourses.includes(course.id);
  openDialog({
    title: course.title,
    kicker: `${course.categoryLabel} · ${course.duration}`,
    body: `
      <div class="flex flex-col gap-4">
        <p class="text-[13px] leading-relaxed">${esc(course.description)}</p>
        <div>
          <p class="text-[11px] font-mono font-bold text-muted uppercase tracking-wide mb-2">Qué aprenderás</p>
          <ul class="flex flex-col gap-1.5 text-[13px]">
            ${COURSE_OBJECTIVES.map(o => `<li class="flex gap-2"><span class="material-symbols-outlined text-[16px] text-accent mt-px shrink-0" aria-hidden="true">check_circle</span><span>${esc(o)}</span></li>`).join('')}
          </ul>
        </div>
        <div>
          <p class="text-[11px] font-mono font-bold text-muted uppercase tracking-wide mb-2">Temario</p>
          <ol class="flex flex-col gap-1.5">
            ${course.syllabus.map((m, i) => `
              <li class="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-bg/70 border border-line/70 text-xs">
                <span class="flex items-center gap-2 min-w-0"><span class="w-5 h-5 rounded-md bg-accent text-white text-[10px] font-bold flex items-center justify-center shrink-0">${i + 1}</span><span class="truncate font-semibold text-ink">${esc(m.module.replace(/^Módulo \d+:\s*/, ''))}</span></span>
                <span class="font-mono text-[10px] text-muted shrink-0">${m.lessons.length} lecciones</span>
              </li>`).join('')}
          </ol>
        </div>
        <p class="text-[11px] font-mono text-muted">${courseMeta(course)} · Video en español de ${esc(COURSE_VIDEO.author)}</p>
        ${enrolled ? `<a href="#/aula-interactiva/${esc(course.id)}" class="h-10 bg-accent hover:bg-accent2 text-white rounded-xl text-[13px] font-semibold inline-flex items-center justify-center gap-1.5"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">play_arrow</span>Ir al aula</a>` : ''}
      </div>`
  });
}

// Temario de un curso de la base de datos (con acceso: del contenido; sin acceso: de la ficha pública).
export function openDbCourseDetail(courseId) {
  if (!dbContent.has(courseId) && !dbCourses.has(courseId)) return;
  const info = dbInfo(courseId);
  const row = dbCourses.get(courseId) || {};
  const ok = appState.enabledCourses.includes(courseId);
  openDialog({
    title: info.title,
    kicker: `${info.category || 'CURSO'}${info.duration ? ` · ${info.duration}` : ''}${row.is_free === false ? ' · PREMIUM' : ''}`,
    body: `
      <div class="flex flex-col gap-4">
        ${info.description ? `<p class="text-[13px] leading-relaxed">${esc(info.description)}</p>` : ''}
        ${info.objectives.length ? `
        <div>
          <p class="text-[11px] font-mono font-bold text-muted uppercase tracking-wide mb-2">Qué aprenderás</p>
          <ul class="flex flex-col gap-1.5 text-[13px]">
            ${info.objectives.map(o => `<li class="flex gap-2"><span class="material-symbols-outlined text-[16px] text-accent mt-px shrink-0" aria-hidden="true">check_circle</span><span>${esc(o)}</span></li>`).join('')}
          </ul>
        </div>` : ''}
        ${info.modules.length ? `
        <div>
          <p class="text-[11px] font-mono font-bold text-muted uppercase tracking-wide mb-2">Temario</p>
          <ol class="flex flex-col gap-1.5">
            ${info.modules.map((m, i) => `
              <li class="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-bg/70 border border-line/70 text-xs">
                <span class="flex items-center gap-2 min-w-0"><span class="w-5 h-5 rounded-md bg-accent text-white text-[10px] font-bold flex items-center justify-center shrink-0">${i + 1}</span><span class="truncate font-semibold text-ink">${esc(String(m.title).replace(/^Módulo \d+:\s*/, ''))}</span></span>
                <span class="font-mono text-[10px] text-muted shrink-0">${Number(m.lessons) || 0} lecciones</span>
              </li>`).join('')}
          </ol>
        </div>` : ''}
        <p class="text-[11px] font-mono text-muted">${info.modules.length} módulos · ${info.lessons} lecciones · ${info.labs} labs${info.duration ? ` · ${esc(info.duration)}` : ''}${info.videoAuthor ? ` · Video en español de ${esc(info.videoAuthor)}` : ''}</p>
        ${ok
          ? `<a href="#/aula-interactiva/${esc(courseId)}" class="h-10 bg-accent hover:bg-accent2 text-white rounded-xl text-[13px] font-semibold inline-flex items-center justify-center gap-1.5"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">play_arrow</span>Ir al aula</a>`
          : '<p class="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex gap-2"><span class="material-symbols-outlined text-[16px]" aria-hidden="true">lock</span><span>Curso de acceso total: pide acceso al administrador de la plataforma.</span></p>'}
      </div>`
  });
}
