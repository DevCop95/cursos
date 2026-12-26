/**
 * Enlaces por red social (/tiktok/, /instagram/…) y navegadores internos de esas apps.
 *
 * El enlace corto lleva a la portada con ?red=<id>. La red se cuenta de forma agregada (red, día y nada más) y solo
 * vive en la memoria de la página: no se guarda en el navegador ni se une a la cuenta.
 *
 * Google no deja iniciar sesión dentro del navegador interno de una app ("disallowed_useragent"): ahí el acceso
 * ofrece abrir la página en el navegador del teléfono.
 */
export const NETWORKS = [
  { id: 'tiktok', name: 'TikTok' },
  { id: 'instagram', name: 'Instagram' },
  { id: 'facebook', name: 'Facebook' },
  { id: 'youtube', name: 'YouTube' },
  { id: 'linkedin', name: 'LinkedIn' },
  { id: 'whatsapp', name: 'WhatsApp' }
];

export const SITE_HOST = 'cursos.dev101x.online';

/** ?red=<id> válido, o null. fromApp: viene del botón "Abrir en el navegador" (esa visita ya se contó). */
export function readNetwork(search) {
  const params = new URLSearchParams(search);
  const id = String(params.get('red') || '').toLowerCase();
  if (!NETWORKS.some(n => n.id === id)) return null;
  return { id, fromApp: params.get('app') === '1' };
}

/** La misma dirección sin los parámetros del enlace (los demás se conservan). */
export function withoutNetwork(search) {
  const params = new URLSearchParams(search);
  params.delete('red');
  params.delete('app');
  const rest = params.toString();
  return rest ? `?${rest}` : '';
}

const APPS = [
  [/musical_ly|BytedanceWebview|TikTok|\btrill_/i, 'TikTok'],
  [/Instagram/i, 'Instagram'],
  [/\bBarcelona\b/, 'Threads'],
  [/MessengerForiOS|Orca-Android|\bFB_IAB\/Orca/i, 'Messenger'],
  [/FBAN|FBAV|FB_IAB|FBIOS/i, 'Facebook'],
  [/LinkedInApp/i, 'LinkedIn'],
  [/Snapchat/i, 'Snapchat'],
  [/\bPinterest\//i, 'Pinterest'],
  [/Twitter for/i, 'X']
];

/**
 * Navegador interno de una app, según su identificación.
 * @returns {{app: string, android: boolean} | null} app vacío = una app que no se reconoce.
 */
export function inAppBrowser(userAgent, { standalone = false } = {}) {
  const ua = String(userAgent || '');
  const android = /Android/i.test(ua);
  const known = APPS.find(([re]) => re.test(ua));
  if (known) return { app: known[1], android };
  if (android && /; wv\)/.test(ua)) return { app: '', android };
  // En iPhone, una vista web dentro de una app no se identifica como Safari. La app instalada en el inicio, tampoco.
  if (/iPhone|iPad|iPod/.test(ua) && /AppleWebKit/.test(ua) && !/Safari\//.test(ua) && !standalone) return { app: '', android };
  return null;
}

/** Dirección para el navegador del teléfono: conserva la red sin contar otra visita. */
export function browserUrl(network, host = SITE_HOST) {
  return `https://${host}/${network ? `?red=${network}&app=1` : ''}`;
}

/** En Android, el enlace "intent:" pide al sistema que abra la dirección en el navegador. */
export function androidIntent(url) {
  const { host, pathname, search } = new URL(url);
  return `intent://${host}${pathname}${search}#Intent;scheme=https;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;end`;
}
