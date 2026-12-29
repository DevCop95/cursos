/**
 * Autenticación con Google.
 *  - Modo nube (Supabase configurado): login OAuth por redirección (PKCE) gestionado por
 *    Supabase Auth; el rol se lee de la tabla profiles.
 *  - Modo local: solo se comprueban los claims para mostrar el perfil; el rol es siempre
 *    'student' y no existe acceso de administración.
 */
import { CONFIG, isCloudEnabled } from './config.js?v=dev101x-v139';
import { checkGoogleClaims } from './lib/jwt.js?v=dev101x-v139';
import { appState, saveState, resetState, clearSession, isSessionValid, getProgressRecord } from './state.js?v=dev101x-v139';
import * as cloud from './cloud.js?v=dev101x-v139';
import { pullProgressFromCloud } from './progress.js?v=dev101x-v139';
import { isFirstRun } from './lib/onboarding.js?v=dev101x-v139';
import { clearViewCaches } from './lib/view-cache.js?v=dev101x-v139';

let pendingNonce = null;

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
}

// Genera un nonce nuevo para cada render del botón de Google. Devuelve el hash que va a Google.
export async function prepareNonce() {
  if (!isCloudEnabled()) return undefined;
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  pendingNonce = Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');
  return sha256Hex(pendingNonce);
}

// Cursos visibles para el alumno según el servidor. Si no responde, se asume solo el curso gratuito
// (el servidor sigue impidiendo guardar progreso de cursos sin acceso).
async function loadCourseAccess() {
  const ids = await cloud.fetchAccessibleCourses().catch(() => null);
  return Array.isArray(ids) ? ids : [CONFIG.defaultCourseId];
}

// Cursos que el alumno ya conocía en este navegador, para avisarle de los accesos nuevos (p. ej. cuando el
// admin concede una solicitud). La primera vez solo se anotan, sin avisar.
const seenAccessKey = () => `dev101x_seen_access:${appState.session ? appState.session.userId : ''}`;

export function takeNewCourseAccess() {
  if (!appState.session || appState.session.mode !== 'cloud') return [];
  let seen = null;
  try { seen = JSON.parse(localStorage.getItem(seenAccessKey()) || 'null'); } catch (e) { /* sin datos */ }
  const ids = appState.enabledCourses || [];
  try { localStorage.setItem(seenAccessKey(), JSON.stringify(ids)); } catch (e) { /* almacenamiento bloqueado */ }
  return Array.isArray(seen) ? ids.filter(id => !seen.includes(id)) : [];
}

// Vuelve a pedir los cursos accesibles (al volver a la pestaña) y devuelve los nuevos.
export async function checkNewCourseAccess() {
  if (!appState.session || appState.session.mode !== 'cloud') return [];
  const ids = await cloud.fetchAccessibleCourses().catch(() => null);
  if (!Array.isArray(ids)) return [];
  appState.enabledCourses = ids;
  saveState(appState);
  return takeNewCourseAccess();
}

// ---------------------------------------------------------------------------
// Última cuenta usada en este navegador (para "Continuar como …" en el login).
// Solo datos públicos del perfil; se conserva al cerrar sesión y se borra con "No soy yo".
// ---------------------------------------------------------------------------
const LAST_ACCOUNT_KEY = 'dev101x_last_account';

export function getLastAccount() {
  try {
    const acc = JSON.parse(localStorage.getItem(LAST_ACCOUNT_KEY) || 'null');
    return acc && typeof acc.email === 'string' && acc.email ? acc : null;
  } catch (e) {
    return null;
  }
}

function rememberAccount({ name, email, avatar }) {
  try { localStorage.setItem(LAST_ACCOUNT_KEY, JSON.stringify({ name, email, avatar })); } catch (e) { /* noop */ }
}

export function forgetLastAccount() {
  try { localStorage.removeItem(LAST_ACCOUNT_KEY); } catch (e) { /* noop */ }
}

// Abre la sesión local a partir del usuario ya verificado por Supabase. Devuelve true si el alumno aún no ha
// hecho nada en ningún curso (para llevarlo a su primera lección).
async function establishCloudSession(user, info) {
  const now = Date.now();
  // Cada petición a Supabase tarda ~0,3 s: van a la vez, y la fecha de último acceso se guarda sin esperar.
  cloud.touchLastLogin(user.id, info.name, info.avatar).catch(() => {});
  const [profile, enabledCourses, remoteProgress, courseProgress] = await Promise.all([
    cloud.fetchOwnProfile(user.id),
    loadCourseAccess(),
    cloud.fetchOwnProgress(user.id).catch(() => null),
    cloud.fetchCourseProgress().catch(() => null)
  ]);
  appState.session = {
    mode: 'cloud',
    userId: user.id,
    sub: info.sub,
    email: info.email,
    name: (profile && profile.display_name) || info.name,
    googleName: info.name,
    avatar: info.avatar,
    role: profile && profile.role === 'admin' ? 'admin' : 'student',
    loginAt: new Date(now).toISOString(),
    // La sesión real la mantiene Supabase; esto solo acota la caché local.
    expiresAt: now + CONFIG.localSessionTtlMs
  };
  appState.enabledCourses = enabledCourses;
  saveState(appState);
  rememberAccount(info);
  await pullProgressFromCloud(remoteProgress);
  return isFirstRun({ role: appState.session.role, localSteps: getProgressRecord().steps, courseProgress, enabledCourses });
}

// Descarga el SDK de Supabase antes de que haga falta (al abrir el acceso), para que el botón de Google responda al momento.
export function preloadCloud() {
  if (isCloudEnabled()) cloud.getClient();
}

// Datos del perfil de Google tal como los guarda Supabase en user_metadata.
function infoFromSupabaseUser(user) {
  const meta = user.user_metadata || {};
  const email = String(user.email || meta.email || '').toLowerCase().trim();
  return {
    sub: String(meta.sub || meta.provider_id || user.id),
    email,
    name: String(meta.full_name || meta.name || email.split('@')[0]),
    avatar: typeof (meta.avatar_url || meta.picture) === 'string' ? (meta.avatar_url || meta.picture) : ''
  };
}

// Login con Google en marcha (desde que se sale hacia Google hasta que se canjea el código): mientras dure,
// main.js no recarga la página por una versión nueva del service worker (se perdería el código).
export const authFlow = { busy: false };
// Un solo reintento automático por pestaña si el canje del código falla (p. ej. otra pestaña borró la clave PKCE).
const RETRY_KEY = 'dev101x_oauth_retry';
const retried = () => { try { return sessionStorage.getItem(RETRY_KEY) === '1'; } catch (e) { return true; } };
const ATTEMPT_KEY = 'dev101x_oauth_attempt'; // opciones del último viaje a Google (para el reintento)
const setRetried = on => { try { if (on) sessionStorage.setItem(RETRY_KEY, '1'); else sessionStorage.removeItem(RETRY_KEY); } catch (e) { /* noop */ } };

/**
 * Modo nube: redirige a Google a través de Supabase. La página se abandona si todo va bien.
 * mode: 'continue' (cuenta recordada), 'other' (elegir otra) o 'new'. auto: reintento automático.
 */
export async function startGoogleLogin(mode = 'new', { auto = false } = {}) {
  let opts;
  if (auto) {
    // El reintento repite exactamente el intento anterior: con la cuenta recordada podría entrar otra persona.
    try { opts = JSON.parse(sessionStorage.getItem(ATTEMPT_KEY) || 'null'); } catch (e) { opts = null; }
    if (!opts) opts = { loginHint: undefined, selectAccount: true };
  } else {
    setRetried(false);
    const last = getLastAccount();
    opts = { loginHint: mode === 'continue' && last ? last.email : undefined, selectAccount: mode !== 'continue' };
    try { sessionStorage.setItem(ATTEMPT_KEY, JSON.stringify(opts)); } catch (e) { /* noop */ }
  }
  authFlow.busy = true;
  try {
    await cloud.startGoogleOAuth(opts);
  } catch (err) {
    authFlow.busy = false;
    throw err;
  }
}

/**
 * Lee (y quita de la barra de direcciones) el resultado de volver de Google: ?code=… o ?error=…
 * @returns {{code: string} | {error: string} | null}
 */
export function takeOAuthRedirect() {
  const params = new URLSearchParams(window.location.search);
  const code = params.get('code');
  const error = params.get('error_description') || params.get('error');
  if (!code && !error) return null;
  history.replaceState(null, '', window.location.pathname + (window.location.hash || '#/login'));
  return code ? { code } : { error };
}

/**
 * Canjea el código de Google por una sesión de Supabase y abre la sesión de la app.
 * @returns {Promise<{ok: true, firstRun: boolean} | {ok: false, error: string}>}
 */
export async function completeOAuthRedirect(redirect) {
  if (redirect.error) {
    const cancelled = /access_denied/i.test(redirect.error);
    return { ok: false, error: cancelled ? 'Cancelaste el inicio de sesión con Google.' : 'Google no pudo completar el inicio de sesión. Inténtalo de nuevo.' };
  }
  authFlow.busy = true;
  try {
    const user = await cloud.exchangeOAuthCode(redirect.code);
    const firstRun = await establishCloudSession(user, infoFromSupabaseUser(user));
    setRetried(false);
    return { ok: true, firstRun };
  } catch (err) {
    console.error('Fallo al completar el login con Google:', err);
    // Google ya conoce al alumno: un segundo viaje suele entrar sin pedirle nada. Solo una vez.
    const retry = !retried();
    if (retry) setRetried(true);
    return { ok: false, retry, error: 'No se pudo verificar tu sesión con el servidor. Inténtalo de nuevo.' };
  }
}

/**
 * Modo local (sin Supabase): procesa la credencial del botón de Google Identity Services.
 * En modo nube se usa como respaldo: Supabase verifica el ID token.
 * @returns {Promise<{ok: true} | {ok: false, error: string}>}
 */
export async function signInWithGoogleCredential(credential) {
  const claims = checkGoogleClaims(credential, CONFIG.googleClientId);
  if (!claims.valid) return { ok: false, error: claims.error };
  const now = Date.now();

  if (isCloudEnabled()) {
    try {
      const user = await cloud.signInWithGoogleIdToken(credential, pendingNonce);
      pendingNonce = null;
      await establishCloudSession(user, claims.user);
      return { ok: true };
    } catch (err) {
      console.error('Fallo al verificar la sesión en Supabase:', err);
      return { ok: false, error: 'No se pudo verificar tu sesión con el servidor. Inténtalo de nuevo.' };
    }
  }

  rememberAccount(claims.user);
  appState.session = {
    mode: 'local',
    sub: claims.user.sub,
    email: claims.user.email,
    name: claims.user.name,
    avatar: claims.user.avatar,
    role: 'student',
    loginAt: new Date(now).toISOString(),
    expiresAt: now + CONFIG.localSessionTtlMs
  };
  appState.enabledCourses = [CONFIG.defaultCourseId];
  saveState(appState);
  return { ok: true };
}

/**
 * Revalida la sesión guardada al arrancar. En modo nube comprueba que Supabase
 * siga teniendo una sesión para ese usuario y refresca rol y permisos desde la base de datos.
 * @returns {Promise<boolean>} true si algo cambió y hay que volver a pintar.
 */
export async function revalidateSession(onProgress) {
  if (!appState.session) return false;
  if (!isSessionValid()) {
    await logout();
    return true;
  }
  if (appState.session.mode !== 'cloud') return false;

  if (!isCloudEnabled()) {
    await logout();
    return true;
  }
  const user = await cloud.getCurrentUser().catch(() => null);
  if (!user || user.id !== appState.session.userId) {
    // La sesión de Supabase ya no es la nuestra (caducó o otra pestaña entró con otra cuenta): solo se limpia lo
    // local. signOut() borraría además la clave PKCE de un login en curso en otra pestaña.
    await logout({ remote: false });
    return true;
  }
  const before = JSON.stringify([appState.session.role, appState.enabledCourses, appState.session.name]);
  const profile = await cloud.fetchOwnProfile(user.id).catch(() => null);
  appState.session.role = profile && profile.role === 'admin' ? 'admin' : 'student';
  // Nombre elegido (puede haberse cambiado desde otro dispositivo); sin él, el de Google.
  if (profile) appState.session.name = profile.display_name || appState.session.googleName || appState.session.name;
  appState.enabledCourses = await loadCourseAccess();
  saveState(appState);
  const progressChanged = await pullProgressFromCloud();
  const changed = before !== JSON.stringify([appState.session?.role, appState.enabledCourses, appState.session?.name]);
  if (!changed && progressChanged) onProgress?.();
  return changed;
}

export async function logout({ remote = true } = {}) {
  const wasCloud = appState.session && appState.session.mode === 'cloud';
  resetState(clearSession(appState));
  clearViewCaches(); // lo último que se vio en Mis cursos y Perfil (ordenadores compartidos)
  if (wasCloud && remote) await cloud.signOut();
  if (window.google && window.google.accounts && window.google.accounts.id) {
    try { window.google.accounts.id.disableAutoSelect(); } catch (e) { /* noop */ }
  }
}

export function isAdmin() {
  return Boolean(appState.session && appState.session.role === 'admin');
}
