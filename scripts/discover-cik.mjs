// Rearma api/_lib/sec-cik.json (ticker → CIK de la SEC) para todas las tenencias del SPY y de los 11 SPDR de sectores.
// www.sec.gov (company_tickers.json) responde 403 a consultas sin mail de contacto; data.sec.gov no. Por eso:
//   1) nombres y CIK de los "frames" de dei:EntityCommonStockSharesOutstanding (todas las empresas que reportan),
//   2) cruce por nombre normalizado con las tenencias de State Street,
//   3) confirmación con data.sec.gov/submissions/CIK##########.json (lista de tickers de la empresa).
// Correr cada 3–6 meses o cuando cambie la composición del S&P 500:  node scripts/discover-cik.mjs
import fs from 'node:fs';
import { readFirstSheet } from '../api/_lib/xlsx.js';
import { HOLDING_ETFS, holdingsUrl, parseHoldings, SEC_UA } from '../api/_lib/edgar.js';

const OUT = new URL('../api/_lib/sec-cik.json', import.meta.url);
const prev = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = async (url, kind = 'json') => {
  for (let i = 0; i < 3; i++) {
    const r = await fetch(url, { headers: { 'User-Agent': SEC_UA } });
    if (r.ok) return kind === 'json' ? r.json() : Buffer.from(await r.arrayBuffer());
    if (r.status === 404) return null;
    await sleep(1500 * (i + 1));
  }
  throw new Error(`HTTP sin respuesta: ${url}`);
};

// Tenencias (todas, no solo las 10 primeras: así el mapa sirve si cambia el orden).
const holdings = new Map();
for (const t of HOLDING_ETFS) {
  const buf = await get(holdingsUrl(t), 'buf');
  for (const h of parseHoldings(readFirstSheet(buf)).items) if (!holdings.has(h.ticker)) holdings.set(h.ticker, h.name);
}
console.log(`tenencias: ${holdings.size}`);

const norm = (s) => String(s).toUpperCase().replace(/\/(THE|[A-Z]{2})\/?/g, ' ').replace(/&AMP;/g, '&').replace(/\+/g, '&').replace(/\bNON VTG SHRS\b|\bINDU\b/g, ' ').replace(/\bINTL\b/g, 'INTERNATIONAL').replace(/\/[A-Z]{2}\/?$/, '').replace(/[.,'’()]/g, ' ')
  .replace(/\b(CLASS|CL|SERIES)\s+[A-C]\b/g, ' ').replace(/\b(INC|INCORPORATED|CORP|CORPORATION|CO|COMPANY|LTD|LIMITED|PLC|NV|N V|SA|HOLDINGS?|GROUP|THE|COM|NEW|REIT|TRUST)\b/g, ' ')
  .replace(/&/g, ' AND ').replace(/[^A-Z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim().replace(/ [A-C]$/, '');

const names = new Map(); // nombre normalizado → [cik]
// Las empresas con varias clases de acciones informan las acciones por clase (no salen en el frame de dei): se suman los activos totales.
const FRAMES = ['dei/EntityCommonStockSharesOutstanding/shares', 'us-gaap/Assets/USD'];
for (const [fr, q] of FRAMES.flatMap((f) => ['CY2026Q3I', 'CY2026Q2I', 'CY2026Q1I', 'CY2025Q4I'].map((q) => [f, q]))) {
  const j = await get(`https://data.sec.gov/api/xbrl/frames/${fr}/${q}.json`);
  for (const d of j?.data || []) { const k = norm(d.entityName); if (!names.has(k)) names.set(k, new Set()); names.get(k).add(d.cik); }
  await sleep(200);
}
const pad = (c) => String(c).padStart(10, '0');
const tickersOf = new Map();
const confirm = async (cik, ticker) => {
  if (!tickersOf.has(cik)) { tickersOf.set(cik, (await get(`https://data.sec.gov/submissions/CIK${pad(cik)}.json`))?.tickers || []); await sleep(130); }
  const want = ticker.replace(/\./g, '-');
  return tickersOf.get(cik).some((t) => t.replace(/\./g, '-') === want);
};

// Nombres que no cruzan (abreviaturas de State Street muy distintas a las de la SEC). Igual se confirman con submissions.
const MANUAL = { WAB: 943452, PCG: 1004980, TROW: 1113169, JBHT: 728535 };
const out = {};
const miss = [];
for (const [ticker, name] of holdings) {
  if (prev[ticker]) { out[ticker] = prev[ticker]; continue; }
  const n = norm(name);
  let cands = [...(names.get(n) || [])];
  if (!cands.length) { // sin coincidencia exacta: las dos primeras palabras
    const two = n.split(' ').slice(0, 2).join(' ');
    cands = [...names].filter(([k]) => k === two || k.startsWith(`${two} `) || two.startsWith(`${k} `)).flatMap(([, v]) => [...v]).slice(0, 6);
  }
  if (!cands.length) { // todas las palabras (de 3+ letras) del nombre de la tenencia, en cualquier orden
    const words = n.split(' ').filter((w) => w.length >= 3);
    cands = [...names].filter(([k]) => words.length && words.every((w) => k.split(' ').includes(w))).flatMap(([, v]) => [...v]).slice(0, 6);
  }
  if (!cands.length) { // primera palabra (larga) solamente
    const w0 = n.split(' ')[0];
    if (w0.length >= 4) cands = [...names].filter(([k]) => k.split(' ')[0] === w0).flatMap(([, v]) => [...v]).slice(0, 8);
  }
  if (MANUAL[ticker]) cands.unshift(MANUAL[ticker]);
  let hit = null;
  for (const c of cands) if (await confirm(c, ticker)) { hit = c; break; }
  if (hit) out[ticker] = hit; else miss.push(`${ticker} (${name})`);
}
fs.writeFileSync(OUT, JSON.stringify(Object.fromEntries(Object.entries(out).sort()), null, 0) + '\n');
console.log(`CIK confirmados: ${Object.keys(out).length}; sin encontrar: ${miss.length}`);
if (miss.length) console.log(miss.join('\n'));
