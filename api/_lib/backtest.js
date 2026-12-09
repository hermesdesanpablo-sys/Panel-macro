// Prueba hacia atrás del modelo de Comparar (señales de src/signals.js) sobre los 55 pares de países, con datos semanales.
// En cada semana t se recalcula cada factor solo con información disponible en t (IPC con 45 días de rezago de publicación, P/E mensual,
// ventanas que terminan en t) y se lo compara con el rendimiento del cociente A/B (ETF MSCI con dividendos) en las 13 y 26 semanas siguientes.
// Métricas por factor: correlación con el rendimiento futuro (IC), acierto de signo con señal clara y diferencia de rendimiento entre señales
// fuertes a favor y en contra. Pesos calibrados = proporcionales al IC (los factores con IC ≤ 0 quedan en 0), estimados en la primera mitad
// de la muestra y evaluados en la segunda (fuera de muestra), para no sobreajustar.
// Además se prueba si filtrar por reversión a la media (ADF y vida media del logaritmo del cociente) mejora el factor de reversión.
import { yahooSeries } from './yahoo.js';
import { worldPe } from './worldpe.js';
import { bis } from './bis.js';
import { settle, clean } from './util.js';
import { MODEL, MODEL_V1, MODEL_V2, combine } from '../../src/model.js';
import { embi } from './sources/usd.js';
import { cotHistory, cotZSeries, COT_MARKETS } from './cot.js';

export const BT_ETF = { ar: 'ARGT', br: 'EWZ', us: 'EUSA', eu: 'EZU', mx: 'EWW', ca: 'EWC', co: 'COLO', cl: 'ECH', pe: 'EPU', jp: 'EWJ', in: 'INDA' };
// Moneda: ticker de Yahoo y signo para "apreciación de la moneda local" (USDXXX sube = se deprecia; EURUSD y DXY al revés).
export const BT_FX = { ar: ['ARS=X', -1], br: ['BRL=X', -1], us: ['DX-Y.NYB', 1], eu: ['EURUSD=X', 1], mx: ['MXN=X', -1], ca: ['CAD=X', -1], co: ['COP=X', -1], cl: ['CLP=X', -1], pe: ['PEN=X', -1], jp: ['JPY=X', -1], in: ['INR=X', -1] };
export const BT_BIS = { ar: 'AR', br: 'BR', us: 'US', eu: 'XM', mx: 'MX', ca: 'CA', co: 'CO', cl: 'CL', pe: 'PE', jp: 'JP', in: 'IN' };
const WPE = { ar: 'area/argentina', br: 'area/brazil', us: 'area/united-states', eu: 'area/europe', mx: 'area/mexico', ca: 'area/canada', co: 'area/colombia', cl: 'area/chile', pe: 'area/peru', jp: 'area/japan', in: 'area/india' };

// Factores con la misma escala que src/signals.js (score de −1 a +1; + favorece a A).
export const FACTORS = [
  { key: 'val', label: 'Valuación relativa (P/E)', w: 25 },
  { key: 'rev', label: 'Reversión del precio relativo', w: 10 },
  { key: 'mom', label: 'Momentum del cociente (13 semanas)', w: 15 },
  { key: 'fx', label: 'Moneda contra el USD (3 meses)', w: 20 },
  { key: 'cpi', label: 'Tendencia de la inflación (3 meses)', w: 15 },
  { key: 'rates', label: 'Tendencia de tasas (política, 3 meses)', w: 15 },
  { key: 'real', label: 'Tasa real (política − inflación), A − B', w: 0 },
  { key: 'embi', label: 'Riesgo soberano: cambio del EMBI en 3 meses', w: 0 },
  { key: 'tot', label: 'Términos de intercambio (commodities × exposición, 3 meses)', w: 0 },
  { key: 'usd', label: 'Régimen del dólar (DXY 3 meses × emergente vs desarrollado)', w: 0 },
  { key: 'cot', label: 'Posicionamiento especulativo en la moneda (COT, z 3 años), A − B', w: 0 },
];
// Exposición aproximada a commodities (participación en exportaciones netas; negativo = importador neto). cu cobre, oil petróleo, soy soja, au oro.
export const TOT_EXPOSURE = { cl: { cu: 0.5 }, pe: { cu: 0.3, au: 0.2 }, co: { oil: 0.35 }, br: { oil: 0.1, soy: 0.15 }, ar: { soy: 0.3 }, mx: { oil: 0.05 },
  ca: { oil: 0.2 }, us: {}, eu: { oil: -0.1 }, jp: { oil: -0.15 }, in: { oil: -0.2 } };
export const EMERGING = new Set(['ar', 'br', 'mx', 'co', 'cl', 'pe', 'in']);
const CMD_TICKERS = { cu: 'HG=F', oil: 'CL=F', soy: 'ZS=F', au: 'GC=F' };
export const clamp = (v) => Math.max(-1, Math.min(1, v));
const DAY = 864e5;
export const addDays = (d, n) => new Date(Date.parse(`${d}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
export const weekKey = (d) => { const t = new Date(`${d}T12:00:00Z`); t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7)); return t.toISOString().slice(0, 10); };
/** Serie diaria → último valor de cada semana { semana (lunes) → v }. */
export const weekly = (s) => { const m = new Map(); for (const p of s) m.set(weekKey(p.d), p.v); return m; };
/** Último valor con fecha ≤ d (búsqueda binaria sobre [{d,v}] ordenada). */
export function asOf(s, d) {
  let lo = 0, hi = s.length - 1, r = -1;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (s[mid].d <= d) { r = mid; lo = mid + 1; } else hi = mid - 1; }
  return r < 0 ? null : s[r].v;
}
/** Índice del último elemento con fecha ≤ d (−1 si ninguno). */
export const lastIdx = (s, d) => { let lo = 0, hi = s.length - 1, r = -1; while (lo <= hi) { const mid = (lo + hi) >> 1; if (s[mid].d <= d) { r = mid; lo = mid + 1; } else hi = mid - 1; } return r; };
export const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
export const sd = (a, m = mean(a)) => Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1));
export function corr(x, y) {
  const n = x.length; if (n < 10) return null;
  const mx = mean(x), my = mean(y);
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2; }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
}

/** Reversión a la media del logaritmo del cociente: ADF simple (Δy = a + b·y₋₁) y vida media = −ln 2 / ln(1 + b). */
export function meanReversion(vals) {
  const y = vals.map(Math.log), n = y.length - 1;
  if (n < 50) return null;
  const x = y.slice(0, -1), dy = y.slice(1).map((v, i) => v - y[i]);
  const mx = mean(x), md = mean(dy);
  let sxy = 0, sxx = 0;
  for (let i = 0; i < n; i++) { sxy += (x[i] - mx) * (dy[i] - md); sxx += (x[i] - mx) ** 2; }
  const b = sxy / sxx, a = md - b * mx;
  const res = dy.map((v, i) => v - a - b * x[i]);
  const s2 = res.reduce((s, r) => s + r * r, 0) / (n - 2);
  const tstat = b / Math.sqrt(s2 / sxx);
  const halfLife = b < 0 ? -Math.log(2) / Math.log(1 + b) : null; // en semanas
  return { tstat, halfLife, stationary: tstat < -2.86 }; // −2,86: valor crítico ADF al 5% con constante
}

/** Ratio de cobertura con rendimientos semanales (log) de los últimos `weeks`: beta de A sobre B, cociente de volatilidades y correlación. */
export function hedgeRatio(a, b, weeks = 104) {
  const wa = weekly(a), wb = weekly(b);
  const keys = [...wa.keys()].filter((k) => wb.has(k)).sort().slice(-(weeks + 1));
  const ra = [], rb = [];
  for (let i = 1; i < keys.length; i++) { ra.push(Math.log(wa.get(keys[i]) / wa.get(keys[i - 1]))); rb.push(Math.log(wb.get(keys[i]) / wb.get(keys[i - 1]))); }
  if (ra.length < 52) return null;
  const c = corr(ra, rb), sa = sd(ra), sb = sd(rb);
  return { beta: c * sa / sb, volRatio: sa / sb, corr: c, volA: sa * Math.sqrt(52) * 100, volB: sb * Math.sqrt(52) * 100, weeks: ra.length };
}

/** Datos de los 11 países para la prueba (precios 10 años, monedas, IPC y tasa de política del BIS, P/E mensual de worldperatio). */
export async function loadBacktestData(only = null) {
  const ids = only || Object.keys(BT_ETF);
  const errors = [];
  const from = new Date(Date.now() - 11 * 365.25 * DAY);
  const d = await settle({
    ...Object.fromEntries(ids.map((id) => [`px ${id}`, () => yahooSeries(BT_ETF[id], '10y')])),
    ...Object.fromEntries(ids.map((id) => [`fx ${id}`, () => yahooSeries(BT_FX[id][0], '10y', { adjusted: false })])),
    ...Object.fromEntries(ids.map((id) => [`pe ${id}`, () => worldPe(WPE[id]).then((w) => w.history)])),
    ...Object.fromEntries(ids.map((id) => [`cpi ${id}`, () => bis('WS_LONG_CPI', `M.${BT_BIS[id]}.771`, from)])),
    ...Object.fromEntries(ids.map((id) => [`pol ${id}`, () => bis('WS_CBPOL', `D.${BT_BIS[id]}`, from)])),
    ...Object.fromEntries(Object.entries(CMD_TICKERS).map(([k, t]) => [`cmd ${k}`, () => yahooSeries(t, '10y', { adjusted: false })])),
    // COT de la CFTC: futuros de la moneda de cada país (en EE.UU., el índice dólar). Solo BR, MX, CA, EU, JP y US.
    'CFTC COT monedas': () => {
      const ms = COT_MARKETS.filter((m) => m.group === 'fx' && ids.includes(m.cid));
      return ms.length ? cotHistory(from.toISOString().slice(0, 10), ms).then((H) => Object.fromEntries(ms.map((m) => [m.cid, cotZSeries(H[m.code] || [])]))) : Promise.resolve({});
    },
    'EMBI (BCRD)': () => (ids.some((id) => ['ar', 'br', 'mx', 'co', 'cl', 'pe'].includes(id)) ? embi() : Promise.resolve({ series: {} })),
  }, errors);
  const E = d['EMBI (BCRD)']?.series || {};
  const cmd = Object.fromEntries(Object.keys(CMD_TICKERS).map((k) => [k, d[`cmd ${k}`] || []]));
  const C = Object.fromEntries(ids.map((id) => [id, { px: d[`px ${id}`] || [], fx: d[`fx ${id}`] || [], pe: d[`pe ${id}`] || [], cpi: d[`cpi ${id}`] || [], pol: d[`pol ${id}`] || [], embi: E[id] || [], cot: d['CFTC COT monedas']?.[id] || [] }]));
  C._cmd = cmd;
  C._dxy = d['fx us'] || [];
  return { C, errors };
}

/** Observaciones semanales (par, semana) con los scores de cada factor y el rendimiento futuro del cociente. Pura: testeable sin red. */
export function buildObservations(C, { horizons = [13, 26], step = 1, latest = false } = {}) {
  const ids = Object.keys(C).filter((id) => !id.startsWith('_') && C[id].px.length > 300);
  const cmd = C._cmd || {}, dxy = C._dxy || [];
  // Términos de intercambio: Σ exposición × variación (log) del commodity en 3 meses, en %.
  const tot = (id, w) => { let s = 0; for (const [k, e] of Object.entries(TOT_EXPOSURE[id] || {})) { const x0 = asOf(cmd[k] || [], addDays(w, -91)), x1 = asOf(cmd[k] || [], w); if (!x0 || !x1) return null; s += e * Math.log(x1 / x0) * 100; } return s; };
  const W = Object.fromEntries(ids.map((id) => [id, weekly(C[id].px)]));
  const obs = [];
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const a = ids[i], b = ids[j];
    const weeks = [...W[a].keys()].filter((k) => W[b].has(k)).sort();
    const ratio = weeks.map((k) => W[a].get(k) / W[b].get(k));
    // P/E relativo mensual (último dato del mes ≤ semana).
    const peA = C[a].pe, peB = C[b].pe;
    const pbm = new Map(peB.map((p) => [p.d.slice(0, 7), p.v]));
    const peRel = clean(peA.filter((p) => pbm.get(p.d.slice(0, 7)) > 0 && p.v > 0).map((p) => ({ d: p.d, v: p.v / pbm.get(p.d.slice(0, 7)) })));
    for (let t = latest ? weeks.length - 1 : 0; t < weeks.length; t += step) {
      const w = weeks[t];
      const o = { a, b, d: w, s: {} };
      // Rendimiento futuro (log) del cociente.
      for (const h of horizons) o[`f${h}`] = t + h < weeks.length ? Math.log(ratio[t + h] / ratio[t]) : null;
      if (!latest && horizons.every((h) => o[`f${h}`] == null)) continue;
      // Reversión: z del cociente contra 5 años (260 semanas) que terminan en t.
      if (t >= 260) {
        const win = ratio.slice(t - 260, t + 1), m = mean(win), s = sd(win, m);
        o.s.rev = clamp(-((ratio[t] - m) / s) / 2);
        const mr = meanReversion(win);
        o.mr = mr ? { stationary: mr.stationary, halfLife: mr.halfLife } : null;
      }
      // Momentum: variación del cociente en 13 semanas (±10% → ±1).
      if (t >= 13) o.s.mom = clamp(((ratio[t] / ratio[t - 13]) - 1) * 100 / 10);
      // Valuación: z del P/E relativo contra 10 años (meses ≤ t; P/E del mes disponible al cierre del mes).
      const hiI = lastIdx(peRel, addDays(w, -5)), loI = lastIdx(peRel, addDays(w, -3653)) + 1;
      if (hiI - loI + 1 >= 96) { const pw = peRel.slice(loI, hiI + 1).map((p) => p.v); const m = mean(pw), s = sd(pw, m); o.s.val = clamp(-((pw.at(-1) - m) / s) / 2); }
      // Moneda: apreciación a 3 meses de A menos la de B (±5 pp → ±1).
      const ap = (id) => { const [, sg] = BT_FX[id]; const x0 = asOf(C[id].fx, addDays(w, -91)), x1 = asOf(C[id].fx, w); return x0 && x1 ? sg * (x1 / x0 - 1) * 100 : null; };
      const fa = ap(a), fb = ap(b);
      if (fa != null && fb != null) o.s.fx = clamp((fa - fb) / 5);
      // Inflación: baja del IPC a/a en 3 meses (dato publicado con 45 días de rezago), A menos B (±100 pb → ±1).
      const dc = (id) => { const x1 = asOf(C[id].cpi, addDays(w, -45)), x0 = asOf(C[id].cpi, addDays(w, -136)); return x1 != null && x0 != null ? (x1 - x0) * 100 : null; };
      const ia = dc(a), ib = dc(b);
      if (ia != null && ib != null) o.s.cpi = clamp((ib - ia) / 100);
      // Tasas: baja de la tasa de política en 3 meses, A menos B (±75 pb → ±1). En vivo se usa el bono ~2 años si existe.
      const dr = (id) => { const x1 = asOf(C[id].pol, w), x0 = asOf(C[id].pol, addDays(w, -91)); return x1 != null && x0 != null ? (x1 - x0) * 100 : null; };
      const ra = dr(a), rb = dr(b);
      if (ra != null && rb != null) o.s.rates = clamp((rb - ra) / 75);
      // Tasa real (política − IPC a/a publicado), A − B: ±5 pp → ±1.
      const rr = (id) => { const p = asOf(C[id].pol, w), c = asOf(C[id].cpi, addDays(w, -45)); return p != null && c != null ? p - c : null; };
      const qa = rr(a), qb = rr(b);
      if (qa != null && qb != null) o.s.real = clamp((qa - qb) / 5);
      // Riesgo soberano: el spread que más se ensancha en 3 meses resta (±100 pb → ±1). Solo pares con EMBI de los dos.
      const de = (id) => { const x1 = asOf(C[id].embi, w), x0 = asOf(C[id].embi, addDays(w, -91)); return x1 != null && x0 != null ? x1 - x0 : null; };
      const ea = de(a), eb = de(b);
      if (ea != null && eb != null && C[a].embi.length && C[b].embi.length) o.s.embi = clamp((eb - ea) / 100);
      // Términos de intercambio A − B (±5% → ±1).
      const ta = tot(a, w), tb = tot(b, w);
      if (ta != null && tb != null && (ta !== 0 || tb !== 0)) o.s.tot = clamp((ta - tb) / 5);
      // Régimen del dólar: DXY que sube resta a los emergentes frente a los desarrollados (±5% → ±1).
      const em = (EMERGING.has(a) ? 1 : 0) - (EMERGING.has(b) ? 1 : 0);
      const d0 = asOf(dxy, addDays(w, -91)), d1 = asOf(dxy, w);
      if (em && d0 && d1) o.s.usd = clamp((-em * (d1 / d0 - 1) * 100) / 5);
      // Posicionamiento: z del neto especulativo en la moneda de A menos el de B (z ±2 → ±1; + = moneda de A más cargada a la compra).
      const za = asOf(C[a].cot || [], w), zb = asOf(C[b].cot || [], w);
      if (za != null && zb != null) o.s.cot = clamp((za - zb) / 2);
      if (latest) o.raw = { cotA: za, cotB: zb, realA: qa, realB: qb, embiA: ea, embiB: eb, totA: ta, totB: tb, em, dxy: d0 && d1 ? (d1 / d0 - 1) * 100 : null };
      obs.push(o);
    }
  }
  return obs;
}

/** Métricas de un score contra el rendimiento futuro: IC, acierto de signo (|score| ≥ 0,25) y spread de rendimiento (score ≥ 0,5 vs ≤ −0,5). */
export function scoreStats(pairs) {
  const x = pairs.map((p) => p[0]), y = pairs.map((p) => p[1]);
  const clear = pairs.filter(([s]) => Math.abs(s) >= 0.25);
  const hit = clear.length ? clear.filter(([s, r]) => Math.sign(s) === Math.sign(r)).length / clear.length : null;
  const hiR = pairs.filter(([s]) => s >= 0.5).map((p) => p[1]), loR = pairs.filter(([s]) => s <= -0.5).map((p) => p[1]);
  const spread = hiR.length >= 20 && loR.length >= 20 ? (mean(hiR) - mean(loR)) * 100 : null;
  return { n: pairs.length, ic: corr(x, y), hit, clear: clear.length, spread };
}

/** Prueba completa: métricas por factor (total, primera y segunda mitad) y desempeño del modelo actual (v2) contra el anterior (v1). */
export function runBacktest(obs, { h = 26, factorList = FACTORS, models = { v3: MODEL.factors, v2: MODEL_V2, v1: MODEL_V1 } } = {}) {
  const key = `f${h}`;
  const use = obs.filter((o) => o[key] != null);
  const dates = [...new Set(use.map((o) => o.d))].sort();
  const split = dates[Math.floor(dates.length / 2)];
  const half = (o) => (o.d < split ? 'is' : 'oos');
  const factors = factorList.map((f) => {
    const all = use.filter((o) => o.s[f.key] != null).map((o) => [o.s[f.key], o[key], half(o)]);
    return { key: f.key, label: f.label, model: Object.values(models)[0]?.[f.key], all: scoreStats(all), is: scoreStats(all.filter((p) => p[2] === 'is')), oos: scoreStats(all.filter((p) => p[2] === 'oos')) };
  });
  const evalModel = (factorsDef, part) => {
    const rows = use.filter((o) => (part ? half(o) === part : true)).map((o) => [combine(o.s, factorsDef, o.mr?.stationary), o[key]]).filter(([c]) => c && c.n >= 2);
    const st = scoreStats(rows.map(([c, r]) => [c.total, r]));
    const bucket = (lo, hi) => {
      const b = rows.filter(([c]) => Math.abs(c.total) >= lo && Math.abs(c.total) < hi).map(([c, r]) => Math.sign(c.total) * r);
      return b.length ? { n: b.length, hit: b.filter((r) => r > 0).length / b.length, avg: mean(b) * 100 } : null;
    };
    return { ic: st.ic, n: st.n, strong: bucket(MODEL.strong, 9), tilt: bucket(MODEL.tilt, MODEL.strong) };
  };
  const revRows = (cond) => use.filter((o) => o.s.rev != null && o.mr && cond(o.mr)).map((o) => [o.s.rev, o[key]]);
  return {
    h, split, from: dates[0], to: dates.at(-1), pairs: new Set(use.map((o) => `${o.a}-${o.b}`)).size, factors,
    models: Object.fromEntries(Object.entries(models).map(([k, def]) => [k, { all: evalModel(def), is: evalModel(def, 'is'), oos: evalModel(def, 'oos') }])),
    meanReversion: { stationary: scoreStats(revRows((m) => m.stationary)), nonStationary: scoreStats(revRows((m) => !m.stationary)) },
  };
}

/** Endpoint `bt`: carga, observaciones y prueba a 13 y 26 semanas (sin las observaciones, que pesan mucho). */
export default async function backtest() {
  const { C, errors } = await loadBacktestData();
  const obs = buildObservations(C);
  return {
    id: 'bt', name: 'Prueba hacia atrás del modelo de Comparar', model: MODEL, h26: runBacktest(obs, { h: 26 }), h13: runBacktest(obs, { h: 13 }),
    note: 'Cociente de ETF MSCI con dividendos (Yahoo), P/E de worldperatio, IPC y tasa de política del BIS, monedas de Yahoo. Información disponible en cada fecha (IPC con 45 días de rezago).',
    errors,
  };
}
