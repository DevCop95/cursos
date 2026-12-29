/**
 * Estado de la aplicación persistido en localStorage.
 * No se guarda ningún token: solo el perfil visible, el rol en caché y la fecha de caducidad.
 * El rol en caché solo decide qué UI se muestra; los datos protegidos los filtra RLS en Supabase.
 */
import { CONFIG } from './config.js?v=dev101x-v139';
import { MAX_TERMINAL_LINES, mergeSteps, applyProgressReset } from './lab.js?v=dev101x-v139';
import { LAB_TARGET } from './content.js?v=dev101x-v139';

const STATE_KEY = 'dev101x_state';
const LEGACY_LAB_STEPS = { 'lab-1': ['nmap-basic', 'nmap-sv'], 'lab-2': ['ipconfig', 'ping'], 'lab-3': ['whoami', 'netstat'] };

export function initialTerminal() {
  return [
    { text: 'PowerShell · Simulador de Windows 11', type: 'system' },
    { text: 'Practica aquí sin instalar nada. Los comandos solo afectan al simulador.', type: 'slate' },
    { text: `[INFO] Equipo de práctica conectado a la red del aula · ${LAB_TARGET}`, type: 'info' },
    { text: "Escribe 'progreso' para ver qué comando toca ahora, o 'help' para verlos todos.", type: 'cmd' }
  ];
}

function defaults() {
  return {
    version: 2,
    session: null,
    enabledCourses: [CONFIG.defaultCourseId],
    progress: {},
    terminalLines: initialTerminal(),
    activeCommandKey: null,    // ficha de comando abierta en el aula de Nmap
    requestedCommandKey: null, // ficha pedida desde el buscador (se abre una vez)
    activeNmapCategory: 0
  };
}

const progressKey = email => String(email || '').trim().toLowerCase();

// Algunas copias v2 ya tenían los pasos convertidos, pero bajo el correo original con mayúsculas.
// Combinar solo las entradas de la misma cuenta, respetando el último reinicio de administración.
export function normalizeProgress(records, legacy = {}) {
  const out = Object.create(null);
  function add(email, record) {
    const key = progressKey(email);
    if (!key || !record || typeof record !== 'object') return;
    const previous = out[key] || { steps: {} };
    const resetAt = [previous.resetAt, record.resetAt].filter(t => Date.parse(t) > 0)
      .sort((a, b) => Date.parse(b) - Date.parse(a))[0];
    const a = applyProgressReset(previous, resetAt) || previous;
    const b = applyProgressReset(record, resetAt) || record;
    const steps = mergeSteps(a.steps || {}, b.steps);
    const combined = { ...a, ...b, steps };
    if (a.completedAt || b.completedAt) combined.completedAt = [a.completedAt, b.completedAt].filter(Boolean).sort()[0];
    if (resetAt) combined.resetAt = resetAt;
    out[key] = combined;
  }
  for (const [email, record] of Object.entries(records || {})) add(email, record);
  for (const [email, old] of Object.entries(legacy || {})) {
    if (!Array.isArray(old?.completedLabs)) continue;
    const steps = {};
    // Una práctica antigua sin fecha nunca debe parecer posterior a un reinicio del administrador.
    const when = Number.isFinite(Date.parse(old.completedAt)) ? old.completedAt : 'legacy';
    for (const lab of old.completedLabs) {
      if (!Object.hasOwn(LEGACY_LAB_STEPS, lab)) continue;
      for (const step of LEGACY_LAB_STEPS[lab]) steps[step] = when;
    }
    // Completar un laboratorio antiguo no acredita preguntas ni la evaluación del curso actual.
    add(email, { steps });
  }
  return out;
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STATE_KEY);
    if (!raw) return defaults();
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return defaults();
    if (parsed.version !== 2) {
      // No reutilizar la sesión v1 ni sus credenciales.
      const migrated = { ...defaults(), progress: normalizeProgress(parsed.progress, parsed.studentProgress) };
      saveState(migrated);
      return migrated;
    }
    const state = Object.assign(defaults(), parsed);
    state.progress = normalizeProgress(parsed.progress, parsed.studentProgress);
    delete state.studentProgress;
    if (!Array.isArray(state.terminalLines)) state.terminalLines = initialTerminal();
    state.terminalLines = state.terminalLines
      .filter(l => l && typeof l.text === 'string')
      .slice(-MAX_TERMINAL_LINES);
    return state;
  } catch (e) {
    return defaults();
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(state));
  } catch (e) { /* almacenamiento lleno o bloqueado: la app sigue en memoria */ }
}

export function clearSession(state) {
  const fresh = defaults();
  // El progreso local se conserva entre sesiones (va indexado por correo).
  fresh.progress = state.progress || {};
  return fresh;
}

// Un módulo duplicado por imports de distintas versiones no debe crear otra sesión en paralelo.
// La clave estable comparte el estado entre copias del módulo durante una transición de caché/CDN.
const APP_STATE_SLOT = Symbol.for('dev101x.appState.v2');
export const appState = globalThis[APP_STATE_SLOT] || (globalThis[APP_STATE_SLOT] = loadState());

export function resetState(next) {
  Object.keys(appState).forEach(k => delete appState[k]);
  Object.assign(appState, next);
  saveState(appState);
}

export function isSessionValid(state = appState, now = Date.now()) {
  const s = state.session;
  return Boolean(s && s.email && s.expiresAt && s.expiresAt > now);
}

export function getProgressRecord(email = appState.session && appState.session.email) {
  const key = progressKey(email);
  if (!key) return { steps: {} };
  if (!appState.progress[key]) appState.progress[key] = { steps: {} };
  if (!appState.progress[key].steps) appState.progress[key].steps = {};
  return appState.progress[key];
}
