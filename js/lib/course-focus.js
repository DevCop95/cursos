/**
 * Qué enseña el aula de un curso según la lección en la que va el alumno (módulo puro, con tests): las fichas que
 * tocan, el video de la lección y el siguiente paso. Lo que aún no toca no se muestra, para que no despiste.
 *
 * La lección de cada ficha (content.explanations) sale de los comandos que piden los pasos. Una ficha de concepto,
 * que no corresponde a un comando, lleva sus lecciones escritas en el contenido: { lessons: ['id', …] }.
 */
import { computeCourseProgress, isCheckStep } from './course-engine.js?v=dev101x-v136';
import { splitOutsideQuotes } from './text-tools.js?v=dev101x-v136';

const unique = list => [...new Set(list)];
const clean = cmd => String(cmd || '').trim().replace(/\s+/g, ' ').replace(/^(?:\$ |sudo )/i, '').toLowerCase();
const cardsOf = content => content.explanations || [];
// "git" es el comienzo de "git status", pero no de "github".
const startsWith = (cmd, text) => Boolean(text) && cmd.startsWith(text) && !/[a-z0-9]/.test(cmd[text.length] || '');

// Comandos que nombra una ficha: "head · tail" → head, tail; "git log · diff" → git log, git diff.
function namedCommands(name) {
  const parts = String(name || '').toLowerCase().split('·').map(p => p.trim()).filter(Boolean);
  const tool = /^\S+ \S/.test(parts[0] || '') ? parts[0].split(' ')[0] : '';
  return parts.map((p, i) => (i && tool && !p.includes(' ') ? `${tool} ${p}` : p));
}

/** Fichas que corresponden a un comando, la más precisa primero (claves). */
export function cardsForCommand(content, command) {
  const cmd = clean(command);
  if (!cmd) return [];
  const segments = splitOutsideQuotes(cmd, ['&&', '||', ';', '|']).map(p => clean(p.text)).filter(Boolean);
  const exact = cardsOf(content).filter(e => clean(e.cmd) === cmd);
  const named = segments.flatMap(s => cardsOf(content).filter(e => startsWith(s, clean(e.cmd)) || namedCommands(e.name).some(n => startsWith(s, n))));
  return unique([...exact, ...named].map(e => e.key));
}

const hasLessons = card => Array.isArray(card.lessons) && card.lessons.length > 0;
const commandOf = (content, step) => ((content.steps || {})[step] || {}).command || '';

// Fichas de cada lección, en el orden del curso: [[clave, …], …]. Una ficha que no se sabe de qué lección es
// está siempre a mano: vale más enseñarla de más que esconderla.
function cardsByLesson(content, lessons) {
  const byStep = lessons.map(l => unique((l.requires || []).filter(s => !isCheckStep(s)).flatMap(s => cardsForCommand(content, commandOf(content, s)))));
  const placed = new Set(byStep.flat());
  return lessons.map((l, i) => cardsOf(content)
    .filter(e => (hasLessons(e) ? e.lessons.includes(l.id) : byStep[i].includes(e.key) || !placed.has(e.key)))
    .map(e => e.key));
}

/**
 * @returns {{ lesson, step, index, total, current: string[], seen: string[], later: string[], activeKey, video, videoSeen }}
 * lesson: la que toca (null al acabar); step: lo primero que falta en ella (paso index de total); current / seen /
 * later: fichas de la lección, de las anteriores y de las siguientes; activeKey: la que se abre (null si la
 * lección no tiene ninguna); video: { start, label } de la lección, { start: 0 } si es el del curso entero, o null.
 */
export function courseFocus(content, steps = {}) {
  const { lessons, nextLesson: lesson } = computeCourseProgress(content, steps);
  const at = lesson ? lessons.indexOf(lesson) : lessons.length;
  const keys = cardsOf(content).map(e => e.key);
  const missing = lesson ? (lesson.requires || []).find(s => !steps[s]) || null : null;
  const base = {
    lesson,
    step: missing,
    index: lesson ? (lesson.requires || []).filter(s => steps[s]).length + 1 : 0,
    total: lesson ? (lesson.requires || []).length : 0,
    ...videoFocus(content, lessons, lesson, at)
  };
  // En el reto final, y al acabar, están todas a mano y ninguna abierta.
  if (!lesson || lesson.afterAll) return { ...base, current: keys, seen: [], later: [], activeKey: null };

  const groups = cardsByLesson(content, lessons);
  const before = unique(groups.slice(0, at).flat());
  const isNew = k => !before.includes(k);
  // Primero las fichas que se estrenan en esta lección.
  const current = [...groups[at].filter(isNew), ...groups[at].filter(k => !isNew(k))];
  const seen = keys.filter(k => before.includes(k) && !current.includes(k));
  const pending = missing && !isCheckStep(missing) ? cardsForCommand(content, commandOf(content, missing)).filter(k => current.includes(k)) : [];
  const concept = current.find(k => hasLessons(cardsOf(content).find(e => e.key === k)));
  return {
    ...base, current, seen,
    later: keys.filter(k => !current.includes(k) && !seen.includes(k)),
    activeKey: pending.find(isNew) || concept || pending[0] || current[0] || null
  };
}

// Un vídeo independiente se guarda aparte para que las versiones anteriores del aula
// nunca interpreten su minuto como un capítulo de la grabación del curso.
export function lessonClip(lesson) {
  const clip = lesson?.clip;
  if (!clip || typeof clip.id !== 'string' || !/^[\w-]{11}$/.test(clip.id)) return null;
  if (!Number.isSafeInteger(clip.start) || clip.start < 0) return null;
  if (![clip.label, clip.author, clip.duration].every(s => typeof s === 'string' && s.trim())) return null;
  if (!/^(?:\d+:[0-5]\d|\d{1,2}):[0-5]\d$/.test(clip.duration)) return null;
  const seconds = clip.duration.split(':').reduce((s, n) => s * 60 + Number(n), 0);
  return clip.start < seconds ? clip : null;
}

// El botón general sigue dependiendo exclusivamente de los capítulos del curso.
function videoFocus(content, lessons, lesson, at) {
  const clip = lessonClip(lesson);
  if (!content.video) return { video: clip, videoSeen: false };
  const first = lessons.findIndex(l => l.video);
  if (clip) return { video: clip, videoSeen: first <= at };
  if (first < 0 || !lesson) return { video: { start: 0 }, videoSeen: true };
  return { video: lesson.video || null, videoSeen: first <= at };
}

/**
 * Ficha que se abre al escribir un comando, o null si se queda la que está. Una ficha de concepto (IDOR, XSS…) no
 * se cierra porque el alumno use la herramienta con la que se practica.
 */
export function cardToOpen(content, command, openKey, focus) {
  const found = cardsForCommand(content, command);
  if (!found.length || found.includes(openKey)) return null;
  const open = cardsOf(content).find(e => e.key === openKey);
  const tool = cmd => clean(cmd).split(' ')[0];
  if (open && hasLessons(open) && focus.current.includes(openKey) && tool(open.cmd) === tool(command)) return null;
  return found.find(k => focus.current.includes(k)) || found[0];
}

/** Texto de ayuda de la terminal: el primer comando del curso al empezar y, después, uno que no adelante nada. */
export function terminalPlaceholder(content, steps = {}) {
  const first = String((content.terminal || {}).placeholder || '').split('·')[0].trim();
  const started = computeCourseProgress(content, steps).lessonsDone.length > 0;
  return `${!started && first && first !== 'help' ? first : 'Escribe un comando'} · help`;
}
