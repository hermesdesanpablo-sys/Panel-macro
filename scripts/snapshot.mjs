// Fotos diarias para tener historia propia de lo que las fuentes no guardan. Lo corre la acción programada de GitHub
// (.github/workflows/snapshot.yml) dos veces por día y guarda JSON en la rama `data` del repo (datos públicos, sin claves):
//   data/calendar/AAAA-MM.json  eventos del calendario con dato real y consenso (RSS de Myfxbook; solo trae el día en curso)
//   data/pe/AAAA.json           P/E del día por ETF: iShares (P/E), State Street (P/E forward), MSCI (P/E y P/E forward), worldperatio (P/E)
// Uso: node scripts/snapshot.mjs <carpeta de salida>  (la carpeta es el checkout de la rama `data`).
import fs from 'node:fs';
import path from 'node:path';
import { getText } from '../api/_lib/util.js';
import { parseMyfxbook, MFX_RSS } from '../api/_lib/myfxbook.js';

const out = process.argv[2] || 'data-snapshot';
const readJson = (f, def) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return def; } };
const writeJson = (f, v) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(v, null, 0) + '\n'); };
const today = new Date().toISOString().slice(0, 10);
const log = [];

// 1) Calendario: se une por (hora, país, título); lo nuevo pisa lo guardado y un dato real ya conocido no se borra.
try {
  const ev = parseMyfxbook(await getText(MFX_RSS, { timeout: 30000 })).filter((e) => e.actual != null || e.consensus != null);
  const byMonth = new Map();
  for (const e of ev) { const m = e.time.slice(0, 7); (byMonth.get(m) || byMonth.set(m, []).get(m)).push(e); }
  for (const [m, list] of byMonth) {
    const f = path.join(out, 'calendar', `${m}.json`);
    const cur = readJson(f, []);
    const k = (e) => `${e.time}|${e.country}|${e.title}`;
    const map = new Map(cur.map((e) => [k(e), e]));
    for (const e of list) { const old = map.get(k(e)); map.set(k(e), { ...e, actual: e.actual ?? old?.actual ?? null }); }
    writeJson(f, [...map.values()].sort((a, b) => (a.time < b.time ? -1 : 1)));
  }
  log.push(`calendario: ${ev.length} eventos`);
} catch (e) { log.push(`calendario: ERROR ${e.message}`); }

// 2) P/E del día por ETF (países y sectores), desde el mismo adaptador de Valuación.
try {
  const { default: val } = await import('../api/_lib/sources/val.js');
  const v = await val();
  const row = (r) => ({
    pe: r.ishares?.pe?.v ?? null, peFwd: r.ssga?.peFwd ?? null, msciPe: r.msci?.pe ?? null, msciPeFwd: r.msci?.peFwd ?? null, wpe: r.wpe?.pe ?? null,
  });
  const snap = {};
  for (const r of [...(v.rows || []), ...(v.sectors?.rows || [])]) if (r.ticker) snap[r.ticker] = row(r);
  const f = path.join(out, 'pe', `${today.slice(0, 4)}.json`);
  const cur = readJson(f, {});
  cur[today] = snap;
  writeJson(f, cur);
  log.push(`P/E: ${Object.keys(snap).length} ETF`);
} catch (e) { log.push(`P/E: ERROR ${e.message}`); }

console.log(`${today} · ${log.join(' · ')}`);
if (log.every((l) => /ERROR/.test(l))) process.exit(1);
