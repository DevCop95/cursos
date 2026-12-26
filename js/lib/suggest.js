/**
 * «¿Quisiste decir…?» (módulo puro, con tests): el texto conocido más parecido a lo que escribió el alumno.
 */

// Distancia de edición contando como un solo error las letras intercambiadas (Damerau-Levenshtein).
export function editDistance(a, b) {
  const rows = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) rows[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
    }
  }
  return rows[a.length][b.length];
}

/** El candidato más parecido, o null si ninguno se parece lo suficiente (1 error en textos cortos, 2 en largos). */
export function closest(text, candidates) {
  const t = String(text || '').toLowerCase();
  if (t.length < 2) return null;
  const max = t.length <= 4 ? 1 : 2;
  let best = null;
  let bestDistance = max + 1;
  for (const c of candidates) {
    const low = String(c).toLowerCase();
    if (low === t || Math.abs(low.length - t.length) > max) continue;
    const d = editDistance(t, low);
    if (d < bestDistance) { best = c; bestDistance = d; }
  }
  return best;
}
