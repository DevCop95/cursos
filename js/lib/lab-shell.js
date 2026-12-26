/**
 * Lo que hace la terminal simulada cuando un comando no está escrito tal cual en el contenido del curso
 * (módulo puro, con tests):
 *  - runLine(): intenta entenderlo como lo haría la shell: "a && b", tuberías, $(…), rutas relativas, opciones
 *    sueltas y herramientas de texto (grep, sort, awk…) sobre los archivos que el curso ya sabe mostrar con cat.
 *    Si el resultado es el mismo que pedía un paso de la lección, el paso cuenta: importa llegar, no el camino.
 *  - explain(): si aun así no se entiende, dice qué ha pasado: el comando existe pero va de otra forma, no está
 *    en este laboratorio, o no existe.
 *
 * `lab` es la vista del curso que prepara course-engine.js: { match(cmd, state), outputs(state), realSteps(cmds,
 * state, hechos), names, gitNames, unknown, unknownGit }.
 */
import { closest } from './suggest.js?v=dev101x-v124';
import { parseTool, isTextTool, splitOutsideQuotes, words } from './text-tools.js?v=dev101x-v124';

const MAX_DEPTH = 5;
const HOME = '/home/alumno';
const SHOWN = 'info';

const hint = text => ({ text: `[LAB] ${text}`, type: 'hint' });
const error = text => ({ text, type: 'error' });
const isError = l => l.type === 'error';
// Texto que de verdad "imprime" un comando: las notas del laboratorio no pasan por la tubería.
const printed = lines => lines.filter(l => l.type !== 'hint').map(l => l.text);
const join = (a, b) => [...new Set([...a, ...b])];

const USAGE = {
  awk: "awk '{print $1}' ARCHIVO", cat: 'cat ARCHIVO', cd: 'cd CARPETA', chmod: 'chmod MODO ARCHIVO', cp: 'cp -r ORIGEN DESTINO',
  crontab: 'crontab -l', cut: "cut -d ' ' -f 1 ARCHIVO", file: 'file ARCHIVO', find: 'find CARPETA -type f', grep: 'grep "TEXTO" ARCHIVO',
  head: 'head -n 5 ARCHIVO', kill: 'kill PID  (el PID es el número del proceso: sale en ps aux)', killall: 'killall NOMBRE',
  less: 'less ARCHIVO', ls: 'ls -la CARPETA', more: 'more ARCHIVO', netstat: 'netstat -tlnp', pgrep: 'pgrep NOMBRE', pidof: 'pidof NOMBRE',
  pkill: 'pkill NOMBRE', ps: 'ps aux', rm: 'rm ARCHIVO', sort: 'sort ARCHIVO', ss: 'ss -tlnp', tail: 'tail -n 5 ARCHIVO',
  tr: "… | tr ' ' '\\n'", uniq: '… | sort | uniq -c', wc: 'wc -l ARCHIVO'
};

// Comandos que existen en Linux aunque el curso no los use. Los de la primera lista están en «Linux real».
const IN_REAL_LINUX = new Set(('cat cp mv rm mkdir rmdir touch ln ls cd pwd echo printf env export alias history which type date cal uptime uname hostname '
  + 'free df du top nano vi sed stat tee xargs find file id groups whoami who ps kill pkill killall pgrep pidof ss netstat ip ifconfig ping nc wget '
  + 'chmod chown umask passwd su crontab tar gzip gunzip unzip md5sum sha1sum sha256sum base64 strings xxd hexdump diff cmp jq tree watch time sleep '
  + 'git bash sh perl lsof last less more head tail grep egrep fgrep wc sort uniq cut awk tr nl tac rev seq dmesg mount jobs bg fg').split(' '));
const ELSEWHERE = new Set(('apt apt-get yum dnf pacman snap brew vim emacs man info python python3 pip ruby node npm docker systemctl service journalctl '
  + 'htop neofetch curl ssh scp sftp telnet nmap tcpdump whois dig nslookup host traceroute useradd usermod userdel adduser gcc make '
  + 'reboot shutdown poweroff halt exit logout ufw iptables locate lastlog').split(' '));
// Quien viene de Windows escribe estos: se le dice cuál es el de Linux.
const FROM_WINDOWS = { dir: 'ls', type: 'cat', copy: 'cp', move: 'mv', del: 'rm', md: 'mkdir', findstr: 'grep', tasklist: 'ps aux', taskkill: 'kill', ipconfig: 'ip addr', tracert: 'traceroute' };
const GIT_ELSEWHERE = new Set(('add am archive bisect blame branch bundle checkout cherry-pick clean clone commit config describe diff fetch format-patch gc grep '
  + 'help init log merge mv notes pull push range-diff rebase reflog remote reset restore revert rm shortlog show stash status submodule switch tag worktree').split(' '));

// ---------------------------------------------------------------------------
// Archivos y rutas
// ---------------------------------------------------------------------------
function absolute(file, state) {
  let path = file;
  if (/^~(\/|$)/.test(path)) path = HOME + path.slice(1);
  if (!path.startsWith('/')) {
    if (!state.path) return null;
    path = `${state.path}/${path}`;
  }
  const out = [];
  path.split('/').forEach(p => { if (p === '..') out.pop(); else if (p && p !== '.') out.push(p); });
  return `/${out.join('/')}`;
}

const pathsFor = (file, state) => [...new Set([file, absolute(file, state)].filter(Boolean))];

// Un archivo es lo que el curso sabe mostrar con "cat ARCHIVO".
function readFile(lab, file, state) {
  for (const path of pathsFor(file, state)) {
    const r = lab.match(`cat ${path}`, state);
    if (r && r.kind === 'hit' && !r.lines.some(isError)) return { path, lines: printed(r.lines) };
  }
  return null;
}

function isFolder(lab, file, state) {
  return pathsFor(file, state).some(path => { const r = lab.match(`cd ${path}`, state); return Boolean(r && r.kind === 'hit' && !r.lines.some(isError)); });
}

function missingFile(lab, name, file, state, examples) {
  if (isFolder(lab, file, state)) return [error(`${name}: ${file}: Is a directory`), hint(`«${file}» es una carpeta. Mira lo que hay dentro con:  ls ${file}`)];
  const lines = [error(/^(cat|less|more|tail)$/.test(name) ? `${name}: can't open '${file}': No such file or directory` : `${name}: ${file}: No such file or directory`)];
  const known = [...new Set((examples || []).flatMap(e => words(e)).filter(w => /^\/.*[^/]$/.test(w)))].filter(p => readFile(lab, p, state));
  const elsewhere = known.find(p => p.split('/').pop() === file.replace(/^\.\//, ''));
  const near = closest(file, known);
  if (elsewhere) lines.push(hint(`Ese archivo no está en esta carpeta. Escribe su ruta completa: ${elsewhere}`));
  else if (near) lines.push(hint(`¿Quisiste decir ${near}?`));
  return lines;
}

// ---------------------------------------------------------------------------
// Entender el comando
// ---------------------------------------------------------------------------
// "$ ls" copiado con el símbolo del sistema, y los errores mandados a /dev/null.
const withoutNoise = cmd => cmd.replace(/^\$ +/, '').replace(/\s*(?:2>\s*\/dev\/null|2>&1)(?=\s|$)/g, '').trim();

/**
 * @returns {{ ok: boolean, lines, steps, state } | null} ok: el laboratorio lo ha entendido; null: ni idea.
 */
export function runLine(lab, cmd, state, options = {}, depth = 0) {
  const direct = lab.match(cmd, state);
  if (direct && direct.kind === 'hit') return { ...direct, ok: true, commands: [cmd], source: cmd.split(' ')[0] };
  const other = depth < MAX_DEPTH ? understand(lab, cmd, state, options, depth) : null;
  if (other && other.ok) return other;
  // Entre la pista del curso y la nuestra, la del curso, salvo que sea el aviso genérico.
  return direct && !(direct.vague && other) ? { ...direct, ok: false } : other;
}

function understand(lab, cmd, state, options, depth) {
  const again = (c, st = state) => runLine(lab, c, st, options, depth + 1);

  const clean = withoutNoise(cmd);
  if (clean !== cmd) return clean ? again(clean) : null;

  if (/^sudo /i.test(cmd)) {
    const r = again(cmd.slice(5).trim());
    return r && r.ok ? { ...r, lines: [...r.lines, hint('Aquí no hace falta sudo.')] } : r;
  }

  const inner = substitution(cmd);
  if (inner) {
    const r = again(inner.cmd);
    if (!r || !r.ok) return r;
    const next = `${cmd.slice(0, inner.from)}${printed(r.lines).join(' ').trim()}${cmd.slice(inner.to)}`.trim();
    const out = again(next, r.state) || { ok: false, lines: explain(lab, next, options), state: r.state, steps: [] };
    return { ...out, steps: join(r.steps, out.steps) };
  }

  const chain = splitOutsideQuotes(cmd, ['&&', '||', ';']);
  if (chain.length > 1) return chain.some(p => p.op === '||') ? null : runChain(lab, chain, state, options, again);

  const pipe = splitOutsideQuotes(cmd, ['|']).map(p => p.text);
  if (pipe.length > 1) return runPipe(lab, pipe, state, options, again);

  const tokens = words(cmd);
  if (isTextTool(tokens[0])) return runTool(lab, cmd, tokens, state, options);
  return rewritten(lab, cmd, state);
}

// $(comando) o `comando`, salvo dentro de comillas simples.
function substitution(cmd) {
  const m = cmd.match(/\$\(([^()]+)\)|`([^`]+)`/);
  if (!m || (cmd.slice(0, m.index).split("'").length - 1) % 2) return null;
  return { cmd: (m[1] || m[2]).trim(), from: m.index, to: m.index + m[0].length };
}

function runChain(lab, chain, state, options, again) {
  const out = { ok: false, lines: [], steps: [], state };
  for (const { text, op } of chain) {
    if (!text) continue;
    const r = again(text, out.state) || { ok: false, lines: explain(lab, text, options), steps: [], state: out.state };
    out.lines.push(...r.lines);
    out.steps = join(out.steps, r.steps);
    out.state = r.state;
    out.ok = out.ok || r.ok;
    if (op === '&&' && (!r.ok || r.lines.some(isError))) break;
  }
  return out;
}

// Una herramienta de texto con su archivo: grep -i root /etc/passwd, sort archivo, tail -n 3 archivo…
function runTool(lab, cmd, tokens, state, options) {
  const tool = parseTool(tokens);
  const fail = lines => ({ ok: false, lines, steps: [], state });
  if (tool.error) return fail([toolError(tool, options)]);
  if (!tool.files.length) return fail([hint(`A «${tool.name}» le falta el archivo. Uso: ${USAGE[tool.name] || `${tool.name} ARCHIVO`}`)]);
  const files = tool.files.map(f => ({ name: f, file: readFile(lab, f, state) }));
  const missing = files.find(f => !f.file);
  if (missing) return fail(missingFile(lab, tool.name, missing.name, state, options.examples));
  const text = files.flatMap(f => tool.run(f.file.lines, f.name));
  // Para las reglas del curso, el comando con la ruta completa del archivo.
  const { path } = files[0].file;
  const canonical = files[0].name === path ? cmd : cmd.replace(files[0].name, path);
  return finish(lab, { text, commands: [canonical], source: path, steps: [], state }, options);
}

function runPipe(lab, pipe, state, options, again) {
  if (pipe.some(p => !p)) return { ok: false, lines: [error("bash: syntax error near unexpected token `|'"), hint('A la tubería le falta un comando a uno de los lados.')], steps: [], state };
  const first = again(pipe[0]) || { ok: false, lines: explain(lab, pipe[0], options), steps: [], state };
  if (!first.ok || first.lines.some(isError)) return first;
  let text = printed(first.lines);
  let { steps, state: next, commands, source } = first;
  // "cat ARCHIVO | grep X" es lo mismo que "grep X ARCHIVO": así lo buscan las reglas del curso.
  const read = pipe[0].match(/^cat (\S+)$/i);
  if (read) { const file = readFile(lab, read[1], state); if (file) source = file.path; }

  for (const [i, segment] of pipe.slice(1).entries()) {
    const tokens = words(segment);
    if (tokens[0] === 'xargs') {
      const target = `${segment.replace(/^xargs(\s+-\S+)*\s*/, '')} ${text.join(' ').trim()}`.trim();
      const r = again(target, next);
      if (!r || !r.ok) return r || { ok: false, lines: explain(lab, target || 'xargs', options), steps, state: next };
      text = printed(r.lines);
      steps = join(steps, r.steps);
      next = r.state;
      commands = [...commands, ...(r.commands || [])];
      continue;
    }
    const tool = parseTool(tokens);
    if (!tool) return { ok: false, lines: explain(lab, segment, options), steps, state: next };
    if (tool.error) return { ok: false, lines: [toolError(tool, options)], steps, state: next };
    text = tool.run(text);
    commands = [...commands, i === 0 && read ? `${segment} ${source}` : segment];
  }
  return finish(lab, { text, commands, source, steps, state: next }, options);
}

// Da los pasos que se han conseguido: por las reglas del curso o porque la salida es la misma que pedía el paso.
function finish(lab, { text, commands, source, steps, state }, options) {
  const same = text.length ? lab.outputs(state).filter(o => o.about.includes(source) && o.text === text.join('\n')).flatMap(o => o.steps) : [];
  const own = join(steps, same);
  const done = { ...options.done, ...Object.fromEntries(own.map(s => [s, true])) };
  const byRule = text.length ? lab.realSteps(commands, state, done) : [];
  return { ok: true, lines: text.map(t => ({ text: t, type: SHOWN })), steps: join(own, byRule), state, commands, source };
}

const toolError = (tool, options) => hint([
  tool.error,
  tool.usage && USAGE[tool.name] ? `Uso: ${USAGE[tool.name]}` : '',
  !tool.usage && options.linuxReal ? 'Puedes probarla en «Linux real», arriba a la derecha.' : ''
].filter(Boolean).join(' '));

// El mismo comando escrito de otra manera: opciones separadas (ls -l -a), rutas relativas o la carpeta actual (ls).
function rewritten(lab, cmd, state) {
  const raw = cmd.split(' ');
  const last = raw.at(-1);
  const merged = cmd.replace(/( -[a-z]+)((?: -[a-z]+)+)(?= |$)/i, (_, a, b) => a + b.replace(/ -/g, ''));
  const path = raw.length > 1 && !/^[-'"/]/.test(last) ? absolute(last, state) : null;
  const dots = raw.map(w => (/^(\.{1,2}|~)(\/|$)/.test(w) ? absolute(w, state) || w : w)).join(' ');
  const here = /^(ls|ll)( -\S+)*$/i.test(cmd) && state.path ? `${merged.replace(/^ll/i, 'ls -la')} ${state.path}` : null;
  const options = [merged, here, path && [...raw.slice(0, -1), path].join(' '), path && merged.replace(/\S+$/, path), dots];
  for (const other of options) {
    if (!other || other === cmd) continue;
    const r = lab.match(other, state);
    if (r && r.kind === 'hit') return { ...r, ok: true, commands: [other], source: raw[0] };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Explicar lo que no se ha entendido
// ---------------------------------------------------------------------------
/** options: { examples: comandos del curso (para «¿quisiste decir…?»), linuxReal: hay máquina Linux a mano } */
export function explain(lab, raw, options = {}) {
  const cmd = withoutNoise(raw).replace(/^sudo +(?=\S)/i, '');
  const tokens = cmd.split(' ');
  const typed = tokens[0];
  const name = typed.toLowerCase();
  const near = closest(cmd, options.examples || []);
  const real = options.linuxReal ? ' Puedes usarlo en «Linux real», arriba a la derecha.' : ' Escribe help para ver los que hay.';

  if (lab.shell) {
    if (/^-/.test(name)) return [hint(`«${typed}» es una opción: va detrás de un comando, en la misma línea. Por ejemplo:  ls -l`)];
    const trimmed = cmd.replace(/[.,;:]+$/, '');
    if (trimmed && trimmed !== cmd) { const r = lab.match(trimmed, options.state || {}); if (r && r.kind === 'hit') return [hint(`Sobra el signo del final. Escribe:  ${trimmed}`)]; }
    if (splitOutsideQuotes(cmd, ['>']).length > 1) return [hint('La terminal simulada no guarda la salida en archivos (>). Quita esa parte para ver el resultado en pantalla.')];
  }

  if (name === 'git' && tokens[1]) {
    const sub = tokens[1].toLowerCase();
    if (lab.gitNames.has(sub)) return [hint(`«git ${sub}» sí está en este laboratorio, pero no escrito así.${near ? ` ¿Quisiste decir «${near}»?` : ' Mira la pista de la lección o escribe help.'}`)];
    if (GIT_ELSEWHERE.has(sub)) return [hint(`«git ${sub}» existe, pero no está en la terminal simulada.${real}`)];
    const like = closest(sub, lab.gitNames);
    return [error(lab.unknownGit.replace('{0}', () => tokens[1])), ...(like ? [hint(`¿Quisiste decir «git ${like}»?`)] : [])];
  }

  if (lab.names.has(name) || (lab.shell && isTextTool(name))) {
    const second = tokens.slice(1).find(t => /^[a-z]/i.test(t));
    if (second && lab.names.has(second.toLowerCase()) && tokens.slice(1).every(t => lab.names.has(t.toLowerCase()) || /^[.,·-]$/.test(t))) {
      return [hint(`Son comandos distintos. Escribe uno, pulsa Enter y luego el siguiente:  ${typed}`)];
    }
    const usage = lab.shell ? USAGE[name] : null;
    return [
      hint(`«${typed}» sí está en este laboratorio, pero no escrito así.${near ? ` ¿Quisiste decir «${near}»?` : usage ? ` Uso: ${usage}` : ' Mira la pista de la lección o escribe help.'}`),
      ...(lab.shell && options.linuxReal ? [hint('Para probar otras opciones, cambia a «Linux real», arriba a la derecha.')] : [])
    ];
  }

  if (lab.shell && Object.hasOwn(FROM_WINDOWS, name)) return [hint(`«${typed}» es de Windows. En Linux se usa:  ${FROM_WINDOWS[name]}`)];
  if (lab.shell && (IN_REAL_LINUX.has(name) || ELSEWHERE.has(name))) {
    return [hint(`«${typed}» existe en Linux, pero no está en este laboratorio.${IN_REAL_LINUX.has(name) ? real : ' Escribe help para ver los que hay.'}`)];
  }

  const like = closest(name, lab.names);
  const more = like && lab.unknown.includes('{0}') ? `¿Quisiste decir «${like}»?` : lab.shell ? `«${typed}» no está en este laboratorio. Escribe help para ver los comandos que hay.` : '';
  return [error(lab.unknown.replace(/\{0\}/g, () => typed)), ...(more ? [hint(more)] : [])];
}
