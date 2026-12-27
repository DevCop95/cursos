// Se ejecuta antes de pintar (script normal en el <head>, sin defer) en toda página del sitio:
//  1. Modo oscuro guardado en este navegador (clase theme-dark). El cambio lo hace js/lib/theme.js.
//  2. Capa de temporada (clase xmas en <html>): Navidad del 2 de noviembre al 7 de enero. Se enciende y se apaga
//     sola por fecha, sin otro deploy. Para probar: ?navidad=1 (fuerza) o ?navidad=0 (apaga); se recuerda en la pestaña.
//  3. Fin de año (clase nye, y nye-ya desde el 1 de enero), del 26 de diciembre al 7 de enero, sobre la capa anterior:
//     papelitos en vez de nieve y su banner en la portada (css/app.css, .ny-*). Para probar: ?fin=1 (antes de las
//     doce), ?fin=2 (ya en enero) o ?fin=0 (apaga). Las figuras de cada pestaña no son de temporada: están siempre.
//  4. En /explicado/, si se entra por el enlace de un video (#a02-…), la lista no se pinta para quitarla enseguida (con-ancla).
//  5. En la app, justo después de la primera pintura pide las fuentes de los iconos y de la mono en negrita: si no, el
//     navegador las descubre al pintar la portada y los iconos llegan los últimos. Antes de pintar estorbarían al CSS.
(function () {
  var root = document.documentElement;
  if (/^\/explicado\//.test(location.pathname) && /^#a\d\d-/.test(location.hash)) {
    root.classList.add('con-ancla');
    addEventListener('load', function () { root.classList.remove('con-ancla'); }); // si escena.js no llega, se ve la lista
  }
  try {
    if (localStorage.getItem('dev101x_theme') === 'dark') root.classList.add('theme-dark');
  } catch (e) { /* sin almacenamiento: modo claro */ }

  var xmas;
  var d = new Date();
  var m = d.getMonth(); // 10 = noviembre, 11 = diciembre, 0 = enero
  xmas = (m === 10 && d.getDate() >= 2) || m === 11 || (m === 0 && d.getDate() <= 7);
  try {
    var q = /[?&]navidad=([01])/.exec(location.search);
    if (q) sessionStorage.setItem('dev101x_navidad', q[1]);
    var forced = sessionStorage.getItem('dev101x_navidad');
    if (forced === '1') xmas = true;
    else if (forced === '0') xmas = false;
  } catch (e) { /* sin almacenamiento: solo por fecha */ }

  var nye = xmas && ((m === 11 && d.getDate() >= 26) || (m === 0 && d.getDate() <= 7));
  var enero = m === 0;
  try {
    var f = /[?&]fin=([012])/.exec(location.search);
    if (f) sessionStorage.setItem('dev101x_fin', f[1]);
    var fin = sessionStorage.getItem('dev101x_fin');
    if (fin === '0') nye = false;
    else if (fin) { nye = true; xmas = true; enero = fin === '2'; }
  } catch (e) { /* sin almacenamiento: solo por fecha */ }

  if (xmas) root.classList.add('xmas');
  if (nye) root.classList.add('nye');
  if (nye && enero) root.classList.add('nye-ya');

  requestAnimationFrame(function () {
    requestAnimationFrame(function () {
      if (!document.fonts || !document.getElementById('app-view')) return;
      document.fonts.load('24px "Material Symbols Outlined"');
      document.fonts.load('500 12px "DM Mono"');
    });
  });
})();
