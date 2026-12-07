// worldperatio.com (gratis, sin clave): P/E diario por país calculado sobre un ETF de referencia, historia mensual desde
// 1995 y estadísticas por ventana (promedio μ y desvío σ excluyendo el 10% de valores extremos de cada lado).
// Lectura: dentro de μ ± σ "Fair"; > μ+σ "Overvalued"; > μ+2σ "Expensive"; < μ−σ "Undervalued"; < μ−2σ "Cheap".
import { getText, clean } from './util.js';

export const WPE_URL = (slug) => `https://worldperatio.com/${slug}`;

const MES = { January: '01', February: '02', March: '03', April: '04', May: '05', June: '06', July: '07', August: '08', September: '09', October: '10', November: '11', December: '12' };
const longDate = (s) => {
  const m = String(s).match(/(\d{1,2}) ([A-Z][a-z]+) (\d{4})/);
  return m && MES[m[2]] ? `${m[3]}-${MES[m[2]]}-${m[1].padStart(2, '0')}` : null;
};
const text = (html) => html.replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, '').replace(/<[^>]+>/g, '|').replace(/&nbsp;|&#160;/g, ' ')
  .replace(/&amp;/g, '&').replace(/\s*\|[\s|]*/g, '|').replace(/\s+/g, ' ');

/** Página de un país → { pe, date, etf, history: [{d,v}] mensual, stats: { y1..y20: { avg, sd, z, label } } }. */
export function parseWorldPe(html) {
  const t = text(html);
  const cur = t.match(/current P\/E Ratio\|[^|]*\|P\/E Ratio\|([\d.]+)\|(\d{1,2} [A-Z][a-z]+ \d{4})/);
  if (!cur) throw new Error('worldperatio: no se encontró el P/E actual (¿cambió la página?)');
  const etf = t.match(/calculated on the\|([A-Z0-9.]+)\|/)?.[1] || null;
  const arr = html.match(/detailPE_data\s*=\s*(\[[\s\S]*?\]);/);
  const history = arr
    ? clean([...arr[1].matchAll(/Date\.UTC\((\d{4}),\s*(\d{1,2}),\s*(\d{1,2})\),\s*(-?[\d.]+)\]/g)].map((m) => ({
        d: `${m[1]}-${String(Number(m[2]) + 1).padStart(2, '0')}-${m[3].padStart(2, '0')}`, v: parseFloat(m[4]),
      })))
    : [];
  // Tabla "Trailing P/E Ratio Stats": una fila <tr> por ventana con celdas μ, σ, rango, barra, desvío (en σ) y lectura.
  const stats = {};
  for (const m of html.matchAll(/<b>Last (\d+)Y<\/b>([\s\S]*?)<\/tr>/g)) {
    const cells = [...m[2].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => c[1].replace(/<[^>]+>/g, ' ').replace(/&sigma;|&#963;/g, 'σ').replace(/\s+/g, ' ').trim());
    const [avg, sd, , , z, label] = cells;
    if (Number.isFinite(parseFloat(avg))) stats[`y${m[1]}`] = { avg: parseFloat(avg), sd: parseFloat(sd), z: parseFloat(z), label: label || null };
  }
  return { pe: parseFloat(cur[1]), date: longDate(cur[2]), etf, history, stats };
}

/**
 * Filtro de datos anómalos: worldperatio a veces publica valores absurdos (p.ej. Brasil/EWZ 0,26 y Perú/EPU 2,58 el 7-dic-2026, contra
 * 11 y 14 el mes anterior). Se descartan los picos aislados: un punto mensual que se aparta más de ×2 de la mediana de sus vecinos (3 meses
 * antes y 3 después) o que es ≤ 0. Un cambio de nivel real persiste en los meses siguientes y no se descarta (p.ej. la caída de 2008).
 * Los últimos meses, sin vecinos posteriores, se comparan con los 6 anteriores con un margen más amplio (×2,5). Si el P/E diario es anómalo
 * se usa el último mensual válido. `anomalies` lista lo descartado, para avisarlo en la UI.
 */
export function cleanWorldPe(w) {
  const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : null; };
  const H = w.history;
  const anomalies = [];
  const history = H.filter((p, i) => {
    const after = H.slice(i + 1, i + 4).map((x) => x.v).filter((v) => v > 0);
    const before = H.slice(Math.max(0, i - (after.length ? 3 : 6)), i).map((x) => x.v).filter((v) => v > 0);
    const ref = med([...before, ...after]);
    const lim = after.length ? 2 : 2.5;
    const bad = !(p.v > 0) || (ref != null && (p.v / ref > lim || p.v / ref < 1 / lim));
    if (bad) anomalies.push({ d: p.d, v: p.v, ref });
    return !bad;
  });
  const ref = med(history.slice(-6).map((x) => x.v));
  let pe = w.pe;
  let stats = w.stats;
  if (!(pe > 0) || (ref != null && (pe / ref > 2.5 || pe / ref < 0.4))) {
    anomalies.push({ d: w.date, v: pe, ref, daily: true });
    pe = history.at(-1)?.v ?? null;
    // La tabla de worldperatio (z por ventana) se calculó con el valor anómalo: se recalcula el z y la lectura con el P/E corregido.
    const lab = (z) => (z > 2 ? 'Expensive' : z > 1 ? 'Overvalued' : z < -2 ? 'Cheap' : z < -1 ? 'Undervalued' : 'Fair');
    stats = Object.fromEntries(Object.entries(w.stats || {}).map(([k, st]) => { const z = st.sd ? (pe - st.avg) / st.sd : null; return [k, { ...st, z, label: z == null ? st.label : lab(z) }]; }));
  }
  // Aviso para la UI: anomalías de los últimos 3 meses.
  const recent = anomalies.filter((a) => a.d >= new Date(Date.now() - 92 * 864e5).toISOString().slice(0, 10));
  const fmt = (v) => String(Math.round(v * 100) / 100).replace('.', ',');
  const anomalyNote = recent.length ? `worldperatio publicó un P/E anómalo (${recent.map((a) => `${fmt(a.v)} el ${a.d}`).join('; ')}, contra ~${fmt(recent[0].ref)}): se descartó y se usa el último mensual válido` : null;
  return { ...w, pe, stats, history, anomalies, anomalyNote };
}

export async function worldPe(slug) {
  return cleanWorldPe(parseWorldPe(await getText(WPE_URL(slug), { timeout: 20000 })));
}
