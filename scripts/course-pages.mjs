/**
 * Genera una página estática por curso (/pentesting-nmap/, /git-github/) para que Google pueda
 * indexar cada curso por separado (las rutas #/… de la app no se indexan como páginas).
 *
 * Solo usa información pública: js/content.js (curso gratis) y scripts/course-pages.json
 * (ficha pública de los cursos de pago, la misma que muestra el catálogo).
 *
 * Uso: npm run pages   (release.mjs actualiza después la versión de los CSS)
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { COURSE, COURSE_OBJECTIVES, COURSE_VIDEO, LAB_STEPS } from '../js/content.js';
import { courseLogo } from '../js/lib/course-logos.js';
import { courseIcon } from '../js/lib/ranks.js';
import { castFigure } from '../js/lib/course-cast.js';

const ROOT = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const SITE = 'https://cursos.dev101x.online';
const PERSON = 'https://dev101x.online/#person';
const version = (readFileSync(join(ROOT, 'sw.js'), 'utf8').match(/dev101x-v\d+/) || ['dev101x-v1'])[0];
const { courses } = JSON.parse(readFileSync(join(ROOT, 'scripts/course-pages.json'), 'utf8'));

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const stripModule = t => String(t).replace(/^Módulo \d+:\s*/, '');

// La URL cambia solo cuando cambia el JPEG. Los enlaces compartidos pueden conservar
// la página en caché, pero la próxima lectura pedirá la portada nueva.
function socialImage(file) {
  const digest = createHash('sha256').update(readFileSync(join(ROOT, file))).digest('hex').slice(0, 12);
  return `${SITE}/${file}?v=${digest}`;
}

// Las páginas fijas se mantienen a mano. Sincroniza también sus referencias en JSON-LD.
for (const dir of ['', 'privacidad', 'terminos', 'cookies', 'explicado']) {
  const file = join(ROOT, dir, 'index.html');
  const html = readFileSync(file, 'utf8');
  const updated = html.replace(/https:\/\/cursos\.dev101x\.online\/(assets\/og(?:-image|\/[a-z0-9-]+)\.jpg)(?:\?v=[\da-f]+)?/g,
    (_, path) => socialImage(path));
  if (html !== updated) writeFileSync(file, updated);
}

function fromContentJs(meta) {
  return {
    ...meta,
    title: COURSE.title,
    category: COURSE.categoryLabel,
    duration: COURSE.duration,
    description: COURSE.description,
    objectives: COURSE_OBJECTIVES,
    modules: COURSE.syllabus.map(m => ({ title: m.module, lessons: m.lessons.length, lessonTitles: m.lessons.map(l => l.title) })),
    labs: LAB_STEPS.length,
    labTitles: LAB_STEPS.map(l => l.title),
    videoAuthor: COURSE_VIDEO.author
  };
}

function page(c, other) {
  const url = `${SITE}/${c.slug}/`;
  const logo = courseLogo(c.id) || c.logo;
  // Cada página tiene su propia vista previa (assets/og/<slug>.jpg, la genera e2e/og-cards.mjs)
  const cover = `assets/og/${c.slug}.jpg`;
  const img = socialImage(existsSync(join(ROOT, cover)) ? cover : 'assets/og-image.jpg');
  const imgAlt = `Dev101x · ${c.title}. Curso ${c.free ? 'gratis' : 'premium'} de ${c.duration.toLowerCase()}.`;
  const lessons = c.modules.reduce((n, m) => n + m.lessons, 0);
  const cta = c.free
    ? `<a href="/#/aula-interactiva/${esc(c.id)}" class="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-accent hover:bg-accent2 text-white text-sm font-semibold transition-colors"><span class="material-symbols-outlined text-[20px]" aria-hidden="true">play_arrow</span>Empezar gratis</a>`
    : `<a href="/#/explorar-cursos" class="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-accent hover:bg-accent2 text-white text-sm font-semibold transition-colors"><span class="material-symbols-outlined text-[20px]" aria-hidden="true">lock_open</span>Ver en el catálogo</a>
       <p class="text-xs text-muted">Curso de acceso total: entra con Google y pide acceso al administrador.</p>`;

  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Course',
        '@id': `${url}#course`,
        url,
        name: c.title,
        description: c.description,
        inLanguage: 'es',
        isAccessibleForFree: c.free,
        provider: { '@id': `${SITE}/#organization` },
        creator: { '@id': PERSON },
        image: img,
        teaches: c.objectives,
        syllabusSections: c.modules.map(m => ({ '@type': 'Syllabus', name: stripModule(m.title), description: `${m.lessons} ${m.lessons === 1 ? 'lección' : 'lecciones'}` })),
        hasCourseInstance: { '@type': 'CourseInstance', courseMode: 'Online', courseWorkload: c.workload },
        ...(c.free ? { offers: { '@type': 'Offer', category: 'Free', price: '0', priceCurrency: 'USD', availability: 'https://schema.org/InStock' } } : {})
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Dev101x Cursos', item: `${SITE}/` },
          { '@type': 'ListItem', position: 2, name: c.title, item: url }
        ]
      }
    ]
  };

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' https://static.cloudflareinsights.com; connect-src 'self' https://cloudflareinsights.com; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self'" />
  <meta name="referrer" content="strict-origin-when-cross-origin" />
  <!-- Generado por scripts/course-pages.mjs: no editar a mano -->
  <title>${esc(c.seoTitle)}</title>
  <meta name="description" content="${esc(c.seoDescription)}" />
  <meta name="author" content="Yared Henriquez (Dev101x)" />
  <meta name="robots" content="index, follow, max-image-preview:large" />
  <link rel="canonical" href="${url}" />
  <link rel="author" href="https://dev101x.online/" />
  <meta property="og:type" content="website" />
  <meta property="og:url" content="${url}" />
  <meta property="og:site_name" content="Dev101x Cursos" />
  <meta property="og:locale" content="es_ES" />
  <meta property="og:title" content="${esc(c.seoTitle)}" />
  <meta property="og:description" content="${esc(c.seoDescription)}" />
  <meta property="og:image" content="${img}" />
  <meta property="og:image:secure_url" content="${img}" />
  <meta property="og:image:type" content="image/jpeg" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="${esc(imgAlt)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:creator" content="@Devcop101" />
  <meta name="twitter:url" content="${url}" />
  <meta name="twitter:title" content="${esc(c.seoTitle)}" />
  <meta name="twitter:description" content="${esc(c.seoDescription)}" />
  <meta name="twitter:image" content="${img}" />
  <meta name="twitter:image:alt" content="${esc(imgAlt)}" />
  <script type="application/ld+json">${JSON.stringify(ld)}</script>
  <link rel="icon" type="image/png" sizes="32x32" href="/assets/favicon.png" />
  <link rel="apple-touch-icon" href="/assets/apple-touch-icon.png" />
  <meta name="theme-color" content="#005c38" />
  <link rel="preload" href="/assets/fonts/bricolage-grotesque-latin.woff2" as="font" type="font/woff2" crossorigin />
  <link rel="stylesheet" href="/css/fonts.css?v=${version}" />
  <!-- app.css va ANTES que Tailwind: aporta el modo oscuro (clase theme-dark) y, así, las utilidades de Tailwind siguen mandando sobre sus tamaños -->
  <link rel="stylesheet" href="/css/app.css?v=${version}" />
  <link rel="stylesheet" href="/css/tailwind.css?v=${version}" />
  <script src="/js/theme-boot.js?v=${version}"></script>
</head>
<body class="bg-bg font-sans text-ink antialiased min-h-screen">
  <div class="max-w-4xl mx-auto px-4 py-6 sm:py-8 flex flex-col gap-5">
    <header class="flex items-center justify-between gap-3">
      <a href="/" class="flex items-center gap-2.5 font-extrabold text-[17px]"><img src="/assets/icon-192.png" alt="" class="w-9 h-9 rounded-lg" /><span>Dev<em class="not-italic text-accent">101x</em> Cursos</span></a>
      <a href="/" class="inline-flex items-center h-9 px-4 rounded-full bg-white border border-line hover:border-accent/60 hover:text-accent text-sm font-semibold text-ink transition-colors">Entrar</a>
    </header>

    <nav aria-label="Ruta" class="text-[11px] font-mono text-muted"><a href="/" class="hover:text-accent">Cursos</a> / <span class="text-ink2">${esc(c.title)}</span></nav>

    <main class="flex flex-col gap-5">
      <section class="relative bg-surface rounded-3xl border border-line p-5 sm:p-8 flex flex-col gap-4">
        <div class="pj-fila">
        <div class="min-w-0 flex-1 flex flex-col gap-4">
        <div class="pj-fichas flex items-center gap-2.5 flex-wrap font-mono text-[11px] font-medium">
          <span class="w-9 h-9 rounded-lg bg-term inline-flex items-center justify-center shrink-0" aria-hidden="true">
            ${logo ? `<img src="/${esc(logo)}" alt="" width="22" height="22" class="object-contain" />` : `<span class="material-symbols-outlined text-white text-[20px]">${esc(courseIcon(c.id))}</span>`}
          </span>
          <span class="text-accent tracking-wide">${esc(c.category)}</span>
          <span class="px-2 py-0.5 rounded-md ${c.free ? 'bg-emerald-50 text-accent border border-emerald-200' : 'bg-amber-50 text-amber-900 border border-amber-200'}">${c.free ? 'GRATIS' : 'PREMIUM'}</span>
        </div>
        <h1 class="text-[30px] sm:text-[42px] leading-[1.08] font-bold tracking-[-0.04em] text-balance break-words">${esc(c.title)}</h1>
        <p class="text-[15px] sm:text-base text-ink2 leading-relaxed max-w-2xl text-pretty">${esc(c.description)}</p>
        </div>
        ${castFigure(c.id, 'cabecera')}
        </div>
        <p class="text-xs font-mono text-muted border-t border-line/70 pt-4 leading-relaxed">${esc(String(c.duration).toLowerCase())} · ${lessons} lecciones · ${c.labs} laboratorios · en español</p>
        <div class="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 pt-1">${cta}</div>
      </section>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
        <section class="bg-surface rounded-2xl border border-line p-5 sm:p-6 flex flex-col gap-3">
          <h2 class="text-lg font-semibold tracking-tight">Qué aprenderás</h2>
          <ul class="flex flex-col gap-3 text-sm text-ink2">
            ${c.objectives.map(o => `<li class="flex gap-2"><span class="material-symbols-outlined text-[16px] text-accent mt-px shrink-0" aria-hidden="true">check_circle</span><span>${esc(o)}</span></li>`).join('\n            ')}
          </ul>
        </section>
        <section class="bg-surface rounded-2xl border border-line p-5 sm:p-6 flex flex-col gap-3">
          <h2 class="text-lg font-semibold tracking-tight">Cómo se aprende</h2>
          <ul class="flex flex-col gap-3 text-sm text-ink2">
            <li class="flex gap-2"><span class="material-symbols-outlined text-[16px] text-accent mt-px shrink-0" aria-hidden="true">terminal</span><span>${esc(c.practice || 'Practicas cada comando en una terminal simulada dentro del navegador, sin instalar nada.')}</span></li>
            <li class="flex gap-2"><span class="material-symbols-outlined text-[16px] text-accent mt-px shrink-0" aria-hidden="true">quiz</span><span>Cada lección termina con una pregunta; el curso cierra con un reto final.</span></li>
            <li class="flex gap-2"><span class="material-symbols-outlined text-[16px] text-accent mt-px shrink-0" aria-hidden="true">science</span><span>${c.labs} laboratorios${c.labTitles ? `: ${esc(c.labTitles.map(t => t.charAt(0).toLowerCase() + t.slice(1)).join(', '))}` : ''}.</span></li>${c.videoAuthor ? `<li class="flex gap-2"><span class="material-symbols-outlined text-[16px] text-rose-500 mt-px shrink-0" aria-hidden="true">smart_display</span><span>Video de apoyo en español de ${esc(c.videoAuthor)}, disponible en el aula.</span></li>` : ''}
          </ul>
        </section>
      </div>

      <section class="bg-surface rounded-2xl border border-line p-5 sm:p-6 flex flex-col gap-3">
        <h2 class="text-lg font-semibold tracking-tight">Temario</h2>
        <ol class="flex flex-col divide-y divide-line/70">
          ${c.modules.map((m, i) => `<li class="py-3 flex flex-col gap-1.5">
            <div class="flex items-center justify-between gap-3">
              <span class="flex items-center gap-2.5 min-w-0"><span class="font-mono text-muted text-sm">${i + 1}.</span><span class="font-semibold text-[14px]">${esc(stripModule(m.title))}</span></span>
              <span class="text-[11px] text-muted shrink-0">${m.lessons} ${m.lessons === 1 ? 'lección' : 'lecciones'}</span>
            </div>${m.lessonTitles ? `
            <ul class="pl-7 flex flex-col gap-0.5 text-[12px] text-ink2">${m.lessonTitles.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
          </li>`).join('\n          ')}
        </ol>
      </section>

${c.related ? `<section class="bg-surface rounded-2xl border border-line p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p class="text-[13px] text-ink2"><span class="font-semibold text-ink">${esc(c.related.title)}.</span> ${esc(c.related.text)}</p>
        <a href="${esc(c.related.href)}" class="inline-flex items-center gap-2 h-10 px-4 rounded-xl border border-line bg-surface hover:border-accent/60 hover:text-accent text-sm font-semibold transition-colors shrink-0"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">play_circle</span>Ver los videos</a>
      </section>

      ` : ''}      <section class="ny-fila bg-surface rounded-2xl border border-line p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p class="text-[13px] text-ink2">También te puede interesar: <a href="/${esc(other.slug)}/" class="font-semibold text-accent hover:underline">${esc(other.title)}</a> <span class="text-muted">(${other.free ? 'gratis' : 'premium'})</span></p>
        <span class="ny ny-cohete ny-ruta" aria-hidden="true"></span>
        <a href="/" class="self-start sm:self-auto text-[13px] font-semibold text-ink hover:text-accent shrink-0">Ver la ruta de cursos →</a>
      </section>
    </main>

    <footer class="flex flex-col sm:flex-row items-center justify-between gap-3 px-1 pt-2 pb-4 text-[12px] text-muted">
      <p>Cursos creados por <a href="https://dev101x.online/" rel="author noopener" class="font-semibold text-ink2 hover:text-accent">Yared Henriquez</a></p>
      <nav class="flex flex-wrap justify-center gap-x-5 gap-y-1.5" aria-label="Pie de página">
        <a href="/explicado/" class="hover:text-accent">Videos OWASP</a>
        <a href="https://github.com/DevCop95" rel="me noopener" class="hover:text-accent">GitHub</a>
        <a href="/terminos/" class="hover:text-accent">Términos</a>
        <a href="/privacidad/" class="hover:text-accent">Privacidad</a>
        <a href="/cookies/" class="hover:text-accent">Cookies</a>
      </nav>
    </footer>
  </div>
</body>
</html>
`;
}

const list = courses.filter(c => c.published !== false).map(c => (c.source === 'content.js' ? fromContentJs(c) : c));
list.forEach((c, i) => {
  const other = list[(i + 1) % list.length];
  mkdirSync(join(ROOT, c.slug), { recursive: true });
  writeFileSync(join(ROOT, c.slug, 'index.html'), page(c, other));
  console.log(`/${c.slug}/ generada`);
});

// Datos públicos de los cursos para la portada (catálogo). Mismo origen que las páginas de arriba:
// al añadir un curso a course-pages.json aparece solo. Nada de contenido de pago.
const cards = list.map(c => ({
  id: c.id,
  slug: c.slug,
  title: c.title,
  short: c.short || String(c.title).split(":")[0],
  category: c.category || '',
  duration: c.duration || '',
  lessons: (c.modules || []).reduce((n, m) => n + (Number(m.lessons) || 0), 0),
  labs: Number(c.labs) || 0,
  free: Boolean(c.free),
  logo: c.logo || '',
  pitch: c.pitch || ''
}));
writeFileSync(join(ROOT, 'js/lib/public-courses.js'),
  `// Generado por scripts/course-pages.mjs (npm run pages) desde scripts/course-pages.json. No editar a mano.\n` +
  `export const PUBLIC_COURSES = ${JSON.stringify(cards, null, 2)};\n`);
console.log('js/lib/public-courses.js generado');
