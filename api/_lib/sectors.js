// Long/short entre sectores de EE.UU. (SPDR Select Sector): datos, factores, prueba hacia atrás, par y matriz.
// Factores por par A/B (score de −1 a +1; + favorece a A):
// - val    P/E relativo A/B contra 10 años (worldperatio, filtrado de datos anómalos). z −2 → +1.
// - rev    z del cociente de precios contra 5 años (z −2 → +1); la prueba ADF decide si cuenta.
// - mom    variación del cociente en 13 semanas (±10% → ±1).
// - mom12  momentum de 12 meses sin el último (semanas 52 a 4; ±20% → ±1): el "momentum de industria" clásico.
// - macro  sensibilidad macro: regresión de 3 años de los rendimientos semanales del cociente contra los cambios semanales de la tasa a 10 años,
//          la pendiente 10Y − 3M, el crédito (HYG/IEF), el dólar (DXY) y el petróleo; × la variación de cada variable en las últimas 13 semanas
//          = rendimiento relativo que "explican" las tendencias macro actuales (±5% → ±1). Supone que las tendencias macro siguen.
// Todo con Yahoo (sin claves), así la prueba hacia atrás y el panel usan exactamente lo mismo.
import { yahooSeries } from './yahoo.js';
import { worldPe } from './worldpe.js';
import { settle, clean } from './util.js';
import { clamp, addDays, weekly, lastIdx, mean, sd, meanReversion, hedgeRatio, runBacktest } from './backtest.js';
import { zStats, relativePe } from './relval.js';
import { SECTOR_MODEL, SECTOR_MODEL_V0 } from '../../src/model.js';
import { ETF_LAUNCH } from './sources/val.js';

export const SECTOR_ETFS = [
  { id: 'XLK', name: 'Tecnología', wpe: 'sector/sp-500-information-technology' },
  { id: 'XLC', name: 'Comunicaciones', wpe: 'sector/sp-500-communication-services' },
  { id: 'XLY', name: 'Consumo discrecional', wpe: 'sector/sp-500-consumer-discretionary' },
  { id: 'XLP', name: 'Consumo básico', wpe: 'sector/sp-500-consumer-staples' },
  { id: 'XLE', name: 'Energía', wpe: 'sector/sp-500-energy' },
  { id: 'XLF', name: 'Financiero', wpe: 'sector/sp-500-financials' },
  { id: 'XLV', name: 'Salud', wpe: 'sector/sp-500-health-care' },
  { id: 'XLI', name: 'Industrial', wpe: 'sector/sp-500-industrials' },
  { id: 'XLB', name: 'Materiales', wpe: 'sector/sp-500-materials' },
  { id: 'XLRE', name: 'Real estate', wpe: 'sector/sp-500-real-estate' },
  { id: 'XLU', name: 'Servicios públicos', wpe: 'sector/sp-500-utilities' },
];
export const SECTOR_FACTORS = [
  { key: 'val', label: 'Valuación relativa (P/E)' },
  { key: 'rev', label: 'Reversión del precio relativo' },
  { key: 'mom', label: 'Momentum del cociente (13 semanas)' },
  { key: 'mom12', label: 'Momentum de 12 meses (sin el último)' },
  { key: 'macro', label: 'Sensibilidad macro × tendencias actuales' },
];
// Variables macro: id → [nombre, cómo se mide el cambio semanal ('diff' en puntos o 'log' en %), ticker(s)].
export const MACRO = [
  { key: 'y10', label: 'Tasa 10 años', kind: 'diff' },
  { key: 'curve', label: 'Pendiente 10Y − 3M', kind: 'diff' },
  { key: 'credit', label: 'Crédito (HYG/IEF)', kind: 'log' },
  { key: 'usd', label: 'Dólar (DXY)', kind: 'log' },
  { key: 'oil', label: 'Petróleo (WTI)', kind: 'log' },
];
const MACRO_TICKERS = { tnx: '^TNX', irx: '^IRX', hyg: 'HYG', ief: 'IEF', dxy: 'DX-Y.NYB', oil: 'CL=F' };

/** Precios (10 años), P/E (worldperatio) y variables macro semanales. */
export async function loadSectorData() {
  const errors = [];
  const d = await settle({
    ...Object.fromEntries(SECTOR_ETFS.map((s) => [`px ${s.id}`, () => yahooSeries(s.id, '10y')])),
    ...Object.fromEntries(SECTOR_ETFS.map((s) => [`pe ${s.id}`, () => worldPe(s.wpe)])),
    ...Object.fromEntries(Object.entries(MACRO_TICKERS).map(([k, t]) => [`m ${k}`, () => yahooSeries(t, '10y', { adjusted: k === 'hyg' || k === 'ief' })])),
  }, errors);
  const S = Object.fromEntries(SECTOR_ETFS.map((s) => [s.id, { px: d[`px ${s.id}`] || [], W: d[`pe ${s.id}`] || null }]));
  const M = Object.fromEntries(Object.keys(MACRO_TICKERS).map((k) => [k, d[`m ${k}`] || []]));
  return { S, macro: macroWeekly(M), errors };
}

/** Variables macro semanales { semana → { y10, curve, credit, usd, oil } } (niveles; los cambios se toman después). */
export function macroWeekly(M) {
  const w = Object.fromEntries(Object.entries(M).map(([k, s]) => [k, weekly(s)]));
  const weeks = [...w.tnx.keys()].filter((k) => w.irx.has(k) && w.hyg.has(k) && w.ief.has(k) && w.dxy.has(k) && w.oil.has(k) && w.oil.get(k) > 0).sort();
  return weeks.map((k) => ({ d: k, y10: w.tnx.get(k), curve: w.tnx.get(k) - w.irx.get(k), credit: w.hyg.get(k) / w.ief.get(k), usd: w.dxy.get(k), oil: w.oil.get(k) }));
}
const chg = (kind, a, b) => (kind === 'diff' ? b - a : Math.log(b / a));

/** Mínimos cuadrados con constante: y ~ X (filas = observaciones). Devuelve los coeficientes sin la constante (o null si es singular). */
export function ols(X, y) {
  const n = X.length, k = X[0].length + 1;
  const A = Array.from({ length: k }, () => Array(k).fill(0)), b = Array(k).fill(0);
  for (let i = 0; i < n; i++) {
    const x = [1, ...X[i]];
    for (let r = 0; r < k; r++) { b[r] += x[r] * y[i]; for (let c = 0; c < k; c++) A[r][c] += x[r] * x[c]; }
  }
  // Gauss-Jordan
  for (let c = 0; c < k; c++) {
    let p = c; for (let r = c + 1; r < k; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) < 1e-12) return null;
    [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
    for (let r = 0; r < k; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let j = c; j < k; j++) A[r][j] -= f * A[c][j]; b[r] -= f * b[c]; }
  }
  return b.map((v, i) => v / A[i][i]).slice(1);
}

/**
 * Factor macro en la semana t (índices sobre `weeks`, alineados con `mac`): betas con 156 semanas que terminan en t, y tendencia = cambio de cada
 * variable en 13 semanas. Devuelve { score, pred (% en 13 semanas), parts: [{ key, beta, trend, contrib }] } o null.
 */
export function macroFactor(ratio, mac, t, win = 156) {
  if (t < win + 1 || !mac[t] || !mac[t - 13]) return null;
  const X = [], y = [];
  for (let i = t - win + 1; i <= t; i++) {
    if (!mac[i] || !mac[i - 1]) continue;
    X.push(MACRO.map((m) => chg(m.kind, mac[i - 1][m.key], mac[i][m.key])));
    y.push(Math.log(ratio[i] / ratio[i - 1]));
  }
  if (y.length < 100) return null;
  const beta = ols(X, y);
  if (!beta) return null;
  const parts = MACRO.map((m, j) => { const trend = chg(m.kind, mac[t - 13][m.key], mac[t][m.key]); return { key: m.key, label: m.label, beta: beta[j], trend, contrib: beta[j] * trend * 100 }; });
  const pred = parts.reduce((a, p) => a + p.contrib, 0);
  return { score: clamp(pred / 5), pred, parts };
}

/** Observaciones semanales de los 55 pares de sectores con sus factores y el rendimiento futuro del cociente (para la prueba hacia atrás). */
export function buildSectorObservations({ S, macro }, { horizons = [13, 26] } = {}) {
  const ids = SECTOR_ETFS.map((s) => s.id).filter((id) => S[id]?.px.length > 300);
  const W = Object.fromEntries(ids.map((id) => [id, weekly(S[id].px)]));
  const macBy = new Map(macro.map((m) => [m.d, m]));
  const obs = [];
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const a = ids[i], b = ids[j];
    const weeks = [...W[a].keys()].filter((k) => W[b].has(k)).sort();
    const ratio = weeks.map((k) => W[a].get(k) / W[b].get(k));
    const mac = weeks.map((k) => macBy.get(k) || null);
    const Wa = S[a].W, Wb = S[b].W;
    // Solo meses posteriores al lanzamiento de cada ETF (antes, worldperatio rellena con datos que no son del ETF).
    const after = (W) => (W ? W.history.filter((p) => !ETF_LAUNCH[W.etf] || p.d.slice(0, 7) >= ETF_LAUNCH[W.etf]) : []);
    const pbm = new Map(after(Wb).map((p) => [p.d.slice(0, 7), p.v]));
    const peRel = Wa ? clean(after(Wa).filter((p) => pbm.get(p.d.slice(0, 7)) > 0 && p.v > 0).map((p) => ({ d: p.d, v: p.v / pbm.get(p.d.slice(0, 7)) }))) : [];
    for (let t = 0; t < weeks.length; t++) {
      const w = weeks[t];
      const o = { a, b, d: w, s: {} };
      for (const h of horizons) o[`f${h}`] = t + h < weeks.length ? Math.log(ratio[t + h] / ratio[t]) : null;
      if (horizons.every((h) => o[`f${h}`] == null)) continue;
      if (t >= 260) {
        const win = ratio.slice(t - 260, t + 1), m = mean(win), s = sd(win, m);
        o.s.rev = clamp(-((ratio[t] - m) / s) / 2);
        const mr = meanReversion(win);
        o.mr = mr ? { stationary: mr.stationary, halfLife: mr.halfLife } : null;
      }
      if (t >= 13) o.s.mom = clamp(((ratio[t] / ratio[t - 13]) - 1) * 10);
      if (t >= 52) o.s.mom12 = clamp(((ratio[t - 4] / ratio[t - 52]) - 1) * 5);
      const hiI = lastIdx(peRel, addDays(w, -5)), loI = lastIdx(peRel, addDays(w, -3653)) + 1;
      if (hiI - loI + 1 >= 96) { const pw = peRel.slice(loI, hiI + 1).map((p) => p.v); const m = mean(pw), s = sd(pw, m); if (s > 0) o.s.val = clamp(-((pw.at(-1) - m) / s) / 2); }
      const mf = macroFactor(ratio, mac, t);
      if (mf) o.s.macro = mf.score;
      obs.push(o);
    }
  }
  return obs;
}

/** Endpoint `sbt`: prueba hacia atrás de sectores (55 pares) a 13 y 26 semanas. */
export async function sectorBacktest() {
  const D = await loadSectorData();
  const obs = buildSectorObservations(D);
  const opts = (h) => ({ h, factorList: SECTOR_FACTORS, models: { s1: SECTOR_MODEL.factors, base: SECTOR_MODEL_V0 } });
  return { id: 'sbt', name: 'Prueba hacia atrás del modelo de sectores', model: SECTOR_MODEL, h26: runBacktest(obs, opts(26)), h13: runBacktest(obs, opts(13)), errors: D.errors };
}

const weeklyClose = (s) => { const m = weekly(s); return [...m.entries()].sort((x, y) => (x[0] < y[0] ? -1 : 1)).map(([d, v]) => ({ d, v })); };

/** Endpoint `spair` (?a=XLK&b=XLU): cociente, velas, z, tendencia, P/E relativo, cobertura, reversión y factores del modelo. */
export async function sectorPair(params = {}) {
  const a = String(params.a || '').toUpperCase(), b = String(params.b || '').toUpperCase();
  const A = SECTOR_ETFS.find((s) => s.id === a), B = SECTOR_ETFS.find((s) => s.id === b);
  if (!A || !B || a === b) throw new Error(`Par inválido: usar a y b entre ${SECTOR_ETFS.map((s) => s.id).join(', ')}`);
  const errors = [];
  const d = await settle({
    [`Yahoo ${a}`]: () => yahooSeries(a, '10y'), [`Yahoo ${b}`]: () => yahooSeries(b, '10y'),
    [`worldperatio ${a}`]: () => worldPe(A.wpe), [`worldperatio ${b}`]: () => worldPe(B.wpe),
    ...Object.fromEntries(Object.entries(MACRO_TICKERS).map(([k, t]) => [`macro ${k}`, () => yahooSeries(t, '10y', { adjusted: k === 'hyg' || k === 'ief' })])),
  }, errors);
  const sa = d[`Yahoo ${a}`], sb = d[`Yahoo ${b}`];
  if (!sa || !sb) throw new Error(errors.map((e) => `${e.source}: ${e.message}`).join(' · ') || 'Sin precios');
  const { ratioSeries, weeklyCandles, priceRatioBlock } = await import('./sources/pair.js');
  const candles = weeklyCandles(ratioSeries(sa, sb));
  const block = priceRatioBlock(candles);
  const wa = d[`worldperatio ${a}`], wb = d[`worldperatio ${b}`];
  // Factores con los mismos cálculos que la prueba hacia atrás (cierres semanales).
  const ka = weeklyClose(sa), kb = new Map(weeklyClose(sb).map((p) => [p.d, p.v]));
  const weeks = ka.filter((p) => kb.has(p.d));
  const ratio = weeks.map((p) => p.v / kb.get(p.d));
  const t = ratio.length - 1;
  let macro = null;
  if (Object.keys(MACRO_TICKERS).every((k) => d[`macro ${k}`])) {
    const mw = macroWeekly(Object.fromEntries(Object.keys(MACRO_TICKERS).map((k) => [k, d[`macro ${k}`]])));
    const by = new Map(mw.map((m) => [m.d, m]));
    // La semana en curso puede no tener todas las variables: se usa la última semana completa.
    let tt = t; while (tt > 0 && !by.get(weeks[tt].d)) tt--;
    macro = macroFactor(ratio, weeks.map((p) => by.get(p.d) || null), tt);
    if (macro) macro.asOf = weeks[tt].d;
  }
  const mom12 = t >= 52 ? clamp(((ratio[t - 4] / ratio[t - 52]) - 1) * 5) : null;
  return {
    id: 'spair', a, b, names: { a: A.name, b: B.name },
    candles: candles.map(({ d: w, o, h, l, c }) => ({ d: w, o, h, l, c })), ...block,
    pe: wa && wb ? relativePe(wa, wb) : null,
    hedge: hedgeRatio(sa, sb, 104), meanReversion: meanReversion(candles.slice(-261).map((c) => c.c)),
    mom12: mom12 == null ? null : { score: mom12, chg: (ratio[t - 4] / ratio[t - 52] - 1) * 100 }, macro,
    source: 'Yahoo Finance (precios con dividendos y variables macro) y worldperatio (P/E); cálculo propio', errors,
  };
}

/** Endpoint `spairs`: matriz de los 110 pares ordenados con z del P/E relativo (10 años; si no, 3) y del precio relativo (5 años). */
export async function sectorPairs() {
  const errors = [];
  const d = await settle(Object.fromEntries([
    ...SECTOR_ETFS.map((s) => [`Yahoo ${s.id}`, () => yahooSeries(s.id, '10y')]),
    ...SECTOR_ETFS.map((s) => [`worldperatio ${s.id}`, () => worldPe(s.wpe)]),
  ]), errors);
  const { ratioSeries, weeklyCandles } = await import('./sources/pair.js');
  const cells = [];
  for (const A of SECTOR_ETFS) for (const B of SECTOR_ETFS) {
    if (A.id === B.id) continue;
    const sa = d[`Yahoo ${A.id}`], sb = d[`Yahoo ${B.id}`];
    const px = sa && sb ? zStats(weeklyCandles(ratioSeries(sa, sb)).map((c) => ({ d: c.d, v: c.c })), 5) : null;
    const wa = d[`worldperatio ${A.id}`], wb = d[`worldperatio ${B.id}`];
    const pe = wa && wb ? relativePe(wa, wb) : null;
    const peWin = pe && ([pe.win.y10, pe.win.y3].find((w) => w?.ok) || null);
    cells.push({ a: A.id, b: B.id, zPrice: px?.z ?? null, zPe: peWin?.z ?? null, peYears: peWin?.years ?? null });
  }
  return { id: 'spairs', sectors: SECTOR_ETFS.map(({ id, name }) => ({ id, name })), cells, source: 'Yahoo Finance y worldperatio; cálculo propio', errors };
}
