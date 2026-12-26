import { code, ATACANTE } from './ayuda.js?v=dev101x-v126';

export default {
  id: 'a06-componentes-vulnerables',
  code: 'A06',
  title: 'Componentes vulnerables y desactualizados',
  blurb: 'Una librería vieja con un fallo público abre la puerta sin descubrir nada nuevo.',
  actors: [
    { id: 'u', icon: 'human', label: 'Cliente' },
    { id: 'app', icon: 'server', label: 'Tu aplicación' },
    { id: 'lib', icon: 'package', label: 'lodash 4.17.15' }
  ],
  steps: [
    {
      mode: 'vulnerable',
      title: 'Tu app usa piezas de terceros',
      text: 'Casi todo el software se construye con librerías ajenas. Tu aplicación usa lodash 4.17.15 y funciona bien desde hace años.',
      code: code('{l:dependencias}', '  lodash   {i:4.17.15}', '  express  4.21.2'),
      actors: {}
    },
    {
      mode: 'vulnerable',
      title: 'Se publica un fallo',
      text: 'Esa versión tiene fallos graves publicados con su identificador CVE. Los conoce todo el mundo, atacantes incluidos, y npm audit los avisa con gravedad alta.',
      code: code('{l:aviso de seguridad}', '{d:lodash <= 4.17.23  gravedad alta}'),
      actors: { lib: { icon: 'bug', tone: 'danger', badge: 'fallo publicado' } }
    },
    {
      mode: 'vulnerable',
      title: 'Nadie actualiza',
      text: 'El equipo no se entera del aviso, o lo deja para más adelante. La versión vieja sigue funcionando en producción.',
      code: code('{l:en producción}', '  lodash {d:4.17.15}'),
      actors: { lib: { icon: 'bug', tone: 'danger', badge: 'sigue en 4.17.15' }, app: { tone: 'danger' } }
    },
    {
      mode: 'vulnerable',
      title: 'El atacante lo encuentra',
      text: 'Hay herramientas que recorren internet probando fallos conocidos. Tu servidor aparece en la lista sin que nadie lo haya señalado.',
      code: code('{l:escaneo}', '{d:¿lodash 4.17.15?  sí}'),
      actors: { u: ATACANTE, lib: { icon: 'bug', tone: 'danger', badge: 'sigue en 4.17.15' } },
      packet: { from: 'u', to: 'app', label: 'busca lodash 4.17.15', tone: 'danger' }
    },
    {
      mode: 'vulnerable',
      title: 'Y lo aprovecha',
      text: 'Envía una petición preparada para ese fallo. No tuvo que descubrir nada: ya estaba publicado y solo había que aprovecharlo.',
      code: code('{d:POST /api  petición manipulada}', '{d:// aprovecha el fallo publicado}'),
      actors: { u: ATACANTE, app: { tone: 'danger', badge: 'comprometida' }, lib: { icon: 'bug', tone: 'danger' } },
      packet: { from: 'u', to: 'app', label: 'petición manipulada', tone: 'danger' }
    },
    {
      mode: 'safe',
      title: 'Mantener el inventario al día',
      text: 'Se mantiene un inventario de dependencias y se vigilan los avisos de forma automática. Cuando sale la versión corregida, se actualiza y se prueba.',
      code: code('npm audit', 'dependabot: {o:activado}', 'lodash  4.17.15 -> {o:4.18.1}'),
      actors: { lib: { icon: 'package', tone: 'ok', label: 'lodash 4.18.1', badge: 'al día' } }
    },
    {
      mode: 'safe',
      title: 'El mismo intento, ahora',
      text: 'La versión corregida ya no tiene ese fallo. La petición manipulada no hace nada y npm audit informa de 0 vulnerabilidades.',
      code: code('npm audit', '{o:found 0 vulnerabilities}'),
      actors: { u: { ...ATACANTE, badge: 'sin efecto' }, lib: { icon: 'package', tone: 'ok', label: 'lodash 4.18.1', badge: 'al día' } },
      packet: { from: 'app', to: 'u', label: 'sin efecto', tone: 'ok' }
    },
    {
      mode: 'safe',
      title: 'Qué recordar',
      text: 'No hace falta que el fallo sea tuyo para que te afecte: lo que ejecutas incluye todo lo que importas.',
      points: [
        'Conoce tus dependencias: guarda un inventario (SBOM).',
        'Automatiza avisos y actualizaciones (Dependabot, npm audit).',
        'Elimina librerías y funciones que no uses.',
        'Descarga solo de fuentes oficiales y comprueba su integridad.'
      ],
      code: [],
      actors: { lib: { icon: 'package', tone: 'ok', label: 'lodash 4.18.1' } }
    }
  ]
};
