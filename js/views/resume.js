/**
 * "Continuar donde lo dejaste": último curso abierto por el alumno (en este navegador) y su siguiente lección.
 * A quien no ha hecho nada en ningún curso le propone la primera lección del curso inicial («Empieza aquí»).
 * Se muestra arriba de Mis cursos y del perfil; no aparece si no hay curso, ya no tiene acceso o lo terminó.
 */
import { esc } from '../lib/html.js?v=dev101x-v139';
import { appState } from '../state.js?v=dev101x-v139';
import { COURSE } from '../content.js?v=dev101x-v139';
import { savedStepsLabel } from '../lab.js?v=dev101x-v139';
import { isFirstRun, START_COURSE } from '../lib/onboarding.js?v=dev101x-v139';
import { currentProgress, currentSteps } from '../progress.js?v=dev101x-v139';
import { fetchCourseContent, fetchCourseProgress } from '../cloud.js?v=dev101x-v139';
import { computeCourseProgress } from '../lib/course-engine.js?v=dev101x-v139';
import { readViewCache, writeViewCache } from '../lib/view-cache.js?v=dev101x-v139';

const lastCourseKey = () => {
  const s = appState.session || {};
  return `dev101x_last_course:${s.userId || s.email || ''}`;
};

export function rememberLastCourse(id) {
  try { localStorage.setItem(lastCourseKey(), String(id).slice(0, 80)); } catch (e) { /* almacenamiento bloqueado */ }
}

function lastCourseId() {
  try { return localStorage.getItem(lastCourseKey()); } catch (e) { return null; }
}

const isEmpty = steps => Object.keys(steps || {}).length === 0;

async function startInfo() {
  const { enabledCourses, session } = appState;
  // Antes de preguntar al servidor: si ya se sabe que no es nuevo, no hace falta.
  if (!isFirstRun({ role: session && session.role, localSteps: currentSteps(), courseProgress: [], enabledCourses })) return null;
  const courseProgress = await fetchCourseProgress();
  if (!isFirstRun({ role: session.role, localSteps: currentSteps(), courseProgress, enabledCourses })) return null;
  const content = await fetchCourseContent(START_COURSE);
  if (!content) return null;
  const p = computeCourseProgress(content, {});
  return { id: START_COURSE, title: content.title, percent: 0, next: p.nextLesson && p.nextLesson.title, complete: false, start: true };
}

async function resumeInfo() {
  // En un navegador nuevo puede haber prácticas en la nube sin una última visita local.
  const id = lastCourseId() || (currentProgress().started ? COURSE.id : null);
  if (!id) return startInfo();
  if (!appState.enabledCourses.includes(id)) return null;
  if (id === COURSE.id) {
    const p = currentProgress();
    return { id, title: COURSE.title, percent: p.percent, next: p.nextLesson?.title, complete: p.complete,
      start: !p.started, saved: !p.percent && savedStepsLabel(p) };
  }
  const [content, progress] = await Promise.all([fetchCourseContent(id), fetchCourseProgress(id)]);
  if (!content) return null;
  const steps = (progress && progress[0] && progress[0].steps) || {};
  const p = computeCourseProgress(content, steps);
  return { id, title: content.title, percent: p.percent, next: p.nextLesson && p.nextLesson.title, complete: p.complete, start: isEmpty(steps) };
}

function cardHtml(info) {
  return `
    <a href="#/aula-interactiva/${encodeURIComponent(info.id)}" class="group flex items-center gap-4 p-4 rounded-2xl bg-term border border-term-line text-left hover:border-emerald-500/60 transition-colors relative overflow-hidden">
      <span class="relative w-11 h-11 rounded-xl bg-accent flex items-center justify-center shrink-0"><span class="material-symbols-outlined text-white text-[26px]" aria-hidden="true">play_arrow</span></span>
      <span class="relative min-w-0 flex-1 flex flex-col gap-1">
        <span class="text-[10px] font-mono font-bold text-emerald-300">${info.start ? 'EMPIEZA AQUÍ' : 'CONTINUAR DONDE LO DEJASTE'}</span>
        <span class="text-[14px] font-bold text-white truncate">${esc(info.title)}</span>
        ${info.next ? `<span class="text-xs text-slate-400 truncate">${info.saved ? esc(info.saved) + ' · ' : info.start ? 'Primera lección: ' : 'Siguiente: '}${esc(info.next)}</span>` : ''}
      </span>
      <span class="relative hidden sm:flex items-center gap-2 shrink-0">
        <span class="w-24 bg-white/10 h-1.5 rounded-full overflow-hidden" aria-hidden="true"><span class="block bg-emerald-400 h-full rounded-full" style="width: ${Number(info.percent) || 0}%"></span></span>
        <span class="font-mono text-[11px] font-bold text-white w-9 text-right">${Number(info.percent) || 0}%</span>
      </span>
      <span class="relative material-symbols-outlined text-slate-300 group-hover:text-emerald-300 group-hover:translate-x-0.5 transition-transform shrink-0" aria-hidden="true">arrow_forward</span>
    </a>`;
}

// Se pinta al instante con lo último que se vio (sin saltos al responder el servidor) y solo se retoca si cambia.
export async function paintResume(el) {
  if (!el) return;
  const user = appState.session;
  const cached = readViewCache('resume', user);
  let shown = null;
  if (cached && !cached.complete && (lastCourseId() ? cached.id === lastCourseId() : cached.start) && appState.enabledCourses.includes(cached.id)) {
    el.innerHTML = cardHtml(cached);
    el.classList.remove('hidden');
    shown = JSON.stringify(cached);
  }
  let info;
  try { info = await resumeInfo(); } catch (e) { return; } // sin red: se queda lo que había
  if (!document.body.contains(el)) return;
  writeViewCache('resume', user, info);
  if (!info || info.complete) {
    el.classList.add('hidden');
    el.innerHTML = '';
    return;
  }
  if (JSON.stringify(info) !== shown) el.innerHTML = cardHtml(info);
  el.classList.remove('hidden');
}
