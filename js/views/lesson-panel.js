/**
 * Piezas comunes a las dos aulas (Nmap y los cursos guardados en Supabase) para que el curso se siga por orden:
 * el siguiente paso, las pestañas de fichas por lección y la tarjeta del video. Solo generan HTML; los textos del
 * curso son datos y se escapan aquí.
 */
import { esc } from '../lib/html.js?v=dev101x-v136';

const TAB_ACTIVE = 'font-bold bg-accent text-white';
const TAB_IDLE = 'font-semibold bg-white hover:bg-bg2 text-ink border border-line/70';

/** "2.1 Leer los permisos" → "2.1" */
export const lessonNumber = lesson => (String((lesson && lesson.title) || '').match(/^\d+(?:\.\d+)*/) || [''])[0];

export function fmtTime(sec) {
  const hours = Math.floor(sec / 3600);
  const minutes = Math.floor(sec % 3600 / 60);
  const pad = n => String(n).padStart(2, '0');
  return `${hours ? hours + ':' + pad(minutes) : minutes}:${pad(sec % 60)}`;
}

// El segundo tema puede estar antes del primero. Nunca enviar al inicio por un minuto ausente.
export function extraChapterHtml(video, chapters) {
  const extra = video?.also;
  if (!Number.isSafeInteger(extra?.start) || extra.start < 0 || extra.start === video.start) return '';
  const chapter = chapters?.find(c => c.start === extra.start);
  if (!chapter) return '';
  return `
    <button type="button" data-action="c-video" data-start="${extra.start}" class="flex w-full items-center gap-2.5 rounded-xl border border-line bg-white p-3 text-left hover:border-accent/60">
      <span class="material-symbols-outlined text-accent text-lg shrink-0" aria-hidden="true">play_circle</span>
      <span class="min-w-0 flex-1 break-words text-xs font-bold text-ink">${esc(extra.label || chapter.label)}</span>
      <span class="shrink-0 font-mono text-xs text-accent">${fmtTime(extra.start)}</span>
    </button>`;
}

/**
 * Pestañas de las fichas: las de la lección, las ya vistas y, solo si el alumno la abrió, una de más adelante.
 * focus: { lesson, current, seen, later }; nameOf(clave) → texto; all: título cuando están todas.
 */
export function cardTabsHtml(focus, { active, action, nameOf, all = 'Todos los comandos' }) {
  const tab = k => `
    <button type="button" data-action="${action}" data-key="${esc(k)}" aria-pressed="${k === active}" class="cmd-tab-btn px-3 py-1.5 rounded-lg whitespace-nowrap transition-all ${k === active ? TAB_ACTIVE : TAB_IDLE}">${esc(nameOf(k))}</button>`;
  const group = (label, keys) => (keys.length ? `
    <div class="flex items-center gap-1.5 flex-wrap">
      <span class="text-muted font-semibold mr-1">${label}</span>${keys.map(tab).join('')}
    </div>` : '');
  const title = !focus.lesson ? all : focus.lesson.afterAll ? 'Reto final' : `Lección ${esc(lessonNumber(focus.lesson))}`;
  return group(title, focus.current) + group('Ya vistos', focus.seen) + group('Más adelante', focus.later.filter(k => k === active));
}

/** Lo siguiente que hay que hacer. hint: el botón es una pista (ámbar); si no, es la acción principal. */
export function stepBoxHtml({ title, index, total, text, hint = false, button, icon, attrs }) {
  const style = hint ? 'bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900' : 'bg-accent hover:bg-accent2 text-white';
  return `
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl bg-bg border border-line">
      <div class="min-w-0 flex flex-col gap-1">
        <p class="text-[13px] font-bold text-ink">${esc(title)} <span class="font-mono text-[11px] font-normal text-muted whitespace-nowrap">paso ${index} de ${total}</span></p>
        <p class="text-xs text-ink2 leading-relaxed">${esc(text)}</p>
      </div>
      <button type="button" ${Object.entries(attrs).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ')} class="self-start sm:self-auto shrink-0 h-9 inline-flex items-center gap-1.5 px-4 rounded-xl ${style} text-xs font-semibold transition-colors">
        <span class="material-symbols-outlined text-[16px]" aria-hidden="true">${icon}</span>${esc(button)}
      </button>
    </div>`;
}

/** Tarjeta del video. lesson: la lección a la que pertenece esa parte, o null si es el video entero. */
export function videoCardHtml({ id, action, start = 0, badge = '', lesson = null, author, title, clipLesson = '' }) {
  return `
    <button type="button" data-action="${action}" data-start="${Number(start) || 0}"${clipLesson ? ` data-clip="${esc(clipLesson)}"` : ''} class="group w-full bg-surface rounded-2xl border border-line hover:border-accent/60 overflow-hidden text-left transition-colors">
      <span class="relative block w-full aspect-video bg-term">
        <img src="https://i.ytimg.com/vi/${esc(id)}/hqdefault.jpg" alt="" class="absolute inset-0 w-full h-full object-cover" loading="lazy" />
        <span class="absolute inset-0 flex items-center justify-center bg-black/30 group-hover:bg-black/20 transition-colors">
          <span class="w-12 h-12 rounded-full bg-white/95 flex items-center justify-center shadow-lg group-hover:scale-105 transition-transform"><span class="material-symbols-outlined text-accent text-3xl" aria-hidden="true">play_arrow</span></span>
        </span>
        ${badge ? `<span class="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/75 text-white text-[10px] font-mono">${esc(badge)}</span>` : ''}
      </span>
      <span class="block p-3.5">
        <span class="block text-[10px] font-mono font-bold text-rose-600 mb-0.5">${lesson ? `VIDEO DE LA LECCIÓN ${esc(lessonNumber(lesson))}` : 'VIDEO EN ESPAÑOL'} · ${esc(author)}</span>
        <span class="block text-[13px] font-bold text-ink leading-snug">${esc(title)}</span>
      </span>
    </button>`;
}
