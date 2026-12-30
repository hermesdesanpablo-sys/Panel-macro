// ?c=hold — ratios de las 10 principales tenencias de SPY y de los 11 SPDR de sectores.
// Lo arma scripts/holdings.mjs (acción programada, lunes a viernes después del cierre) y lo guarda en la rama data; acá solo se lee.
import { DATA_RAW } from '../surprise.js';
import { HOLDING_ETFS } from '../edgar.js';

export default async function hold() {
  const errors = [];
  let j = null;
  try {
    const r = await fetch(`${DATA_RAW}/holdings/latest.json`, { headers: { 'User-Agent': 'Mozilla/5.0 (macro-dashboard)' }, signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(r.status === 404 ? 'todavía no hay foto de tenencias (la arma la acción "Tenencias de ETF")' : `HTTP ${r.status}`);
    j = await r.json();
  } catch (e) { errors.push({ source: 'Rama data (holdings)', message: e.message }); }
  const companies = j?.companies || {};
  const etfs = HOLDING_ETFS.filter((t) => j?.etfs?.[t]).map((t) => {
    const e = j.etfs[t];
    return {
      ticker: t, name: e.name, asOf: e.asOf, count: e.count, median: e.median,
      top: e.top.map((h) => {
        const c = companies[h.ticker] || {};
        return {
          ticker: h.ticker, name: c.name || h.name, weight: h.weight, sic: c.sicDesc || null, financial: !!c.financial,
          price: c.price ?? null, mcap: c.r?.mcap ?? null, ev: c.r?.ev ?? null,
          pe: c.r?.pe ?? null, peFwd: c.r?.peFwd ?? null, ps: c.r?.ps ?? null, psFwd: c.r?.psFwd ?? null, evEbitda: c.r?.evEbitda ?? null,
          fiscalEnd: c.f?.end ?? null, analysts: c.fwd?.analysts ?? null, fwdAsOf: c.fwd?.asOf ?? null, fwdStale: !!c.fwd?.stale,
          ebitdaHow: c.f?.ebitdaHow ?? null,
          edgar: c.cik ? `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${c.cik}&type=10-&dateb=&owner=include&count=40` : null,
        };
      }),
    };
  });
  // Errores de la foto (una empresa sin dato): informativos, no acortan la caché.
  for (const e of j?.errors || []) errors.push({ ...e, soft: true });
  return { id: 'hold', name: 'Tenencias de ETF', date: j?.date ?? null, generatedAt: j?.generatedAt ?? null, etfs, errors };
}
