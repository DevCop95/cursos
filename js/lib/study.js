import { esc } from './html.js?v=dev101x-v138';

// Conceptos comunes. Las ayudas específicas de cada curso se reciben con su contenido.
const terms = {
  Terminal: 'Ventana donde escribes órdenes y lees lo que responde el sistema.',
  Comando: 'Instrucción escrita que ejecutas al pulsar Enter.',
  Ruta: 'Dirección de un archivo o carpeta. Puede partir de la raíz o de la carpeta actual.',
  Directorio: 'Otro nombre para una carpeta.',
  Shell: 'Programa que interpreta las órdenes de la terminal.',
  Permisos: 'Reglas que indican quién puede leer, modificar o ejecutar un recurso.',
  UID: 'Número que identifica a un usuario en Linux.',
  GID: 'Número que identifica a un grupo en Linux.',
  PID: 'Número asignado a un proceso mientras se ejecuta.',
  Proceso: 'Programa en ejecución, con su propio identificador.',
  Cron: 'Servicio que ejecuta tareas en horarios programados.',
  Log: 'Registro de sucesos que ayuda a reconstruir qué pasó y cuándo.',
  IP: 'Dirección que identifica una interfaz dentro de una red.',
  DNS: 'Sistema que relaciona nombres de dominio con datos como direcciones IP.',
  Router: 'Equipo que envía tráfico de una red a otra.',
  Puerto: 'Número que distingue servicios que usan una misma dirección y protocolo.',
  TCP: 'Protocolo que establece una conexión y entrega datos en orden.',
  UDP: 'Protocolo que envía mensajes sin garantizar su llegada ni su orden.',
  HTTP: 'Protocolo de peticiones y respuestas entre un cliente y un servidor web.',
  HTTPS: 'HTTP protegido mediante una conexión cifrada con TLS.',
  TLS: 'Protocolo que protege los datos en tránsito y permite autenticar al servidor.',
  Certificado: 'Documento digital que vincula una identidad a una clave pública.',
  URL: 'Dirección de un recurso, como una página web.',
  Cabecera: 'Campo que aporta información adicional sobre una petición o respuesta.',
  Cookie: 'Dato que el navegador guarda y puede enviar con las siguientes peticiones.',
  CSP: 'Política que limita, entre otras cosas, desde dónde se pueden cargar recursos web.',
  API: 'Interfaz que permite a dos programas intercambiar datos o solicitar acciones.',
  Git: 'Herramienta que conserva el historial de cambios de un proyecto.',
  Repositorio: 'Proyecto con archivos y un historial de versiones.',
  Commit: 'Versión guardada de un proyecto en Git con un mensaje que describe el cambio.',
  Rama: 'Línea de trabajo que permite modificar un proyecto de forma independiente.',
  SSH: 'Protocolo de comunicación cifrada para acceder a otro equipo de forma segura.',
  Hash: 'Huella calculada a partir de unos datos. Sirve para comparar copias.',
  OSINT: 'Análisis de información pública con un propósito definido y respetando la privacidad.',
  Metadatos: 'Datos sobre un archivo, por ejemplo su fecha de creación.',
  Alcance: 'Límites de una actividad autorizada, como sistemas, acciones y fechas permitidos.',
  Evidencia: 'Dato verificable que respalda una conclusión.',
  SQL: 'Lenguaje para consultar y gestionar datos organizados en tablas.',
  Token: 'Dato que una aplicación puede usar para representar una autorización o una sesión.',
  IA: 'Inteligencia artificial. En este curso se estudian sistemas que procesan o generan contenido.',
  Modelo: 'Sistema entrenado con datos que produce resultados a partir de una entrada.',
  Prompt: 'Texto o instrucciones que recibe un modelo de inteligencia artificial.',
  CLI: 'Interfaz que permite manejar un programa escribiendo comandos.',
  Host: 'Equipo conectado a una red.',
  Servidor: 'Programa o equipo que atiende peticiones de otros clientes.'
};

const dictionary = Object.entries(terms).sort(([a], [b]) => a.localeCompare(b, 'es'))
  .map(([term, definition]) => ({
    term, definition, match: new RegExp('(?:^|[^\\p{L}\\d])' + term + '(?:es|s)?(?![\\p{L}\\d])', 'iu')
  }));
const panel = 'rounded-xl border border-line bg-bg/60 text-[13px] leading-relaxed text-ink2';
const summary = 'cursor-pointer p-3 text-xs font-semibold text-accent';
const entry = ({ term, definition }) => `<div><dt class="inline font-bold text-ink">${term}</dt> <dd class="inline">${definition}</dd></div>`;
const list = items => `<dl class="flex flex-col gap-2 px-3 pb-3">${items.map(entry).join('')}</dl>`;

export function glossaryHtml(lesson, quiz) {
  const text = [lesson.title, lesson.objective, lesson.summary, quiz?.question].join(' ');
  const here = dictionary.filter(item => item.match.test(text));
  const more = dictionary.filter(item => !here.includes(item));
  return `<details class="${panel}" data-glossary>
    <summary class="${summary}">Glosario${here.length ? ' · ' + here.slice(0, 4).map(t => t.term).join(', ') + (here.length > 4 ? '…' : '') : ''}</summary>
    ${here.length ? list(here) + '<details><summary class="' + summary + '">Ver los demás términos</summary>' + list(more) + '</details>' : list(more)}
  </details>`;
}

export function practiceHelp(aid) {
  if (!aid?.example || !aid.mistake) return '';
  return `<details class="${panel}" data-practice-help>
    <summary class="${summary}">Qué deberías ver y qué revisar si falla</summary>
    <p class="px-3 pb-2">${esc(aid.example)}</p>
    <p class="px-3 pb-3"><strong class="text-ink">Si te atascas</strong> · ${esc(aid.mistake)}</p>
  </details>`;
}

// Cada repaso se abre en la última lección ordinaria. No consume intentos ni modifica el progreso.
export function recapHtml(syllabus, id, study, quizzes) {
  const lessons = syllabus.find(m => m.lessons.some(l => l.id === id))?.lessons.filter(l => !l.afterAll);
  if (!lessons || lessons.at(-1)?.id !== id) return '';
  const cards = lessons.map(l => {
    const why = study?.[l.id]?.why;
    const question = quizzes?.[l.id]?.question;
    if (!why || !question) return '';
    return `<details class="px-3 pb-3"><summary class="cursor-pointer font-semibold text-ink">${esc(question)}</summary>
      <p class="mt-1">${esc(why)}</p></details>`;
  }).join('');
  return cards ? `<details class="${panel}" data-recap><summary class="${summary}">Repaso del módulo</summary>
    <p class="px-3 pb-3">Intenta responder de memoria. Abre cada pregunta para repasar la idea sin gastar intentos.</p>${cards}</details>` : '';
}

export function wrongFeedback(remaining, aid, choice, final = false) {
  const count = remaining === 0 ? 'Sin intentos. Vuelve en unos minutos.'
    : remaining === 1 ? 'Te queda 1 intento.'
    : Number.isInteger(remaining) ? `Te quedan ${remaining} intentos.` : 'Revisa la lección antes de reintentar.';
  const why = final ? 'Revisa qué dato pide la pregunta y su formato. Envía solo ese dato, sin el comando ni su etiqueta.'
    : aid?.choices?.[choice] || aid?.why || 'Compara lo que pide la pregunta con el resultado de la práctica.';
  return `Incorrecto. ${why} ${count}`;
}
