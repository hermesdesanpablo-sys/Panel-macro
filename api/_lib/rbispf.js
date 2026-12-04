// India: Survey of Professional Forecasters (SPF) del RBI, bimestral (~45 economistas). No hay API: cada ronda tiene una página HTML
// con las tablas (www.rbi.org.in/Scripts/PublicationsView.aspx?id=<id>), listada en BimonthlyPublications.aspx. Los PDF de rbidocs
// responden con un desafío anti-bot: no se usan. La ronda más nueva a veces sale primero solo en PDF; en ese caso se usa la anterior
// hasta que el RBI publica la página.
// Se lee la mediana de:
//   Annex 1 y 2: pronósticos del año fiscal en curso y del siguiente (abr–mar): PIB, IPC, núcleo, G-sec 10Y y letra 91 días a fin de período,
//                déficit fiscal, cuenta corriente…
//   Annex 3:     trimestrales (t … t+4), entre ellas la tasa repo a fin de trimestre.
//   Annex 4:     IPC general y núcleo por trimestre (t … t+4).
import { getText, clean } from './util.js';

export const RBI_SPF_LIST = 'https://www.rbi.org.in/Scripts/BimonthlyPublications.aspx?head=Survey%20of%20Professional%20Forecasters%20-%20Bi-monthly';
export const RBI_VIEW = (id) => `https://www.rbi.org.in/Scripts/PublicationsView.aspx?id=${id}`;
const MON = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
const dec = (s) => s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/\s+/g, ' ').trim();
const text = (h) => dec(h.replace(/<[^>]+>/g, ' '));

/** Página de la lista → [{ id, round, date }] (más nueva primero; solo las rondas con página HTML). */
export function parseSpfList(html) {
  const out = [];
  let date = null;
  for (const m of html.matchAll(/<b>\s*([A-Z][a-z]{2}) (\d{1,2}), (\d{4})\s*<b>|PublicationsView\.aspx\?id=(\d+)>([^<]*Professional Forecasters[^<]*)</g)) {
    if (m[1]) date = `${m[3]}-${String(MON[m[1]]).padStart(2, '0')}-${m[2].padStart(2, '0')}`;
    else out.push({ id: +m[4], round: +(/(\d+)(st|nd|rd|th) Round/.exec(m[5])?.[1] || 0), date });
  }
  return out;
}

/** Tablas de la página → filas de celdas de texto, agrupadas por "Annex N". */
function annexes(html) {
  const out = {};
  let cur = null;
  for (const tr of html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
    const cells = [...tr[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map((c) => text(c[1]));
    if (!cells.some(Boolean)) continue;
    const a = /^Annex (\d+)/.exec(cells.join(' ').trim());
    if (a) { cur = a[1]; out[cur] = []; continue; }
    if (cur) out[cur].push(cells);
  }
  return out;
}
const num = (s) => (s == null || !/^-?\d+(\.\d+)?$/.test(s.trim()) ? null : Number(s));

// Indicadores anuales (Annex 1 y 2): clave → patrón de la etiqueta.
const ANNUAL = {
  gdp: /^GDP at constant prices/, cpi: /^Inflation based on CPI Combined: Headline/, core: /^Inflation based on Core/,
  g10: /^Yield on 10-Year G-Sec/, tb91: /^Yield on 91-day T-Bill/, fiscal: /^Fiscal Deficit of Central/, cab: /^Current Account Balance \(per cent/,
};

/** Página de una ronda → { fy: [{label, ...medianas}], quarters: [...], repo: [{q, v}], cpi: [{q, v}], core: [{q, v}] }. */
export function parseSpfRound(html) {
  const A = annexes(html);
  const fyOf = (n) => {
    const rows = A[n] || [];
    const label = /Annual Forecasts for (\d{4}-\d{2})/.exec(text(html.slice(html.indexOf(`Annex ${n}:`), html.indexOf(`Annex ${n}:`) + 200)))?.[1] || null;
    const r = { label };
    for (const [k, re] of Object.entries(ANNUAL)) {
      // Fila: [nro, etiqueta, media, mediana, máx, mín, q1, q3]
      const row = rows.find((c) => c.length >= 4 && re.test(c[1] || ''));
      r[k] = row ? num(row[3]) : null;
    }
    return r;
  };
  // Annex 4: [trimestre, media, mediana, máx, mín, media núcleo, mediana núcleo, …]
  const q4 = (A['4'] || []).filter((c) => /^Q\d:\s?\d{4}-\d{2}$/.test(c[0]));
  const cpi = q4.map((c) => ({ q: c[0].replace(/\s/g, ''), v: num(c[2]) })).filter((p) => p.v != null);
  const core = q4.map((c) => ({ q: c[0].replace(/\s/g, ''), v: num(c[6]) })).filter((p) => p.v != null);
  // Annex 3: dos bloques de trimestres (encabezado "Q2: 2026-27 | Q3: …") con 4 columnas cada uno (media, mediana, máx, mín).
  const repo = [];
  let qs = [];
  for (const c of A['3'] || []) {
    if (c.length && c.every((x) => /^Q\d:\s?\d{4}-\d{2}$/.test(x))) { qs = c.map((x) => x.replace(/\s/g, '')); continue; }
    if (/Policy Repo Rate/.test(c[1] || '')) qs.forEach((q, i) => { const v = num(c[2 + i * 4 + 1]); if (v != null) repo.push({ q, v }); });
  }
  if (!cpi.length || !repo.length) throw new Error('RBI SPF: no encuentro el IPC trimestral (Annex 4) o la repo (Annex 3) en la página');
  return { fy: [fyOf('1'), fyOf('2')], cpi, core, repo };
}

/** 'Q3:2026-27' → último día del trimestre (año fiscal abr–mar: Q1 = abr–jun). */
export function fyQuarterEnd(q) {
  const m = /^Q(\d):(\d{4})-\d{2}$/.exec(q);
  if (!m) return null;
  const y = +m[2] + (m[1] === '4' ? 1 : 0);
  return { 1: `${y}-06-30`, 2: `${y}-09-30`, 3: `${y}-12-31`, 4: `${y}-03-31` }[m[1]];
}

/** Últimas rondas con página HTML (hasta `n`), más vieja primero. Las que fallan se saltean. */
export async function rbiSpf(n = 6) {
  const list = parseSpfList(await getText(RBI_SPF_LIST, { timeout: 20000 }));
  if (!list.length) throw new Error('RBI SPF: la lista de rondas vino vacía (¿cambió la página?)');
  const pages = await Promise.allSettled(list.slice(0, n).map(async (r) => ({ ...r, url: RBI_VIEW(r.id), ...parseSpfRound(await getText(RBI_VIEW(r.id), { timeout: 20000 })) })));
  const rounds = pages.filter((p) => p.status === 'fulfilled').map((p) => p.value).sort((a, b) => (a.date < b.date ? -1 : 1));
  if (!rounds.length) throw new Error(`RBI SPF: ninguna ronda se pudo leer (${pages[0]?.reason?.message})`);
  // Historia por ronda (fecha = publicación): IPC y repo esperados ~12 meses adelante (último trimestre del pronóstico, t+4).
  const at12 = (k) => clean(rounds.map((r) => ({ d: r.date, v: r[k].at(-1)?.v })).filter((p) => p.v != null));
  return { rounds, latest: rounds.at(-1), cpi12: at12('cpi'), repo12: at12('repo'), core12: at12('core') };
}
