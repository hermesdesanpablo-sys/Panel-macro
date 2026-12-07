// Índice de sorpresas económicas por moneda (estilo Citi): cuánto vienen saliendo los datos por encima o por debajo del consenso.
// Historia: eventos con dato real y consenso guardados cada día en la rama `data` del repo (scripts/snapshot.mjs, acción programada de GitHub)
// más los días que ya están en el Runtime Cache (myfxbook.js). La historia propia empieza el 30-nov-2026: el índice se completa con el tiempo.
// Sorpresa de un evento = (dato − consenso) / escala; escala = desvío de las sorpresas previas del mismo indicador (≥ 6) o, si no hay, una por unidad
// (% → 0,2 pp; miles/millones/miles de millones → 10% del consenso; índices → 2% del consenso, mínimo 0,5). Se recorta en ±3 y se invierte en los
// indicadores donde subir es malo (desempleo, pedidos de subsidio). Índice = promedio ponderado por impacto (alto 3, medio 2, bajo 1) con decaimiento
// exponencial (vida media 30 días) de los últimos 90 días, × 33 para quedar aproximadamente en ±100.
import { mfxNum, myfxbookEvents } from './myfxbook.js';

export const DATA_RAW = 'https://raw.githubusercontent.com/hermesdesanpablo-sys/Panel-macro/data';
const CCYS = ['USD', 'EUR', 'GBP', 'JPY', 'CAD', 'CNY', 'BRL', 'MXN', 'CLP', 'COP', 'ARS', 'PEN', 'INR'];
const BAD_UP = /unemployment|jobless|claims|desempleo|layoffs|job cuts|claimant/i;
// No son sorpresas de datos económicos: licitaciones, tasas de mercado, reservas, decisiones de tasa, discursos.
const SKIP = /auction|bill|bond|note|mortgage rate|rate decision|interest rate|reserves|speech|speaks|minutes|holiday/i;
// Inflación y precios: índice aparte (dato por encima del consenso = presión inflacionaria, no "mejor").
export const INFLATION = /inflation|cpi|ppi|hicp|pce|price index|prices|ipc|ipca|inpc|deflator|wage|earnings/i;
const IMPACT_W = { high: 3, medium: 2, low: 1 };
const HALF_LIFE = 30, WINDOW = 90;

async function monthFile(m) {
  try {
    const r = await fetch(`${DATA_RAW}/calendar/${m}.json`, { headers: { 'User-Agent': 'Mozilla/5.0 (macro-dashboard)' }, signal: AbortSignal.timeout(15000) });
    return r.ok ? await r.json() : [];
  } catch { return []; }
}

/** Eventos de los últimos `months` meses (rama data + Runtime Cache), sin duplicados. */
export async function surpriseEvents(months = 4) {
  const now = new Date();
  const ms = Array.from({ length: months }, (_, k) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - k, 1)).toISOString().slice(0, 7));
  const files = (await Promise.all(ms.map(monthFile))).flat();
  const days = Array.from({ length: 16 }, (_, k) => new Date(Date.now() - k * 864e5).toISOString().slice(0, 10));
  const cached = (await myfxbookEvents(days, { fetchRss: false }).catch(() => ({ events: [] }))).events;
  const map = new Map();
  for (const e of [...files, ...cached]) { const k = `${e.time}|${e.country}|${e.title}`; const o = map.get(k); map.set(k, { ...e, actual: e.actual ?? o?.actual ?? null }); }
  return [...map.values()];
}

const defaultScale = (c, unit) => (unit === '%' ? 0.2 : ['K', 'M', 'B', 'T'].includes(unit) ? Math.max(Math.abs(c) * 0.1, 1e-6) : Math.max(Math.abs(c) * 0.02, 0.5));

/** Sorpresas estandarizadas por evento (orden cronológico). */
export function scoreSurprises(events) {
  const ok = events.filter((e) => CCYS.includes(e.ccy) && e.actual != null && e.consensus != null && !SKIP.test(e.title))
    .map((e) => ({ e, a: mfxNum(e.actual), c: mfxNum(e.consensus) }))
    .filter(({ a, c }) => a && c && a.unit === c.unit)
    .sort((x, y) => (x.e.time < y.e.time ? -1 : 1));
  const hist = new Map();
  return ok.map(({ e, a, c }) => {
    const k = `${e.country}|${e.title}`;
    const prev = hist.get(k) || [];
    const raw = a.v - c.v;
    let scale = defaultScale(c.v, a.unit);
    if (prev.length >= 6) { const m = prev.reduce((s, x) => s + x, 0) / prev.length; const sd = Math.sqrt(prev.reduce((s, x) => s + (x - m) ** 2, 0) / (prev.length - 1)); if (sd > 0) scale = sd; }
    hist.set(k, [...prev, raw]);
    const s = Math.max(-3, Math.min(3, raw / scale)) * (BAD_UP.test(e.title) ? -1 : 1);
    const kind = INFLATION.test(e.title) ? 'inf' : 'act';
    return { time: e.time, ccy: e.ccy, country: e.country, title: e.title, impact: e.impact, actual: e.actual, consensus: e.consensus, s: kind === 'inf' ? Math.max(-3, Math.min(3, raw / scale)) : s, kind };
  });
}

/** Índice diario por moneda. */
export function surpriseIndex(scored, today = new Date().toISOString().slice(0, 10), kind = 'act') {
  const tau = HALF_LIFE / Math.LN2;
  const out = {};
  for (const ccy of CCYS) {
    const ev = scored.filter((x) => x.ccy === ccy && x.kind === kind);
    if (!ev.length) continue;
    const series = [];
    const first = ev[0].time.slice(0, 10);
    // Cada día se mide al cierre (23:59 UTC), así entran los datos publicados ese día.
    for (let t = Date.parse(`${first}T23:59:59Z`); t <= Date.parse(`${today}T23:59:59Z`); t += 864e5) {
      const d = new Date(t).toISOString().slice(0, 10);
      let num = 0, den = 0, n = 0;
      for (const x of ev) {
        const age = (t - Date.parse(x.time)) / 864e5;
        if (age < 0 || age > WINDOW) continue;
        const w = (IMPACT_W[x.impact] || 1) * Math.exp(-age / tau);
        num += w * x.s; den += w; n++;
      }
      if (den) series.push({ d, v: Math.round((num / den) * 33 * 10) / 10, n });
    }
    const recent = ev.filter((x) => (Date.parse(`${today}T23:59:59Z`) - Date.parse(x.time)) / 864e5 <= WINDOW);
    out[ccy] = {
      ccy, last: series.at(-1)?.v ?? null, n: recent.length, since: first, series,
      top: [...recent].sort((x, y) => Math.abs(y.s) * (IMPACT_W[y.impact] || 1) - Math.abs(x.s) * (IMPACT_W[x.impact] || 1)).slice(0, 3),
    };
  }
  return out;
}

/** Endpoint `surprise`. */
export default async function surprise() {
  const events = await surpriseEvents();
  const sc = scoreSurprises(events);
  const act = surpriseIndex(sc, undefined, 'act'), inf = surpriseIndex(sc, undefined, 'inf');
  return {
    id: 'surprise', name: 'Índice de sorpresas económicas',
    currencies: [...new Set([...Object.keys(act), ...Object.keys(inf)])].map((c) => ({ ...(act[c] || { ccy: c, last: null, n: 0, series: [], top: [] }), inflation: inf[c] || null }))
      .sort((a, b) => (b.n + (b.inflation?.n || 0)) - (a.n + (a.inflation?.n || 0))),
    since: [...Object.values(act), ...Object.values(inf)].map((x) => x.since).sort()[0] || null,
    source: 'Cálculo propio con datos de Myfxbook guardados a diario (rama data del repo)', errors: [],
  };
}
