import { test } from 'node:test';
import assert from 'node:assert/strict';
import { videoLinks, playbackEvent } from '../js/views/video-player.js';

const host = 'https://www.youtube-nocookie.com';
const origin = 'https://aula.example';

test('el reproductor y el enlace alternativo conservan el mismo minuto', () => {
  for (const start of [0, 76, 4100]) {
    const { embed, watch } = videoLinks('testvideo01', start, origin);
    const url = new URL(embed);
    assert.equal(url.origin, host);
    assert.equal(url.pathname, '/embed/testvideo01');
    assert.equal(url.searchParams.get('start'), String(start));
    assert.equal(url.searchParams.get('origin'), origin);
    assert.equal(url.searchParams.get('enablejsapi'), '1');
    assert.equal(watch, 'https://www.youtube.com/watch?v=testvideo01&t=' + start + 's');
  }
  assert.equal(videoLinks('../sin-id', 10, origin), null);
  assert.equal(videoLinks('testvideo01', -4, origin).second, 0);
});

test('solo se aceptan avisos del reproductor activo y del origen esperado', () => {
  const frame = {};
  const event = { source: frame, origin: host, data: JSON.stringify({ event: 'onError', info: 5 }) };
  assert.equal(playbackEvent(event, frame), 'error');
  assert.equal(playbackEvent(event, {}), undefined);
  assert.equal(playbackEvent({ ...event, origin: origin }, frame), undefined);
  for (const data of ['{', 'null', '{}', '{"event":"onStateChange","info":3}']) {
    assert.equal(playbackEvent({ ...event, data }, frame), undefined);
  }
  for (const [name, info, result] of [
    ['onReady', null, 'ready'], ['onAutoplayBlocked', null, 'blocked'],
    ['onStateChange', 1, 'started'], ['infoDelivery', { playerState: 2 }, 'started']
  ]) assert.equal(playbackEvent({ ...event, data: JSON.stringify({ event: name, info }) }, frame), result);
});
