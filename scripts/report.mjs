// Informes diario y semanal (plantillas, sin IA). Lo corre la acción programada .github/workflows/report.yml de lunes a viernes
// a las 8:40 de Buenos Aires; los viernes también arma el semanal. Guarda en la rama `data` (carpeta pasada como argumento):
//   informes/diario/AAAA-MM-DD.json, informes/semanal/AAAA-MM-DD.json e informes/index.json (lista, del más nuevo al más viejo).
// Uso: node scripts/report.mjs <carpeta de salida> [daily|weekly|both]   (sin el segundo argumento: diario, y semanal si es viernes)
// FRED_API_KEY (secreto de la acción) es opcional: sin ella faltan los spreads de crédito y las condiciones financieras.
import fs from 'node:fs';
import path from 'node:path';
import { settle } from '../api/_lib/util.js';
import { buildDaily, buildWeekly, FUTURES, yahooQuote, arDate, REPORT_DIR } from '../api/_lib/report.js';

const out = process.argv[2] || 'data-snapshot';
const now = new Date();
const date = arDate(now.toISOString());
const isFriday = new Date(`${date}T12:00:00Z`).getUTCDay() === 5;
const which = process.argv[3] || (isFriday ? 'both' : 'daily');
const readJson = (f, def) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return def; } };
const writeJson = (f, v) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(v) + '\n'); };

const errors = [];
const src = (m) => () => import(m).then((x) => x.default());
const got = await settle({
  world: src('../api/_lib/sources/world.js'),
  news: src('../api/_lib/sources/news.js'),
  cal: src('../api/_lib/sources/cal.js'),
  mkt: src('../api/_lib/sources/mkt.js'),
  usd: src('../api/_lib/sources/usd.js'),
  futures: async () => (await Promise.allSettled(FUTURES.map(async (f) => ({ ...f, ...(await yahooQuote(f.ticker)) })))).filter((r) => r.status === 'fulfilled').map((r) => r.value),
}, errors);
const inputs = { ...got, futures: got.futures || [], now };
const log = [`${errors.length ? `fuentes con error: ${errors.map((e) => e.source).join(', ')}` : 'todas las fuentes OK'}`];

const index = readJson(path.join(out, 'informes', 'index.json'), []);
const save = (r) => {
  writeJson(path.join(out, REPORT_DIR[r.kind], `${r.date}.json`), { ...r, errors });
  const i = index.findIndex((x) => x.kind === r.kind && x.date === r.date);
  const entry = { kind: r.kind, date: r.date, title: r.title, headline: r.headline };
  if (i >= 0) index[i] = entry; else index.push(entry);
};

if (which === 'daily' || which === 'both') {
  const r = buildDaily(inputs);
  save(r);
  log.push(`diario ${r.date}: ${r.sections.length} secciones`);
}
if (which === 'weekly' || which === 'both') {
  // Diarios de los últimos 10 días (titulares de la semana y foto de hace una semana) y eventos guardados del calendario.
  const dir = path.join(out, REPORT_DIR.daily);
  const dailies = (fs.existsSync(dir) ? fs.readdirSync(dir) : []).filter((f) => f.endsWith('.json')).sort().slice(-10).map((f) => readJson(path.join(dir, f), null)).filter(Boolean);
  const months = [...new Set([0, 1, 2, 3].map((k) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - k, 1)).toISOString().slice(0, 7)))];
  const calArchive = months.flatMap((m) => readJson(path.join(out, 'calendar', `${m}.json`), []));
  const r = buildWeekly({ ...inputs, dailies, calArchive });
  save(r);
  log.push(`semanal ${r.date}: ${r.sections.length} secciones`);
}
index.sort((a, b) => (a.date === b.date ? (a.kind < b.kind ? 1 : -1) : a.date < b.date ? 1 : -1));
writeJson(path.join(out, 'informes', 'index.json'), index.slice(0, 600));
console.log(`${date} · ${log.join(' · ')}`);
if (!got.world && !got.news) process.exit(1);
