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

/** Figura decorativa del curso. lugar: 'cabecera' (página pública) o 'aula'. */
export const castFigure = (id, lugar) => (COURSE_CAST[id] ? `<span class="pj pj-${COURSE_CAST[id]} pj-${lugar}" aria-hidden="true"></span>` : '');
