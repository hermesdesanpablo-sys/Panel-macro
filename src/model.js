// Modelo de Comparar (v2, calibrado con la prueba hacia atrás de api/_lib/backtest.js sobre 55 pares, 2016–2026, horizonte 26 semanas).
// Lo usan la conclusión en vivo (src/signals.js) y la prueba hacia atrás, para que midan exactamente lo mismo.
// Cada factor da un score de −1 a +1 (+ favorece a A) y entra con su peso y su signo:
// - val   P/E relativo vs 10 años (z −2 → +1)                     peso 30, a favor (barato rinde más)
// - rev   precio relativo vs 5 años (z −2 → +1), solo si el cociente pasa la prueba de reversión a la media (ADF 5%); si no, peso 0
// - mom   variación del cociente en 13 semanas (±10% → ±1)        peso 20, en contra: el que más subió tiende a rendir menos después
// - rates baja de la tasa de política en 3 meses, A − B (±75 pb)  peso 20, en contra: el país que más baja tasas tiende a rendir menos
// - fx, cpi: sin poder predictivo estable en la prueba → solo informativos (peso 0).
// v3 (7-dic-2026) suma, en contra (los tres con el mismo signo en las dos mitades):
// - real  tasa real (política − IPC), A − B (±5 pp)               peso 15: el país con tasa real más alta tendió a rendir menos
// - usd   DXY 3 meses × (emergente − desarrollado) (±5%)          peso 15: después de una suba del dólar, los emergentes se recuperaron
// - embi  cambio del EMBI en 3 meses, solo América Latina (±100 pb) peso 15: el que más bajó su spread tendió a rendir menos después
// - tot (términos de intercambio): sin señal → informativo.
// cot (9-dic-2026): z del neto especulativo de la CFTC en la moneda, A − B (z ±2 → ±1), en contra. En los 15 pares con COT de los dos lados
// (BR, MX, CA, EU, JP, US) el IC es negativo en las dos mitades (−0,06/−0,11 a 26 semanas), pero sumado al modelo (peso 10–20) empeora las
// señales fuertes de 2016–2021 (54% → 52–53%, +3,7% → +2,6–2,8%) aunque mejora mucho las de 2021–2026 (67% → 74–76%): informativo.
// Prueba (26 semanas): señales fuertes 55% (2016–2021) y 63% (2021–2026) de acierto, +2,5% y +5,4% en promedio; v2: 53%/56%, +1,9%/+2,5%.
export const MODEL = {
  version: 'v3',
  factors: {
    val: { w: 30, sign: 1 },
    rev: { w: 30, sign: 1, needsMeanReversion: true },
    mom: { w: 20, sign: -1 },
    rates: { w: 20, sign: -1 },
    real: { w: 15, sign: -1 },
    usd: { w: 15, sign: -1 },
    embi: { w: 15, sign: -1 },
    fx: { w: 0, sign: 1 },
    cpi: { w: 0, sign: 1 },
    tot: { w: 0, sign: 1 },
    cot: { w: 0, sign: -1 },
  },
  strong: 0.45,
  tilt: 0.2,
};
// Modelos anteriores, para comparar en la prueba hacia atrás: v2 (sin real, usd ni embi) y v1 (pesos fijos por criterio, todos a favor).
export const MODEL_V2 = { val: { w: 30, sign: 1 }, rev: { w: 30, sign: 1, needsMeanReversion: true }, mom: { w: 20, sign: -1 }, rates: { w: 20, sign: -1 } };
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

// Sectores de EE.UU. (SPDR), calibrado con la prueba hacia atrás de api/_lib/sectors.js (55 pares, 26 semanas):
// - rev   precio relativo vs 5 años (z −2 → +1)                    peso 70: el factor más fuerte en sectores (IC +0,14/+0,16; +0,20/+0,25 si pasa el ADF)
// - mom12 momentum de 12 meses sin el último (±20% → ±1)           peso 30: chico pero del mismo signo en las dos mitades
// - val (P/E relativo), mom (13 semanas) y macro: cambian de signo entre mitades → informativos.
// Prueba: señales fuertes 57–62% de acierto, +3,1/+3,5% en promedio (2021–2026; la reversión necesita 5 años de historia).
export const SECTOR_MODEL = {
  version: 's1',
  factors: {
    rev: { w: 70, sign: 1 },
    mom12: { w: 30, sign: 1 },
    val: { w: 0, sign: 1 },
    mom: { w: 0, sign: 1 },
    macro: { w: 0, sign: 1 },
  },
  strong: 0.45,
  tilt: 0.2,
};
// Referencia: todos los factores con el mismo peso y a favor (sin calibrar).
export const SECTOR_MODEL_V0 = { val: { w: 20, sign: 1 }, rev: { w: 20, sign: 1 }, mom: { w: 20, sign: 1 }, mom12: { w: 20, sign: 1 }, macro: { w: 20, sign: 1 } };
