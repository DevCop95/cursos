import { esc } from '../lib/html.js?v=dev101x-v135';
import { fmtTime } from './lesson-panel.js?v=dev101x-v135';

const HOST = 'https://www.youtube-nocookie.com';

export function videoLinks(id, start, origin) {
  if (typeof id !== 'string' || !/^[\w-]{11}$/.test(id)) return null;
  const second = Number.isSafeInteger(start) && start >= 0 ? start : 0;
  const query = new URLSearchParams({
    rel: '0', start: String(second), autoplay: '1', playsinline: '1', hl: 'es',
    enablejsapi: '1', origin
  });
  return {
    second,
    embed: HOST + '/embed/' + id + '?' + query,
    watch: 'https://www.youtube.com/watch?v=' + id + '&t=' + second + 's'
  };
}

// El iframe es de otro origen. Su evento load no indica que el vídeo haya empezado.
export function playbackEvent(event, source) {
  if (!source || event.origin !== HOST || event.source !== source) return;
  let data;
  try { data = JSON.parse(event.data); } catch { return; }
  if (data?.event === 'onError') return 'error';
  if (data?.event === 'onReady') return 'ready';
  if (data?.event === 'onAutoplayBlocked') return 'blocked';
  const state = data?.event === 'onStateChange' ? data.info
    : ['initialDelivery', 'infoDelivery'].includes(data?.event) ? data.info?.playerState : null;
  if (state === 1 || state === 2 || state === 0) return 'started';
}

export function mountVideo(id, title, start, frameId) {
  const box = document.getElementById('lesson-player');
  const links = videoLinks(id, start, location.origin);
  if (!box || !links) return;
  const stamp = fmtTime(links.second);
  box.innerHTML = `
    <div class="relative w-full aspect-video rounded-xl overflow-hidden bg-term border border-term-line" data-screen></div>
    <p class="text-sm text-ink2" role="status" hidden></p>
    <div class="flex flex-wrap items-center gap-2">
      <a id="c-youtube" class="inline-flex items-center justify-center min-h-10 px-3 py-2 rounded-lg bg-accent hover:bg-accent2 text-white text-xs font-semibold" href="${esc(links.watch)}" target="_blank" rel="noopener noreferrer">Abrir en YouTube · ${stamp}</a>
      <button type="button" data-retry class="min-h-10 px-3 py-2 rounded-lg border border-line text-xs text-ink font-semibold hover:bg-bg" hidden></button>
      <button type="button" data-begin class="min-h-10 px-3 py-2 rounded-lg border border-line text-xs text-ink font-semibold hover:bg-bg" hidden>Ver desde 0:00</button>
    </div>`;
  const screen = box.querySelector('[data-screen]');
  const status = box.querySelector('[role=status]');
  const retry = box.querySelector('[data-retry]');
  const fromStart = box.querySelector('[data-begin]');
  retry.onclick = () => load(links.second).focus();
  fromStart.onclick = () => load(0).focus();

  function load(second) {
    const frame = document.createElement('iframe');
    frame.id = frameId;
    frame.className = 'absolute inset-0 w-full h-full';
    frame.title = title;
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    frame.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
    frame.allowFullscreen = true;
    frame.src = videoLinks(id, second, location.origin).embed;
    status.hidden = retry.hidden = fromStart.hidden = true;
    screen.hidden = false;
    const beginning = second === 0 && links.second > 0;

    function message(text) {
      status.textContent = text;
      status.hidden = false;
    }
    function offerHelp(text) {
      message(text);
      retry.textContent = links.second ? 'Reintentar en ' + stamp : 'Reintentar en el aula';
      retry.hidden = false;
      fromStart.hidden = !links.second;
    }
    const timer = setTimeout(() => offerHelp('Si el vídeo no arranca, puedes reintentarlo aquí o abrirlo en YouTube.'), 12000);
    const observer = new MutationObserver(() => { if (!frame.isConnected) stop(); });
    observer.observe(document.getElementById('app-dialog-body'), { childList: true, subtree: true });
    function stop() {
      clearTimeout(timer);
      window.removeEventListener('message', receive);
      observer.disconnect();
    }
    function send(data) {
      frame.contentWindow?.postMessage(JSON.stringify(data), HOST);
    }
    function receive(event) {
      if (!frame.isConnected) return;
      const signal = playbackEvent(event, frame.contentWindow);
      if (signal === 'ready') {
        for (const name of ['onError', 'onStateChange', 'onAutoplayBlocked']) {
          send({ event: 'command', func: 'addEventListener', args: [name] });
        }
      } else if (signal === 'error') {
        stop();
        const focused = document.activeElement === frame;
        screen.hidden = true;
        frame.remove();
        offerHelp('YouTube no ha podido reproducir el vídeo. Puedes reintentarlo en el aula o abrirlo en YouTube.');
        if (focused) retry.focus();
      } else if (signal === 'blocked') {
        clearTimeout(timer);
        retry.hidden = fromStart.hidden = true;
        message('Pulsa el botón de reproducción del vídeo para empezar.');
      } else if (signal === 'started') {
        clearTimeout(timer);
        fromStart.hidden = status.hidden = true;
        retry.hidden = !beginning;
        if (beginning) {
          retry.textContent = 'Ir a ' + stamp;
          message('Estás viendo el vídeo desde el inicio. La lección empieza en ' + stamp + '.');
        }
      }
    }
    // Solo se escuchan los avisos del reproductor abierto. Al cambiar de capítulo se crea otro iframe.
    window.addEventListener('message', receive);
    frame.addEventListener('load', () => send({ event: 'listening', id: 1 }));
    screen.replaceChildren(frame);
    return frame;
  }

  load(links.second);
}
