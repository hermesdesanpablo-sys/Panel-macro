// CFTC – Commitments of Traders (COT): posicionamiento semanal en futuros, sin clave (API Socrata de publicreporting.cftc.gov).
// - Financieros (monedas, bonos del Tesoro, índices): informe "Traders in Financial Futures" (dataset gpe5-46if). Especuladores =
//   "leveraged funds" (fondos de cobertura y CTA). También se informa a los "asset managers" (fondos de inversión).
// - Commodities: informe "Disaggregated" (dataset 72hh-3qpy). Especuladores = "managed money".
// Posición neta = largos − cortos, en % del interés abierto. Las posiciones son del martes y se publican el viernes siguiente (3 días después):
// la prueba hacia atrás usa la fecha de publicación. z de 3 años (156 semanas) para ver qué tan cargado está el mercado contra su historia.
// En monedas, "largo" es largo de la moneda extranjera contra el USD (largo de MXN = apuesta a que el peso se aprecia); el USD INDEX es largo del dólar.
import { getJson, clean } from './util.js';
import { mean, sd } from './backtest.js';

const API = 'https://publicreporting.cftc.gov/resource';
export const COT_URL = 'https://www.cftc.gov/MarketReports/CommitmentsofTraders/index.htm';
export const COT_MARKETS = [
  { key: 'brl', code: '102741', ds: 'tff', group: 'fx', label: 'Real brasileño', cid: 'br' },
  { key: 'mxn', code: '095741', ds: 'tff', group: 'fx', label: 'Peso mexicano', cid: 'mx' },
  { key: 'cad', code: '090741', ds: 'tff', group: 'fx', label: 'Dólar canadiense', cid: 'ca' },
  { key: 'eur', code: '099741', ds: 'tff', group: 'fx', label: 'Euro', cid: 'eu' },
  { key: 'jpy', code: '097741', ds: 'tff', group: 'fx', label: 'Yen', cid: 'jp' },
  { key: 'usd', code: '098662', ds: 'tff', group: 'fx', label: 'Índice dólar (DXY)', cid: 'us' },
  { key: 'ust2', code: '042601', ds: 'tff', group: 'rates', label: 'Tesoro 2 años' },
  { key: 'ust10', code: '043602', ds: 'tff', group: 'rates', label: 'Tesoro 10 años' },
  { key: 'spx', code: '13874A', ds: 'tff', group: 'equity', label: 'S&P 500 (E-mini)' },
  { key: 'msciem', code: '244042', ds: 'tff', group: 'equity', label: 'MSCI Emergentes' },
  { key: 'oil', code: '067651', ds: 'dis', group: 'cmd', label: 'Petróleo WTI' },
  { key: 'gold', code: '088691', ds: 'dis', group: 'cmd', label: 'Oro' },
  { key: 'copper', code: '085692', ds: 'dis', group: 'cmd', label: 'Cobre' },
  { key: 'soy', code: '005602', ds: 'dis', group: 'cmd', label: 'Soja' },
];
const DS = {
  tff: { id: 'gpe5-46if', spec: ['lev_money_positions_long', 'lev_money_positions_short'], am: ['asset_mgr_positions_long', 'asset_mgr_positions_short'], who: 'Fondos apalancados' },
  dis: { id: '72hh-3qpy', spec: ['m_money_positions_long_all', 'm_money_positions_short_all'], who: 'Managed money' },
};
export const COT_LAG_DAYS = 3; // martes → publicación el viernes
export const COT_Z_WEEKS = 156;

/** Filas de la API → { [code]: [{ d, net, pct, am }] } (d = fecha de las posiciones, martes; ascendente). */
export function parseCotRows(rows, ds) {
  const def = DS[ds];
  const out = {};
  for (const r of rows) {
    const oi = Number(r.open_interest_all);
    const L = Number(r[def.spec[0]]), S = Number(r[def.spec[1]]);
    if (!(oi > 0) || !Number.isFinite(L) || !Number.isFinite(S)) continue;
    const am = def.am ? (Number(r[def.am[0]]) - Number(r[def.am[1]])) / oi * 100 : null;
    (out[r.cftc_contract_market_code.trim()] ||= []).push({ d: r.report_date_as_yyyy_mm_dd.slice(0, 10), net: L - S, pct: (L - S) / oi * 100, am, oi });
  }
  for (const k of Object.keys(out)) out[k].sort((a, b) => (a.d < b.d ? -1 : 1));
  return out;
}

/** Historia desde `from` (AAAA-MM-DD) de los mercados pedidos (default: todos). */
export async function cotHistory(from, markets = COT_MARKETS) {
  const out = {};
  for (const ds of ['tff', 'dis']) {
    const ms = markets.filter((m) => m.ds === ds);
    if (!ms.length) continue;
    const def = DS[ds];
    const fields = ['cftc_contract_market_code', 'report_date_as_yyyy_mm_dd', 'open_interest_all', ...def.spec, ...(def.am || [])].join(',');
    const where = `cftc_contract_market_code in(${ms.map((m) => `'${m.code}'`).join(',')}) AND report_date_as_yyyy_mm_dd>='${from}'`;
    const url = `${API}/${def.id}.json?$select=${fields}&$where=${encodeURIComponent(where)}&$order=report_date_as_yyyy_mm_dd&$limit=50000`;
    const rows = await getJson(url, { timeout: 30000 });
    if (!Array.isArray(rows)) throw new Error('CFTC: respuesta inesperada');
    Object.assign(out, parseCotRows(rows, ds));
  }
  return out;
}

/** z de la posición neta (% del interés abierto) contra las `win` semanas previas (incluida la última). */
export function cotZ(series, win = COT_Z_WEEKS) {
  if (series.length < 52) return null;
  const w = series.slice(-win).map((p) => p.pct);
  const m = mean(w), s = sd(w, m);
  const last = w.at(-1);
  return { z: s ? (last - m) / s : 0, mean: m, sd: s, pctile: (w.filter((v) => v <= last).length / w.length) * 100, n: w.length };
}

/** Serie de z rodante (para la prueba hacia atrás): [{ d: fecha de publicación, v: z }]. */
export function cotZSeries(series, win = COT_Z_WEEKS) {
  const out = [];
  for (let i = 52; i < series.length; i++) {
    const w = series.slice(Math.max(0, i - win + 1), i + 1).map((p) => p.pct);
    const m = mean(w), s = sd(w, m);
    const pub = new Date(Date.parse(`${series[i].d}T12:00:00Z`) + COT_LAG_DAYS * 864e5).toISOString().slice(0, 10);
    if (s) out.push({ d: pub, v: (series[i].pct - m) / s });
  }
  return clean(out);
}

/** Endpoint `cot`: último dato de cada mercado con variación semanal y de 13 semanas, z de 3 años y percentil. */
export default async function cot() {
  const from = new Date(Date.now() - 4 * 365.25 * 864e5).toISOString().slice(0, 10);
  const H = await cotHistory(from);
  const rows = COT_MARKETS.map((m) => {
    const s = H[m.code] || [];
    const last = s.at(-1);
    if (!last) return { ...m, error: 'sin datos' };
    const prev = s.at(-2), q = s.at(-14);
    const st = cotZ(s);
    return {
      key: m.key, label: m.label, group: m.group, cid: m.cid || null, who: DS[m.ds].who, d: last.d,
      pct: last.pct, net: last.net, oi: last.oi, am: last.am, chg1w: prev ? last.pct - prev.pct : null, chg13w: q ? last.pct - q.pct : null,
      z: st?.z ?? null, pctile: st?.pctile ?? null,
      spark: s.slice(-104).map((p) => ({ d: p.d, v: Math.round(p.pct * 10) / 10 })),
    };
  });
  return {
    id: 'cot', name: 'Posicionamiento especulativo (CFTC, COT)', rows, asOf: rows.map((r) => r.d).filter(Boolean).sort().at(-1) || null,
    note: 'Posición neta (largos − cortos) en % del interés abierto. Financieros: fondos apalancados (Traders in Financial Futures); commodities: managed money (Disaggregated). Posiciones del martes, publicadas el viernes. z contra 3 años.',
    source: 'CFTC, Commitments of Traders', url: COT_URL, errors: [],
  };
}
