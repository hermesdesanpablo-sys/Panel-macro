// Informes diario y semanal armados con plantillas (sin IA): reglas fijas sobre los mismos datos del panel.
// Los genera scripts/report.mjs (acción programada .github/workflows/report.yml, lunes a viernes 8:40 de Buenos Aires; el semanal, los viernes)
// y los guarda en la rama `data`: informes/diario/AAAA-MM-DD.json, informes/semanal/AAAA-MM-DD.json e informes/index.json.
// El panel los lee con el endpoint `rep` (Noticias → Informes).
import { getJson, valueAt, iso, prevFriday } from './util.js';
import { similarity } from './sources/news.js';
import { POLITICAL_EVENTS, politicalEvents } from './calendar.js';
import { scoreSurprises, surpriseIndex, DATA_RAW } from './surprise.js';

// Futuros de EE.UU. (para saber cómo abre la rueda antes del premarket) y bitcoin. Cierre anterior = ajuste de la sesión previa.
export const FUTURES = [
  { ticker: 'ES=F', label: 'S&P 500', code: 'ES', cc: 'us' },
  { ticker: 'NQ=F', label: 'Nasdaq 100', code: 'NQ', cc: 'us' },
  { ticker: 'YM=F', label: 'Dow Jones', code: 'YM', cc: 'us' },
  { ticker: 'RTY=F', label: 'Russell 2000', code: 'RTY', cc: 'us' },
  { ticker: 'ZN=F', label: 'T-Note 10 años (precio)', code: 'ZN', cc: 'us', dec: 3 },
  { ticker: 'BTC-USD', label: 'Bitcoin', code: 'BTC', cc: 'cmd', dec: 0 },
];

/** Último precio y cierre anterior de Yahoo (meta de range=1d). */
export async function yahooQuote(ticker) {
  const j = await getJson(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?range=1d&interval=5m`);
  const m = j?.chart?.result?.[0]?.meta;
  const last = m?.regularMarketPrice, prev = m?.previousClose ?? m?.chartPreviousClose;
  if (!Number.isFinite(last) || !Number.isFinite(prev)) throw new Error(`Yahoo sin cotización para ${ticker}`);
  return { last, prev, time: m.regularMarketTime ? new Date(m.regularMarketTime * 1000).toISOString() : null };
}

// ---------- Formato (español, como en el panel) ----------
const nf = (v, d) => v.toLocaleString('es-AR', { minimumFractionDigits: d, maximumFractionDigits: d });
export const decFor = (v) => (Math.abs(v) >= 1000 ? 0 : Math.abs(v) >= 10 ? 2 : 4);
export const fmt = (v, d = 2) => (v == null || !Number.isFinite(v) ? '—' : `${Math.round(v * 10 ** d) < 0 ? '−' : ''}${nf(Math.abs(v), d)}`);
/** Variación con signo: '%' (1 decimal), 'pb' (entero), 'pts' (1 decimal), 'σ' (1 decimal). El signo sale del valor redondeado. */
export function fmtChg(v, unit = '%') {
  if (v == null || !Number.isFinite(v)) return '—';
  const d = unit === 'pb' ? 0 : 1;
  const r = Math.round(v * 10 ** d) / 10 ** d;
  const suf = unit === 'pb' ? ' pb' : unit === '%' ? '%' : unit === 'σ' ? ' σ' : '';
  return `${r > 0 ? '+' : r < 0 ? '−' : ''}${nf(Math.abs(r), d)}${suf}`;
}
// Fechas y horas de Buenos Aires (UTC−3 todo el año).
const AR_MS = 3 * 3600e3;
export const arDate = (t) => new Date(Date.parse(t) - AR_MS).toISOString().slice(0, 10);
export const arTime = (t) => new Date(Date.parse(t) - AR_MS).toISOString().slice(11, 16);
const shortDate = (d) => `${d.slice(8, 10)}-${d.slice(5, 7)}`;
const addDays = (d, n) => iso(new Date(Date.parse(`${d}T12:00:00Z`) + n * 864e5));
const DOW = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const longDate = (d) => { const x = new Date(`${d}T12:00:00Z`); return `${DOW[x.getUTCDay()]} ${x.getUTCDate()} de ${MES[x.getUTCMonth()]} de ${x.getUTCFullYear()}`; };
/** Día hábil anterior (sin feriados). */
export function prevBizDay(d) {
  let x = addDays(d, -1);
  while ([0, 6].includes(new Date(`${x}T12:00:00Z`).getUTCDay())) x = addDays(x, -1);
  return x;
}

// ---------- Piezas comunes ----------
const byCode = (world) => new Map((world?.markets || []).map((r) => [r.code, r]));
/** Fila de cotización desde Mundo: variación del día (`d1`) o de la semana (`wtd`, contra el cierre del viernes anterior); tasas en pb. */
function wrow(W, code, k = 'd1', label) {
  const r = W.get(code);
  if (!r?.perf || !Number.isFinite(r.perf.last)) return null;
  const rate = r.unit === '%';
  return { label: label || r.label, code, cc: r.cc, last: r.perf.last, dec: rate ? 2 : decFor(r.perf.last), unit: rate ? 'pb' : '%', lvl: rate ? '%' : '', chg: r.perf[k] ?? null, date: r.perf.date };
}
const rows = (W, codes, k) => codes.map((c) => (Array.isArray(c) ? wrow(W, c[0], k, c[1]) : wrow(W, c, k))).filter(Boolean);
// Titulares de rutina que el filtro de alto impacto deja pasar (cotización del día).
const ROUTINE = /\b(a cu[aá]nto cotiza|cotizaci[oó]n del d[oó]lar|d[oó]lar (blue|oficial|mep|cripto|tarjeta) hoy|precio del (d[oó]lar|oro|bitcoin|euro) hoy|cota[cç][aã]o do d[oó]lar hoje)\b/i;
// Banco central del titular: dos titulares sobre la decisión de tasa del mismo banco son la misma noticia aunque estén redactados distinto.
const CB_NAMES = [['ecb', /\b(ecb|european central bank|bce|banco central europeo)\b/i], ['fed', /\b(fed|federal reserve|fomc|reserva federal)\b/i],
  ['boe', /\b(boe|bank of england|banco de inglaterra)\b/i], ['boj', /\b(boj|bank of japan|banco de jap[oó]n)\b/i], ['bcb', /\b(copom|selic|brazil'?s? central bank|banco central do brasil)\b/i],
  ['banxico', /\b(banxico|bank of mexico|banco de m[eé]xico)\b/i], ['boc', /\b(bank of canada|boc)\b/i], ['banrep', /\b(banrep|banco de la rep[uú]blica|colombia'?s? central bank)\b/i],
  ['bcch', /\b(banco central de chile|chile'?s? central bank)\b/i], ['bcra', /\b(bcra|banco central de la rep[uú]blica argentina)\b/i], ['rbi', /\b(rbi|reserve bank of india)\b/i]];
const cbOf = (t) => CB_NAMES.find(([, re]) => re.test(t))?.[0] || null;
const nSources = (i) => 1 + new Set((i.also || []).map((a) => a.source).filter((s) => s !== i.source)).size;
/** Titulares de alto impacto desde `since` (ms), los que salieron en más medios primero. */
function hotNews(news, since) {
  return (news?.items || []).filter((i) => i.impact === 'high' && Date.parse(i.time) >= since && !ROUTINE.test(i.title))
    .map((i) => ({ text: i.title, link: i.link || null, source: i.source, time: i.time, why: i.impactWhy || [], nsrc: nSources(i) }))
    .sort((a, b) => b.nsrc - a.nsrc || (a.time < b.time ? 1 : -1));
}
/** Une titulares parecidos (misma noticia contada otro día o por otro medio): queda el de más medios. */
function dedupeNews(list) {
  const out = [];
  for (const it of [...list].sort((a, b) => b.nsrc - a.nsrc || (a.time < b.time ? 1 : -1))) {
    const cb = (it.why || []).includes('Tasa de interés') && cbOf(it.text);
    const sameDay = (o) => Math.abs(Date.parse(o.time) - Date.parse(it.time)) < 36 * 3600e3;
    const dup = out.find((o) => (sameDay(o) ? similarity(o.text, it.text) >= 0.38 : similarity(o.text, it.text) >= 0.5) || (cb && sameDay(o) && (o.why || []).includes('Tasa de interés') && cbOf(o.text) === cb));
    if (dup) dup.nsrc = Math.max(dup.nsrc, it.nsrc);
    else out.push({ ...it });
  }
  return out;
}
const isAgendaEvent = (e) => e.impact === 'high' || e.kind === 'cb' || (e.kind === 'auct' && /note|bond|tips/i.test(e.title));
const evItem = (e) => ({
  time: e.timeKnown === false ? null : arTime(e.time), date: arDate(e.time), ccy: e.ccy || null, flag: e.flag || null, title: e.title, kind: e.kind || 'data',
  impact: e.impact || null, forecast: e.forecast ?? null, previous: e.previous ?? null, actual: e.actual ?? null, surprise: e.surprise?.dir ?? null,
});
const politicalOn = (from, to) => Object.keys(POLITICAL_EVENTS).flatMap((k) => politicalEvents(k).filter((e) => e.date >= from && e.date <= to)
  .map((e) => ({ time: null, date: e.date, ccy: null, flag: e.flag || k, title: e.event, kind: 'pol' })));
const mktRow = (arr, key) => (arr || []).find((x) => x.key === key);

/** Lo que se guarda para comparar después (el semanal usa la foto del diario de hace una semana). */
function snapOf({ world, mkt, usd }, news) {
  const m = (arr, k) => mktRow(arr, k)?.last ?? null;
  return {
    quotes: Object.fromEntries((world?.markets || []).filter((r) => r.perf).map((r) => [r.code, r.perf.last])),
    gauge: mkt?.gauge?.value ?? null,
    mkt: { hy: m(mkt?.credit, 'hy'), baa: m(mkt?.credit, 'baa'), em: m(mkt?.credit, 'em'), vix: m(mkt?.vol, 'vix'), move: m(mkt?.vol, 'move'), nfci: m(mkt?.fci, 'nfci') },
    embi: Object.fromEntries((usd?.embi?.countries || []).map((c) => [c.id, c.last])),
    news: news.slice(0, 15),
  };
}

// ---------- Diario ----------
/**
 * Informe diario. Entradas: payloads de Mundo, Noticias, calendario (cal), Mercado (mkt) y Crédito USD (usd), más `futures`
 * ([{...FUTURES[i], last, prev, time}]). Todas opcionales: la sección cuya fuente falló no aparece y queda anotada en `missing`.
 */
export function buildDaily({ world, futures = [], news, cal, mkt, usd, now = new Date() }) {
  const date = arDate(now.toISOString());
  const W = byCode(world);
  const sections = [];
  const missing = [];

  // 1) Cómo abre la rueda.
  const fut = futures.filter((f) => Number.isFinite(f.last) && Number.isFinite(f.prev))
    .map((f) => ({ label: f.label, code: f.code, cc: f.cc, last: f.last, dec: f.dec ?? decFor(f.last), unit: '%', lvl: '', chg: (f.last / f.prev - 1) * 100, date: f.time ? arDate(f.time) : date }));
  const F = (c) => fut.find((x) => x.code === c);
  const groups = [
    { title: 'Futuros de EE.UU.', rows: fut.filter((x) => x.code !== 'BTC') },
    { title: 'Tasas del Tesoro (último)', rows: rows(W, ['US05Y', 'US10Y', 'US30Y']) },
    { title: 'Europa (en curso)', rows: rows(W, ['SX5E', 'DAX', 'UKX']) },
    { title: 'Asia (cierre)', rows: rows(W, ['NI225', 'HSI', '000001', 'KOSPI']) },
    { title: 'Monedas', rows: rows(W, ['DXY', 'EURUSD', 'USDJPY', 'USDBRL', 'USDMXN', 'USDARS']) },
    { title: 'Commodities, volatilidad y cripto', rows: [...rows(W, ['BRENT', 'GOLD', 'COPPER', 'SOY', 'VIX']), F('BTC')].filter(Boolean) },
  ].filter((g) => g.rows.length);
  if (!fut.length) missing.push('futuros');
  if (!W.size) missing.push('cotizaciones de Mundo');
  if (groups.length) sections.push({ id: 'open', title: 'Cómo abre la rueda', kind: 'quotes', groups, note: 'Variación contra el cierre anterior (futuros: ajuste de la sesión previa; tasas en pb). Europa en curso; Asia ya cerró.' });

  const hl = [];
  const es = F('ES'), nq = F('NQ'), t10 = wrow(W, 'US10Y'), dxy = wrow(W, 'DXY'), brent = wrow(W, 'BRENT'), sx = wrow(W, 'SX5E');
  if (es) hl.push(`Futuros del S&P ${fmtChg(es.chg)}${nq ? `, Nasdaq ${fmtChg(nq.chg)}` : ''}`);
  if (sx) hl.push(`Euro Stoxx ${fmtChg(sx.chg)}`);
  if (t10) hl.push(`UST 10Y ${fmt(t10.last, 2)}% (${fmtChg(t10.chg, 'pb')})`);
  if (dxy) hl.push(`DXY ${fmtChg(dxy.chg)}`);
  if (brent) hl.push(`Brent ${fmtChg(brent.chg)}`);

  // 2) Noticias de alto impacto de las últimas 24 horas.
  const hot = news ? dedupeNews(hotNews(news, now.getTime() - 24 * 3600e3)) : [];
  if (!news) missing.push('noticias');
  if (hot.length) sections.push({ id: 'news', title: 'Noticias', kind: 'list', items: hot.slice(0, 5).map((n) => ({ ...n, sub: [n.source, n.nsrc > 1 ? `en ${n.nsrc} medios` : null, ...n.why.filter((w) => !/^En \d/.test(w))].filter(Boolean).join(' · ') })) });

  // 3) Hoy en la agenda: datos de alto impacto, bancos centrales, licitaciones de bonos del Tesoro y política.
  const ev = cal?.events || [];
  if (!cal) missing.push('calendario');
  const todayEv = [...ev.filter((e) => arDate(e.time) === date && isAgendaEvent(e)).map(evItem), ...politicalOn(date, date)]
    .sort((a, b) => (a.time || '99') < (b.time || '99') ? -1 : 1);
  sections.push({ id: 'agenda', title: 'Hoy en la agenda', kind: 'events', items: todayEv, empty: 'Sin datos de alto impacto ni decisiones de bancos centrales hoy.', note: 'Hora de Buenos Aires. Consenso y anterior de Forex Factory.' });

  // 4) Ayer: dato contra consenso (solo alto impacto).
  const prev = prevBizDay(date);
  const yEv = ev.filter((e) => arDate(e.time) === prev && e.impact === 'high' && e.actual != null && e.forecast != null && e.kind !== 'auct').map(evItem);
  if (yEv.length) sections.push({ id: 'yesterday', title: `${prev === addDays(date, -1) ? 'Ayer' : 'Última rueda'}: dato contra consenso`, kind: 'events', items: yEv });

  // 5) Para tener en cuenta: solo si algo se sale de lo normal.
  const watch = [];
  if (es && Math.abs(es.chg) >= 1) watch.push({ text: `Los futuros del S&P ${es.chg > 0 ? 'suben' : 'caen'} ${fmt(Math.abs(es.chg), 1)}% antes de la apertura.`, tone: es.chg > 0 ? 'up' : 'down' });
  // Movimientos fuertes de la última rueda: índices, tasas, monedas y commodities (los ETF por país y los sectores, no: los cubre el semanal).
  const LIMIT = { eq: 3, fx: 1.5, cmd: 4, rate: 12 };
  for (const r of world?.markets || []) {
    const p = r.perf;
    if (!p || p.d1 == null || r.code === 'VIX' || /MSCI|Sectores/.test(r.group)) continue;
    if (es && Math.abs(es.chg) >= 1 && ['SPX', 'IXIC', 'DJI'].includes(r.code)) continue; // ya lo dice la alerta de futuros
    const kind = r.unit === '%' ? 'rate' : /Monedas/.test(r.group) ? 'fx' : /Commodities/.test(r.group) ? 'cmd' : 'eq';
    if (Math.abs(p.d1) < LIMIT[kind]) continue;
    watch.push({ text: `${r.label}: ${fmtChg(p.d1, kind === 'rate' ? 'pb' : '%')} en la última rueda (${kind === 'rate' ? `${fmt(p.last, 2)}%` : fmt(p.last, decFor(p.last))}).`, tone: p.d1 > 0 ? 'up' : 'down' });
  }
  const vix = W.get('VIX')?.perf;
  if (vix && (vix.last >= 25 || (vix.d1 ?? 0) >= 15)) watch.push({ text: `VIX en ${fmt(vix.last, 1)} (${fmtChg(vix.d1)}): volatilidad alta.`, tone: 'warn' });
  for (const [arr, key, name, unit] of [[mkt?.credit, 'hy', 'Spread high yield', 'pb'], [mkt?.credit, 'baa', 'Spread Baa', 'pb'], [mkt?.vol, 'move', 'MOVE', ''], [mkt?.fci, 'stlfsi', 'Estrés financiero St. Louis', '']]) {
    const x = mktRow(arr, key);
    if (!x || x.pct == null) continue;
    const yrs = Math.round((Date.parse(x.date) - Date.parse(x.from)) / (365.25 * 864e5));
    const hist = yrs >= 15 ? `desde ${x.from.slice(0, 4)}` : `de los últimos ${yrs} años`;
    if (x.pct >= 90) watch.push({ text: `${name} en el percentil ${fmt(x.pct, 0)} ${hist} (${unit === 'pb' ? `${fmt(x.last, 0)} pb` : fmt(x.last, 2)}): tensión alta.`, tone: 'warn' });
    else if (unit === 'pb' && x.pct <= 5) watch.push({ text: `${name} en el percentil ${fmt(x.pct, 0)} ${hist} (${fmt(x.last, 0)} pb): cerca de sus mínimos, poca compensación por riesgo.`, tone: 'warn' });
  }
  const sofr = mktRow(mkt?.funding, 'sofr'), srf = mktRow(mkt?.funding, 'srf');
  if (sofr && sofr.last >= 5) watch.push({ text: `El repo a un día (SOFR) está ${fmt(sofr.last, 0)} pb sobre la tasa de reservas de la Fed: falta liquidez de corto plazo.`, tone: 'warn' });
  if (srf && srf.last >= 0.1 && srf.date >= addDays(date, -4)) watch.push({ text: `Bancos usaron el repo de la Fed: USD ${fmt(srf.last, 1)} mil millones (${srf.date}).`, tone: 'warn' });
  if (mkt?.gauge && mkt.gauge.label !== 'Normales') watch.push({ text: `Condiciones de mercado ${mkt.gauge.label.toLowerCase()} (${fmt(mkt.gauge.value, 0)}/100).`, tone: 'warn' });
  for (const c of usd?.embi?.countries || []) {
    if (c.stale || c.chg?.d1 == null || Math.abs(c.chg.d1) < 25) continue;
    watch.push({ text: `EMBI ${c.name || c.id}: ${fmtChg(c.chg.d1, 'pb')} en el día (${fmt(c.last, 0)} pb).`, tone: c.chg.d1 > 0 ? 'down' : 'up' });
  }
  if (watch.length) sections.push({ id: 'watch', title: 'Para tener en cuenta', kind: 'list', items: watch.slice(0, 8) });

  const report = {
    kind: 'daily', date, generatedAt: now.toISOString(), title: `Informe diario · ${longDate(date)}`,
    headline: hl.join(' · '), sections, missing, snap: snapOf({ world, mkt, usd }, hot),
  };
  report.text = toText(report);
  return report;
}

// ---------- Semanal ----------
/**
 * Informe semanal (viernes). Además de los payloads, usa la historia guardada: `dailies` (informes diarios de los últimos ~10 días, para los
 * titulares de la semana y la foto de hace una semana) y `calArchive` (eventos con dato y consenso de la rama data, para las sorpresas).
 */
export function buildWeekly({ world, news, cal, mkt, usd, dailies = [], calArchive = [], now = new Date() }) {
  const date = arDate(now.toISOString());
  const from = prevFriday(date); // base de todas las variaciones: cierre del viernes anterior
  const W = byCode(world);
  const sections = [];
  const missing = [];
  if (!W.size) missing.push('cotizaciones de Mundo');
  // Primer diario después del viernes base (el del lunes a la mañana): su foto refleja el cierre del viernes.
  const weekAgo = [...dailies].filter((r) => r.date > from && r.date < date).sort((a, b) => (a.date < b.date ? -1 : 1))[0] || null;

  // Cómo se movió el mercado (contra el cierre del viernes anterior).
  const sect = rows(W, (world?.markets || []).filter((r) => /Sectores/.test(r.group)).map((r) => r.code), 'wtd').sort((a, b) => (b.chg ?? -1e9) - (a.chg ?? -1e9));
  const embiRows = (usd?.embi?.countries || []).filter((c) => !c.stale && ['latam', 'global', 'ar', 'br', 'cl', 'co', 'mx', 'pe', 'uy', 'ec'].includes(c.id)).map((c) => {
    const ds = usd.embi.dates, vs = c.values;
    const idx = ds.findLastIndex((d, i) => d <= prevFriday(c.date) && vs[i] != null);
    // inv: en un spread subir es peor (rojo).
    return { label: c.name || c.id, code: c.id, cc: c.flag || c.id, last: c.last, dec: 0, unit: 'pb', lvl: ' pb', chg: idx >= 0 ? c.last - vs[idx] : null, date: c.date, inv: true };
  });
  const groups = [
    { title: 'Índices', rows: rows(W, ['SPX', 'IXIC', 'DJI', 'RUT', 'SX5E', 'DAX', 'UKX', 'NI225', 'HSI', '000001', 'IBOV', 'MEXBOL', 'TSX'], 'wtd') },
    { title: 'MSCI (USD)', rows: rows(W, ['ACWI', 'URTH', 'EEM', 'ILF', 'EWZ', 'EWW', 'ARGT', 'ECH', 'COLO', 'EPU'], 'wtd') },
    { title: 'Tasas del Tesoro', rows: rows(W, ['US3M', 'US05Y', 'US10Y', 'US30Y'], 'wtd') },
    { title: 'Monedas', rows: rows(W, ['DXY', 'EURUSD', 'GBPUSD', 'USDJPY', 'USDCNY', 'USDBRL', 'USDMXN', 'USDCLP', 'USDCOP', 'USDPEN', 'USDARS'], 'wtd') },
    { title: 'Commodities', rows: rows(W, ['BRENT', 'WTI', 'GOLD', 'SILVER', 'COPPER', 'SOY'], 'wtd') },
    { title: 'Sectores de EE.UU. (de mejor a peor)', rows: sect },
    { title: 'Riesgo soberano (EMBI, pb)', rows: embiRows },
  ].filter((g) => g.rows.length);

  const hl = [];
  const g = (c) => wrow(W, c, 'wtd');
  for (const [c, l] of [['SPX', 'S&P 500'], ['IXIC', 'Nasdaq'], ['SX5E', 'Euro Stoxx'], ['EEM', 'Emergentes']]) { const r = g(c); if (r?.chg != null) hl.push(`${l} ${fmtChg(r.chg)}`); }
  const t10 = g('US10Y'); if (t10?.chg != null) hl.push(`UST 10Y ${fmtChg(t10.chg, 'pb')} a ${fmt(t10.last, 2)}%`);
  for (const [c, l] of [['DXY', 'DXY'], ['BRENT', 'Brent'], ['GOLD', 'Oro']]) { const r = g(c); if (r?.chg != null) hl.push(`${l} ${fmtChg(r.chg)}`); }
  const latam = embiRows.find((r) => r.code === 'latam'); if (latam?.chg != null) hl.push(`EMBI América Latina ${fmtChg(latam.chg, 'pb')}`);

  // Mejores y peores (índices y MSCI por país).
  const pool = [...(groups.find((x) => x.title === 'Índices')?.rows || []), ...rows(W, (world?.markets || []).filter((r) => /MSCI por país/.test(r.group)).map((r) => r.code), 'wtd')].filter((r) => r.chg != null);
  const sorted = [...pool].sort((a, b) => b.chg - a.chg);
  const fmtList = (l) => l.map((r) => `${r.label} ${fmtChg(r.chg)}`).join(', ');
  const movers = sorted.length >= 6 ? [
    { text: `Mejores: ${fmtList(sorted.slice(0, 3))}.`, tone: 'up' },
    { text: `Peores: ${fmtList(sorted.slice(-3).reverse())}.`, tone: 'down' },
  ] : [];
  if (sect.length >= 2) movers.push({ text: `Sectores: arriba ${sect[0].label} (${fmtChg(sect[0].chg)}), abajo ${sect.at(-1).label} (${fmtChg(sect.at(-1).chg)}).` });
  if (groups.length) sections.push({ id: 'moves', title: 'Cómo se movió el mercado', kind: 'quotes', groups, lead: movers, note: `Variación del último precio contra el cierre del viernes ${shortDate(from)} (tasas y EMBI en pb).` });

  // Principales sucesos: titulares de alto impacto de la semana (los guardados en cada diario + los de hoy).
  const weekNews = [...dailies.filter((r) => r.date > from).flatMap((r) => r.snap?.news || []), ...(news ? hotNews(news, Date.parse(`${from}T23:59:59-03:00`)) : [])]
    .filter((n) => arDate(n.time) > from);
  const top = dedupeNews(weekNews).slice(0, 6);
  if (top.length) sections.push({ id: 'events', title: 'Principales sucesos', kind: 'list', items: top.map((n) => ({ ...n, sub: [longDate(arDate(n.time)).split(' de ').slice(0, 1)[0], n.source, n.nsrc > 1 ? `en ${n.nsrc} medios` : null].filter(Boolean).join(' · ') })) });
  else missing.push('titulares de la semana (se arman con los informes diarios guardados)');

  // Datos de la semana contra consenso (sorpresas estandarizadas) e índice de sorpresas.
  const scored = scoreSurprises(calArchive);
  const wk = scored.filter((x) => arDate(x.time) > from && arDate(x.time) <= date && x.impact === 'high').sort((a, b) => Math.abs(b.s) - Math.abs(a.s)).slice(0, 8).sort((a, b) => (a.time < b.time ? -1 : 1));
  const idxNow = surpriseIndex(scored, date, 'act'), idxPrev = surpriseIndex(scored, from, 'act');
  const idxItems = ['USD', 'EUR', 'GBP', 'JPY', 'CAD', 'CNY', 'BRL', 'MXN'].filter((c) => idxNow[c]?.last != null && idxNow[c].n >= 5)
    .map((c) => ({ ccy: c, last: idxNow[c].last, chg: idxPrev[c]?.last != null ? idxNow[c].last - idxPrev[c].last : null }));
  if (wk.length || idxItems.length) sections.push({
    id: 'data', title: 'Datos de la semana contra consenso', kind: 'events', withDate: true,
    items: wk.map((x) => ({ time: arTime(x.time), date: arDate(x.time), ccy: x.ccy, flag: null, title: x.title, kind: 'data', impact: x.impact, forecast: x.consensus, actual: x.actual, previous: null, surprise: x.s > 0.05 ? 'up' : x.s < -0.05 ? 'down' : 'flat', s: x.s })),
    index: idxItems,
    note: 'Sorpresa = (dato − consenso) en desvíos de las sorpresas previas del mismo indicador. Índice de sorpresas de actividad por moneda (positivo = datos mejores que lo esperado) y su cambio en la semana.',
  });

  // Condiciones de mercado: último dato contra el del viernes anterior (series de FRED y Cboe).
  if (mkt) {
    const cond = [
      ['hy', mkt.credit, 'Spread high yield', 'pb', 0], ['baa', mkt.credit, 'Spread Baa', 'pb', 0], ['em', mkt.credit, 'Corporativos emergentes', 'pb', 0],
      ['vix', mkt.vol, 'VIX', 'pts', 1], ['move', mkt.vol, 'MOVE', 'pts', 1], ['nfci', mkt.fci, 'NFCI', 'pts', 2],
    ].map(([k, arr, label, unit, dec]) => {
      const x = mktRow(arr, k);
      return x && { label, code: k, last: x.last, dec, unit, lvl: unit === 'pb' ? ' pb' : '', chg: x.wtd ?? null, pct: x.pct, inv: true };
    }).filter(Boolean);
    const gNow = mkt.gauge?.value, gPrev = weekAgo?.snap?.gauge;
    sections.push({
      id: 'conditions', title: 'Condiciones de mercado', kind: 'quotes', groups: [{ title: 'Crédito y volatilidad', rows: cond }],
      lead: gNow != null ? [{ text: `Índice de condiciones: ${fmt(gNow, 0)}/100, ${mkt.gauge.label.toLowerCase()}${gPrev != null ? ` (el viernes ${shortDate(from)}: ${fmt(gPrev, 0)})` : ''}.` }] : [],
      note: `Cambio contra el dato del viernes ${shortDate(from)} (subas en rojo: más tensión).${weekAgo ? '' : ' Índice de condiciones sin foto del viernes para comparar todavía.'}`,
    });
  } else missing.push('condiciones de mercado');

  // La semana próxima.
  const nextEv = [...(cal?.events || []).filter((e) => arDate(e.time) > date && arDate(e.time) <= addDays(date, 9) && (e.impact === 'high' || e.kind === 'cb')).map(evItem),
    ...politicalOn(addDays(date, 1), addDays(date, 9))].sort((a, b) => (`${a.date}${a.time || '99'}` < `${b.date}${b.time || '99'}` ? -1 : 1));
  sections.push({ id: 'next', title: 'La semana próxima', kind: 'events', items: nextEv, withDate: true, empty: 'Todavía no hay agenda cargada para la semana próxima.', note: 'Alto impacto y bancos centrales. Fuera de EE.UU. el consenso se conoce durante la misma semana.' });

  const report = { kind: 'weekly', date, from, generatedAt: now.toISOString(), title: `Informe semanal · semana al ${longDate(date)}`, headline: hl.join(' · '), sections, missing };
  report.text = toText(report);
  return report;
}

// ---------- Texto plano (para copiar y pegar en un chat o correo) ----------
const shortDay = (d) => { const x = new Date(`${d}T12:00:00Z`); return `${DOW[x.getUTCDay()].slice(0, 3)} ${x.getUTCDate()}/${x.getUTCMonth() + 1}`; };
const qText = (r) => `${r.label} ${fmt(r.last, r.dec)}${r.lvl || ''} (${r.chg == null && r.pct != null ? `percentil ${fmt(r.pct, 0)}` : fmtChg(r.chg, r.unit)})`;
const evText = (e, withDate) => [
  `${withDate ? `${shortDay(e.date)} ` : ''}${e.time || ''}`.trim() || null,
  e.ccy && e.kind !== 'pol' ? e.ccy : null,
  e.title,
  e.actual != null ? `dato ${e.actual}` : null,
  e.forecast != null ? `consenso ${e.forecast}` : null,
  e.previous != null && e.actual == null ? `anterior ${e.previous}` : null,
  e.s != null ? `sorpresa ${fmtChg(e.s, 'σ')}` : null,
].filter(Boolean).join(' · ');
export function toText(r) {
  const out = [`*${r.title}*`];
  if (r.headline) out.push(r.headline);
  for (const s of r.sections) {
    out.push('', `*${s.title}*`);
    for (const l of s.lead || []) out.push(`• ${l.text}`);
    if (s.kind === 'quotes') for (const g of s.groups) out.push(`${g.title}: ${g.rows.map(qText).join(' · ')}`);
    if (s.kind === 'list') for (const i of s.items) out.push(`• ${i.text}${i.source && i.sub ? ` (${i.source})` : ''}`);
    if (s.kind === 'events') {
      if (!s.items.length && s.empty) out.push(s.empty);
      for (const e of s.items) out.push(`• ${evText(e, s.withDate)}`);
      if (s.index?.length) out.push(`Índice de sorpresas: ${s.index.map((x) => `${x.ccy} ${fmt(x.last, 0)}${x.chg != null ? ` (${fmtChg(x.chg, 'pts')} en la semana)` : ''}`).join(' · ')}`);
    }
  }
  return out.join('\n');
}

// ---------- Endpoint `rep` ----------
async function rawJson(path) {
  const r = await fetch(`${DATA_RAW}/${path}`, { headers: { 'User-Agent': 'Mozilla/5.0 (macro-dashboard)' }, signal: AbortSignal.timeout(15000) });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`HTTP ${r.status} en la rama data (${path})`);
  return r.json();
}
export const REPORT_DIR = { daily: 'informes/diario', weekly: 'informes/semanal' };
/** Lista de informes y el pedido (`k` = daily | weekly, `d` = AAAA-MM-DD); sin `d`, el último de cada tipo. */
/** Junta las fuentes de los informes (lo usan la acción programada y el respaldo en vivo del endpoint). */
export async function gatherInputs(now = new Date(), errors = []) {
  const { settle } = await import('./util.js');
  const src = (m) => () => import(m).then((x) => x.default());
  const got = await settle({
    world: src('./sources/world.js'), news: src('./sources/news.js'), cal: src('./sources/cal.js'),
    mkt: src('./sources/mkt.js'), usd: src('./sources/usd.js'),
    futures: async () => (await Promise.allSettled(FUTURES.map(async (f) => ({ ...f, ...(await yahooQuote(f.ticker)) })))).filter((r) => r.status === 'fulfilled').map((r) => r.value),
  }, errors);
  return { ...got, futures: got.futures || [], now };
}

/** Diarios guardados (para el semanal) y eventos del calendario de los últimos 4 meses, leídos de la rama data. */
async function weeklyHistory(index, now) {
  const dates = index.filter((x) => x.kind === 'daily').slice(0, 10).map((x) => x.date);
  const dailies = (await Promise.all(dates.map((dt) => rawJson(`${REPORT_DIR.daily}/${dt}.json`).catch(() => null)))).filter(Boolean);
  const months = [...new Set([0, 1, 2, 3].map((k) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - k, 1)).toISOString().slice(0, 7)))];
  const calArchive = (await Promise.all(months.map((m) => rawJson(`calendar/${m}.json`).catch(() => null)))).flatMap((x) => x || []);
  return { dailies, calArchive };
}

/**
 * Endpoint ?c=rep. Lee los informes guardados en la rama data. Respaldo: GitHub suele demorar horas la acción programada; si en un día hábil,
 * pasadas las 8:40 de Buenos Aires, todavía no está el informe del día (o el semanal del viernes), lo arma en el momento (`live: true`).
 */
export default async function rep({ k, d } = {}) {
  const index = (await rawJson('informes/index.json')) || [];
  const now = new Date();
  const today = arDate(now.toISOString());
  const dow = new Date(`${today}T12:00:00Z`).getUTCDay();
  const minAr = ((now.getUTCHours() - 3 + 24) % 24) * 60 + now.getUTCMinutes();
  const due = (kind) => dow >= 1 && dow <= 5 && minAr >= 8 * 60 + 40 && (kind === 'daily' || dow === 5) && !index.some((x) => x.kind === kind && x.date === today);
  const wantLive = ['daily', 'weekly'].filter((kind) => due(kind) && (!d || (k === kind && d === today)));
  const live = {};
  const errors = [];
  if (wantLive.length) {
    const inputs = await gatherInputs(now, errors);
    if (inputs.world || inputs.news) {
      if (wantLive.includes('daily')) live.daily = { ...buildDaily(inputs), live: true };
      if (wantLive.includes('weekly')) live.weekly = { ...buildWeekly({ ...inputs, ...(await weeklyHistory(index, now)) }), live: true };
    }
  }
  const idx = [...Object.values(live).map((r) => ({ kind: r.kind, date: r.date, title: r.title, headline: r.headline, live: true })), ...index];
  const pick = (kind) => (d && k === kind ? idx.find((x) => x.kind === kind && x.date === d) : idx.find((x) => x.kind === kind));
  const [daily, weekly] = await Promise.all(['daily', 'weekly'].map((kind) => {
    const x = pick(kind);
    if (!x) return null;
    return x.live ? live[kind] : rawJson(`${REPORT_DIR[kind]}/${x.date}.json`);
  }));
  for (const r of [daily, weekly]) if (r) delete r.snap;
  return { id: 'rep', name: 'Informes', index: idx, daily, weekly, errors };
}
