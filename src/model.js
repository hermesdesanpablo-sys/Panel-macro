// Modelo de Comparar (v2, calibrado con la prueba hacia atrás de api/_lib/backtest.js sobre 55 pares, 2016–2026, horizonte 26 semanas).
// Lo usan la conclusión en vivo (src/signals.js) y la prueba hacia atrás, para que midan exactamente lo mismo.
// Cada factor da un score de −1 a +1 (+ favorece a A) y entra con su peso y su signo:
// - val   P/E relativo vs 10 años (z −2 → +1)                     peso 30, a favor (barato rinde más)
// - rev   precio relativo vs 5 años (z −2 → +1), solo si el cociente pasa la prueba de reversión a la media (ADF 5%); si no, peso 0
// - mom   variación del cociente en 13 semanas (±10% → ±1)        peso 20, en contra: el que más subió tiende a rendir menos después
// - rates baja de la tasa de política en 3 meses, A − B (±75 pb)  peso 20, en contra: el país que más baja tasas tiende a rendir menos
// - fx, cpi: sin poder predictivo estable en la prueba → solo informativos (peso 0).
export const MODEL = {
  version: 'v2',
  factors: {
    val: { w: 30, sign: 1 },
    rev: { w: 30, sign: 1, needsMeanReversion: true },
    mom: { w: 20, sign: -1 },
    rates: { w: 20, sign: -1 },
    fx: { w: 0, sign: 1 },
    cpi: { w: 0, sign: 1 },
  },
  strong: 0.45,
  tilt: 0.2,
};
// Modelo anterior (pesos fijos por criterio, todos a favor), para comparar en la prueba hacia atrás.
export const MODEL_V1 = { val: { w: 25, sign: 1 }, rev: { w: 10, sign: 1 }, mom: { w: 15, sign: 1 }, fx: { w: 20, sign: 1 }, cpi: { w: 15, sign: 1 }, rates: { w: 15, sign: 1 } };
/** Puntaje combinado (−1 a +1) de scores crudos { val, rev, … } con un modelo; `mr` = ¿el cociente revierte a la media? */
export function combine(scores, factors = MODEL.factors, mr = null) {
  let s = 0, w = 0, n = 0;
  for (const [k, f] of Object.entries(factors)) {
    const v = scores[k];
    const wt = f.needsMeanReversion && !mr ? 0 : f.w;
    if (v == null || !wt) continue;
    s += wt * f.sign * v; w += wt; n++;
  }
  return w ? { total: s / w, n } : null;
}
