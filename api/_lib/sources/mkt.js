// Condiciones de mercado: spreads de crédito corporativo, volatilidad implícita, condiciones financieras y concentración de la bolsa de EE.UU.
// Todo de FRED (con la clave del panel) y Yahoo, sin fuentes nuevas.
//
// Percentil = posición del último dato dentro de su ventana de historia (0 = el más bajo, 100 = el más alto). En las series de
// "estrés" (spreads, volatilidad, índices de condiciones financieras) un percentil alto es tensión; en el resto es solo contexto.
// Los spreads ICE BofA en FRED vienen con solo 3 años de historia (licencia de ICE): la historia larga la da el Baa de Moody's.
import { settle, iso, valueAt } from '../util.js';
import { yahooSeries } from '../yahoo.js';
import { fred } from './us.js';

const FRED_URL = (id) => `https://fred.stlouisfed.org/series/${id}`;
const YAHOO_URL = (t) => `https://finance.yahoo.com/quote/${encodeURIComponent(t)}`;

// unit: 'pb' (spreads en % → pb), 'pts' (puntos de índice), '%' (tasas; variaciones en pb), 'idx' (índices de condiciones, desvíos).
export const CREDIT = [
  { key: 'hy', id: 'BAMLH0A0HYM2', label: 'Alto rendimiento EE.UU. (OAS)', short: 'High yield', stress: true },
  { key: 'ccc', id: 'BAMLH0A3HYC', label: 'Alto rendimiento CCC y menor (OAS)', short: 'CCC', stress: true },
  { key: 'ig', id: 'BAMLC0A0CM', label: 'Grado de inversión EE.UU. (OAS)', short: 'Grado inversión', stress: true },
  { key: 'bbb', id: 'BAMLC0A4CBBB', label: 'Grado de inversión BBB (OAS)', short: 'BBB', stress: true },
  { key: 'em', id: 'BAMLEMCBPIOAS', label: 'Corporativos emergentes en USD (OAS)', short: 'Emergentes', stress: true },
  { key: 'emhy', id: 'BAMLEMHBHYCRPIOAS', label: 'Corporativos emergentes alto rendimiento (OAS)', short: 'Emergentes HY', stress: true },
  { key: 'baa', id: 'BAA10Y', label: 'Moody\'s Baa − Tesoro 10 años', short: 'Baa', stress: true, long: true },
];
export const VOL = [
  { key: 'vix9d', t: '^VIX9D', label: 'VIX 9 días', group: 'Acciones EE.UU.' },
  { key: 'vix', t: '^VIX', label: 'VIX (30 días)', group: 'Acciones EE.UU.', stress: true },
  { key: 'vix3m', t: '^VIX3M', label: 'VIX 3 meses', group: 'Acciones EE.UU.' },
  { key: 'vix6m', t: '^VIX6M', label: 'VIX 6 meses', group: 'Acciones EE.UU.' },
  { key: 'vvix', t: '^VVIX', label: 'VVIX (volatilidad del VIX)', group: 'Acciones EE.UU.' },
  { key: 'skew', t: '^SKEW', label: 'SKEW (cola izquierda)', group: 'Acciones EE.UU.' },
  { key: 'move', t: '^MOVE', label: 'MOVE (bonos del Tesoro)', group: 'Tasas', stress: true },
  { key: 'ovx', t: '^OVX', label: 'OVX (petróleo)', group: 'Commodities' },
  { key: 'gvz', t: '^GVZ', label: 'GVZ (oro)', group: 'Commodities' },
];
export const FCI = [
  { key: 'nfci', id: 'NFCI', label: 'Condiciones financieras (NFCI, Fed de Chicago)', unit: 'idx', stress: true, note: 'Semanal. 0 = promedio histórico; positivo = más ajustadas que el promedio.' },
  { key: 'anfci', id: 'ANFCI', label: 'NFCI ajustado por el ciclo (ANFCI)', unit: 'idx', stress: true, note: 'Saca lo que explican la actividad y la inflación: lo que queda es tensión propia de los mercados.' },
  { key: 'stlfsi', id: 'STLFSI4', label: 'Estrés financiero (Fed de St. Louis)', unit: 'idx', stress: true, note: 'Semanal. 0 = normal; positivo = estrés por encima del promedio.' },
  { key: 'tp', id: 'THREEFYTP10', label: 'Prima por plazo 10 años (Kim-Wright)', unit: '%', note: 'Lo que el inversor pide por plazo sobre el camino esperado de tasas cortas (modelo de la Fed).' },
  { key: 'real10', id: 'DFII10', label: 'Tasa real 10 años (TIPS)', unit: '%' },
  { key: 'be10', id: 'T10YIE', label: 'Inflación implícita 10 años', unit: '%' },
];
export const CONC = [
  { key: 'rsp', a: 'RSP', b: 'SPY', label: 'S&P 500 equiponderado / ponderado (RSP/SPY)' },
  { key: 'iwm', a: 'IWM', b: 'SPY', label: 'Russell 2000 / S&P 500 (IWM/SPY)' },
  { key: 'qqq', a: 'QQQ', b: 'SPY', label: 'Nasdaq 100 / S&P 500 (QQQ/SPY)' },
];

/** Percentil (0–100) del último valor dentro de la serie desde `from`. */
export function percentile(series, from) {
  const xs = series.filter((p) => !from || p.d >= from).map((p) => p.v);
  if (xs.length < 20) return null;
  const v = xs.at(-1);
  return (xs.filter((x) => x < v).length + 0.5 * (xs.filter((x) => x === v).length - 1)) / (xs.length - 1) * 100;
}
/** Última observación de cada semana (para mandar historia larga sin todos los días). */
export function weekly(series) {
  const out = [];
  for (const p of series) {
    const wk = Math.floor((Date.parse(p.d) / 864e5 + 3) / 7); // semanas que empiezan el lunes
    if (out.length && out.at(-1).wk === wk) out[out.length - 1] = { ...p, wk };
    else out.push({ ...p, wk });
  }
  return out.map(({ d, v }) => ({ d, v }));
}
const back = (d, days) => iso(new Date(Date.parse(d) - days * 864e5));

/** Fila de una serie: último, variaciones (pb en tasas y spreads, puntos en índices, % en cocientes), percentil y sparkline de 1 año. */
export function metric(series, { scale = 1, chg = 'diff', from, stress = false } = {}) {
  const s = series.filter((p) => Number.isFinite(p.v)).map((p) => ({ d: p.d, v: p.v * scale }));
  const p = s.at(-1);
  if (!p) return null;
  const at = (days) => valueAt(s, back(p.d, days))?.v;
  const delta = (b) => (b == null ? null : chg === 'pct' ? (p.v / b - 1) * 100 : p.v - b);
  const prev = s.at(-2);
  return {
    last: p.v, date: p.d, prev: prev?.v ?? null, prevDate: prev?.d ?? null,
    d1: prev ? delta(prev.v) : null, m1: delta(at(30)), m3: delta(at(91)), y1: delta(at(365)),
    pct: percentile(s, from), from: from || s[0].d, stress,
    spark: weekly(s.filter((x) => x.d >= back(p.d, 365))),
  };
}
/** Une series en filas {d, k1, k2…} (solo fechas donde hay al menos una), para los gráficos. */
function join(map) {
  const by = new Map();
  for (const [k, s] of Object.entries(map)) for (const p of s || []) (by.get(p.d) || by.set(p.d, { d: p.d }).get(p.d))[k] = p.v;
  return [...by.values()].sort((a, b) => (a.d < b.d ? -1 : 1));
}
const ratio = (a, b) => {
  const m = new Map(b.map((p) => [p.d, p.v]));
  return a.filter((p) => m.get(p.d)).map((p) => ({ d: p.d, v: p.v / m.get(p.d) }));
};

/**
 * Índice propio de condiciones: promedio de percentiles de estrés con historia larga (Baa desde 2000, VIX y MOVE 10 años, NFCI y St. Louis
 * desde 2000). 0 = holgadas, 100 = tensas. Los spreads ICE (3 años) no entran: su ventana es corta y los percentiles no son comparables.
 */
export function stressGauge(parts) {
  const ok = parts.filter((x) => Number.isFinite(x.pct));
  if (ok.length < 4) return null;
  const v = ok.reduce((s, x) => s + x.pct, 0) / ok.length;
  return { value: v, label: v < 33 ? 'Holgadas' : v < 67 ? 'Normales' : 'Tensas', parts: ok };
}

export default async function mkt() {
  const errors = [];
  const now = new Date();
  const since = (y) => new Date(Date.UTC(now.getUTCFullYear() - y, now.getUTCMonth(), now.getUTCDate()));
  const d = await settle(
    {
      ...Object.fromEntries(CREDIT.map((c) => [`FRED ${c.id}`, () => fred(c.id, c.long ? new Date('2000-01-01') : since(4))])),
      ...Object.fromEntries(FCI.map((c) => [`FRED ${c.id}`, () => fred(c.id, new Date('2000-01-01'))])),
      ...Object.fromEntries(VOL.map((v) => [`Yahoo ${v.t}`, () => yahooSeries(v.t, '10y')])),
      ...Object.fromEntries([...new Set(CONC.flatMap((c) => [c.a, c.b]))].map((t) => [`Yahoo ${t}`, () => yahooSeries(t, '10y')])),
    },
    errors
  );
  const tenY = iso(since(10));
  const credit = CREDIT.map((c) => {
    const s = d[`FRED ${c.id}`];
    const m = s?.length ? metric(s, { scale: 100, stress: true }) : null;
    return m && { ...c, unit: 'pb', source: c.long ? 'Moody\'s vía FRED' : 'ICE BofA vía FRED', url: FRED_URL(c.id), ...m };
  }).filter(Boolean);
  const vol = VOL.map((v) => {
    const s = d[`Yahoo ${v.t}`];
    const m = s?.length ? metric(s, { from: tenY, stress: !!v.stress }) : null;
    return m && { ...v, unit: 'pts', source: 'Cboe vía Yahoo', url: YAHOO_URL(v.t), ...m };
  }).filter(Boolean);
  const fci = FCI.map((c) => {
    const s = d[`FRED ${c.id}`];
    const m = s?.length ? metric(s, { stress: !!c.stress }) : null;
    return m && { ...c, source: 'FRED', url: FRED_URL(c.id), ...m };
  }).filter(Boolean);
  const conc = CONC.map((c) => {
    const a = d[`Yahoo ${c.a}`], b = d[`Yahoo ${c.b}`];
    if (!a?.length || !b?.length) return null;
    const r = ratio(a, b);
    const base = r[0].v;
    const idx = r.map((p) => ({ d: p.d, v: (p.v / base) * 100 }));
    return { ...c, unit: 'ratio', source: 'Yahoo (con dividendos)', url: YAHOO_URL(c.a), ...metric(idx, { chg: 'pct' }), y3: (() => { const b3 = valueAt(idx, back(idx.at(-1).d, 1095))?.v; return b3 ? (idx.at(-1).v / b3 - 1) * 100 : null; })(), series: weekly(idx) };
  }).filter(Boolean);

  // Curva del VIX hoy y hace un mes; contango = VIX 3 meses / VIX > 1 (lo normal); < 1 = invertida (estrés de corto plazo).
  const vs = (t) => d[`Yahoo ${t}`] || [];
  const curvePts = [['9 días', '^VIX9D'], ['30 días', '^VIX'], ['3 meses', '^VIX3M'], ['6 meses', '^VIX6M']];
  const lastD = vs('^VIX').at(-1)?.d;
  const vixCurve = lastD ? curvePts.map(([label, t]) => ({ label, now: valueAt(vs(t), lastD)?.v ?? null, m1: valueAt(vs(t), back(lastD, 30))?.v ?? null })) : [];
  const term = ratio(vs('^VIX3M'), vs('^VIX'));

  const by = (arr, k) => arr.find((x) => x.key === k);
  const gauge = stressGauge([
    by(credit, 'baa') && { label: 'Baa (desde 2000)', pct: by(credit, 'baa').pct },
    by(vol, 'vix') && { label: 'VIX (10 años)', pct: by(vol, 'vix').pct },
    by(vol, 'move') && { label: 'MOVE (10 años)', pct: by(vol, 'move').pct },
    by(fci, 'nfci') && { label: 'NFCI (desde 2000)', pct: by(fci, 'nfci').pct },
    by(fci, 'stlfsi') && { label: 'Estrés St. Louis (desde 2000)', pct: by(fci, 'stlfsi').pct },
  ].filter(Boolean));

  const fs = (id) => d[`FRED ${id}`] || [];
  const pb = (s) => s.map((p) => ({ d: p.d, v: p.v * 100 }));
  const cut = (s, y) => s.filter((p) => p.d >= iso(since(y)));
  const charts = [
    { id: 'credit', title: 'Spreads corporativos de EE.UU. (OAS, pb)', unit: ' pb', lines: [{ key: 'hy', label: 'High yield' }, { key: 'bbb', label: 'BBB' }, { key: 'ig', label: 'Grado de inversión' }],
      data: join({ hy: weekly(pb(fs('BAMLH0A0HYM2'))), bbb: weekly(pb(fs('BAMLC0A4CBBB'))), ig: weekly(pb(fs('BAMLC0A0CM'))) }) },
    { id: 'baa', title: 'Moody\'s Baa − Tesoro 10 años desde 2000 (pb)', unit: ' pb', lines: [{ key: 'baa', label: 'Baa − 10 años' }], data: join({ baa: weekly(pb(fs('BAA10Y'))) }) },
    { id: 'vix', title: 'VIX y VIX 3 meses (2 años)', unit: '', lines: [{ key: 'vix', label: 'VIX' }, { key: 'vix3m', label: 'VIX 3 meses' }], data: join({ vix: cut(vs('^VIX'), 2), vix3m: cut(vs('^VIX3M'), 2) }) },
    { id: 'term', title: 'Pendiente de la curva del VIX: VIX 3 meses / VIX (2 años)', unit: '', lines: [{ key: 'r', label: 'VIX 3M / VIX' }], data: join({ r: cut(term, 2) }) },
    { id: 'move', title: 'MOVE: volatilidad implícita de los bonos del Tesoro (5 años)', unit: '', lines: [{ key: 'move', label: 'MOVE' }], data: join({ move: weekly(cut(vs('^MOVE'), 5)) }) },
    { id: 'fci', title: 'Condiciones financieras desde 2000 (0 = promedio)', unit: '', lines: [{ key: 'nfci', label: 'NFCI' }, { key: 'anfci', label: 'ANFCI' }, { key: 'stlfsi', label: 'Estrés St. Louis' }],
      data: join({ nfci: fs('NFCI'), anfci: fs('ANFCI'), stlfsi: fs('STLFSI4') }) },
    { id: 'rates', title: 'Prima por plazo y tasa real a 10 años (%)', unit: '%', lines: [{ key: 'tp', label: 'Prima por plazo' }, { key: 'real', label: 'Tasa real (TIPS)' }],
      data: join({ tp: weekly(cut(fs('THREEFYTP10'), 10)), real: weekly(cut(fs('DFII10'), 10)) }) },
    { id: 'conc', title: 'Amplitud: cocientes contra el S&P 500 (10 años, base 100)', unit: '', lines: conc.map((c) => ({ key: c.key, label: c.label.replace(/ \(.*\)$/, '') })),
      data: join(Object.fromEntries(conc.map((c) => [c.key, c.series]))) },
  ];
  for (const c of conc) delete c.series;
  return {
    id: 'mkt',
    name: 'Condiciones de mercado',
    gauge, credit, vol, fci, conc, vixCurve,
    vixTerm: term.length ? { last: term.at(-1).v, date: term.at(-1).d, pct: percentile(term, tenY) } : null,
    charts,
    errors,
  };
}
