// Tenencias de los ETF de EE.UU. (SPY y los 11 SPDR de sectores) y ratios de sus 10 principales empresas.
//  - Tenencias: planilla diaria de State Street (holdings-daily-us-en-<ticker>.xlsx; Name, Ticker, Weight…).
//  - Fundamentos: SEC EDGAR, API XBRL companyfacts (data.sec.gov, sin clave). Últimos 12 meses (TTM) = último anual, o
//    acumulado del año + último anual − acumulado del año anterior. Caja y deuda: último balance. Acciones: portada del último informe.
//  - Precio: Yahoo (cierre). Forward: consenso de Yahoo (earningsTrend: EPS e ingresos del año fiscal en curso y del próximo),
//    ponderado por lo que queda del año fiscal → próximos 12 meses. Yahoo limita consultas: si no responde se usa el último dato
//    guardado (hasta 10 días) y si no hay, n/d. No hay EBITDA forward gratuito: EV/EBITDA es de los últimos 12 meses.
// Lo arma scripts/holdings.mjs (acción programada) y lo guarda en la rama data (holdings/latest.json); ?c=hold lo lee.
import { readFirstSheet } from './xlsx.js';
import { ssgaDate } from './ssga.js';

export const SEC_UA = 'MacroMonitor/1.0'; // con mail o URL entre paréntesis la SEC responde 403 a consultas sin contacto válido
export const HOLDING_ETFS = ['SPY', 'XLK', 'XLF', 'XLV', 'XLY', 'XLC', 'XLI', 'XLP', 'XLE', 'XLU', 'XLRE', 'XLB'];
export const holdingsUrl = (t) => `https://www.ssga.com/library-content/products/fund-data/etfs/us/holdings-daily-us-en-${t.toLowerCase()}.xlsx`;
export const TOP_N = 10;

/** Planilla de tenencias de State Street → { name, asOf, items: [{ name, ticker, weight }] } (sin caja ni futuros), de mayor a menor peso. */
export function parseHoldings(rows) {
  const cell = (k) => rows.find((r) => String(r[0]).trim() === k)?.[1];
  const h = rows.findIndex((r) => r.includes('Ticker') && r.includes('Weight'));
  if (h < 0) throw new Error('planilla de tenencias sin encabezado Ticker/Weight');
  const ix = (k) => rows[h].indexOf(k);
  const items = rows.slice(h + 1).map((r) => ({ name: String(r[ix('Name')] ?? '').trim(), ticker: String(r[ix('Ticker')] ?? '').trim(), weight: parseFloat(r[ix('Weight')]) }))
    .filter((x) => x.ticker && x.ticker !== '-' && /^[A-Z][A-Z.]{0,6}$/.test(x.ticker) && Number.isFinite(x.weight) && !/CASH|DOLLAR|FUTURE/i.test(x.name))
    .sort((a, b) => b.weight - a.weight);
  return { name: String(cell('Fund Name:') ?? '').trim(), asOf: ssgaDate(String(cell('Holdings:') ?? '').replace(/^As of\s*/, '')), items };
}

// ---------- EDGAR ----------
const DAY = 864e5;
const days = (a, b) => (Date.parse(b) - Date.parse(a)) / DAY;
const near = (a, b, tol = 12) => Math.abs(days(a, b)) <= tol;

/** Hechos de una cuenta (us-gaap o dei) en una unidad, sin duplicados: por (inicio, fin) gana el más recientemente presentado. */
function factsOf(facts, concept, unit = 'USD', tax = 'us-gaap') {
  const arr = facts?.facts?.[tax]?.[concept]?.units?.[unit] || [];
  const m = new Map();
  for (const f of arr) {
    if (!/^10-[KQ]/.test(f.form || '') || !Number.isFinite(f.val)) continue;
    const k = `${f.start || ''}|${f.end}`;
    const p = m.get(k);
    if (!p || f.filed > p.filed) m.set(k, f);
  }
  return [...m.values()].sort((a, b) => (a.end < b.end ? -1 : a.end > b.end ? 1 : 0));
}

/** Últimos 12 meses de una cuenta de flujo (resultado o flujo de fondos): { val, end, start } o null. */
export function ttmOf(list) {
  const dur = list.filter((f) => f.start);
  if (!dur.length) return null;
  const end = dur.at(-1).end;
  const at = dur.filter((f) => f.end === end);
  const annual = at.find((f) => days(f.start, f.end) > 350 && days(f.start, f.end) < 380);
  if (annual) return { val: annual.val, end, start: annual.start };
  // Acumulado del año más largo que termina en la última fecha.
  const ytd = at.filter((f) => days(f.start, f.end) < 350).sort((a, b) => days(a.start, a.end) - days(b.start, b.end)).at(-1);
  if (ytd) {
    const fy = dur.find((f) => days(f.start, f.end) > 350 && days(f.start, f.end) < 380 && near(f.end, new Date(Date.parse(ytd.start) - DAY).toISOString().slice(0, 10)));
    const len = days(ytd.start, ytd.end);
    const prior = dur.find((f) => Math.abs(days(f.start, f.end) - len) < 12 && near(f.end, new Date(Date.parse(ytd.end) - 365 * DAY).toISOString().slice(0, 10)));
    if (fy && prior) return { val: fy.val + ytd.val - prior.val, end, start: prior.end };
  }
  // Suma de 4 trimestres consecutivos.
  const q = dur.filter((f) => days(f.start, f.end) > 80 && days(f.start, f.end) < 100);
  const chain = [];
  let e = end;
  for (let i = 0; i < 4; i++) {
    const f = q.filter((x) => near(x.end, e, 6)).at(-1);
    if (!f) return null;
    chain.push(f);
    e = new Date(Date.parse(f.start) - DAY).toISOString().slice(0, 10);
  }
  return { val: chain.reduce((s, f) => s + f.val, 0), end, start: chain.at(-1).start };
}
/** De varias cuentas alternativas, la que tenga el dato más reciente (las empresas cambian de cuenta con los años). */
function bestTtm(facts, concepts, { tie = 'first' } = {}) {
  let best = null;
  for (const c of concepts) {
    const t = ttmOf(factsOf(facts, c));
    // tie 'max': a igual fecha gana el mayor (en ingresos, una subcuenta como RevenueFromContract… puede ser solo una parte; American Tower).
    if (t && (!best || t.end > best.end || (tie === 'max' && t.end === best.end && t.val > best.val))) best = { ...t, concept: c };
  }
  // Ninguna cuenta sola alcanza (p.ej. Exxon: el anual en una cuenta y los trimestres en otra): se combinan, con prioridad por orden.
  const recentEnd = concepts.flatMap((c) => factsOf(facts, c).filter((f) => f.start).map((f) => f.end)).sort().at(-1);
  if (recentEnd && (!best || best.end < recentEnd)) {
    const m = new Map();
    for (const c of concepts) for (const f of factsOf(facts, c)) if (f.start && !m.has(`${f.start}|${f.end}`)) m.set(`${f.start}|${f.end}`, f);
    const t = ttmOf([...m.values()].sort((a, b) => (a.end < b.end ? -1 : a.end > b.end ? 1 : 0)));
    if (t && (!best || t.end > best.end)) best = { ...t, concept: 'combinado' };
  }
  return best;
}
/** Último saldo de balance (cuenta de stock). */
function lastInstant(facts, concepts, minEnd = '') {
  let best = null;
  for (const c of concepts) {
    const f = factsOf(facts, c).filter((x) => !x.start).at(-1);
    if (f && f.end >= minEnd && (!best || f.end > best.end)) best = { val: f.val, end: f.end, concept: c };
  }
  return best;
}

const REVENUE = ['RevenueFromContractWithCustomerExcludingAssessedTax', 'Revenues', 'RevenueFromContractWithCustomerIncludingAssessedTax', 'SalesRevenueNet', 'RevenuesNetOfInterestExpense'];
const NET_INCOME = ['NetIncomeLoss', 'NetIncomeLossAvailableToCommonStockholdersBasic', 'ProfitLoss'];
const OP_INCOME = ['OperatingIncomeLoss'];
const PRETAX = ['IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest', 'IncomeLossFromContinuingOperationsBeforeIncomeTaxesMinorityInterestAndIncomeLossFromEquityMethodInvestments', 'IncomeLossFromContinuingOperationsBeforeIncomeTaxesDomestic'];
const INTEREST = ['InterestExpense', 'InterestExpenseNonoperating', 'InterestExpenseDebt', 'InterestAndDebtExpense'];
const DA = ['DepreciationDepletionAndAmortization', 'DepreciationAndAmortization', 'DepreciationAmortizationAndAccretionNet', 'CostDepreciationAmortizationAndDepletion', 'Depreciation'];
const CASH = ['CashAndCashEquivalentsAtCarryingValue', 'CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents', 'Cash'];
const ST_INV = ['ShortTermInvestments', 'MarketableSecuritiesCurrent', 'AvailableForSaleSecuritiesDebtSecuritiesCurrent'];
const DEBT_TOTAL = ['LongTermDebt', 'LongTermDebtAndCapitalLeaseObligationsIncludingCurrentMaturities', 'DebtLongtermAndShorttermCombinedAmount'];
const DEBT_LT = ['LongTermDebtNoncurrent', 'LongTermDebtAndCapitalLeaseObligations'];
const DEBT_CUR = ['LongTermDebtCurrent', 'LongTermDebtAndCapitalLeaseObligationsCurrent'];
const DEBT_ST = ['ShortTermBorrowings', 'CommercialPaper', 'DebtCurrent'];

/** Acciones en circulación de la portada del último informe (suma las clases: Alphabet tiene tres). `classA`: Berkshire, clase A en B. */
export function sharesOf(facts, { classA = 0 } = {}) {
  const arr = (facts?.facts?.dei?.EntityCommonStockSharesOutstanding?.units?.shares || []).filter((f) => /^10-[KQ]/.test(f.form || ''));
  const diluted = () => { // promedio diluido del último trimestre (Alphabet y Berkshire informan las acciones por clase)
    const qOf = (c) => factsOf(facts, c, 'shares').filter((f) => f.start && days(f.start, f.end) < 100).at(-1);
    const q = qOf('WeightedAverageNumberOfDilutedSharesOutstanding') || qOf('WeightedAverageNumberOfSharesOutstandingBasic');
    return q ? { val: classA && q.val < 5e6 ? q.val * classA : q.val, end: q.end, diluted: true } : null;
  };
  if (!arr.length) return diluted();
  const lastFiled = arr.reduce((m, f) => (f.filed > m ? f.filed : m), '');
  const cur = arr.filter((f) => f.filed === lastFiled);
  const end = cur.reduce((m, f) => (f.end > m ? f.end : m), '');
  const vals = [...new Set(cur.filter((f) => f.end === end).map((f) => f.val))];
  if (classA && vals.length === 2) { const [a, b] = vals.sort((x, y) => x - y); return { val: b + a * classA, end }; }
  const sum = vals.reduce((s, v) => s + v, 0);
  if (classA || sum <= 0) return diluted();
  const d = diluted(); // si la portada trae solo una de varias clases, el diluido es mucho mayor
  return d && d.val > sum * 1.2 ? d : { val: sum, end };
}

/** companyfacts → fundamentos de los últimos 12 meses y del último balance (USD). */
export function fundamentals(facts, opts = {}) {
  const rev = bestTtm(facts, REVENUE, { tie: 'max' }), ni = bestTtm(facts, NET_INCOME), op = bestTtm(facts, OP_INCOME);
  let da = bestTtm(facts, DA, { tie: 'max' });
  if (da?.concept === 'Depreciation') { // solo depreciación: se suma la amortización de intangibles si se informa aparte (AMD)
    const am = bestTtm(facts, ['AmortizationOfIntangibleAssets']);
    if (am && near(am.end, da.end, 5)) da = { ...da, val: da.val + am.val, concept: 'Depreciation + AmortizationOfIntangibleAssets' };
  }
  const recent = [rev?.end, ni?.end].filter(Boolean).sort().at(-1) || '';
  const minEnd = recent ? new Date(Date.parse(recent) - 200 * DAY).toISOString().slice(0, 10) : '';
  const cash = lastInstant(facts, CASH, minEnd), sti = lastInstant(facts, ST_INV, minEnd);
  const total = lastInstant(facts, DEBT_TOTAL, minEnd);
  const lt = lastInstant(facts, DEBT_LT, minEnd), cur = lastInstant(facts, DEBT_CUR, minEnd), st = lastInstant(facts, DEBT_ST, minEnd);
  const debt = total ? total.val + (st && st.concept !== 'DebtCurrent' ? st.val : 0) : (lt || cur || st) ? (lt?.val || 0) + (cur?.val || 0) + (st?.val || 0) : null;
  const opOk = op && rev && Math.abs(op.val) > Math.abs(rev.val) * 0.002; // Phillips 66 informa un resultado operativo casi nulo
  // Amortizaciones: se acepta el último anual si no hay un dato de 12 meses alineado (son estables; AMD, Cisco).
  let ebitda = opOk && da && near(op.end, da.end, 120) ? op.val + da.val : null, ebitdaHow = ebitda != null ? 'operativo + amortizaciones' : null;
  if (ebitda == null && da) { // sin resultado operativo (p.ej. Lilly): antes de impuestos + intereses + amortizaciones
    const pt = bestTtm(facts, PRETAX), int = bestTtm(facts, INTEREST);
    if (pt && near(pt.end, da.end, 120)) { ebitda = pt.val + (int && near(int.end, da.end, 5) ? int.val : 0) + da.val; ebitdaHow = 'antes de impuestos + intereses + amortizaciones'; }
  }
  return {
    end: recent || null, revenue: rev?.val ?? null, netIncome: ni?.val ?? null, opIncome: op?.val ?? null, da: da?.val ?? null, ebitda,
    cash: cash ? cash.val + (sti?.val || 0) : null, debt, balanceEnd: (cash || total || lt)?.end ?? null, shares: sharesOf(facts, opts)?.val ?? null,
    ebitdaHow, concepts: { revenue: rev?.concept, netIncome: ni?.concept, da: da?.concept },
  };
}

// Financieras (SIC 6000–6799, salvo los REIT 6798): EV/EBITDA no tiene sentido (la deuda es su materia prima).
export const isFinancial = (sic) => Number(sic) >= 6000 && Number(sic) < 6800 && Number(sic) !== 6798;

/** Consenso de Yahoo → próximos 12 meses: ponderación por lo que queda del año fiscal en curso. */
export function forwardNtm(trend, now = new Date()) {
  const y0 = trend?.find((t) => t.period === '0y'), y1 = trend?.find((t) => t.period === '+1y');
  if (!y0 || !y1) return null;
  const end0 = y0.endDate;
  const w = end0 ? Math.min(1, Math.max(0, days(now.toISOString().slice(0, 10), end0) / 365)) : 0.5;
  const mix = (k) => { const a = y0[k], b = y1[k]; return Number.isFinite(a) && Number.isFinite(b) ? w * a + (1 - w) * b : Number.isFinite(b) ? b : null; };
  return { eps: mix('eps'), revenue: mix('revenue'), analysts: y1.analysts ?? y0.analysts ?? null, fyEnd: end0, w };
}

/** Ratios de una empresa con precio, fundamentos y forward. */
export function ratios({ price, f, fwd, sic, marketCap }) {
  // Capitalización: la de Yahoo (suma bien las clases de acciones: Visa, Berkshire, Alphabet); si no hay, acciones de EDGAR × precio.
  const mcap = Number.isFinite(marketCap) && marketCap > 0 ? marketCap : f?.shares && Number.isFinite(price) ? price * f.shares : null;
  if (!f || !mcap || !Number.isFinite(price)) return { mcap };
  const ev = f.debt != null || f.cash != null ? mcap + (f.debt || 0) - (f.cash || 0) : null;
  const pos = (v) => (Number.isFinite(v) && v > 0 ? v : null);
  return {
    mcap, ev,
    pe: pos(f.netIncome) ? mcap / f.netIncome : null,
    peFwd: pos(fwd?.eps) ? price / fwd.eps : null,
    ps: pos(f.revenue) ? mcap / f.revenue : null,
    psFwd: pos(fwd?.revenue) ? mcap / fwd.revenue : null,
    evEbitda: !isFinancial(sic) && ev != null && pos(f.ebitda) ? ev / f.ebitda : null,
  };
}

// ---------- Yahoo forward (cookie + crumb) ----------
let yahooAuth = null;
async function yahooCrumb() {
  if (yahooAuth) return yahooAuth;
  const r = await fetch('https://fc.yahoo.com/', { headers: { 'User-Agent': 'Mozilla/5.0' }, redirect: 'manual' });
  const cookie = (r.headers.getSetCookie?.() || []).map((c) => c.split(';')[0]).join('; ');
  const c = await fetch('https://query2.finance.yahoo.com/v1/test/getcrumb', { headers: { 'User-Agent': 'Mozilla/5.0', cookie } });
  const crumb = await c.text();
  if (!c.ok || !crumb || /too many/i.test(crumb)) throw new Error(`Yahoo crumb: ${c.status} ${crumb.slice(0, 40)}`);
  yahooAuth = { cookie, crumb };
  return yahooAuth;
}
/** earningsTrend y capitalización de Yahoo: { trend: [{ period, endDate, eps, revenue, analysts }], marketCap }. */
export async function yahooTrend(ticker) {
  const { cookie, crumb } = await yahooCrumb();
  const u = `https://query2.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(ticker.replace('.', '-'))}?modules=earningsTrend,price&crumb=${encodeURIComponent(crumb)}`;
  const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0', cookie }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`Yahoo ${ticker}: HTTP ${r.status}`);
  const res = (await r.json())?.quoteSummary?.result?.[0];
  return { trend: parseTrend(res?.earningsTrend?.trend || []), marketCap: res?.price?.marketCap?.raw ?? null };
}
export const parseTrend = (t) => t.filter((x) => /^[+]?\d+y$/.test(x.period)).map((x) => ({
  period: x.period, endDate: x.endDate || null, eps: x.earningsEstimate?.avg?.raw ?? null, revenue: x.revenueEstimate?.avg?.raw ?? null,
  analysts: x.earningsEstimate?.numberOfAnalysts?.raw ?? null,
}));

/** Mediana (para comparar cada empresa con las 10 del ETF). */
export function median(v) {
  const a = v.filter(Number.isFinite).sort((x, y) => x - y);
  if (!a.length) return null;
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}
