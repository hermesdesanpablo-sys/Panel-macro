// Ratios de las 10 principales tenencias de SPY y de los 11 SPDR de sectores. Lo corre .github/workflows/holdings.yml (lunes a viernes,
// después del cierre de EE.UU.) y escribe en la rama data (carpeta pasada como argumento):
//   holdings/latest.json  ETF → 10 tenencias con peso; empresa → precio, fundamentos de EDGAR (12 meses), consenso forward de Yahoo y ratios
//   holdings/AAAA.json    historia propia: fecha → ticker → { pe, peFwd, ps, psFwd, evEbitda }
// Uso: node scripts/holdings.mjs <carpeta de salida>
import fs from 'node:fs';
import path from 'node:path';
import { readFirstSheet } from '../api/_lib/xlsx.js';
import { HOLDING_ETFS, holdingsUrl, parseHoldings, TOP_N, SEC_UA, fundamentals, ratios, yahooTrend, forwardNtm, median, isFinancial } from '../api/_lib/edgar.js';
import CIK from '../api/_lib/sec-cik.json' with { type: 'json' };

const out = process.argv[2] || 'data-snapshot';
const now = new Date();
const date = now.toISOString().slice(0, 10);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const readJson = (f, def) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return def; } };
const writeJson = (f, v) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(v) + '\n'); };
const errors = [];
const prev = readJson(path.join(out, 'holdings', 'latest.json'), { companies: {} });

// 1) Tenencias.
const etfs = {};
for (const t of HOLDING_ETFS) {
  try {
    const r = await fetch(holdingsUrl(t), { signal: AbortSignal.timeout(30000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const h = parseHoldings(readFirstSheet(Buffer.from(await r.arrayBuffer())));
    etfs[t] = { name: h.name, asOf: h.asOf, count: h.items.length, top: h.items.slice(0, TOP_N) };
  } catch (e) { errors.push({ source: `State Street ${t}`, message: e.message }); }
}
const tickers = [...new Set(Object.values(etfs).flatMap((e) => e.top.map((x) => x.ticker)))];
console.log(`ETF: ${Object.keys(etfs).length}; empresas: ${tickers.length}`);

// 2) EDGAR (fundamentos) y precio de Yahoo. La SEC pide no más de 10 consultas por segundo.
const secGet = async (url) => {
  for (let i = 0; i < 3; i++) {
    const r = await fetch(url, { headers: { 'User-Agent': SEC_UA }, signal: AbortSignal.timeout(60000) });
    if (r.ok) return r.json();
    if (r.status === 404) return null;
    await sleep(2000 * (i + 1));
  }
  throw new Error('la SEC no respondió');
};
const price = async (t) => {
  const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${t.replace('.', '-')}?range=5d&interval=1d`, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`Yahoo precio HTTP ${r.status}`);
  const m = (await r.json())?.chart?.result?.[0]?.meta;
  return { price: m?.regularMarketPrice ?? null, priceTime: m?.regularMarketTime ? new Date(m.regularMarketTime * 1000).toISOString() : null };
};
const CLASS_A = { 'BRK.B': 1500 }; // Berkshire: 1 acción A = 1.500 B
const companies = {};
let yahooDown = false;
for (const t of tickers) {
  const c = { ticker: t, cik: CIK[t] ?? null };
  try {
    if (!c.cik) throw new Error('sin CIK (correr scripts/discover-cik.mjs)');
    const pad = String(c.cik).padStart(10, '0');
    const sub = await secGet(`https://data.sec.gov/submissions/CIK${pad}.json`);
    Object.assign(c, { name: sub?.name ?? null, sic: sub?.sic ?? null, sicDesc: sub?.sicDescription ?? null, fyEnd: sub?.fiscalYearEnd ?? null });
    await sleep(120);
    const facts = await secGet(`https://data.sec.gov/api/xbrl/companyfacts/CIK${pad}.json`);
    c.f = fundamentals(facts, { classA: CLASS_A[t] || 0 });
    await sleep(120);
  } catch (e) { errors.push({ source: `EDGAR ${t}`, message: e.message }); }
  try { Object.assign(c, await price(t)); } catch (e) { errors.push({ source: `Yahoo precio ${t}`, message: e.message }); }
  // Forward (Yahoo limita consultas: al primer rechazo del crumb no se insiste; se usa el último dato guardado hasta 10 días).
  if (!yahooDown) {
    try { const y = await yahooTrend(t); c.fwd = { ...forwardNtm(y.trend, now), asOf: date }; c.marketCap = y.marketCap; await sleep(400); }
    catch (e) { if (/crumb/i.test(e.message)) yahooDown = true; errors.push({ source: `Yahoo consenso ${t}`, message: e.message }); }
  }
  const old = prev.companies?.[t]?.fwd;
  if (!c.fwd?.eps && old?.asOf && (Date.parse(date) - Date.parse(old.asOf)) / 864e5 <= 10) c.fwd = { ...old, stale: true };
  if (c.marketCap == null && prev.companies?.[t]?.marketCap && prev.companies[t].price && c.price) c.marketCap = prev.companies[t].marketCap * c.price / prev.companies[t].price;
  c.r = ratios({ price: c.price, f: c.f, fwd: c.fwd, sic: c.sic, marketCap: c.marketCap });
  c.financial = isFinancial(c.sic);
  companies[t] = c;
}

// 3) Medianas de las 10 de cada ETF (para comparar cada empresa con su grupo).
for (const e of Object.values(etfs)) {
  const rs = e.top.map((x) => companies[x.ticker]?.r || {});
  e.median = Object.fromEntries(['pe', 'peFwd', 'ps', 'psFwd', 'evEbitda'].map((k) => [k, median(rs.map((r) => r[k]))]));
}

writeJson(path.join(out, 'holdings', 'latest.json'), { date, generatedAt: now.toISOString(), etfs, companies, errors });
const histFile = path.join(out, 'holdings', `${date.slice(0, 4)}.json`);
const hist = readJson(histFile, {});
hist[date] = Object.fromEntries(Object.entries(companies).map(([t, c]) => [t, Object.fromEntries(['pe', 'peFwd', 'ps', 'psFwd', 'evEbitda'].map((k) => [k, c.r?.[k] == null ? null : +c.r[k].toFixed(2)]))]));
writeJson(histFile, hist);
const withFwd = Object.values(companies).filter((c) => c.r?.peFwd != null).length;
console.log(`${date} · ${tickers.length} empresas · con forward: ${withFwd} · errores: ${errors.length}`);
if (errors.length) console.log(errors.slice(0, 15).map((e) => `${e.source}: ${e.message}`).join('\n'));
if (!Object.keys(etfs).length) process.exit(1);
