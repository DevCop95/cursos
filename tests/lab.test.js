import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runCommand, computeProgress, pendingHints, pendingChecks, mergeSteps, applyProgressReset, lessonFocus, COMMAND_ORDER, TOTAL_LESSONS } from '../js/lab.js';
import { LAB_TARGET } from '../js/content.js';

const steps = cmd => runCommand(cmd).steps;

test('nmap sin objetivo o con host equivocado no cuenta', () => {
  assert.deepEqual(steps('nmap'), []);
  assert.deepEqual(steps('nmap -sV 8.8.8.8'), []);
});

test('nmap sobre el objetivo registra los pasos según los flags', () => {
  assert.deepEqual(steps(`nmap ${LAB_TARGET}`), ['nmap-basic']);
  assert.deepEqual(steps(`nmap -sV -Pn ${LAB_TARGET}`), ['nmap-basic', 'nmap-sv']);
  assert.deepEqual(steps(`nmap -A ${LAB_TARGET}`), ['nmap-basic', 'nmap-sv', 'nmap-os']);
  assert.deepEqual(steps(`nmap -oN salida.txt ${LAB_TARGET}`), ['nmap-basic']);
});

test('nmap -p filtra los puertos mostrados', () => {
  const out = runCommand(`nmap -p 445 ${LAB_TARGET}`).lines.map(l => l.text).join('\n');
  assert.match(out, /445\/tcp/);
  assert.doesNotMatch(out, /3389\/tcp/);
});

// Regresión: -Pn (y -p-) no deben tratarse como el flag -p, que dejaba la tabla de puertos vacía.
test('los flags con puerto muestran siempre los puertos abiertos', () => {
  for (const cmd of [`nmap -Pn ${LAB_TARGET}`, `nmap -sV -Pn ${LAB_TARGET}`, `nmap -p- ${LAB_TARGET}`, `nmap -sS ${LAB_TARGET}`]) {
    const out = runCommand(cmd).lines.map(l => l.text).join('\n');
    assert.match(out, /80\/tcp\s+open/, `sin puertos en: ${cmd}`);
    assert.match(out, /445\/tcp\s+open/, `sin puertos en: ${cmd}`);
  }
  assert.match(runCommand(`nmap -p- ${LAB_TARGET}`).lines.map(l => l.text).join('\n'), /Not shown: 65530/);
});

test('cada modo de nmap da una salida distinta y cuenta los pasos correctos', () => {
  assert.deepEqual(steps(`nmap -O ${LAB_TARGET}`), ['nmap-basic', 'nmap-os']);
  assert.deepEqual(steps(`nmap -A ${LAB_TARGET}`), ['nmap-basic', 'nmap-sv', 'nmap-os']);
  // -sn solo descubre el host: no cuenta como escaneo de puertos.
  assert.deepEqual(steps(`nmap -sn ${LAB_TARGET}`), []);
  // -O en mayúscula detecta el SO; -o en minúscula es un error, no detección de SO.
  const minus_o = runCommand(`nmap -o ${LAB_TARGET}`);
  assert.deepEqual(minus_o.steps, []);
  assert.equal(minus_o.lines[minus_o.lines.length - 1].type, 'error');
  // El barrido de subred descubre varios hosts, no escanea puertos del objetivo.
  const sweep = runCommand('nmap 10.128.44.0/24').lines.map(l => l.text).join('\n');
  assert.match(sweep, /3 hosts up/);
  // -A incluye resultados de scripts NSE (build del objetivo) y traceroute.
  const agg = runCommand(`nmap -A ${LAB_TARGET}`).lines.map(l => l.text).join('\n');
  assert.match(agg, /20348/);
  assert.match(agg, /TRACEROUTE/);
});

test('los comandos locales de reconocimiento responden', () => {
  assert.match(runCommand('whoami /all').lines.map(l => l.text).join('\n'), /INFORMACIÓN DE GRUPO/);
  assert.match(runCommand('netstat -r').lines.map(l => l.text).join('\n'), /Tabla de rutas/);
  assert.match(runCommand('ipconfig /displaydns').lines.map(l => l.text).join('\n'), /Registro \(host\) A/);
  assert.equal(runCommand('arp -a').lines[0].type, 'system');
  assert.equal(runCommand('hostname').lines[0].text, 'win-analyst');
  assert.match(runCommand('systeminfo').lines.map(l => l.text).join('\n'), /Windows 11 Pro/);
  assert.deepEqual(steps(`curl -v http://${LAB_TARGET}`), ['curl']);
});

test('la salida usa la fecha actual, no una fija', () => {
  const now = new Date(2030, 0, 2, 3, 4);
  assert.match(runCommand(`nmap ${LAB_TARGET}`, { now }).lines[0].text, /2030-01-02 03:04/);
});

test('curl solo cuenta con -I contra el objetivo', () => {
  assert.deepEqual(steps(`curl http://${LAB_TARGET}`), []);
  assert.deepEqual(steps(`curl -I http://${LAB_TARGET}`), ['curl']);
  assert.deepEqual(steps('curl -I http://example.com'), []);
});

test('Test-NetConnection distingue SMB y RDP', () => {
  assert.deepEqual(steps(`Test-NetConnection -ComputerName ${LAB_TARGET} -Port 445`), ['testnet', 'smb']);
  assert.deepEqual(steps(`tnc ${LAB_TARGET} -CommonTCPPort RDP`), ['testnet', 'rdp']);
});

test('comandos desconocidos, help y cls', () => {
  assert.equal(runCommand('rm -rf /').lines[0].type, 'error');
  assert.equal(runCommand('cls').clear, true);
  assert.ok(runCommand('help').lines.length > 5);
  assert.equal(runCommand('nuclei -u x').lines[0].type, 'error');
});

test('la entrada del usuario se devuelve como texto, sin interpretarse', () => {
  const r = runCommand('<img src=x onerror=alert(1)>');
  assert.match(r.lines[0].text, /'<img'/);
});

const COMMANDS = ['ipconfig', 'ping', 'tracert', 'netstat', 'whoami', 'nmap-basic', 'nmap-sv', 'nmap-os', 'curl', 'smb', 'rdp', 'testnet'];
const QUIZ = ['q-p1-1', 'q-p1-2', 'q-p1-3', 'q-p2-1', 'q-p2-2', 'q-p2-3', 'q-p3-1', 'q-p3-2', 'q-p3-3', 'q-p4-1'];
const FLAGS = ['f-ports', 'f-web', 'f-build'];
const stepsOf = list => Object.fromEntries(list.map(s => [s, '2026-01-01']));

test('computeProgress: 0% al inicio y 100% con comandos, preguntas y reto final', () => {
  assert.equal(computeProgress({}).percent, 0);
  const p = computeProgress(stepsOf([...COMMANDS, ...QUIZ, ...FLAGS]));
  assert.equal(p.percent, 100);
  assert.equal(p.lessonsDone.length, TOTAL_LESSONS);
  assert.equal(p.labsDone.length, 3);
  assert.equal(p.nextLesson, null);
});

test('sin las preguntas, los comandos solos no completan lecciones', () => {
  const p = computeProgress(stepsOf(COMMANDS));
  assert.equal(p.percent, 0);
  assert.equal(p.labsDone.length, 3); // los labs dependen solo de la consola
  assert.deepEqual(pendingChecks(stepsOf(COMMANDS)), ['q-p1-1']);
});

test('el reto final exige haber completado todas las lecciones anteriores', () => {
  const p = computeProgress(stepsOf([...COMMANDS, ...QUIZ.slice(1), ...FLAGS]));
  assert.ok(!p.lessonsDone.includes('p4-2'));
  assert.equal(p.nextLesson.id, 'p1-1');
});

test('los labs exigen todos los pasos obligatorios', () => {
  assert.deepEqual(computeProgress({ 'nmap-basic': 'x' }).labsDone, []);
  assert.deepEqual(computeProgress({ 'nmap-basic': 'x', 'nmap-sv': 'x' }).labsDone, ['lab-1']);
  assert.deepEqual(computeProgress({ ipconfig: 'x', tracert: 'x' }).labsDone, ['lab-2']);
});

test('pendingHints sugiere los comandos de la siguiente lección', () => {
  const hints = pendingHints({ ipconfig: 'x' });
  assert.deepEqual(hints.map(h => h.step), ['ping']);
  assert.ok(hints[0].command.includes(LAB_TARGET));
});

test('mergeSteps conserva la fecha más antigua', () => {
  assert.deepEqual(mergeSteps({ a: '2026-02-01' }, { a: '2026-01-01', b: '2026-03-01' }), { a: '2026-01-01', b: '2026-03-01' });
});

test('reinicio del admin: se descartan los pasos locales anteriores y solo una vez', () => {
  const record = { steps: { ipconfig: '2026-09-24T06:16:21.000Z', whoami: '2026-09-26T10:00:00.000Z' }, completedAt: '2026-09-24T07:00:00.000Z' };
  const reset = applyProgressReset(record, '2026-09-25T00:00:00.000Z');
  assert.deepEqual(reset.steps, { whoami: '2026-09-26T10:00:00.000Z' });
  assert.equal(reset.completedAt, null);
  assert.equal(reset.resetAt, '2026-09-25T00:00:00.000Z');
  // El mismo reinicio no se vuelve a aplicar; sin reinicio no cambia nada.
  assert.equal(applyProgressReset(reset, '2026-09-25T00:00:00.000Z'), null);
  assert.equal(applyProgressReset(record, null), null);
});

test('el aula muestra solo los comandos de la lección que toca', () => {
  const start = lessonFocus({});
  assert.deepEqual(start.current, ['ipconfig', 'ping']);
  assert.equal(start.activeKey, 'ipconfig');
  assert.deepEqual(start.seen, []);
  assert.ok(start.later.includes('nmap'));
  assert.equal(start.video, null);      // el video de Nmap no sale hasta el módulo de Nmap
  assert.equal(start.videoSeen, false);
  assert.deepEqual([start.index, start.total], [1, 3]);
  assert.equal(COMMAND_ORDER[0], 'ipconfig');

  const second = lessonFocus({ ipconfig: 'x' });
  assert.equal(second.activeKey, 'ping');
  assert.equal(second.index, 2);
});

test('al avanzar, los comandos pasan a «ya vistos» y aparece el video en su lección', () => {
  const module1 = stepsOf([...COMMANDS, ...QUIZ].filter(s => /^(ipconfig|ping|tracert|netstat|whoami|q-p1-)/.test(s)));
  const f = lessonFocus(module1);
  assert.equal(f.lesson.id, 'p2-1');
  assert.deepEqual(f.current, ['nmap']);
  assert.deepEqual(f.seen, ['ipconfig', 'ping', 'tracert', 'netstat', 'whoami']);
  assert.ok(f.video && f.videoSeen);
  assert.ok(f.commands.nmap.includes(LAB_TARGET));
});

test('cada comando está siempre en un solo grupo, y al terminar están todos a mano', () => {
  const all = [...COMMANDS, ...QUIZ, ...FLAGS];
  for (let i = 0; i <= all.length; i++) {
    const f = lessonFocus(stepsOf(all.slice(0, i)));
    assert.deepEqual([...f.current, ...f.seen, ...f.later].sort(), [...COMMAND_ORDER].sort());
  }
  assert.deepEqual(lessonFocus(stepsOf(all)).current, COMMAND_ORDER);
});

test('un comando desconocido propone el correcto o dice que no está en el laboratorio', () => {
  const text = cmd => runCommand(cmd).lines.map(l => l.text).join('\n');
  assert.match(text('ipconfg'), /no se reconoce[\s\S]*¿Quisiste decir «ipconfig»\?/);
  assert.match(text('calc'), /no está en este laboratorio/);
  assert.match(text('ls'), /no está en este laboratorio/);
  assert.match(text('ifconfig'), /es la de Windows: aquí se usa «ipconfig»/);
});

test('las opciones pegadas al comando se entienden', () => {
  assert.deepEqual(steps('whoami/priv'), ['whoami']);
  assert.deepEqual(steps('ipconfig/all'), ['ipconfig']);
});
