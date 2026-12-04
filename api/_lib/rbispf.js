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
export const RBI_PRESS = 'https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx';
const MON = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
const dec = (s) => s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/\s+/g, ' ').trim();
const text = (h) => dec(h.replace(/<[^>]+>/g, ' '));

/** Página de la lista → [{ id, round, date }] (más nueva primero). `id` es null si la ronda todavía está solo en PDF. */
export function parseSpfList(html) {
  const out = [];
  let date = null;
  for (const m of html.matchAll(/<b>\s*([A-Z][a-z]{2}) (\d{1,2}), (\d{4})\s*<b>|(?:PublicationsView\.aspx\?id=(\d+)>|alt='PDF - )([^<']*Professional Forecasters[^<']*Round)/g)) {
    if (m[1]) { date = `${m[3]}-${String(MON[m[1]]).padStart(2, '0')}-${m[2].padStart(2, '0')}`; continue; }
    const round = +(/(\d+)(st|nd|rd|th) Round/.exec(m[5])?.[1] || 0);
    const prev = out.find((r) => r.round === round);
    if (prev) { if (m[4]) prev.id = +m[4]; } else out.push({ id: m[4] ? +m[4] : null, round, date });
  }
  return out;
}

/** Lista de comunicados → links (prid) por título: el más nuevo primero. */
export function parsePressList(html) {
  return [...html.matchAll(/BS_PressReleaseDisplay\.aspx\?prid=(\d+)>([^<]+)</g)].map((m) => ({ prid: +m[1], title: dec(m[2]) }));
}

/** Resolución del MPC → { rate, date, move } (la tasa repo vigente desde el último día de la reunión). */
export function parseMpcResolution(html) {
  const t = text(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ''));
  const d = /Resolution of the Monetary Policy Committee\s*(?:\([^)]*\)\s*)?([A-Z][a-z]+) (\d{1,2})(?:\s*(?:to|-|–)\s*(?:([A-Z][a-z]+) )?(\d{1,2}))?, (\d{4})/.exec(t);
  const r = /MPC (?:voted|decided)[^.]*?policy repo rate[^.]*?(?:to|at) (\d+(?:\.\d+)?) per cent/i.exec(t);
  if (!d || !r) throw new Error('RBI MPC: no encuentro la fecha o la tasa repo en la resolución');
  const month = d[3] || d[1];
  const MM = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'].indexOf(month) + 1;
  const day = d[4] || d[2];
  const move = /increase|hike|raise/i.test(r[0]) ? 'sube' : /reduce|cut|decrease|lower/i.test(r[0]) ? 'baja' : 'mantiene';
  return { rate: Number(r[1]), date: `${d[5]}-${String(MM).padStart(2, '0')}-${String(day).padStart(2, '0')}`, move };
}

/** Páginas (PublicationsView) linkeadas desde los últimos comunicados "Forward Looking Surveys" → [{ id, html }]. */
export async function forwardLookingPages(max = 2) {
  const press = parsePressList(await getText(RBI_PRESS, { timeout: 20000 })).filter((x) => /Forward Looking Surveys/i.test(x.title)).slice(0, max);
  const out = [];
  for (const p of press) {
    const html = await getText(`${RBI_PRESS}?prid=${p.prid}`, { timeout: 20000 });
    for (const id of new Set([...html.matchAll(/PublicationsView\.aspx\?id=(\d+)/gi)].map((m) => +m[1]))) {
      if (!out.some((x) => x.id === id)) out.push({ id, html: await getText(RBI_VIEW(id), { timeout: 20000 }) });
    }
  }
  return out;
}

// ---------- Encuesta de expectativas de inflación de los hogares (IESH), bimestral, ~6.000 hogares en 19 ciudades ----------
export const RBI_IESH_LIST = 'https://www.rbi.org.in/Scripts/BimonthlyPublications.aspx?head=Inflation%20Expectations%20Survey%20of%20Households%20-%20Bi-monthly';
const IESH_TITLE = /Households[’'] Inflation Expectations Survey/;

/** Lista de la IESH → [{ id | null, date }] (más nueva primero; id null = solo PDF todavía). */
export function parseIeshList(html) {
  const out = [];
  let date = null;
  for (const m of html.matchAll(/<b>\s*([A-Z][a-z]{2}) (\d{1,2}), (\d{4})\s*<b>|PublicationsView\.aspx\?id=(\d+)>[^<]*Inflation Expectations Survey/g)) {
    if (m[1]) { date = `${m[3]}-${String(MON[m[1]]).padStart(2, '0')}-${m[2].padStart(2, '0')}`; out.push({ id: null, date }); }
    else if (out.length) out.at(-1).id = +m[4];
  }
  return out;
}

/** Table 3 de una ronda de la IESH → [{ d (mes de la encuesta), perc, m3, y1 }] con las medianas (percepción actual, 3 meses, 1 año). */
export function parseIeshTable3(html) {
  const i = html.search(/Table 3:/);
  if (i < 0) throw new Error('RBI IESH: no encuentro la Table 3 (expectativas de los hogares)');
  const seg = html.slice(i, html.indexOf('Table 4', i) > 0 ? html.indexOf('Table 4', i) : i + 40000);
  const out = [];
  for (const tr of seg.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
    const c = [...tr[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map((x) => text(x[1]));
    const m = /^([A-Z][a-z]{2})-(\d{2})$/.exec(c[0] || '');
    if (!m || c.length < 13) continue;
    // [mes, perc media, SE, perc mediana, SE, 3m media, SE, 3m mediana, SE, 1a media, SE, 1a mediana, SE]
    out.push({ d: `20${m[2]}-${String(MON[m[1]]).padStart(2, '0')}-01`, perc: num(c[3]), m3: num(c[7]), y1: num(c[11]) });
  }
  if (!out.length) throw new Error('RBI IESH: la Table 3 vino sin filas');
  return out;
}

/** Última ronda de la IESH con tablas (la nueva, si ya está cargada en la página que linkea el comunicado). */
export async function rbiIesh() {
  const list = parseIeshList(await getText(RBI_IESH_LIST, { timeout: 20000 }));
  let page = null, date = null, id = null;
  if (list[0] && !list[0].id) {
    try {
      const hit = (await forwardLookingPages()).find((p) => IESH_TITLE.test(p.html) && /Table 3:/.test(p.html));
      if (hit) { page = hit.html; id = hit.id; date = list[0].date; }
    } catch { /* sin comunicado */ }
  }
  if (!page) {
    const r = list.find((x) => x.id);
    if (!r) throw new Error('RBI IESH: no hay rondas con página HTML');
    page = await getText(RBI_VIEW(r.id), { timeout: 20000 });
    id = r.id; date = r.date;
  }
  const rows = parseIeshTable3(page);
  const waiting = list[0] && list[0].date > date ? list[0].date : null;
  return { published: date, url: RBI_VIEW(id), rows, waiting };
}

/** Última decisión de tasa del MPC (lista de comunicados → resolución). */
export async function rbiMpcDecision() {
  const list = parsePressList(await getText(RBI_PRESS, { timeout: 20000 }));
  const pr = list.find((x) => /Resolution of the Monetary Policy Committee/i.test(x.title));
  if (!pr) throw new Error('RBI: no hay una resolución del MPC entre los últimos comunicados');
  const url = `${RBI_PRESS}?prid=${pr.prid}`;
  return { ...parseMpcResolution(await getText(url, { timeout: 20000 })), url };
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
  // Ronda nueva que la lista todavía muestra solo en PDF: su página suele estar linkeada desde el comunicado "Forward Looking Surveys".
  const pending = list.filter((r) => !r.id);
  if (pending.length) {
    try {
      for (const { id, html: page } of await forwardLookingPages()) {
        const rn = +(/Results of the (\d+)(st|nd|rd|th) Round/.exec(page)?.[1] || 0);
        const r = pending.find((x) => x.round === rn);
        if (r) { r.id = id; r.html = page; }
      }
    } catch { /* sin comunicado: quedan las rondas con página */ }
  }
  const withPage = list.filter((r) => r.id);
  const pages = await Promise.allSettled(withPage.slice(0, n).map(async (r) => ({ ...r, url: RBI_VIEW(r.id), ...parseSpfRound(r.html || await getText(RBI_VIEW(r.id), { timeout: 20000 })), html: undefined })));
  const rounds = pages.filter((p) => p.status === 'fulfilled').map((p) => p.value).sort((a, b) => (a.date < b.date ? -1 : 1));
  if (!rounds.length) throw new Error(`RBI SPF: ninguna ronda se pudo leer (${pages[0]?.reason?.message})`);
  // Historia por ronda (fecha = publicación): IPC y repo esperados ~12 meses adelante (último trimestre del pronóstico, t+4).
  const at12 = (k) => clean(rounds.map((r) => ({ d: r.date, v: r[k].at(-1)?.v })).filter((p) => p.v != null));
  // Ronda publicada solo en PDF (o con la página todavía vacía): se avisa cuál es.
  const newest = list[0];
  const waiting = newest && newest.round > rounds.at(-1).round ? newest : null;
  return { rounds, latest: rounds.at(-1), waiting, cpi12: at12('cpi'), repo12: at12('repo'), core12: at12('core') };
}
