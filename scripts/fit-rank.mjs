// Ajuste en panel del ranking de emisores: spread EMBI relativo (log, menos el promedio del año) contra el puntaje de fundamentos
// (pesos fijos del ranking) y el castigo por historial de pago. Escribe api/_lib/rank-model.json, que usa rank.js.
//   node scripts/fit-rank.mjs                 baja los datos (EMBI BCRD, FMI WEO, Banco Mundial) y ajusta
//   node scripts/fit-rank.mjs --panel x.json  usa (o guarda) el panel en ese archivo
// Correr de nuevo cuando cambie la lista de defaults (sovhist.js) o una vez por año con el WEO nuevo.
import fs from 'node:fs';
import { getJson } from '../api/_lib/util.js';
import { parseWeo } from '../api/_lib/sources/sust.js';
import { embi } from '../api/_lib/sources/usd.js';
import { DEFAULT_EVENTS, DEFAULTS_SOURCE, historyLoad } from '../api/_lib/sovhist.js';

const C = { do: 'DOM', ar: 'ARG', bo: 'BOL', br: 'BRA', cl: 'CHL', co: 'COL', cr: 'CRI', ec: 'ECU', sv: 'SLV', gt: 'GTM', hn: 'HND', mx: 'MEX', py: 'PRY', pe: 'PER', pa: 'PAN', uy: 'URY' };
const FIRST = 2008, LAST = 2025;
const EXCL = new Set(['ec-2008', 'ec-2009', 'ar-2020', 'ec-2020']); // años con los bonos de referencia en default o canje: el spread no es de un emisor que paga
const HALF_LIVES = [3, 5, 7, 10, 15, 20, 30, 50];

async function download() {
  const iso = Object.values(C);
  const out = { C };
  const E = await embi();
  out.embi = Object.fromEntries(Object.keys(C).map((k) => [k, E.series[k]]));
  const ind = ['GGXWDG_NGDP', 'GGR_NGDP', 'GGXCNL_NGDP', 'GGXONLB_NGDP', 'BCA_NGDPD', 'NGDPD'];
  out.weo = parseWeo(await getJson(`https://api.imf.org/external/sdmx/3.0/data/dataflow/IMF.RES/WEO/+/${iso.join('+')}.${ind.join('+')}.A?startPeriod=2005&endPeriod=${LAST}`, { timeout: 60000 })).data;
  const wb = async (code, src) => {
    const r = {};
    for (let page = 1; ; page++) {
      const x = await getJson(`https://api.worldbank.org/v2/country/${iso.join(';')}/indicator/${code}?format=json&date=2005:${LAST}&per_page=1000&page=${page}${src ? `&source=${src}` : ''}`, { timeout: 60000 });
      for (const o of x?.[1] || []) if (o.value != null) (r[o.countryiso3code] ??= {})[o.date] = o.value;
      if (!x?.[0] || page >= x[0].pages) break;
    }
    return r;
  };
  out.res = await wb('FI.RES.TOTL.CD');
  out.wgi = {};
  for (const k of ['GE', 'RL', 'CC', 'RQ', 'PV', 'VA']) out.wgi[k] = await wb(`GOV_WGI_${k}.EST`, 3);
  return out;
}

const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
// Indicadores con historia (sin composición de la deuda: QPSD empieza tarde y no cubre a todos). Signo: +1 = más es mejor.
const IND = { debt: ['fiscal', -1], intRev: ['fiscal', -1], fb: ['fiscal', 1], ca: ['ext', 1], resGdp: ['ext', 1], wgi: ['inst', 1] };
const PW = { fiscal: 25, ext: 20, inst: 15 };

function buildRows(D) {
  const rows = [];
  for (const [c, i3] of Object.entries(C)) {
    const W = D.weo[i3] || {};
    for (let y = FIRST; y <= LAST; y++) {
      if (EXCL.has(`${c}-${y}`)) continue;
      const e = (D.embi[c] || []).filter((p) => p.d.startsWith(String(y))).map((p) => p.v).filter((v) => v > 0);
      if (e.length < 100) continue;
      const w = (k) => W[k]?.[String(y)];
      const gdp = w('NGDPD'), rev = w('GGR_NGDP');
      const wg = ['GE', 'RL', 'CC', 'RQ', 'PV', 'VA'].map((k) => D.wgi[k]?.[i3]?.[String(y)] ?? D.wgi[k]?.[i3]?.[String(y - 1)]).filter((v) => v != null);
      const r = {
        c, y, ls: Math.log(mean(e)),
        debt: w('GGXWDG_NGDP'), fb: w('GGXCNL_NGDP'),
        intRev: rev && w('GGXONLB_NGDP') != null && w('GGXCNL_NGDP') != null ? ((w('GGXONLB_NGDP') - w('GGXCNL_NGDP')) / rev) * 100 : null,
        ca: w('BCA_NGDPD'), resGdp: D.res[i3]?.[String(y)] && gdp ? (D.res[i3][String(y)] / gdp) * 100 : null, // NGDPD del WEO viene en USD
        wgi: wg.length >= 4 ? mean(wg) : null,
      };
      if (Object.keys(IND).every((k) => Number.isFinite(r[k]))) rows.push(r);
    }
  }
  // Puntaje de pesos fijos: min–max dentro de cada año (como el ranking, que compara contra el grupo).
  const by = {};
  for (const r of rows) (by[r.y] ??= []).push(r);
  for (const g of Object.values(by)) {
    const sc = g.map(() => ({}));
    for (const [k, [p, sgn]] of Object.entries(IND)) {
      const xs = g.map((r) => r[k]), lo = Math.min(...xs), hi = Math.max(...xs);
      g.forEach((r, i) => { const s = hi === lo ? 50 : ((r[k] - lo) / (hi - lo)) * 100; (sc[i][p] ??= []).push(sgn > 0 ? s : 100 - s); });
    }
    g.forEach((r, i) => { const ps = Object.entries(sc[i]); r.score = ps.reduce((s, [p, v]) => s + PW[p] * mean(v), 0) / ps.reduce((s, [p]) => s + PW[p], 0); });
  }
  return rows.filter((r) => by[r.y].length >= 5);
}

function demean(rows, keys) {
  const by = {};
  for (const r of rows) (by[r.y] ??= []).push(r);
  const m = Object.fromEntries(Object.entries(by).map(([y, g]) => [y, Object.fromEntries(keys.map((k) => [k, mean(g.map((r) => r[k]))]))]));
  return rows.map((r) => ({ ...r, ...Object.fromEntries(keys.map((k) => [`${k}_d`, r[k] - m[r.y][k]])) }));
}
// MCO sin constante sobre datos sin promedio del año: ls_d = b1·score_d (+ b2·h_d).
function ols(tr, withH) {
  const a = tr.reduce((s, r) => s + r.score_d ** 2, 0), y1 = tr.reduce((s, r) => s + r.score_d * r.ls_d, 0);
  if (!withH) return [y1 / a, 0];
  const b = tr.reduce((s, r) => s + r.score_d * r.h_d, 0), c = tr.reduce((s, r) => s + r.h_d ** 2, 0), y2 = tr.reduce((s, r) => s + r.h_d * r.ls_d, 0);
  const det = a * c - b * b;
  return [(c * y1 - b * y2) / det, (a * y2 - b * y1) / det];
}
const r2 = (ps) => 1 - ps.reduce((s, [p, y]) => s + (y - p) ** 2, 0) / ps.reduce((s, [, y]) => s + y ** 2, 0);
function validate(d, withH) {
  const loco = [];
  for (const cc of [...new Set(d.map((r) => r.c))]) {
    const [b1, b2] = ols(d.filter((r) => r.c !== cc), withH);
    for (const r of d.filter((r) => r.c === cc)) loco.push([b1 * r.score_d + b2 * r.h_d, r.ls_d]);
  }
  const [c1, c2] = ols(d.filter((r) => r.y <= 2016), withH);
  const time = d.filter((r) => r.y >= 2017).map((r) => [c1 * r.score_d + c2 * r.h_d, r.ls_d]);
  return { loco: r2(loco), time: r2(time) };
}

const pi = process.argv.indexOf('--panel');
const panelPath = pi > 0 ? process.argv[pi + 1] : null;
const D = panelPath && fs.existsSync(panelPath) ? JSON.parse(fs.readFileSync(panelPath, 'utf8')) : await download();
if (panelPath && !fs.existsSync(panelPath)) fs.writeFileSync(panelPath, JSON.stringify(D));
const rows = buildRows(D);

const base = validate(demean(rows.map((r) => ({ ...r, h: 0 })), ['ls', 'score', 'h']), false);
console.log(`Panel: ${rows.length} obs, ${new Set(rows.map((r) => r.c)).size} países, ${Math.min(...rows.map((r) => r.y))}–${Math.max(...rows.map((r) => r.y))}`);
console.log(`Solo fundamentos: R² dejando un país afuera ${base.loco.toFixed(2)} · 2008–16 → 2017–25 ${base.time.toFixed(2)}`);
let best = null;
for (const H of HALF_LIVES) {
  const d = demean(rows.map((r) => ({ ...r, h: historyLoad(DEFAULT_EVENTS[r.c], r.y, H) })), ['ls', 'score', 'h']);
  const v = validate(d, true);
  const [b1, b2] = ols(d, true);
  console.log(`  vida media ${String(H).padStart(2)} años: R² ${v.loco.toFixed(3)} / ${v.time.toFixed(3)} · b1 ${b1.toFixed(4)} · default reciente ×${Math.exp(b2).toFixed(2)}`);
  if (!best || v.loco > best.cv.loco) best = { H, b1, b2, cv: v };
}
const model = {
  asOf: new Date().toISOString().slice(0, 10),
  halfLife: best.H, b1: +best.b1.toFixed(5), b2: +best.b2.toFixed(5),
  r2: { loco: +best.cv.loco.toFixed(3), timeSplit: +best.cv.time.toFixed(3), locoNoHistory: +base.loco.toFixed(3), timeSplitNoHistory: +base.time.toFixed(3) },
  n: rows.length, countries: Object.keys(C), years: [FIRST, LAST], excluded: [...EXCL],
  indicators: Object.keys(IND), defaults: DEFAULT_EVENTS, defaultsSource: DEFAULTS_SOURCE,
};
fs.writeFileSync(new URL('../api/_lib/rank-model.json', import.meta.url), JSON.stringify(model, null, 2) + '\n');
console.log(`→ rank-model.json: vida media ${model.halfLife} años, b1 ${model.b1}, b2 ${model.b2} (×${Math.exp(model.b2).toFixed(2)})`);
