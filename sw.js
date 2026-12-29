/**
 * Dev101x — Service Worker
 *  - HTML: red primero (siempre la versión más reciente) con copia offline.
 *  - CSS/JS con ?v=<versión> y archivos con hash en el nombre: caché primero. Esas URLs no cambian nunca
 *    (npm run release pone la versión en todos los imports), así que no hace falta preguntar al servidor:
 *    antes cada visita revalidaba ~50 archivos en cascada y la portada tardaba en aparecer.
 *  - Resto de archivos propios (logos, fuentes sin hash): caché al momento y se actualiza en segundo plano.
 *  - Fuentes de Google: caché primero (sus URLs son inmutables).
 *  - Google Identity, Supabase y demás orígenes: no se interceptan.
 */
const VERSION = 'dev101x-v138';
const STATIC_CACHE = `${VERSION}-static`;
// Cambiar el nombre borra las fuentes viejas (la fuente de iconos completa pesaba 3,9 MB).
const FONT_CACHE = 'dev101x-fonts-v2';

const PRECACHE = [
  './',
  './index.html',
  './manifest.json',
  './css/tailwind.css?v=dev101x-v138',
  './css/app.css?v=dev101x-v138',
  './css/fonts.css?v=dev101x-v138',
  './assets/fonts/bricolage-grotesque-latin.woff2',
  './assets/fonts/dm-mono-400-latin.woff2',
  './assets/fonts/dm-mono-500-latin.woff2',
  './js/main.js?v=dev101x-v138',
  './js/identicon.js?v=dev101x-v138',
  './js/theme-boot.js?v=dev101x-v138',
  './js/lib/theme.js?v=dev101x-v138',
  './js/water-reveal.js?v=dev101x-v138',
  './js/config.js?v=dev101x-v138',
  './js/state.js?v=dev101x-v138',
  './js/router.js?v=dev101x-v138',
  './js/auth.js?v=dev101x-v138',
  './js/cloud.js?v=dev101x-v138',
  './js/progress.js?v=dev101x-v138',
  './js/lab.js?v=dev101x-v138',
  './js/content.js?v=dev101x-v138',
  './js/search.js?v=dev101x-v138',
  './js/ui.js?v=dev101x-v138',
  './js/lib/html.js?v=dev101x-v138',
  './js/lib/jwt.js?v=dev101x-v138',
  './js/lib/activity.js?v=dev101x-v138',
  './js/lib/badges.js?v=dev101x-v138',
  './js/lib/access.js?v=dev101x-v138',
  './js/lib/course-engine.js?v=dev101x-v138',
  './js/lib/course-focus.js?v=dev101x-v138',
  './js/lib/lab-shell.js?v=dev101x-v138',
  './js/lib/text-tools.js?v=dev101x-v138',
  './js/lib/suggest.js?v=dev101x-v138',
  './js/lib/upcoming.js?v=dev101x-v138',
  './js/lib/onboarding.js?v=dev101x-v138',
  './js/lib/public-courses.js?v=dev101x-v138',
  './js/lib/course-logos.js?v=dev101x-v138',
  './js/lib/course-cast.js?v=dev101x-v138',
  './js/lib/study.js?v=dev101x-v138',
  './js/lib/roadmap.js?v=dev101x-v138',
  './js/lib/ranks.js?v=dev101x-v138',
  './js/lib/display-name.js?v=dev101x-v138',
  './assets/logos/nmap-bn.png',
  './assets/logos/github.svg',
  './assets/logos/shodan-bn.png',
  './assets/google.png',
  './assets/logos/osint-huella.svg',
  './assets/logos/linux-bn.svg',
  './assets/logos/devsec-escudo.svg',
  './assets/logos/owasp-bn.svg',
  './assets/logos/redes-red.svg',
  './assets/logos/incidentes-lupa.svg',
  './assets/logos/webdef-candado.svg',
  './assets/logos/dorks-busqueda.svg',
  './assets/logos/ia-asistente.svg',
  './js/views/lesson-panel.js?v=dev101x-v138',
  './js/views/video-player.js?v=dev101x-v138',
  './js/views/course-aula.js?v=dev101x-v138',
  './js/views/net-lab.js?v=dev101x-v138',
  './js/lib/netsim.js?v=dev101x-v138',
  './js/views/resume.js?v=dev101x-v138',
  './js/views/messages.js?v=dev101x-v138',
  './js/views/rank-notice.js?v=dev101x-v138',
  './js/views/loader.js?v=dev101x-v138',
  './js/views/consent.js?v=dev101x-v138',
  './js/lib/view-cache.js?v=dev101x-v138',
  './js/lib/requests.js?v=dev101x-v138',
  './js/lib/networks.js?v=dev101x-v138',
  './js/lib/admin-list.js?v=dev101x-v138',
  './js/lib/cmd-history.js?v=dev101x-v138',
  './js/views/login.js?v=dev101x-v138',
  './js/views/courses.js?v=dev101x-v138',
  './js/views/roadmap.js?v=dev101x-v138',
  './js/views/aula.js?v=dev101x-v138',
  './js/views/perfil.js?v=dev101x-v138',
  './js/views/admin.js?v=dev101x-v138',
  './js/views/comunidad.js?v=dev101x-v138',
  './assets/icon-192.png',
  './assets/favicon.png',
  './assets/dev101x_identicon.svg',
  './assets/mimo-bg.webp'
];

const FONT_ORIGINS = ['https://fonts.googleapis.com', 'https://fonts.gstatic.com'];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(STATIC_CACHE)
      .then(cache => cache.addAll(PRECACHE.map(url => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== STATIC_CACHE && k !== FONT_CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function networkFirst(request) {
  const cache = await caches.open(STATIC_CACHE);
  try {
    // no-cache: pregunta al servidor aunque la caché HTTP tenga copia (responde 304 si no cambió).
    // Las navegaciones no admiten opciones en fetch(): esas van tal cual.
    const response = await fetch(request.mode === 'navigate' ? request : new Request(request, { cache: 'no-cache' }));
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch (e) {
    const cached = await cache.match(request);
    if (cached) return cached;
    if (request.mode === 'navigate') return (await cache.match('./index.html')) || Response.error();
    return Response.error();
  }
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok || response.type === 'opaque') cache.put(request, response.clone());
  return response;
}

// Responde con la copia guardada y la renueva por detrás; sin copia, espera a la red.
async function staleWhileRevalidate(event) {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(event.request);
  const fresh = fetch(event.request).then(response => {
    if (response.ok) cache.put(event.request, response.clone());
    return response;
  });
  if (!cached) return fresh;
  event.waitUntil(fresh.catch(() => {}));
  return cached;
}

// URL que no cambia de contenido: versión del despliegue en la query o hash en el nombre del archivo.
const isImmutable = url => url.searchParams.get('v') === VERSION || /-[0-9a-f]{8}\.\w+$/.test(url.pathname);

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  if (FONT_ORIGINS.includes(url.origin)) {
    event.respondWith(cacheFirst(request, FONT_CACHE));
    return;
  }
  if (url.origin !== self.location.origin) return;
  // Laboratorio Linux (decenas de MB): lo guarda la caché HTTP del navegador, no el service worker.
  if (url.pathname.startsWith('/lab-linux/')) return;
  // Videos: se piden por rangos (respuestas 206, que la caché no admite) y pesan varios MB.
  if (url.pathname.startsWith('/explicado/videos/') || url.pathname.endsWith('.mp4')) return;

  if (request.mode === 'navigate' || request.destination === 'document') {
    event.respondWith(networkFirst(request));
  } else if (isImmutable(url)) {
    event.respondWith(cacheFirst(request, STATIC_CACHE));
  } else {
    event.respondWith(staleWhileRevalidate(event));
  }
});
