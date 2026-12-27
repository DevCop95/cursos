// Generado por scripts/video-hub.mjs (npm run pages) a partir de escenas/. No editar a mano.
export const VIDEOS = [
 {
  "id": "a01-control-acceso",
  "code": "A01",
  "title": "Control de acceso roto",
  "blurb": "Cambiar un número en la dirección basta para leer la factura de otra persona.",
  "steps": [
   {
    "title": "Una página con facturas",
    "text": "Mai consulta sus facturas en una web. La dirección de cada una lleva su número: la factura 5 está en /factura/5."
   },
   {
    "title": "La aplicación la entrega",
    "text": "La aplicación busca la factura 5 y se la enseña a Mai. Hasta aquí, todo normal."
   },
   {
    "title": "Alguien cambia el número",
    "text": "La dirección se puede editar a mano. Un usuario cambia el 5 por un 6 y pide la factura de otra persona."
   },
   {
    "title": "Nadie pregunta de quién es",
    "text": "La aplicación comprueba que hay una sesión iniciada, pero no que la factura pertenezca a quien la pide. Busca la 6 y ya."
   },
   {
    "title": "Entrega datos ajenos",
    "text": "La factura 6 es de otro cliente y la aplicación se la entrega. Esto se llama IDOR: referencia directa e insegura a un objeto. Probando números se puede recorrer toda la base."
   },
   {
    "title": "La defensa: comprobar el dueño",
    "text": "En cada petición el servidor comprueba que el recurso pertenece al usuario de la sesión. Tener sesión no basta: hay que tener permiso sobre ese dato."
   },
   {
    "title": "El mismo intento, ahora",
    "text": "El mismo cambio de 5 a 6 ahora termina en un 403 (prohibido). La factura existe, pero no es de quien la pide, y no se entrega."
   },
   {
    "title": "Qué recordar",
    "text": "El control de acceso falla cuando el servidor da por bueno lo que pide el cliente.",
    "points": [
     "Deniega por defecto y permite solo lo necesario.",
     "Comprueba el permiso en el servidor, en cada petición.",
     "Los identificadores difíciles de adivinar ayudan, pero no sustituyen al control.",
     "Registra los accesos denegados: avisan de que alguien está probando."
    ]
   }
  ]
 },
 {
  "id": "a02-fallos-criptograficos",
  "code": "A02",
  "title": "Fallos criptográficos",
  "blurb": "Una clave que viaja sin cifrar la lee quien esté en la misma red.",
  "steps": [
   {
    "title": "Un login por HTTP",
    "text": "Una web antigua envía el formulario de acceso por HTTP, sin cifrar. Todo lo que viaja es texto legible."
   },
   {
    "title": "El mensaje cruza la red",
    "text": "Mai está en el Wi-Fi de una cafetería. El mensaje pasa por esa red antes de llegar al servidor, y cualquiera conectado a ella puede ver los paquetes."
   },
   {
    "title": "Alguien escucha",
    "text": "Con una herramienta de captura de tráfico, otra persona de la misma red lee el usuario y la clave tal cual. No ha hackeado nada: el mensaje iba en abierto."
   },
   {
    "title": "Y guardada en claro",
    "text": "En el servidor la clave se guardó también como texto plano. Si alguien roba la base de datos, se lleva las claves de todos, listas para usar."
   },
   {
    "title": "HTTPS cifra el camino",
    "text": "Con HTTPS (TLS) el mensaje se cifra antes de salir del equipo. Quien escucha en la red solo ve datos ininteligibles."
   },
   {
    "title": "Guardar solo un hash",
    "text": "Las contraseñas se guardan con un hash lento (argon2, bcrypt) y un valor al azar distinto para cada una. No se pueden deshacer: solo se comparan con lo que escribe el usuario."
   },
   {
    "title": "Qué recordar",
    "text": "Los fallos criptográficos son cifrar mal, o no cifrar, datos que lo necesitan.",
    "points": [
     "Usa HTTPS en todo el sitio y activa HSTS.",
     "Cifra los datos sensibles también en reposo.",
     "Guarda las contraseñas con un hash lento, nunca en texto.",
     "No inventes tu propio algoritmo: usa bibliotecas probadas."
    ]
   }
  ]
 },
 {
  "id": "a03-inyeccion",
  "code": "A03",
  "title": "Inyección",
  "blurb": "Un formulario de acceso acaba entregando toda la tabla de usuarios.",
  "steps": [
   {
    "title": "El formulario de acceso",
    "text": "Una web tiene un formulario de acceso. Para comprobar al usuario, la aplicación construye una consulta SQL pegando, tal cual, lo que se escribe en el formulario."
   },
   {
    "title": "Un acceso normal",
    "text": "Mai escribe su nombre y su clave. Los valores caen entre las comillas y la consulta hace lo esperado: buscar a Mai. La base de datos devuelve una fila y Mai entra."
   },
   {
    "title": "Alguien escribe otra cosa",
    "text": "Un atacante no escribe un nombre: escribe fragmentos de SQL. Una comilla, la palabra OR y dos guiones. Para el formulario sigue siendo solo texto."
   },
   {
    "title": "El texto se pega en la consulta",
    "text": "La primera comilla cierra el texto del nombre. OR '1'='1' es siempre verdadero, y -- convierte en comentario todo lo que sigue, incluida la comprobación de la clave."
   },
   {
    "title": "La base de datos obedece",
    "text": "Para la base de datos la consulta es válida: la condición se cumple en todas las filas y devuelve la tabla entera. No sabe qué parte escribió el programador y cuál el atacante."
   },
   {
    "title": "Acceso sin clave",
    "text": "La aplicación recibe filas y da el acceso por bueno. Suele abrir la sesión con la primera fila, que a menudo es una cuenta de administración. El atacante entró sin conocer ninguna clave."
   },
   {
    "title": "La defensa: consultas parametrizadas",
    "text": "La solución es separar el código de los datos. La consulta viaja con huecos (?) y los valores van aparte. El motor los trata siempre como datos, nunca como SQL."
   },
   {
    "title": "El mismo ataque, ahora",
    "text": "El atacante escribe exactamente lo mismo. Pero la consulta ya está fijada: el texto viaja en un canal aparte y no puede cerrar comillas ni añadir condiciones."
   },
   {
    "title": "Acceso denegado",
    "text": "Ningún usuario se llama literalmente ' OR '1'='1' --. La base de datos devuelve 0 filas y la aplicación deniega el acceso. El ataque se queda en texto inofensivo."
   },
   {
    "title": "Qué recordar",
    "text": "La inyección ocurre cuando los datos del usuario se mezclan con el código de la consulta.",
    "points": [
     "Parametriza siempre las consultas; es la defensa principal.",
     "Valida la entrada, pero no confíes solo en eso.",
     "Da a la cuenta de la base de datos solo los permisos que necesita.",
     "No muestres al usuario los errores SQL."
    ]
   }
  ]
 },
 {
  "id": "a04-diseno-inseguro",
  "code": "A04",
  "title": "Diseño inseguro",
  "blurb": "No hay un fallo de código: la tienda confía en el precio que manda el navegador.",
  "steps": [
   {
    "title": "Una tienda con carrito",
    "text": "Una tienda online vende un curso de 120.000 pesos. Al pulsar Comprar, el navegador envía el pedido a la tienda."
   },
   {
    "title": "El diseño confía en el cliente",
    "text": "El problema no es un error de programación, es una decisión de diseño: la tienda acepta el precio que le llega en el pedido en lugar de consultarlo en su catálogo."
   },
   {
    "title": "Alguien edita el pedido",
    "text": "Cualquiera puede modificar lo que envía su navegador con las herramientas de desarrollo. El comprador cambia 120.000 por 1 antes de enviar."
   },
   {
    "title": "La tienda lo acepta",
    "text": "La tienda no ve nada raro y guarda el pedido por un peso. Ninguna validación falló: simplemente nadie pensó en este caso al diseñar el flujo."
   },
   {
    "title": "Rediseñar: manda el servidor",
    "text": "El servidor ignora cualquier precio recibido y lo toma de su catálogo. El navegador solo dice qué producto y cuántas unidades; lo demás se calcula en el servidor."
   },
   {
    "title": "El mismo intento, ahora",
    "text": "El comprador sigue enviando precio 1, pero la tienda lo descarta y cobra 120.000.000.000.000. Lo que el cliente controla ya no puede cambiar lo que importa."
   },
   {
    "title": "Qué recordar",
    "text": "El diseño inseguro se evita pensando en el abuso antes de escribir código, no corrigiendo errores después.",
    "points": [
     "Haz modelado de amenazas al diseñar cada función.",
     "Escribe casos de abuso, no solo casos de uso.",
     "No confíes en nada que controle el cliente: precios, descuentos, roles.",
     "Pon límites en el servidor: cantidades, cupones, intentos."
    ]
   }
  ]
 },
 {
  "id": "a05-mala-configuracion",
  "code": "A05",
  "title": "Configuración de seguridad incorrecta",
  "blurb": "Un servidor con la configuración de fábrica deja el panel de administración abierto.",
  "steps": [
   {
    "title": "Un servidor recién instalado",
    "text": "Se publica un servidor con la configuración de fábrica. Funciona, así que nadie la revisa. Y esa configuración está pensada para que sea fácil de probar, no para estar en internet."
   },
   {
    "title": "Alguien busca el panel",
    "text": "Un atacante prueba direcciones habituales de paneles de administración, como /admin. Es rutina: hay programas que lo hacen solos en miles de sitios."
   },
   {
    "title": "El panel responde a todo el mundo",
    "text": "El panel de administración está abierto a internet. No hacía falta que fuera público: solo lo usan unas pocas personas del equipo."
   },
   {
    "title": "Credenciales de fábrica",
    "text": "El atacante prueba el usuario y la clave por defecto, que están publicados en los manuales del producto. Funciona."
   },
   {
    "title": "Dentro, y con pistas de sobra",
    "text": "Entra como administrador. Además, el modo debug enseña errores con rutas y versiones internas, y el listado de carpetas deja ver archivos que no debían verse."
   },
   {
    "title": "Endurecer la configuración",
    "text": "Antes de publicar se revisa y se endurece: credenciales propias y largas, debug apagado, sin listado de carpetas y el panel accesible solo desde la red del equipo."
   },
   {
    "title": "El mismo intento, ahora",
    "text": "La petición a /admin desde internet recibe un 403. El panel sigue existiendo, pero ya no es alcanzable por quien no debería."
   },
   {
    "title": "Qué recordar",
    "text": "Las configuraciones por defecto casi nunca son seguras. La seguridad empieza antes de publicar.",
    "points": [
     "Cambia o elimina las cuentas y claves por defecto.",
     "Desactiva lo que no uses: puertos, módulos, páginas de ejemplo, debug.",
     "Revisa la configuración con listas de comprobación y automatízala.",
     "Mantén los mismos ajustes en todos los entornos y revísalos con regularidad."
    ]
   }
  ]
 },
 {
  "id": "a06-componentes-vulnerables",
  "code": "A06",
  "title": "Componentes vulnerables y desactualizados",
  "blurb": "Una librería vieja con un fallo público abre la puerta sin descubrir nada nuevo.",
  "steps": [
   {
    "title": "Tu app usa piezas de terceros",
    "text": "Casi todo el software se construye con librerías ajenas. Tu aplicación usa lodash 4.17.15 y funciona bien desde hace años."
   },
   {
    "title": "Se publica un fallo",
    "text": "Esa versión tiene fallos graves publicados con su identificador CVE. Los conoce todo el mundo, atacantes incluidos, y npm audit los avisa con gravedad alta."
   },
   {
    "title": "Nadie actualiza",
    "text": "El equipo no se entera del aviso, o lo deja para más adelante. La versión vieja sigue funcionando en producción."
   },
   {
    "title": "El atacante lo encuentra",
    "text": "Hay herramientas que recorren internet probando fallos conocidos. Tu servidor aparece en la lista sin que nadie lo haya señalado."
   },
   {
    "title": "Y lo aprovecha",
    "text": "Envía una petición preparada para ese fallo. No tuvo que descubrir nada: ya estaba publicado y solo había que aprovecharlo."
   },
   {
    "title": "Mantener el inventario al día",
    "text": "Se mantiene un inventario de dependencias y se vigilan los avisos de forma automática. Cuando sale la versión corregida, se actualiza y se prueba."
   },
   {
    "title": "El mismo intento, ahora",
    "text": "La versión corregida ya no tiene ese fallo. La petición manipulada no hace nada y npm audit informa de 0 vulnerabilidades."
   },
   {
    "title": "Qué recordar",
    "text": "No hace falta que el fallo sea tuyo para que te afecte: lo que ejecutas incluye todo lo que importas.",
    "points": [
     "Conoce tus dependencias: guarda un inventario (SBOM).",
     "Automatiza avisos y actualizaciones (Dependabot, npm audit).",
     "Elimina librerías y funciones que no uses.",
     "Descarga solo de fuentes oficiales y comprueba su integridad."
    ]
   }
  ]
 },
 {
  "id": "a07-fallos-autenticacion",
  "code": "A07",
  "title": "Fallos de identificación y autenticación",
  "blurb": "Un login sin límites cae ante una lista de contraseñas comunes.",
  "steps": [
   {
    "title": "Un login sin límites",
    "text": "Un formulario de acceso permite probar contraseñas todas las veces que se quiera y acepta claves muy débiles, como 123456."
   },
   {
    "title": "Una lista de contraseñas comunes",
    "text": "El atacante tiene una lista con las contraseñas más usadas y un programa que las prueba una detrás de otra contra la cuenta de administración."
   },
   {
    "title": "Fallo tras fallo",
    "text": "Fallo. Otro fallo. Para el servidor son intentos normales: no hay bloqueo, ni retraso, ni aviso. El programa sigue probando y puede hacerlo toda la noche."
   },
   {
    "title": "Acierta",
    "text": "En el video acierta al séptimo intento: la clave era admin123. Lo mismo funciona con claves filtradas de otras webs, porque mucha gente repite contraseña (credential stuffing)."
   },
   {
    "title": "La defensa: límites y segundo factor",
    "text": "Se limitan los intentos y se bloquea temporalmente la cuenta, se exige una contraseña larga que no esté en listas filtradas y se añade un segundo factor (MFA)."
   },
   {
    "title": "El mismo ataque, ahora",
    "text": "Al quinto fallo la cuenta se bloquea y se avisa. Y aunque el atacante acertara la clave, le faltaría el segundo factor."
   },
   {
    "title": "Qué recordar",
    "text": "La autenticación falla cuando es fácil adivinar, repetir o saltarse la identidad de alguien.",
    "points": [
     "Limita y retrasa los intentos de acceso.",
     "Activa un segundo factor, sobre todo en cuentas con permisos.",
     "Rechaza contraseñas débiles o ya filtradas.",
     "Usa mensajes de error iguales: no reveles si el usuario existe."
    ]
   }
  ]
 },
 {
  "id": "a08-integridad-software-datos",
  "code": "A08",
  "title": "Fallos en la integridad de software y datos",
  "blurb": "Una actualización automática se instala sin comprobar que sea la original.",
  "steps": [
   {
    "title": "Una actualización automática",
    "text": "Tu aplicación comprueba cada noche si hay una versión nueva y la instala sola, descargándola de un servidor externo."
   },
   {
    "title": "Alguien cambia el paquete",
    "text": "En el camino el archivo se sustituye por otro con código malicioso: por un servidor comprometido, un enlace secuestrado o una red intermedia. También pasa con dependencias de repositorios públicos."
   },
   {
    "title": "Se instala sin comprobar",
    "text": "La aplicación no verifica de dónde viene ni si coincide con el original, así que lo instala y lo ejecuta con todos sus permisos."
   },
   {
    "title": "Verificar firma y hash",
    "text": "Antes de instalar, la aplicación comprueba la firma digital del proveedor y el hash del archivo. Las dependencias se fijan a versiones y hashes concretos."
   },
   {
    "title": "El mismo cambio, ahora",
    "text": "El archivo modificado ya no coincide con la firma del proveedor. Se rechaza, se avisa y no se ejecuta nada."
   },
   {
    "title": "Qué recordar",
    "text": "La integridad falla cuando se confía en código o datos sin comprobar su origen.",
    "points": [
     "Firma y verifica lo que instalas y actualizas.",
     "Fija versiones y hashes de las dependencias (lockfile).",
     "Protege tu pipeline de CI/CD: accesos mínimos y revisión de cambios.",
     "No deserialices datos que no sean de confianza."
    ]
   }
  ]
 },
 {
  "id": "a09-registro-monitoreo",
  "code": "A09",
  "title": "Fallos en el registro y la supervisión",
  "blurb": "Una intrusión que nadie ve puede durar meses.",
  "steps": [
   {
    "title": "Una aplicación que casi no registra",
    "text": "La aplicación solo guarda un registro cuando se cae. Los intentos de acceso fallidos, los accesos denegados y los cambios importantes no dejan rastro."
   },
   {
    "title": "Alguien empieza a probar",
    "text": "Un atacante lanza 30 intentos de acceso en un minuto. Es ruido muy visible, si alguien mirara."
   },
   {
    "title": "Nadie lo ve",
    "text": "El registro sigue vacío y no salta ninguna alerta. Para el equipo todo va normal, así que nadie investiga."
   },
   {
    "title": "Semanas después",
    "text": "Detectar una intrusión a tiempo es difícil sin registros: puede tardar meses y muchas veces avisa un tercero. Mientras tanto, el atacante copia los datos con calma."
   },
   {
    "title": "Registrar y avisar",
    "text": "Se registran los eventos de seguridad con su contexto (quién, qué, cuándo y desde dónde) y se definen alertas para los patrones sospechosos."
   },
   {
    "title": "El mismo ataque, ahora",
    "text": "En los primeros intentos fallidos se genera una alerta. El equipo puede bloquear la dirección, revisar qué se tocó y responder mientras el ataque sigue en marcha."
   },
   {
    "title": "Qué recordar",
    "text": "Sin registros y alertas, los demás controles fallan en silencio.",
    "points": [
     "Registra eventos de seguridad con contexto suficiente.",
     "Centraliza los registros y protégelos contra borrado o alteración.",
     "Define alertas y quién responde, y ensaya la respuesta.",
     "Nunca guardes contraseñas ni datos sensibles en los registros."
    ]
   }
  ]
 },
 {
  "id": "a10-ssrf",
  "code": "A10",
  "title": "Falsificación de peticiones del lado del servidor (SSRF)",
  "blurb": "El atacante consigue que el servidor visite direcciones internas por él.",
  "steps": [
   {
    "title": "Importar una imagen desde una URL",
    "text": "Una web permite poner tu foto de perfil pegando un enlace. El servidor descarga la imagen por ti y la guarda."
   },
   {
    "title": "Alguien apunta a una dirección interna",
    "text": "El servidor está dentro de la red de la empresa, donde hay servicios que desde fuera no se ven: paneles, bases de datos, metadatos de la nube. El atacante pide que el servidor visite uno de ellos."
   },
   {
    "title": "El servidor obedece desde dentro",
    "text": "La petición sale del propio servidor, que es de confianza para la red interna. Ningún cortafuegos la bloquea, porque no viene de fuera."
   },
   {
    "title": "La red interna responde",
    "text": "El servicio interno contesta como si hablara con un compañero de confianza y entrega la clave que guardaba."
   },
   {
    "title": "Y llega al atacante",
    "text": "Si la aplicación muestra o guarda la respuesta, el atacante acaba leyendo contenido que nunca debió salir de la red interna."
   },
   {
    "title": "La defensa: lista de destinos permitidos",
    "text": "El servidor solo descarga de destinos que están en una lista, bloquea las direcciones privadas y no devuelve la respuesta cruda al usuario."
   },
   {
    "title": "El mismo intento, ahora",
    "text": "La petición a 10.0.0.5 se rechaza antes de salir del servidor. La red interna ni se entera."
   },
   {
    "title": "Qué recordar",
    "text": "SSRF convierte a tu servidor en un intermediario con acceso a lo que el atacante no alcanza.",
    "points": [
     "Valida los destinos con una lista de permitidos, no con una lista de prohibidos.",
     "Bloquea las direcciones privadas y los servicios de metadatos.",
     "No devuelvas al usuario la respuesta tal cual.",
     "Segmenta la red: que el servidor web no llegue a todo."
    ]
   }
  ]
 }
];
