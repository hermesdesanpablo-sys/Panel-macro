// Myfxbook: RSS público del calendario económico (https://www.myfxbook.com/rss/forex-economic-calendar-events).
// Trae los eventos del día (GMT) de todos los países con impacto, anterior, consenso y DATO REAL, que se completa minutos después de
// la publicación. Forex Factory no trae el dato real: con este feed se completa el dato (y el consenso cuando Forex Factory no lo tiene)
// y se suman eventos de América Latina e India, que Forex Factory no cubre.
// Como el feed solo muestra el día en curso, cada día leído se guarda en el Runtime Cache de Vercel (store.js) durante 16 días:
// así el dato de los días anteriores de la semana no se pierde al cambiar el día.
import { getText } from './util.js';
import { storeGet, storeSet } from './store.js';

export const MFX_RSS = 'https://www.myfxbook.com/rss/forex-economic-calendar-events';
export const MFX_PAGE = 'https://www.myfxbook.com/forex-economic-calendar';

// País de Myfxbook → moneda del calendario.
export const MFX_CCY = {
  'United States': 'USD', 'Euro Area': 'EUR', Germany: 'EUR', France: 'EUR', Italy: 'EUR', Spain: 'EUR', 'United Kingdom': 'GBP', Japan: 'JPY',
  Canada: 'CAD', Switzerland: 'CHF', China: 'CNY', 'New Zealand': 'NZD', Brazil: 'BRL', Mexico: 'MXN', Chile: 'CLP', Colombia: 'COP',
  Argentina: 'ARS', Peru: 'PEN', India: 'INR',
};
const COUNTRIES = Object.keys(MFX_CCY).sort((a, b) => b.length - a.length);
const unesc = (s) => s.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

/** RSS → [{ country, ccy, title, time, impact, previous, consensus, actual, link }] (solo países del panel). */
export function parseMyfxbook(xml) {
  const out = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const it = m[1];
    const full = unesc(it.match(/<title>([\s\S]*?)<\/title>/)?.[1] || '').trim();
    const country = COUNTRIES.find((c) => full.startsWith(`${c} `));
    if (!country) continue;
    const pub = it.match(/<pubDate>([^<]+)<\/pubDate>/)?.[1];
    const desc = unesc(it.match(/<description>([\s\S]*?)<\/description>/)?.[1] || '');
    const cells = [...desc.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => c[1]);
    if (!pub || cells.length < 5) continue;
    const txt = (c) => c.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim() || null;
    const impact = /sprite-high-impact/.test(cells[1]) ? 'high' : /sprite-medium-impact/.test(cells[1]) ? 'medium' : /sprite-low-impact/.test(cells[1]) ? 'low' : 'none';
    const time = new Date(pub.replace(' GMT', ':00 GMT')).toISOString();
    out.push({ country, ccy: MFX_CCY[country], title: full.slice(country.length + 1), time, impact, previous: txt(cells[2]), consensus: txt(cells[3]), actual: txt(cells[4]), link: it.match(/<link>([^<]+)<\/link>/)?.[1] || null });
  }
  return out;
}

// ---------- emparejar con Forex Factory ----------
// Forex Factory nombra el país de la Eurozona con un adjetivo ("German Prelim CPI m/m"); sin adjetivo es la Eurozona.
const FF_COUNTRY = { USD: 'United States', GBP: 'United Kingdom', JPY: 'Japan', CAD: 'Canada', CHF: 'Switzerland', CNY: 'China', NZD: 'New Zealand' };
const EUR_ADJ = [[/^German\s+/i, 'Germany'], [/^French\s+/i, 'France'], [/^Italian\s+/i, 'Italy'], [/^Spanish\s+/i, 'Spain']];
export function ffCountry(ccy, title) {
  if (ccy !== 'EUR') return { country: FF_COUNTRY[ccy] || null, title };
  for (const [re, c] of EUR_ADJ) if (re.test(title)) return { country: c, title: title.replace(re, '') };
  return { country: 'Euro Area', title };
}
// Sinónimos (el orden importa: lo más específico primero) y palabras que no distinguen la serie.
const SYN = [
  [/harmoni[sz]ed inflation rate|hicp/g, 'hicp'], [/core inflation rate|core cpi/g, 'corecpi'], [/inflation rate|consumer price index|\bcpi\b/g, 'cpi'],
  [/core pce price index/g, 'corepce'], [/pce price index/g, 'pce'], [/core ppi|core producer prices?/g, 'coreppi'], [/producer price index|producer prices|\bppi\b/g, 'ppi'],
  [/adp (non[- ]farm )?employment change/g, 'adp'], [/non[- ]farm (employment change|payrolls)/g, 'nfp'], [/initial jobless claims|unemployment claims/g, 'claims'],
  [/jolts job openings/g, 'jolts'], [/gdp growth rate annuali[sz]ed/g, 'gdp annualized'], [/gdp growth rate/g, 'gdp'], [/balance of trade/g, 'trade balance'],
  [/nbs non[- ]manufacturing pmi|non[- ]manufacturing pmi/g, 'nonmfgpmi'], [/nbs manufacturing pmi/g, 'manufacturing pmi'],
  [/michigan consumer sentiment|uom consumer sentiment/g, 'umichsent'], [/michigan inflation expectations|uom inflation expectations/g, 'umichinfl'],
  [/(interest|policy|federal funds|main refinancing|overnight|official bank|boj policy|cash) rate( decision)?/g, 'ratedecision'],
  [/\bm\/m\b|\bmom\b/g, 'mom'], [/\by\/y\b|\byoy\b|\bq\/y\b/g, 'yoy'], [/\bq\/q\b|\bqoq\b/g, 'qoq'],
];
const FILLER = new Set(['prelim', 'preliminary', 'prel', 'final', 'flash', 'estimate', 'advance', 'second', 'third', 'sa', 'nsa', 'the', 'of', 'index', 'rate', 'change', 'n']);
const FREQ = new Set(['mom', 'yoy', 'qoq']);
export function canon(title) {
  let s = ` ${title.toLowerCase().replace(/[()]/g, ' ')} `;
  for (const [re, to] of SYN) s = s.replace(re, ` ${to} `);
  return new Set(s.split(/[^a-z0-9]+/).filter((w) => w && !FILLER.has(w)));
}
const sameFreq = (A, B) => {
  const fa = [...A].filter((w) => FREQ.has(w)), fb = [...B].filter((w) => FREQ.has(w));
  return !fa.length || !fb.length || fa.join() === fb.join();
};
const jaccard = (A, B) => {
  const a = [...A].filter((w) => !FREQ.has(w)), b = new Set([...B].filter((w) => !FREQ.has(w)));
  if (!a.length || !b.size) return 0;
  const inter = a.filter((w) => b.has(w)).length;
  return inter / (a.length + b.size - inter);
};
/** '0.3%' | '$-105.0B' | '57.4' → { v, unit } */
export const mfxNum = (s) => {
  const m = /^\s*[$€£¥]?\s*(-?\d+(?:\.\d+)?)\s*(%|K|M|B|T)?\s*$/.exec(String(s ?? '').replace(/,/g, ''));
  return m ? { v: Number(m[1]), unit: m[2] || '' } : null;
};

/** Evento de Myfxbook que corresponde a uno de Forex Factory (mismo país, ±18 h, misma frecuencia y nombre parecido), o null. */
export function matchMfx(ev, list) {
  const { country, title } = ffCountry(ev.ccy, ev.title);
  if (!country) return null;
  const A = canon(title), t = Date.parse(ev.time);
  let best = null, bestScore = 0.6;
  for (const m of list) {
    if (m.country !== country || Math.abs(Date.parse(m.time) - t) > 18 * 3600e3) continue;
    const B = canon(m.title);
    if (!sameFreq(A, B)) continue;
    let score = jaccard(A, B);
    // El anterior desempata (p.ej. Canadá publica dos "GDP m/m" el mismo día: el mes y el adelanto del siguiente).
    const pf = mfxNum(ev.previous), pm = mfxNum(m.previous);
    if (pf && pm && pf.unit === pm.unit) score += Math.abs(pf.v - pm.v) <= Math.max(0.05, Math.abs(pf.v) * 0.02) ? 0.2 : -0.3;
    if (score > bestScore || (score === bestScore && best && Math.abs(Date.parse(m.time) - t) < Math.abs(Date.parse(best.time) - t))) { best = m; bestScore = score; }
  }
  return best;
}

// ---------- persistencia por día ----------
const dayKey = (d) => `mfx:v1:${d}`;
const TTL = 16 * 86400;
/** Lee el RSS, lo guarda por día (uniendo con lo ya guardado) y devuelve los eventos guardados de los días pedidos (AAAA-MM-DD, GMT). */
export async function myfxbookEvents(days, { fetchRss = true } = {}) {
  let fresh = [];
  let error = null;
  if (fetchRss) {
    try {
      fresh = parseMyfxbook(await getText(MFX_RSS, { timeout: 15000 }));
      if (!fresh.length) error = 'RSS sin eventos de los países del panel';
    } catch (e) {
      error = e.message;
    }
  }
  const byDay = new Map();
  for (const e of fresh) (byDay.get(e.time.slice(0, 10)) || byDay.set(e.time.slice(0, 10), []).get(e.time.slice(0, 10))).push(e);
  const out = [];
  for (const d of days) {
    const saved = (await storeGet(dayKey(d))) || [];
    const now = byDay.get(d);
    if (now) {
      // Se une por (hora, país, título): lo nuevo pisa lo guardado, y un dato real ya conocido no se borra si el feed lo omite.
      const k = (e) => `${e.time}|${e.country}|${e.title}`;
      const m = new Map(saved.map((e) => [k(e), e]));
      for (const e of now) { const old = m.get(k(e)); m.set(k(e), { ...e, actual: e.actual ?? old?.actual ?? null }); }
      const merged = [...m.values()];
      await storeSet(dayKey(d), merged, TTL);
      out.push(...merged);
    } else out.push(...saved);
  }
  return { events: out, error };
}
