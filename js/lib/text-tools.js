/**
 * Herramientas de texto de la terminal simulada (módulo puro, con tests): grep, head, tail, wc, sort, uniq, cut,
 * awk, tr y cat sobre líneas. Con ellas el alumno puede llegar al mismo resultado por otro camino (otras opciones,
 * otro orden, tuberías) sin que cada combinación esté escrita en el contenido del curso.
 *
 *  parseTool(palabras) → { name, files, run(líneas) } | { name, error, usage? } | null si no es una de estas.
 */

/** Parte un texto por los operadores dados, sin tocar lo que va entre comillas. Devuelve [{ text, op }]. */
export function splitOutsideQuotes(cmd, operators) {
  const parts = [];
  let cur = '';
  let quote = '';
  for (let i = 0; i < cmd.length; i++) {
    const ch = cmd[i];
    if (quote) { if (ch === quote) quote = ''; cur += ch; continue; }
    if (ch === '"' || ch === "'") { quote = ch; cur += ch; continue; }
    if (ch === '\\' && i + 1 < cmd.length) { cur += ch + cmd[++i]; continue; }
    const op = operators.find(o => cmd.startsWith(o, i));
    if (op) { parts.push({ text: cur.trim(), op }); cur = ''; i += op.length - 1; continue; }
    cur += ch;
  }
  parts.push({ text: cur.trim(), op: '' });
  return parts;
}

/** Palabras de un comando como las ve la shell: separa por espacios y quita las comillas. */
export function words(cmd) {
  const out = [];
  let cur = '';
  let started = false;
  let quote = '';
  for (let i = 0; i < cmd.length; i++) {
    const ch = cmd[i];
    if (quote) {
      if (ch === quote) quote = '';
      else cur += ch;
    } else if (ch === '"' || ch === "'") { quote = ch; started = true; }
    else if (ch === '\\' && i + 1 < cmd.length) { cur += cmd[++i]; started = true; }
    else if (/\s/.test(ch)) { if (started || cur) out.push(cur); cur = ''; started = false; }
    else cur += ch;
  }
  if (started || cur) out.push(cur);
  return out;
}

const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// En grep sin -E, los símbolos + ? | ( ) { } son texto y con \ delante son operadores: justo al revés que en JS.
const basicToJs = s => s.replace(/\\([+?|(){}])|([+?|(){}])/g, (_, esc, plain) => (esc ? esc : `\\${plain}`));

/**
 * Lee las opciones: flags = letras sin valor, valued = letras que llevan valor (-n 5, -n5). Devuelve { on, val,
 * rest } o { bad } con la primera opción que no se reconoce. Las opciones pueden ir antes o después del archivo.
 */
function readOptions(args, flags, valued = '') {
  const on = new Set();
  const val = {};
  const rest = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--') { rest.push(...args.slice(i + 1)); break; }
    if (!/^-./.test(a)) { rest.push(a); continue; }
    if (a.startsWith('--')) {
      if (a.startsWith('--color')) continue;
      return { bad: a };
    }
    for (let j = 1; j < a.length; j++) {
      if (valued.includes(a[j])) {
        const v = a.slice(j + 1) || args[++i];
        if (v === undefined) return { bad: a };
        val[a[j]] = v;
        break;
      }
      if (!flags.includes(a[j])) return { bad: `-${a[j]}` };
      on.add(a[j]);
    }
  }
  return { on, val, rest };
}

const unknownOption = (name, bad) => ({ name, error: `La opción ${bad} de «${name}» no está en la terminal simulada.` });

function grep(name, args) {
  const o = readOptions(args, 'ivcnowxEFGhsq', 'em');
  if (o.bad) return unknownOption(name, o.bad);
  const rest = [...o.rest];
  const pattern = o.val.e !== undefined ? o.val.e : rest.shift();
  if (pattern === undefined) return { name, error: 'A «grep» le falta el texto que quieres buscar.', usage: true };
  let source = o.on.has('F') || name === 'fgrep' ? escapeRe(pattern) : o.on.has('E') || name === 'egrep' ? pattern : basicToJs(pattern);
  if (o.on.has('w')) source = `\\b(?:${source})\\b`;
  if (o.on.has('x')) source = `^(?:${source})$`;
  let re;
  try { re = new RegExp(source, o.on.has('i') ? 'gi' : 'g'); } catch (e) { return { name, error: `«${pattern}» no es un patrón válido para grep.` }; }
  const hits = l => { re.lastIndex = 0; return re.test(l); };
  return {
    name, files: rest,
    run(lines) {
      let found = lines.map((l, i) => [l, i + 1]).filter(([l]) => hits(l) !== o.on.has('v'));
      if (Number(o.val.m) > 0) found = found.slice(0, Number(o.val.m));
      if (o.on.has('q')) return [];
      if (o.on.has('c')) return [String(found.length)];
      const label = n => (o.on.has('n') ? `${n}:` : '');
      if (o.on.has('o')) return found.flatMap(([l, n]) => (l.match(re) || []).filter(Boolean).map(m => label(n) + m));
      return found.map(([l, n]) => label(n) + l);
    }
  };
}

function headTail(name, args) {
  // -5 es la forma corta de -n 5.
  const o = readOptions(args.flatMap((a, i) => (/^-\d+$/.test(a) && args[i - 1] !== '-n' ? ['-n', a.slice(1)] : [a])), 'q', 'n');
  if (o.bad) return unknownOption(name, o.bad);
  const raw = o.val.n === undefined ? '10' : String(o.val.n);
  if (!/^[+-]?\d+$/.test(raw)) return { name, error: `«${raw}» no es un número de líneas.`, usage: true };
  const n = Math.abs(Number(raw));
  return {
    name, files: o.rest,
    run(lines) {
      if (name === 'head') return raw.startsWith('-') ? lines.slice(0, Math.max(0, lines.length - n)) : lines.slice(0, n);
      if (raw.startsWith('+')) return lines.slice(Math.max(0, n - 1));
      return n ? lines.slice(-n) : [];
    }
  };
}

function wc(name, args) {
  const o = readOptions(args, 'lwcm');
  if (o.bad) return unknownOption(name, o.bad);
  return {
    name, files: o.rest,
    run(lines, file = '') {
      const text = lines.map(l => `${l}\n`).join('');
      const all = { l: lines.length, w: text.split(/\s+/).filter(Boolean).length, c: text.length, m: text.length };
      const asked = ['l', 'w', 'c', 'm'].filter(k => o.on.has(k));
      const nums = (asked.length ? asked : ['l', 'w', 'c']).map(k => all[k]);
      const out = nums.length === 1 ? String(nums[0]) : nums.map(v => String(v).padStart(8)).join(' ');
      return [file ? `${out} ${file}` : out];
    }
  };
}

const field = (line, sep, n) => (sep ? line.split(sep) : line.trim().split(/\s+/))[n - 1] ?? '';

function sort(name, args) {
  const o = readOptions(args, 'rnufV', 'kt');
  if (o.bad) return unknownOption(name, o.bad);
  const k = o.val.k === undefined ? null : String(o.val.k).match(/^(\d+)(?:,\d+)?([nr]*)/);
  if (o.val.k !== undefined && !k) return { name, error: `«${o.val.k}» no es una columna válida para sort.`, usage: true };
  const numeric = o.on.has('n') || Boolean(k && k[2].includes('n'));
  const reverse = o.on.has('r') !== Boolean(k && k[2].includes('r'));
  const key = l => { const v = k ? field(l, o.val.t, Number(k[1])) : l; return o.on.has('f') ? v.toUpperCase() : v; };
  const text = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  const compare = (a, b) => (numeric ? (parseFloat(key(a)) || 0) - (parseFloat(key(b)) || 0) : text(key(a), key(b))) || text(a, b);
  return {
    name, files: o.rest,
    run(lines) {
      const out = [...lines].sort((a, b) => (reverse ? compare(b, a) : compare(a, b)));
      return o.on.has('u') ? out.filter((l, i) => i === 0 || l !== out[i - 1]) : out;
    }
  };
}

function uniq(name, args) {
  const o = readOptions(args, 'cdui');
  if (o.bad) return unknownOption(name, o.bad);
  return {
    name, files: o.rest,
    run(lines) {
      const groups = [];
      const same = (a, b) => (o.on.has('i') ? a.toLowerCase() === b.toLowerCase() : a === b);
      lines.forEach(l => { const g = groups.at(-1); if (g && same(g.l, l)) g.n++; else groups.push({ l, n: 1 }); });
      return groups
        .filter(g => (o.on.has('d') ? g.n > 1 : o.on.has('u') ? g.n === 1 : true))
        .map(g => (o.on.has('c') ? `${String(g.n).padStart(7)} ${g.l}` : g.l));
    }
  };
}

// Lista de columnas o caracteres de cut: 1 · 1,3 · 2-4 · 3- · -2
function ranges(spec) {
  const list = String(spec || '').split(',').map(p => p.match(/^(\d*)(-?)(\d*)$/)).map(m => {
    if (!m || (!m[1] && !m[3])) return null;
    return m[2] ? [Number(m[1] || 1), m[3] ? Number(m[3]) : Infinity] : [Number(m[1]), Number(m[1])];
  });
  return list.length && list.every(Boolean) ? n => list.some(([a, b]) => n >= a && n <= b) : null;
}

function cut(name, args) {
  const o = readOptions(args, 's', 'dfc');
  if (o.bad) return unknownOption(name, o.bad);
  const inRange = ranges(o.val.f ?? o.val.c);
  if (!inRange) return { name, error: 'A «cut» le falta qué columna quieres (-f) y con qué separador (-d).', usage: true };
  const sep = o.val.d ?? '\t';
  return {
    name, files: o.rest,
    run: lines => lines.map(l => {
      if (o.val.f === undefined) return [...l].filter((_, i) => inRange(i + 1)).join('');
      return l.includes(sep) ? l.split(sep).filter((_, i) => inRange(i + 1)).join(sep) : l;
    })
  };
}

// awk: lo que se usa para filtrar un log → [condición] { print $1, $NF }. Condición: /texto/, $3 == 0, NR==1.
function awk(name, args) {
  const o = readOptions(args, '', 'F');
  if (o.bad) return unknownOption(name, o.bad);
  const rest = [...o.rest];
  const program = String(rest.shift() ?? '').trim();
  const bad = { name, error: 'En la terminal simulada awk solo sabe mostrar columnas.', usage: true };
  const m = program.match(/^(?:\/(.+?)\/|(\$\d+|\$NF|NR|NF)\s*(==|!=|>=|<=|>|<|~)\s*("[^"]*"|\/.+?\/|-?\d+))?\s*(?:\{\s*print\s*([^{}]*?)\s*;?\s*\})?$/);
  if (!m || !program) return bad;
  const [, regex, left, op, right, printed] = m;
  let test = null;
  try { if (regex) test = new RegExp(regex); else if (op === '~') test = new RegExp(right.replace(/^["/]|["/]$/g, '')); } catch (e) { return bad; }
  const items = printed ? printed.match(/"[^"]*"|\$NF|\$\d+|NR|NF|,|\S+/g) || [] : ['$0'];
  if (!items.every(i => /^("[^"]*"|\$NF|\$\d+|NR|NF|,)$/.test(i))) return bad;
  const sep = o.val.F && o.val.F !== ' ' ? o.val.F : null;
  const value = (token, l, cols, i) => {
    if (token === '$0') return l;
    if (token === 'NR') return String(i + 1);
    if (token === 'NF') return String(cols.length);
    if (token === '$NF') return cols.at(-1) ?? '';
    if (token.startsWith('$')) return cols[Number(token.slice(1)) - 1] ?? '';
    return token.replace(/^"|"$/g, '');
  };
  const passes = (l, cols, i) => {
    if (regex) return test.test(l);
    if (!op) return true;
    const a = value(left, l, cols, i);
    if (op === '~') return test.test(a);
    const b = right.replace(/^"|"$/g, '');
    const [x, y] = right.startsWith('"') || a === '' || Number.isNaN(Number(a)) ? [a, b] : [Number(a), Number(b)];
    return { '==': x === y, '!=': x !== y, '>': x > y, '<': x < y, '>=': x >= y, '<=': x <= y }[op];
  };
  return {
    name, files: rest,
    run: lines => lines.flatMap((l, i) => {
      const cols = sep ? l.split(sep) : l.trim().split(/\s+/);
      if (!passes(l, cols, i)) return [];
      return [items.length ? items.map(t => (t === ',' ? ' ' : value(t, l, cols, i))).join('') : l];
    })
  };
}

function tr(name, args) {
  const o = readOptions(args, 'sd');
  if (o.bad) return unknownOption(name, o.bad);
  const expand = s => String(s ?? '').replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\[:upper:\]/g, 'A-Z').replace(/\[:lower:\]/g, 'a-z')
    .replace(/(.)-(.)/g, (_, a, b) => { let out = ''; for (let c = a.charCodeAt(0); c <= b.charCodeAt(0); c++) out += String.fromCharCode(c); return out; });
  const from = [...expand(o.rest[0])];
  const to = [...expand(o.rest[1])];
  if (!from.length || (!to.length && !o.on.has('d') && !o.on.has('s'))) return { name, error: 'A «tr» le faltan los caracteres que quieres cambiar.', usage: true };
  return {
    name, files: [],
    // Sobre el texto entero y no por líneas: también se cambian los saltos (tr ' ' '\n', tr '\n' ' ').
    run: lines => [lines.join('\n')].map(l => {
      if (o.on.has('d')) return [...l].filter(c => !from.includes(c)).join('');
      const mapped = to.length ? [...l].map(c => { const i = from.indexOf(c); return i < 0 ? c : to[Math.min(i, to.length - 1)]; }) : [...l];
      const squeeze = to.length ? to : from;
      return (o.on.has('s') ? mapped.filter((c, i) => !(squeeze.includes(c) && c === mapped[i - 1])) : mapped).join('');
    }).join('').split('\n')
  };
}

function cat(name, args) {
  const o = readOptions(args, 'nAbeEstTuvFRXNSi');
  if (o.bad) return unknownOption(name, o.bad);
  const numbered = name === 'nl' || (name === 'cat' && o.on.has('n'));
  return {
    name, files: o.rest,
    run: lines => (name === 'tac' ? [...lines].reverse() : numbered ? lines.map((l, i) => `${String(i + 1).padStart(6)}  ${l}`) : [...lines])
  };
}

const TOOLS = { grep, egrep: grep, fgrep: grep, head: headTail, tail: headTail, wc, sort, uniq, cut, awk, tr, cat, less: cat, more: cat, nl: cat, tac: cat };

export const isTextTool = name => Object.hasOwn(TOOLS, String(name || '').toLowerCase());

export function parseTool(tokens) {
  const name = String(tokens[0] || '').toLowerCase();
  return isTextTool(name) ? TOOLS[name](name, tokens.slice(1)) : null;
}
