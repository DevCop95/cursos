/**
 * Rangos (estilo Hack The Box) e iconos de las insignias de curso. Módulo puro, con tests.
 * El rango y los puntos los calcula el servidor (public.user_stats); aquí solo se decide cómo se muestran.
 */
export const RANKS = [
  { name: 'Noob', icon: 'egg', tone: 'text-slate-300 bg-slate-400/15 border-slate-400/30' },
  { name: 'Script Kiddie', icon: 'code', tone: 'text-sky-300 bg-sky-400/15 border-sky-400/30' },
  { name: 'Hacker', icon: 'terminal', tone: 'text-emerald-300 bg-emerald-400/15 border-emerald-400/30' },
  { name: 'Pro Hacker', icon: 'bug_report', tone: 'text-violet-300 bg-violet-400/15 border-violet-400/30' },
  { name: 'Elite Hacker', icon: 'shield', tone: 'text-amber-300 bg-amber-400/15 border-amber-400/30' },
  { name: 'Guru', icon: 'psychology', tone: 'text-rose-300 bg-rose-400/15 border-rose-400/30' },
  { name: 'Omniscient', icon: 'visibility', tone: 'text-fuchsia-300 bg-fuchsia-400/15 border-fuchsia-400/30' }
];

// Icono de la insignia de cada curso (los que no estén aquí usan uno genérico).
export const COURSE_ICONS = { 'pentesting-101': 'radar', 'git-github-101': 'account_tree', 'shodan-101': 'travel_explore', 'osint-101': 'person_search', 'linux-101': 'terminal', 'devsec-101': 'verified_user', 'webhacking-101': 'bug_report', 'incidentes-101': 'troubleshoot', 'redes-101': 'lan', 'dorks-101': 'search', 'webdef-101': 'shield', 'ia-101': 'smart_toy' };
export const courseIcon = id => COURSE_ICONS[id] || 'school';

/**
 * Datos para pintar el rango a partir de lo que devuelve user_stats (progresión larga, estilo HTB: cada curso
 * vale 150 puntos y cada rango son 3 cursos: 450 puntos). rank_from y next_at son puntos.
 * { name, icon, tone, points, next, remaining (puntos), pct (avance hacia el siguiente rango) }.
 */
/**
 * ¿Ha subido de rango desde el último nivel visto? Devuelve el nombre del rango nuevo o null.
 * Sin nivel previo (primera vez en este navegador) no hay aviso: solo se anota.
 */
export function rankUpFrom(prevLevel, stats) {
  if (!stats || typeof stats.rank !== 'string') return null;
  const level = Number(stats.rank_level);
  const prev = prevLevel === null || prevLevel === undefined || prevLevel === '' ? NaN : Number(prevLevel);
  if (!Number.isFinite(level) || !Number.isFinite(prev)) return null;
  return level > prev ? stats.rank : null;
}

export function rankView(stats) {
  if (!stats || typeof stats.rank !== 'string') return null;
  const def = RANKS.find(r => r.name === stats.rank) || RANKS[0];
  const points = Math.max(0, Number(stats.points) || 0);
  const from = Number(stats.rank_from) || 0;
  const to = stats.next_at === null || stats.next_at === undefined ? null : Number(stats.next_at);
  const pct = to === null ? 100 : Math.max(0, Math.min(100, Math.round(((points - from) / Math.max(1, to - from)) * 100)));
  return {
    name: def.name, icon: def.icon, tone: def.tone, points,
    next: typeof stats.next_rank === 'string' ? stats.next_rank : null,
    remaining: to === null ? 0 : Math.max(0, to - points),
    pct
  };
}
