import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runCourseCommand, initialCourseState } from '../js/lib/course-engine.js';
import { parseTool, splitOutsideQuotes, words } from '../js/lib/text-tools.js';
import { closest, editDistance } from '../js/lib/suggest.js';

// Curso de ejemplo con una terminal tipo bash: una carpeta, un registro y un proceso.
const LOG = ['uno error a', 'dos ok b', 'tres error a', 'cuatro error c'];
const PEOPLE = ['ana:x:0:Ana', 'luis:x:7:Luis', 'eva:x:0:Eva'];
const out = lines => lines.map(l => [l, 'info']);
const TERMINAL = {
  unknown: 'bash: {0}: command not found',
  help: [['ayuda', 'system']],
  initialState: { dir: '~', path: '/home/alumno', killed: 'no' },
  commands: [
    { match: '^whoami$', steps: ['who'], output: [['alumno']] },
    { match: '^pwd$', steps: ['pwd'], output: [['{path}']] },
    { match: '^cd (/srv/datos|/srv)/?$', set: { dir: '$1', path: '$1' }, steps: ['cd'], output: [] },
    { match: '^cd (\\S+)$', output: [['bash: cd: {1}: No such file or directory', 'error']] },
    { match: '^ls -(la|al) /srv/datos/?$', steps: ['ls'], output: out(['total 1', 'app.log']) },
    { match: '^ls -(la|al)$', when: { dir: 'otra' }, fail: [['[LAB] Entra primero en la carpeta.', 'hint']], output: [] },
    { match: '^(cat|less) /srv/datos/app\\.log$', steps: ['cat'], output: out(LOG) },
    { match: '^(cat|less) /srv/personas$', output: out(PEOPLE) },
    { match: '^grep "error" /srv/datos/app\\.log$', steps: ['grep'], output: out(LOG.filter(l => l.includes('error'))) },
    { match: '^grep "error" /srv/datos/app\\.log \\| wc -l$', steps: ['count'], output: out(['3']) },
    { match: '^grep', output: [['[LAB] Prueba: grep "error" /srv/datos/app.log', 'hint']] },
    { match: '^ps aux$', when: { killed: 'no' }, steps: ['ps'], output: out(['root 1 init', 'alumno 42 malo']) },
    { match: '^pgrep malo$', output: out(['42']) },
    { match: '^kill( -9)? 42$', when: { killed: 'no' }, set: { killed: 'yes' }, steps: ['kill'], output: [] },
    { match: '^crontab -l$', steps: ['cron'], output: out(['* * * * * malo']) }
  ],
  real: [{ step: 'group', cmd: '^uniq -c$', after: 'grep' }]
};
const EXAMPLES = ['whoami', 'crontab -l', 'cat /srv/datos/app.log', 'kill PID'];

function play(commands, options = { examples: EXAMPLES }) {
  let state = initialCourseState(TERMINAL);
  let last = null;
  const steps = new Set();
  for (const cmd of commands) {
    last = runCourseCommand(TERMINAL, cmd, state, options);
    state = last.state;
    last.steps.forEach(s => steps.add(s));
  }
  return { steps: [...steps], last: last.steps, text: last.lines.map(l => l.text).join('\n'), state };
}
const says = (cmd, options) => play([cmd], options).text;

test('otra forma de llegar a la misma salida cuenta igual', () => {
  for (const cmd of ['cat /srv/datos/app.log | grep error', "grep 'error' /srv/datos/app.log", 'grep -i ERROR /srv/datos/app.log', 'grep error /srv/datos/app.log 2>/dev/null']) {
    assert.ok(play([cmd]).steps.includes('grep'), cmd);
  }
  for (const cmd of ['grep -c error /srv/datos/app.log', 'cat /srv/datos/app.log | grep error | wc -l']) assert.ok(play([cmd]).steps.includes('count'), cmd);
  assert.ok(!play(['grep ok /srv/datos/app.log']).steps.includes('grep'));
});

test('las tuberías filtran de verdad y aplican las reglas del Linux real', () => {
  const r = play(["grep \"error\" /srv/datos/app.log | awk '{print $3}' | sort | uniq -c | sort -rn"]);
  assert.equal(r.text, '      2 a\n      1 c');
  assert.deepEqual(r.steps, ['grep', 'group']);
  assert.equal(says("awk -F: '$3 == 0 {print $1}' /srv/personas"), 'ana\neva');
  assert.equal(says('cut -d: -f1 /srv/personas | tail -n 2 | head -1'), 'luis');
});

test('rutas relativas, opciones sueltas, sudo, $ copiado y comandos encadenados', () => {
  assert.deepEqual(play(['cd /srv', 'cd datos', 'pwd']).text, '/srv/datos');
  assert.equal(play(['cd /srv/datos', 'cd ..', 'pwd']).text, '/srv');
  assert.ok(play(['cd /srv/datos', 'ls -l -a']).last.includes('ls'));
  assert.ok(play(['cd /srv/datos', 'cat app.log']).last.includes('cat'));
  assert.deepEqual(play(['$ whoami']).steps, ['who']);
  assert.match(says('sudo whoami'), /^alumno\n.*no hace falta sudo/);
  assert.deepEqual(play(['cd /srv/datos && cat app.log; whoami']).steps, ['cd', 'cat', 'who']);
  // Tras un fallo, && no sigue y ; sí.
  assert.deepEqual(play(['cd /nada && whoami']).steps, []);
  assert.deepEqual(play(['cd /nada; whoami']).steps, ['who']);
});

test('kill acepta $(pgrep) y xargs', () => {
  assert.equal(play(['kill $(pgrep malo)']).state.killed, 'yes');
  assert.equal(play(['pgrep malo | xargs kill']).state.killed, 'yes');
  assert.equal(play(["ps aux | grep malo | awk '{print $2}' | xargs kill -9"]).state.killed, 'yes');
});

test('un comando que sí existe nunca responde «command not found»', () => {
  for (const cmd of ['kill', 'kill malo', 'kill PID', 'cat', 'cat /nada', 'crontab l', 'ps -z', 'grep', 'ls -z', 'nano x', 'free -h', 'rm -rf /', 'dir', '-l']) {
    assert.doesNotMatch(says(cmd), /command not found/, cmd);
    assert.notEqual(says(cmd), '', cmd);
  }
});

test('el mensaje dice qué ha pasado', () => {
  assert.match(says('kill malo'), /«kill» sí está en este laboratorio, pero no escrito así\. .*Uso: kill PID/);
  assert.match(says('crontab l'), /¿Quisiste decir «crontab -l»\?/);
  assert.match(says('nano x'), /«nano» existe en Linux, pero no está en este laboratorio\. Escribe help/);
  assert.match(says('nano x', { examples: EXAMPLES, linuxReal: true }), /«Linux real»/);
  assert.match(says('dir'), /es de Windows.*ls$/);
  assert.match(says('-la'), /es una opción/);
  assert.match(says('whoami pwd'), /Son comandos distintos/);
  assert.match(says('whoami.'), /Sobra el signo del final/);
  assert.match(says('whoami > a.txt'), /no guarda la salida en archivos/);
  assert.match(says('grep -A 2 error /srv/datos/app.log'), /La opción -A de «grep»/);
  assert.match(says('grep error /srv/nada'), /^grep: \/srv\/nada: No such file or directory/);
  assert.match(says('cat /srv/datos'), /Is a directory/);
  assert.match(says('cat app.log'), /ruta completa: \/srv\/datos\/app\.log/);
  assert.match(says('| wc'), /syntax error/);
});

test('lo que no existe lo dice, con sugerencia si se parece a algo', () => {
  assert.equal(says('whoaim'), 'bash: whoaim: command not found\n[LAB] ¿Quisiste decir «whoami»?');
  assert.equal(says('asdf'), 'bash: asdf: command not found\n[LAB] «asdf» no está en este laboratorio. Escribe help para ver los comandos que hay.');
});

test('el aviso propio del curso manda sobre los genéricos', () => {
  assert.equal(says('ls -la'), '[LAB] Entra primero en la carpeta.');
});

test('una consola que no es bash no aplica reglas de Linux', () => {
  const chat = { unknown: 'No entiendo «{0}».', commands: [{ match: '^hola$', steps: ['hi'], output: [['buenas']] }] };
  assert.deepEqual(runCourseCommand(chat, 'hola').steps, ['hi']);
  assert.equal(runCourseCommand(chat, 'nano x').lines[0].text, 'No entiendo «nano».');
  assert.deepEqual(runCourseCommand(chat, 'hola; hola').steps, []);
});

test('un comando raro o muy largo no rompe la terminal', () => {
  for (const cmd of ['grep "', "awk '{print", '$(', '$(whoami', '`', '||', '&&', ';;;', 'a|b|c|d', 'cat '.repeat(200), '$($(whoami))', 'xargs', 'whoami | xargs', '\\', 'grep [ /srv/personas', 'sort -k x /srv/personas']) {
    assert.ok(Array.isArray(runCourseCommand(TERMINAL, cmd, undefined, { examples: EXAMPLES }).lines), cmd);
  }
});

test('text-tools: palabras y separadores respetan las comillas', () => {
  assert.deepEqual(words('grep "Failed password" \'a b\' c\\ d'), ['grep', 'Failed password', 'a b', 'c d']);
  assert.deepEqual(splitOutsideQuotes('grep "a|b" x | wc -l', ['|']).map(p => p.text), ['grep "a|b" x', 'wc -l']);
});

test('text-tools: cada herramienta se comporta como en Linux', () => {
  const run = (cmd, lines) => parseTool(words(cmd)).run(lines);
  assert.deepEqual(run('grep -v a', ['a', 'b']), ['b']);
  assert.deepEqual(run('grep -E "a|b"', ['a', 'b', 'c']), ['a', 'b']);
  assert.deepEqual(run('grep "a|b"', ['a', 'a|b']), ['a|b']); // sin -E, | es texto
  assert.deepEqual(run('grep -n b', ['a', 'b']), ['2:b']);
  assert.deepEqual(run('grep -o "[0-9]*"', ['a12', 'b']), ['12']);
  assert.deepEqual(run('sort -u', ['b', 'a', 'b']), ['a', 'b']);
  assert.deepEqual(run('sort -n', ['10', '9']), ['9', '10']);
  assert.deepEqual(run('sort', ['10', '9']), ['10', '9']);
  assert.deepEqual(run('uniq', ['a', 'a', 'b', 'a']), ['a', 'b', 'a']);
  assert.deepEqual(run('head -n -1', ['a', 'b', 'c']), ['a', 'b']);
  assert.deepEqual(run('tail -n +2', ['a', 'b', 'c']), ['b', 'c']);
  assert.deepEqual(run("tr ' ' '\\n'", ['a b']), ['a', 'b']);
  assert.deepEqual(run('wc -l', ['a', 'b']), ['2']);
  assert.equal(parseTool(['nano', 'x']), null);
  assert.ok(parseTool(['cut', 'x']).error);
});

test('suggest: solo sugiere lo que de verdad se parece', () => {
  assert.equal(editDistance('kill', 'kil'), 1);
  assert.equal(closest('whoaim', ['whoami', 'pwd']), 'whoami');
  assert.ok(!closest('asdf', ['whoami', 'pwd', 'ls']));
});
