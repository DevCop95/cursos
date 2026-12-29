/**
 * Personaje que recibe en la cabecera de cada curso: en su página pública y en el aula.
 * Son láminas animadas de 6 x 4 poses (assets/elenco/); el tamaño y el movimiento están en css/app.css (.pj).
 * Un curso que no esté aquí se ve igual, sin personaje.
 */
export const COURSE_CAST = {
  'pentesting-101': 'cero',
  'git-github-101': 'mai',
  'shodan-101': 'nico',
  'osint-101': 'pescador',
  'linux-101': 'lucho',
  'devsec-101': 'regina',
  'webhacking-101': 'cero',
  'redes-101': 'tono',
  'webdef-101': 'pardo',
  'ia-101': 'devia',
  'incidentes-101': 'vera',
  'dorks-101': 'devia'
};

/** Objeto de cada curso, de pie en la última tarjeta de su página pública. */
export const COURSE_THING = {
  'pentesting-101': 'servidor',
  'git-github-101': 'nube',
  'shodan-101': 'camara',
  'osint-101': 'correo',
  'linux-101': 'pinguino',
  'devsec-101': 'escudo',
  'webhacking-101': 'candado',
  'redes-101': 'router',
  'webdef-101': 'cortafuegos',
  'ia-101': 'bot',
  'incidentes-101': 'virus',
  'dorks-101': 'celular'
};
export const thingFigure = id => (COURSE_THING[id] ? `<span class="cosa cosa-${COURSE_THING[id]} cosa-ruta" aria-hidden="true"></span>` : '');

/** Busto quieto del personaje, asomado en la cabecera oscura de la tarjeta de un curso. anillo: deja sitio al progreso. */
export const bustSrc = id => (COURSE_CAST[id] ? `assets/elenco/busto-${COURSE_CAST[id]}.webp` : '');
export const courseBust = (id, anillo = false) => (COURSE_CAST[id] ? `<img src="${bustSrc(id)}" alt="" width="264" height="240" loading="lazy" decoding="async" class="busto busto-${COURSE_CAST[id]}${anillo ? ' busto-anillo' : ''}" />` : '');

/** Figura decorativa del curso. lugar: 'cabecera' (página pública) o 'aula'. */
export const castFigure = (id, lugar) => (COURSE_CAST[id] ? `<span class="pj pj-${COURSE_CAST[id]} pj-${lugar}" aria-hidden="true"></span>` : '');

/** El personaje del aula da un salto al completar algo. */
export function castCheer() {
  const el = document.querySelector('.pj-aula');
  if (!el) return;
  el.classList.remove('pj-salta');
  void el.offsetWidth; // vuelve a empezar aunque el salto anterior no haya terminado
  el.classList.add('pj-salta');
}

/** Respuesta equivocada: el aviso con el pato de goma al lado (al que se le explica el problema en voz alta). */
export function showWrongAnswer(out, message) {
  out.className = 'text-[13px] leading-relaxed text-ink flex items-start gap-2 rounded-xl bg-bg p-3 break-words';
  out.textContent = message;
  const duck = document.createElement('span');
  duck.className = 'cosa cosa-pato cosa-mini shrink-0';
  duck.setAttribute('aria-hidden', 'true');
  out.prepend(duck);
}
