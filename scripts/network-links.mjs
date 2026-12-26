/**
 * Genera el enlace corto de cada red social (/tiktok/, /instagram/…; lista en js/lib/networks.js).
 *
 * Son páginas sin JavaScript que llevan a la portada con ?red=<id>. Copian los datos de la portada para la tarjeta que
 * enseñan las redes al pegar el enlace. No van en el sitemap y los buscadores no las indexan (noindex).
 *
 * Uso: npm run pages
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { NETWORKS, SITE_HOST } from '../js/lib/networks.js';

const ROOT = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const home = readFileSync(join(ROOT, 'index.html'), 'utf8');
const cards = [...home.matchAll(/<meta (?:property="og:|name="twitter:)[^>]+>/g)].map(m => m[0]);
if (cards.length < 10) throw new Error('No se encontraron los datos de la tarjeta en index.html');
const description = home.match(/<meta name="description" content="([^"]+)"/)[1];

for (const { id } of NETWORKS) {
  const url = `https://${SITE_HOST}/${id}/`;
  const meta = cards.map(tag => (/og:url|twitter:url/.test(tag) ? tag.replace(/content="[^"]*"/, `content="${url}"`) : tag));
  mkdirSync(join(ROOT, id), { recursive: true });
  writeFileSync(join(ROOT, id, 'index.html'), `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; base-uri 'none'; form-action 'none'" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta http-equiv="refresh" content="0; url=/?red=${id}" />
  <title>Dev101x | Cursos de ciberseguridad</title>
  <meta name="description" content="${description}" />
  <meta name="robots" content="noindex" />
  <link rel="icon" type="image/png" href="/assets/favicon.png" />
  ${meta.join('\n  ')}
  <style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#f3f0ea;color:#0c0d0e;font:16px system-ui,sans-serif}a{color:inherit}</style>
</head>
<body>
  <p><a href="/?red=${id}">Entrar a Dev101x Cursos</a></p>
</body>
</html>
`);
}
console.log(`Enlaces por red: ${NETWORKS.map(n => `/${n.id}/`).join(' ')}`);
