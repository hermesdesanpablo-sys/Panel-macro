// Estados Unidos: FRED (requiere FRED_API_KEY gratuita) + Yahoo (futuros Fed funds, índices).
import { getJson, clean, iso, daysAgo, daysAhead, settle, kpi, merge, thin, last, yoyFromIndex, upcoming, today, fmtMonthEs } from '../util.js';
import { equityBlock, fedFundsStrip, yahooSeries, fedFundsContractHistory } from '../yahoo.js';
import { agendaEvents, POLICY_MEETINGS } from '../calendar.js';
import { treasuryAuctions } from '../treasury.js';
import { fedWatch, polymarketFed } from '../fedprobs.js';

const KEY = () => {
  const k = process.env.FRED_API_KEY;
  if (!k) throw new Error('Falta FRED_API_KEY (gratis en fredaccount.stlouisfed.org)');
  return k;
};
const fredUrl = (id) => `https://fred.stlouisfed.org/series/${id}`;

/** GET a FRED con reintentos ante límite de consultas (429) o errores del servidor: FRED corta ráfagas de pedidos simultáneos. */
export async function fredGet(url, tries = 3) {
  for (let i = 0; ; i++) {
    try {
      return await getJson(url);
    } catch (e) {
      if (i >= tries - 1 || !/HTTP (429|5\d\d)/.test(e.message)) throw e;
      await new Promise((r) => setTimeout(r, 800 * (i + 1) + Math.random() * 400));
    }
  }
}

export async function fred(id, from) {
  const url = `https://api.stlouisfed.org/fred/series/observations?series_id=${id}&api_key=${KEY()}&file_type=json&observation_start=${iso(from)}`;
  const j = await fredGet(url);
  return clean((j.observations || []).map((o) => ({ d: o.date, v: o.value === '.' ? NaN : parseFloat(o.value) })));
}

// Releases de FRED que entran en la agenda (IDs verificados contra /fred/release).
export const FRED_RELEASES = {
  50: 'BLS – Empleo (nóminas no agrícolas, desempleo)',
  10: 'BLS – IPC (CPI)',
  46: 'BLS – Precios mayoristas (PPI)',
  54: 'BEA – Ingreso y gasto personal (PCE)',
  53: 'BEA – PIB (GDP)',
  9: 'Census – Ventas minoristas',
  192: 'BLS – Vacantes laborales (JOLTS)',
  194: 'ADP – Empleo privado',
  180: 'DOL – Pedidos de subsidio por desempleo (semanal)',
  11: 'BLS – Costo laboral (ECI)',
  47: 'BLS – Productividad y costo laboral unitario',
  91: 'U. de Michigan – Confianza del consumidor',
  13: 'Fed – Producción industrial',
  95: 'Census – Órdenes de fábrica y bienes durables',
  51: 'Census/BEA – Balanza comercial',
  27: 'Census – Inicios de viviendas y permisos',
  97: 'Census – Ventas de viviendas nuevas',
  291: 'NAR – Ventas de viviendas usadas',
  321: 'Fed de Nueva York – Encuesta manufacturera (Empire State)',
  351: 'Fed de Filadelfia – Encuesta manufacturera',
  363: 'Tesoro – Resultado fiscal mensual',
};

/**
 * Próximas publicaciones (60 días). Se consulta release por release: /releases/dates (todas juntas) tarda
 * ~17 s en frío y se corta en 1000 filas. Si falla un release, se omite y sigue el resto.
 */
async function fredCalendar() {
  const qs = `api_key=${KEY()}&file_type=json&realtime_start=${today()}&realtime_end=${iso(daysAhead(60))}&include_release_dates_with_no_data=true`;
  // De a 4 pedidos por vez (21 juntos, más las series del panel, disparan el límite de FRED).
  const entries = Object.entries(FRED_RELEASES);
  const res = [];
  for (let i = 0; i < entries.length; i += 4) {
    res.push(...await Promise.allSettled(entries.slice(i, i + 4).map(async ([id, name]) => {
      const j = await fredGet(`https://api.stlouisfed.org/fred/release/dates?release_id=${id}&${qs}`);
      return (j.release_dates || []).map((r) => ({ date: r.date, event: name, kind: 'data', url: `https://fred.stlouisfed.org/releases/calendar?rid=${id}` }));
    })));
  }
  const ok = res.filter((r) => r.status === 'fulfilled');
  if (!ok.length) throw new Error(res[0]?.reason?.message || 'FRED calendario sin datos');
  return ok.flatMap((r) => r.value).sort((a, b) => (a.date < b.date ? -1 : 1));
}

/** Si el índice tiene un mes más nuevo que la variación a/a (p.ej. oct-2026: falta oct-2025 por el cierre del gobierno), lo avisa. */
export function cpiGapNote(index = [], yoy = []) {
  const li = index.at(-1)?.d, ly = yoy.at(-1)?.d;
  if (!li || !ly || li <= ly) return undefined;
  return `El índice de ${li.slice(0, 7)} ya salió, pero no hay variación a 12 meses: falta el índice de un año antes (el BLS no relevó oct-2025 por el cierre del gobierno)`;
}

export default async function unitedStates() {
  const errors = [];
  const from3y = daysAgo(1200);
  const d = await settle(
    {
      'FRED DFEDTARU': () => fred('DFEDTARU', daysAgo(1100)),
      'FRED DFEDTARL': () => fred('DFEDTARL', daysAgo(1100)),
      'FRED EFFR': () => fred('EFFR', daysAgo(400)),
      'FRED CPIAUCSL': () => fred('CPIAUCSL', from3y),
      'FRED CPILFESL': () => fred('CPILFESL', from3y),
      'FRED PCEPILFE': () => fred('PCEPILFE', from3y),
      'FRED DGS2': () => fred('DGS2', daysAgo(400)),
      'FRED DGS10': () => fred('DGS10', daysAgo(400)),
      'FRED T5YIE': () => fred('T5YIE', daysAgo(400)),
      'FRED EXPINF1YR': () => fred('EXPINF1YR', daysAgo(800)),
      'FRED UNRATE': () => fred('UNRATE', daysAgo(800)),
      'Yahoo DXY': () => yahooSeries('DX-Y.NYB'),
      'Yahoo futuros ZQ': () => fedFundsStrip(14),
      'Yahoo ZQ +12m (historia)': () => fedFundsContractHistory(12),
      'Yahoo EUSA/^GSPC': () => equityBlock('EUSA', 'iShares MSCI USA (EUSA)', '^GSPC', 'S&P 500'),
      'FRED calendario': fredCalendar,
      'Tesoro licitaciones': treasuryAuctions,
      'Polymarket Fed': () => polymarketFed(POLICY_MEETINGS.us.dates, today()),
    },
    errors
  );

  const upper = d['FRED DFEDTARU'] || [];
  const lower = d['FRED DFEDTARL'] || [];
  const cpi = yoyFromIndex(d['FRED CPIAUCSL'] || []);
  const core = yoyFromIndex(d['FRED CPILFESL'] || []);
  const corePce = yoyFromIndex(d['FRED PCEPILFE'] || []);
  const y2 = d['FRED DGS2'] || [];
  const y10 = d['FRED DGS10'] || [];
  const dxy = d['Yahoo DXY'] || [];
  const src = (id) => ({ source: `FRED ${id}`, url: fredUrl(id) });

  const mid = last(upper) && last(lower) ? (last(upper).v + last(lower).v) / 2 : null;
  const strip = d['Yahoo futuros ZQ'];
  const zq12 = d['Yahoo ZQ +12m (historia)'];
  const from1y = iso(daysAgo(400));
  // Probabilidades por reunión: futuros (método FedWatch, cálculo propio) y Polymarket.
  let fedProbs = null;
  try {
    const effr = last(d['FRED EFFR'] || []);
    if (strip && effr && last(lower) && last(upper)) {
      fedProbs = {
        futures: fedWatch({ strip, meetings: POLICY_MEETINGS.us.dates, effr: effr.v, lower: last(lower).v, upper: last(upper).v, asOf: today() }),
        futuresAsOf: strip[0]?.date, effrDate: effr.d,
        polymarket: d['Polymarket Fed'] || [],
      };
    }
  } catch (e) {
    errors.push({ source: 'Probabilidades Fed (cálculo propio)', message: e.message });
  }

  return {
    id: 'us',
    name: 'Estados Unidos',
    flag: '🇺🇸',
    currency: 'USD',
    kpis: [
      {
        ...kpi({ key: 'policy', group: 'policy', label: 'Fed funds (techo)', series: upper, changeDays: 365, ...src('DFEDTARU') }),
        note: last(lower) ? `Rango ${last(lower).v.toFixed(2)}–${last(upper)?.v.toFixed(2)}%` : undefined,
      },
      kpi({ key: 'effr', group: 'policy', label: 'EFFR', series: d['FRED EFFR'] || [], ...src('EFFR') }),
      kpi({ key: 'cpi', group: 'inflation', label: 'CPI a/a', series: cpi, changeDays: 365, source: 'FRED CPIAUCSL (calc. a/a)', url: fredUrl('CPIAUCSL'), note: cpiGapNote(d['FRED CPIAUCSL'], cpi) }),
      kpi({ key: 'core', group: 'inflation', label: 'Core CPI a/a', series: core, source: 'FRED CPILFESL (calc. a/a)', url: fredUrl('CPILFESL') }),
      kpi({ key: 'pce', group: 'inflation', label: 'Core PCE a/a', series: corePce, source: 'FRED PCEPILFE (calc. a/a)', url: fredUrl('PCEPILFE') }),
      kpi({
        key: 'exp_rate', group: 'expectations',
        label: zq12 ? `Fed funds implícita ${fmtMonthEs(zq12.month)}` : 'Fed funds implícita +12m',
        series: zq12?.series || [], decimals: 3,
        source: zq12 ? `Yahoo ${zq12.ticker} (100 − precio)` : 'Yahoo ZQ', url: 'https://www.cmegroup.com/markets/interest-rates/stirs/30-day-federal-fund.html',
      }),
      kpi({ key: 'exp_cpi', group: 'expectations', label: 'Inflación esperada 1 año (Fed de Cleveland)', series: d['FRED EXPINF1YR'] || [], ...src('EXPINF1YR'),
        note: 'Modelo de la Fed de Cleveland con encuestas, swaps de inflación y bonos del Tesoro; horizonte de 12 meses' }),
      kpi({ key: 'be5', group: 'expectations', label: 'Breakeven 5Y', series: d['FRED T5YIE'] || [], ...src('T5YIE') }),
      kpi({ key: 'y2', group: 'market', label: 'UST 2Y', series: y2, changeDays: 30, ...src('DGS2') }),
      kpi({ key: 'y10', group: 'market', label: 'UST 10Y', series: y10, changeDays: 30, ...src('DGS10') }),
      kpi({ key: 'fx', group: 'fx', label: 'DXY', series: dxy, unit: '', decimals: 2, changeDays: 365, source: 'Yahoo DX-Y.NYB', url: 'https://finance.yahoo.com/quote/DX-Y.NYB' }),
      kpi({ key: 'unemp', group: 'activity', label: 'Desempleo', series: d['FRED UNRATE'] || [], ...src('UNRATE') }),
    ],
    equity: d['Yahoo EUSA/^GSPC'],
    charts: [
      {
        id: 'policy-vs-cpi',
        title: 'Fed funds (techo) vs inflación',
        unit: '%',
        lines: [
          { key: 'ff', label: 'Fed funds techo', step: true },
          { key: 'cpi', label: 'CPI a/a' },
          { key: 'pce', label: 'Core PCE a/a' },
        ],
        data: merge({ ff: thin(upper.filter((p) => p.d >= (cpi[0]?.d || ''))), cpi, pce: corePce }),
      },
      {
        id: 'curve',
        title: 'Treasuries 2Y y 10Y',
        unit: '%',
        lines: [
          { key: 'y2', label: '2Y' },
          { key: 'y10', label: '10Y' },
        ],
        data: merge({ y2, y10 }),
      },
      { id: 'fx', title: 'Índice dólar (DXY)', unit: '', lines: [{ key: 'v', label: 'DXY' }], data: merge({ v: dxy }) },
      {
        id: 'exp-rate',
        group: 'exp',
        title: zq12 ? `Fed funds: techo actual vs implícita ${fmtMonthEs(zq12.month)} vs UST 2Y` : 'Fed funds vs UST 2Y',
        unit: '%',
        lines: [
          { key: 'ff', label: 'Fed funds techo', step: true },
          { key: 'zq', label: 'Implícita futuros' },
          { key: 'y2', label: 'UST 2Y' },
        ],
        data: merge({ ff: upper.filter((p) => p.d >= from1y), zq: zq12?.series || [], y2: y2.filter((p) => p.d >= from1y) }),
      },
      {
        id: 'exp-cpi',
        group: 'exp',
        title: 'Inflación esperada de mercado: breakeven 5Y',
        unit: '%',
        lines: [{ key: 'be', label: 'Breakeven 5Y' }],
        data: merge({ be: d['FRED T5YIE'] || [] }),
      },
    ],
    expectations: [],
    path: strip
      ? {
          title: 'Fed funds implícita en futuros (100 − precio ZQ)',
          kind: 'market',
          asOf: strip[0]?.date,
          current: mid,
          currentLabel: 'Punto medio del rango actual',
          path: strip.map((c) => ({ label: c.month, rate: c.implied })),
          source: 'CBOT 30-Day Fed Funds vía Yahoo',
          url: 'https://www.cmegroup.com/markets/interest-rates/stirs/30-day-federal-fund.html',
          note: 'Promedio mensual esperado de EFFR. Con una baja a mitad de mes, el contrato refleja solo parte del movimiento.',
        }
      : null,
    fedProbs,
    // Más eventos que el resto de los países: datos semanales (subsidios) y licitaciones del Tesoro.
    calendar: upcoming([...agendaEvents('us'), ...(d['FRED calendario'] || []), ...(d['Tesoro licitaciones'] || [])], 45),
    errors,
  };
}
