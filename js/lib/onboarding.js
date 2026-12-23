/**
 * Arranque de un alumno nuevo (módulo puro, con tests): a qué curso se le lleva la primera vez y qué comando
 * se le enseña en su primera lección. Es «nuevo» quien no tiene ni un paso guardado en ningún curso.
 */
import { pendingCourseSteps, computeCourseProgress } from './course-engine.js?v=dev101x-v122';

export const START_COURSE = 'linux-101';

const hasKeys = o => Boolean(o && typeof o === 'object' && Object.keys(o).length);

/**
 * localSteps: pasos del curso de Nmap; courseProgress: filas de course_progress, o null si el servidor no
 * respondió (en ese caso no se da a nadie por nuevo).
 */
export function isFirstRun({ role, localSteps, courseProgress, enabledCourses }) {
  if (role === 'admin' || !Array.isArray(courseProgress)) return false;
  if (!(enabledCourses || []).includes(START_COURSE)) return false;
  if (hasKeys(localSteps)) return false;
  return !courseProgress.some(r => r && (hasKeys(r.steps) || Number(r.progress_percentage) > 0 || r.completed_at));
}

/** Siguiente comando de la primera lección del curso inicial: { command, concept, index, total } o null. */
export function guidedCommand(content, steps = {}) {
  if (!content || content.id !== START_COURSE) return null;
  const p = computeCourseProgress(content, steps);
  if (!p.nextLesson || p.nextLesson.id !== p.lessons[0].id) return null;
  const { commands } = pendingCourseSteps(content, steps);
  const info = commands.length ? (content.steps || {})[commands[0]] : null;
  if (!info || !info.command) return null;
  const total = p.nextLesson.requires.filter(s => (content.steps || {})[s]).length;
  return { command: info.command, concept: info.concept || '', index: total - commands.length + 1, total };
}
