// India: BIS (repo del RBI e IPC), FRED/OCDE (call, 3M interbancaria y bono 10Y, mensuales), encuesta SPF del RBI (expectativas),
// FMI WEO (proyecciones) y Yahoo. El RBI no tiene API de series; la curva diaria de G-secs (CCIL/FBIL) tampoco: pendiente (p.ej. LSEG).
import { splice, settle, kpi, merge, thin, daysAgo, iso, upcoming, spreadSeries } from '../util.js';
import { equityBlock, yahooSeries } from '../yahoo.js';
import { agendaEvents } from '../calendar.js';
import { bis, BIS_URL } from '../bis.js';
import { oecdCpi, OECD_CPI_URL } from '../oecd.js';
import { fred } from './us.js';
import { weoOutlook } from './sust.js';
import { weoKpi } from './pe.js';
import { rbiSpf, rbiMpcDecision, rbiIesh, fyQuarterEnd, RBI_SPF_LIST } from '../rbispf.js';

const fredUrl = (id) => `https://fred.stlouisfed.org/series/${id}`;
export const IN_FRED = {
  call: 'IRSTCI01INM156N', // call money/interbancaria a 1 día, promedio mensual (OCDE)
  m3: 'INDIR3TIB01STM', // tasa interbancaria a 3 meses, mensual (OCDE)
  y10: 'INDIRLTLT01STM', // bono del gobierno a 10 años, mensual (OCDE)
};

export default async function india() {
  const errors = [];
  const d = await settle(
    {
      'BIS repo RBI': () => bis('WS_CBPOL', 'D.IN', daysAgo(1100)),
      'BIS IPC India': () => bis('WS_LONG_CPI', 'M.IN.771', daysAgo(1200)),
      'OCDE IPC India': () => oecdCpi('IND', iso(daysAgo(800)).slice(0, 7)),
      'FRED call India': () => fred(IN_FRED.call, daysAgo(1100)),
      'FRED 3M India': () => fred(IN_FRED.m3, daysAgo(1100)),
      'FRED 10Y India': () => fred(IN_FRED.y10, daysAgo(1100)),
      'FMI WEO India': () => weoOutlook('IND', { fiscal: true }),
      'RBI encuesta SPF': () => rbiSpf(6),
      'RBI decisión del MPC': () => rbiMpcDecision(),
      'RBI encuesta de hogares (IESH)': () => rbiIesh(),
      'Yahoo USDINR': () => yahooSeries('INR=X'),
      'Yahoo INDA/Nifty': () => equityBlock('INDA', 'iShares MSCI India (INDA, USD)', '^NSEI', 'Nifty 50'),
    },
    errors
  );
  // BIS publica la repo con ~1 mes de atraso: se agrega la última decisión del MPC (resolución del RBI) si es más nueva.
  const bisRepo = d['BIS repo RBI'] || [];
  const mpc = d['RBI decisión del MPC'];
  const bLast = bisRepo.at(-1);
  const repo = mpc && (!bLast || (mpc.date >= bLast.d && mpc.rate !== bLast.v))
    ? [...bisRepo.filter((p) => p.d < mpc.date), { d: mpc.date, v: mpc.rate }]
    : bisRepo;
  const repoSrc = mpc && repo !== bisRepo
    ? { source: `RBI, resolución del MPC del ${mpc.date} (historia: BIS WS_CBPOL D.IN)`, url: mpc.url }
    : { source: 'BIS WS_CBPOL (D.IN)', url: BIS_URL.cbpol };
  const oecd = d['OCDE IPC India'] || [];
  const cpi = splice(d['BIS IPC India'] || [], oecd);
  const call = d['FRED call India'] || [];
  const m3 = d['FRED 3M India'] || [];
  const y10 = d['FRED 10Y India'] || [];
  const W = d['FMI WEO India'];
  const fx = d['Yahoo USDINR'] || [];
  // Proxy de expectativa de tasa: 3M interbancaria − repo (mensual). >0 el mercado descuenta subas; <0, bajas.
  const slope = spreadSeries(m3, repo);
  const from3y = cpi[0]?.d || iso(daysAgo(1100));
  // Encuesta de pronosticadores profesionales (SPF) del RBI: mediana de ~45 economistas, bimestral.
  const S = d['RBI encuesta SPF'];
  const L = S?.latest;
  const spfSrc = L ? { source: `RBI – Survey of Professional Forecasters (ronda ${L.round}, ${L.date})`, url: L.url } : { source: 'RBI SPF', url: RBI_SPF_LIST };
  const lastQ = (k) => L?.[k]?.at(-1)?.q;
  // Encuesta de expectativas de inflación de los hogares (IESH): mediana, 19 ciudades. Suele quedar bastante por encima del IPC.
  const H = d['RBI encuesta de hogares (IESH)'];
  const hs = (k) => (H?.rows || []).filter((r) => r[k] != null).map((r) => ({ d: r.d, v: r[k] }));
  const hSrc = H ? { source: `RBI – Inflation Expectations Survey of Households (publicada el ${H.published})`, url: H.url } : null;
  const hWait = H?.waiting ? ` La ronda publicada el ${H.waiting} todavía no tiene la página con las tablas; se toma sola cuando el RBI la cargue.` : '';
  const waitNote = S?.waiting ? ` La ronda ${S.waiting.round} (${S.waiting.date}) todavía no tiene la página con las tablas; se toma sola cuando el RBI la publique.` : '';
  const fyRow = (label, k, fmt = (v) => v) => [label, ...(L?.fy || []).map((f) => (f[k] == null ? null : fmt(f[k])))];

  return {
    id: 'in',
    name: 'India',
    flag: '🇮🇳',
    currency: 'INR',
    kpis: [
      kpi({ key: 'policy', group: 'policy', label: 'Repo RBI', series: repo, decimals: 2, changeDays: 365, ...repoSrc,
        note: mpc ? `Última decisión del MPC (${mpc.date}): ${mpc.move === 'mantiene' ? 'mantiene la repo en' : `${mpc.move} la repo a`} ${mpc.rate.toFixed(2)}%` : undefined }),
      kpi({ key: 'cpi', group: 'inflation', label: 'IPC a/a', series: cpi, decimals: 1, changeDays: 365, note: 'Meta del RBI: 4% ± 2 pp',
        ...(oecd.length ? { source: 'OCDE (IPC del MOSPI, base 2024; historia: BIS)', url: OECD_CPI_URL } : { source: 'BIS WS_LONG_CPI (M.IN.771)', url: BIS_URL.cpi }) }),
      L ? kpi({ key: 'exp_cpi', group: 'expectations', label: 'IPC esperado a 12 meses (SPF del RBI)', series: S.cpi12, decimals: 1, ...spfSrc,
        note: `Mediana; IPC a/a del trimestre ${lastQ('cpi')} (año fiscal abr–mar), unos 12 meses adelante. Evolución por ronda.${waitNote}` })
        : weoKpi(W, 'Proyección del FMI (año fiscal abr–mar); la encuesta SPF del RBI no respondió'),
      L && kpi({ key: 'exp_core', group: 'expectations', label: 'IPC núcleo esperado a 12 meses (SPF)', series: S.core12, decimals: 1, ...spfSrc, note: `Mediana; sin alimentos ni combustibles, trimestre ${lastQ('core')}` }),
      L ? kpi({ key: 'exp_rate', group: 'expectations', label: 'Repo esperada a 12 meses (SPF del RBI)', series: S.repo12, decimals: 2, ...spfSrc,
        note: `Mediana de la repo a fin del trimestre ${lastQ('repo')}.${waitNote}` })
        : kpi({ key: 'exp_rate', group: 'expectations', label: '3M interbancaria − repo', series: slope, note: 'Proxy mensual: >0 el mercado descuenta subas; <0, bajas', source: 'Cálculo propio (OCDE vía FRED + BIS)', url: fredUrl(IN_FRED.m3) }),
      H && kpi({ key: 'exp_hh1y', group: 'expectations', label: 'Inflación esperada a 1 año (hogares, IESH)', series: hs('y1'), decimals: 1, ...hSrc,
        note: `Mediana de ~6.000 hogares urbanos; mes de la encuesta. Las de hogares suelen quedar varios puntos por encima del IPC.${hWait}` }),
      H && kpi({ key: 'exp_hh3m', group: 'expectations', label: 'Inflación esperada a 3 meses (hogares, IESH)', series: hs('m3'), decimals: 1, ...hSrc, note: `Mediana; mes de la encuesta.${hWait}` }),
      H && kpi({ key: 'hh_perc', group: 'expectations', label: 'Inflación percibida hoy (hogares, IESH)', series: hs('perc'), decimals: 1, ...hSrc, note: 'Mediana de la inflación que los hogares perciben en el momento de la encuesta' }),
      L && kpi({ key: 'slope', group: 'expectations', label: '3M interbancaria − repo', series: slope, note: 'Proxy de mercado mensual: >0 descuenta subas; <0, bajas', source: 'Cálculo propio (OCDE vía FRED + BIS)', url: fredUrl(IN_FRED.m3) }),
      { key: 'y2', group: 'market', label: 'G-sec 2Y', value: null, source: 'Pendiente', note: 'Sin fuente gratuita con API de la curva de G-secs (CCIL/FBIL); pendiente LSEG' },
      kpi({ key: 'm3', group: 'market', label: 'Interbancaria 3M (mensual)', series: m3, decimals: 2, source: `OCDE vía FRED ${IN_FRED.m3}`, url: fredUrl(IN_FRED.m3) }),
      kpi({ key: 'y10', group: 'market', label: 'G-sec 10Y (mensual)', series: y10, decimals: 2, changeDays: 365, source: `OCDE vía FRED ${IN_FRED.y10}`, url: fredUrl(IN_FRED.y10) }),
      kpi({ key: 'fx', group: 'fx', label: 'USDINR', series: fx, unit: '', decimals: 2, changeDays: 365, note: 'Rupias por dólar', source: 'Yahoo INR=X', url: 'https://finance.yahoo.com/quote/INR=X' }),
    ].filter(Boolean),
    equity: d['Yahoo INDA/Nifty'],
    charts: [
      {
        id: 'policy-vs-cpi',
        title: 'Repo RBI vs IPC a/a',
        unit: '%',
        lines: [{ key: 'repo', label: 'Repo RBI', step: true }, { key: 'cpi', label: 'IPC a/a' }],
        data: merge({ repo: thin(repo.filter((p) => p.d >= from3y)), cpi }),
      },
      {
        id: 'rates',
        title: 'Call, interbancaria 3M y G-sec 10Y (mensual)',
        unit: '%',
        lines: [{ key: 'call', label: 'Call' }, { key: 'm3', label: '3M' }, { key: 'y10', label: '10Y' }],
        data: merge({ call, m3, y10 }),
      },
      { id: 'fx', title: 'USDINR', unit: '', lines: [{ key: 'v', label: 'USDINR' }], data: merge({ v: fx }) },
      ...(L ? [{
        id: 'exp-spf',
        group: 'exp',
        title: 'IPC observado y esperado a 12 meses (SPF del RBI, por ronda)',
        unit: '%',
        lines: [{ key: 'cpi', label: 'IPC a/a' }, { key: 'e12', label: 'Esperado a 12 meses' }, { key: 'repo', label: 'Repo esperada a 12 meses', step: true }],
        data: merge({ cpi: cpi.filter((p) => p.d >= `${S.cpi12[0].d.slice(0, 7)}-01`), e12: S.cpi12, repo: S.repo12 }),
      }] : []),
      ...(H ? [{
        id: 'exp-iesh',
        group: 'exp',
        title: 'Expectativas de inflación de los hogares (IESH del RBI, mediana)',
        unit: '%',
        lines: [{ key: 'perc', label: 'Percibida hoy' }, { key: 'm3', label: 'A 3 meses' }, { key: 'y1', label: 'A 1 año' }],
        data: merge({ perc: hs('perc'), m3: hs('m3'), y1: hs('y1') }),
      }] : []),
      {
        id: 'exp-rate',
        group: 'exp',
        title: 'Repo vs interbancaria 3M (lo que descuenta el mercado)',
        unit: '%',
        lines: [{ key: 'repo', label: 'Repo', step: true }, { key: 'm3', label: 'Interbancaria 3M' }],
        data: merge({ repo: thin(repo.filter((p) => p.d >= (m3[0]?.d || ''))), m3 }),
      },
    ],
    expectations: [
      ...(L ? [{
        title: `Encuesta SPF del RBI – ronda ${L.round} (mediana, año fiscal abr–mar)`,
        columns: ['Variable', ...L.fy.map((f) => `AF ${f.label}`)],
        rows: [
          fyRow('PIB real (crec. %)', 'gdp'), fyRow('IPC general (%)', 'cpi'), fyRow('IPC núcleo (%)', 'core'),
          fyRow('G-sec 10Y, fin de período (%)', 'g10'), fyRow('Letra 91 días, fin de período (%)', 'tb91'),
          fyRow('Déficit fiscal del gobierno central (% PIB)', 'fiscal'), fyRow('Cuenta corriente (% PIB)', 'cab'),
        ],
        asOf: L.date, asOfLabel: 'Publicada el', ...spfSrc,
      }, {
        title: `Encuesta SPF del RBI – trayectoria trimestral (mediana, ronda ${L.round})`,
        columns: ['Variable', ...L.cpi.map((p) => p.q)],
        rows: [
          ['IPC general a/a (%)', ...L.cpi.map((p) => p.v)],
          ['IPC núcleo a/a (%)', ...L.cpi.map((p) => L.core.find((c) => c.q === p.q)?.v ?? null)],
          ['Repo, fin de trimestre (%)', ...L.cpi.map((p) => L.repo.find((c) => c.q === p.q)?.v ?? null)],
        ],
        asOf: L.date, asOfLabel: 'Publicada el', ...spfSrc,
      }] : []),
      ...(W ? [W.table] : []),
    ],
    path: L?.repo.length
      ? { title: 'Repo esperada a fin de cada trimestre (SPF del RBI)', kind: 'survey', asOf: L.date, current: repo.at(-1)?.v, currentLabel: 'Repo actual',
        path: L.repo.map((p) => ({ label: fyQuarterEnd(p.q).slice(0, 7), rate: p.v })), ...spfSrc, note: `Mediana de los pronosticadores profesionales; trimestres del año fiscal (${L.repo[0].q} … ${L.repo.at(-1).q}).` }
      : null,
    calendar: upcoming(agendaEvents('in'), 20),
    errors,
  };
}
