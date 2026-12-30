// Test offline: reemplaza fetch por mockFetch (formatos reales, datos sintéticos),
// corre todos los adaptadores y verifica que el payload esté completo.
// Además escribe src/mock-data.json para previsualizar la UI con ?mock=1.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mockFetch } from './mock-fetch.mjs';

process.env.FRED_API_KEY ||= 'test';
process.env.BANXICO_TOKEN ||= 'test';
globalThis.fetch = mockFetch;

const { ADAPTERS } = await import('../api/country.js');
const { parseCsv } = await import('../api/_lib/sources/eu.js');

assert.deepEqual(parseCsv('a,b,c\n1,"x, y",3\n'), [['a', 'b', 'c'], ['1', 'x, y', '3']]);

const out = {};
let fails = 0;
const problems2 = (m) => { console.log(`✗ ${m}`); fails++; };
for (const [id, fn] of Object.entries(ADAPTERS)) {
  if (id === 'rep') continue; // informes: se arman abajo con los payloads de prueba
  const p = await fn(id === 'pair' ? { a: 'br', b: 'mx' } : id === 'spair' ? { a: 'XLK', b: 'XLU' } : {});
  out[id] = { ...p, updatedAt: new Date().toISOString(), mock: true };
  const missing = (p.kpis || []).filter((k) => k.value == null && k.source !== 'Pendiente').map((k) => k.label);
  const problems = [...p.errors.map((e) => `${e.source}: ${e.message}`), ...missing.map((m) => `KPI vacío: ${m}`)];
  if (id === 'hold') {
    const hp = [];
    if (p.etfs.length !== 12 || p.etfs.some((e) => e.top.length !== 10)) hp.push(`hold: ${p.etfs.length} ETF`);
    if (p.errors.some((e) => !e.soft)) hp.push('hold: errores de la foto deben ser soft');
    if (!p.etfs.find((e) => e.ticker === 'XLF').top.every((t) => t.financial && t.evEbitda == null)) hp.push('hold: financieras sin EV/EBITDA');
    console.log(`${hp.length ? '✗' : '✓'} hold: ${p.etfs.length} ETF`);
    hp.forEach((x) => console.log('    ' + x));
    fails += hp.length;
    continue;
  }
  if (id === 'mkt') {
    if (p.credit.length !== 7 || p.vol.length !== 9 || p.fci.length !== 6 || p.conc.length !== 3) problems.push(`mkt: filas ${p.credit.length}/${p.vol.length}/${p.fci.length}/${p.conc.length}`);
    if (!p.gauge || p.gauge.parts.length !== 5 || p.gauge.value < 0 || p.gauge.value > 100) problems.push('mkt: índice de condiciones');
    if (p.credit.some((c) => c.last < 10)) problems.push('mkt: spreads no pasados a pb');
    if (p.charts.some((c) => !c.data.length || c.lines.length > 3)) problems.push('mkt: gráfico vacío o con más de 3 series');
    if (p.funding?.length !== 8 || p.funding.find((f) => f.key === 'res')?.last > 10000) problems.push('mkt: financiamiento (filas o reservas en USD miles de millones)');
    if (p.vixCurve.length !== 4 || p.vixCurve.some((x) => x.now == null)) problems.push('mkt: curva del VIX');
    console.log(`${problems.length ? '✗' : '✓'} mkt: estrés ${p.gauge?.value.toFixed(0)} (${p.gauge?.label})`);
    problems.forEach((x) => console.log('    ' + x));
    fails += problems.length;
    continue;
  }
  if (id === 'sust') {
    if (p.countries.length < 10) problems.push(`solo ${p.countries.length} países`);
    // Identidad de las tres brechas: cuenta corriente = fiscal + privada, en todos los años con dato.
    for (const c of p.countries) for (const r of c.rows) if (r.ca != null && r.fb != null && Math.abs(r.ca - (r.fb + r.priv)) > 0.02) problems.push(`${c.id} ${r.y}: no cierra la identidad`);
    if (p.countries.some((c) => c.summary.debt == null)) problems.push('país sin deuda/PBI');
    const comp = p.countries.filter((c) => c.composition);
    if (comp.length !== p.countries.length - 2) problems.push(`composición de la deuda: ${comp.length} países (esperados todos menos EZ e IN)`);
    const ec = p.countries.find((c) => c.id === 'ec')?.composition;
    // 68.000 M de deuda, 52.000 M externa, PIB 136.000 M; vencimientos: 12 meses × 500 M = 6.000 M (sin las columnas de totales).
    if (!ec || ec.quarter !== '2026-08' || ec.asOf !== '2026-08-31' || Math.abs(ec.total - 50) > 1e-9 || Math.abs(ec.extShare - 52 / 68 * 100) > 1e-9
      || Math.abs(ec.due12m - 6000 / 136000 * 100) > 1e-9 || ec.fxShare !== 100) problems.push('composición de Ecuador (último mes, totales o vencimientos)');
    const ar = p.countries.find((c) => c.id === 'ar')?.composition;
    if (!ar || ar.fxShare !== 25 || Math.abs(ar.extShare - 100 / 3) > 1e-9 || ar.due12m !== 9 || ar.asOf !== '2026-06-30') problems.push('composición: cálculo de participaciones o fecha');
    if (p.countries.find((c) => c.id === 'cl')?.composition?.sector !== 'BC') problems.push('composición: Chile debería usar el presupuestario central');
    console.log(`${problems.length ? '✗' : '✓'} sust: ${p.countries.length} países, ${p.countries[0].rows.length} años`);
    problems.slice(0, 5).forEach((x) => console.log('    ' + x));
    fails += problems.length;
    continue;
  }
  if (id === 'val') {
    const ok = p.funds.filter((f) => f.pe != null && f.flows?.m1 != null && f.cum.length > 100);
    if (ok.length !== p.funds.length) problems.push(`solo ${ok.length}/${p.funds.length} ETF completos`);
    if (p.funds.some((f) => f.ishares?.beta3y?.v == null || f.ishares?.sec30?.v == null)) problems.push('iShares: faltan ratios (beta, SEC)');
    const wpe = p.rows.filter((r) => r.wpe?.pe != null && r.wpe.stats?.y10?.sd > 0 && r.wpe.history.length > 100);
    if (wpe.length !== p.rows.filter((r) => r.cid !== 'world').length) problems.push(`worldperatio: solo ${wpe.length} países completos`);
    const ms = p.rows.filter((r) => r.msci?.peFwd > 0);
    if (ms.length !== p.rows.filter((r) => r.cid !== 'latam').length) problems.push(`MSCI: solo ${ms.length} con P/E forward`);
    if (p.rows.find((r) => r.cid === 'em')?.msci?.peFwd !== 12.1) problems.push('MSCI: fila de Emerging Markets mal asignada');
    const sec = p.sectors?.rows || [];
    if (sec.length !== 12) problems.push(`sectores: ${sec.length} de 12`);
    if (sec.some((r) => r.ssga?.peFwd == null || r.wpe?.stats?.y5 == null || r.flows?.m1 == null)) problems.push('sectores: falta P/E fwd, historia o flujos');
    if ([...p.rows, ...sec].some((r) => r.wpe && !r.wpe.quality?.y5)) problems.push('worldperatio: falta el control de calidad');
    console.log(`${problems.length ? '✗' : '✓'} val: ${p.funds.length} ETF, ${sec.length} sectores, ${wpe.length} con historia de P/E, ${ms.length} con P/E fwd MSCI`);
    problems.forEach((x) => console.log('    ' + x));
    fails += problems.length;
    continue;
  }
  if (id === 'bt') {
    const r = p.h26;
    if (!r || r.pairs !== 55) problems.push(`prueba hacia atrás: ${r?.pairs} pares (esperados 55)`);
    const core = ['val', 'rev', 'mom', 'fx', 'cpi', 'rates', 'real', 'usd', 'embi', 'tot', 'cot'];
    if (r && (r.factors.length !== 11 || r.factors.filter((f) => core.includes(f.key)).some((f) => f.all.n < 100))) problems.push(`prueba hacia atrás: factores sin observaciones (${r.factors.filter((f) => f.all.n < 100).map((f) => f.key)})`);
    if (r && (!r.models.v3?.all.n || !r.models.v2?.all.n || !r.models.v1?.all.n)) problems.push('prueba hacia atrás: faltan los modelos');
    console.log(`${problems.length ? '✗' : '✓'} bt: ${r?.pairs} pares, ${r?.from}…${r?.to}, IC v3 ${r?.models.v3?.all.ic?.toFixed(3)}`);
    problems.forEach((x) => console.log('    ' + x));
    fails += problems.length;
    continue;
  }
  if (id === 'cot') {
    const fx = p.rows?.filter((r) => r.group === 'fx' && r.pct != null) || [];
    if (p.rows?.length !== 14 || p.rows.some((r) => r.error)) problems.push(`COT: ${p.rows?.length} mercados o con error`);
    if (fx.length !== 6 || fx.some((r) => r.z == null || r.pctile == null || r.spark.length < 52 || r.am == null)) problems.push('COT: monedas sin z, percentil, historia o asset managers');
    console.log(`${problems.length ? '✗' : '✓'} cot: ${p.rows?.length} mercados al ${p.asOf}`);
    problems.forEach((x) => console.log('    ' + x));
    fails += problems.length;
    continue;
  }
  if (id === 'surprise') {
    if (!Array.isArray(p.currencies)) problems.push('sorpresas: sin lista de monedas');
    console.log(`${problems.length ? '✗' : '✓'} surprise: ${p.currencies?.length} monedas`);
    problems.forEach((x) => console.log('    ' + x));
    fails += problems.length;
    continue;
  }
  if (id === 'sbt') {
    const r = p.h26;
    if (!r || r.pairs !== 55 || r.factors.length !== 5 || !r.models.s1?.all.n) problems.push(`sectores: prueba hacia atrás incompleta (${r?.pairs} pares)`);
    console.log(`${problems.length ? '✗' : '✓'} sbt: ${r?.pairs} pares de sectores, IC s1 ${r?.models.s1?.all.ic?.toFixed(3)}`);
    problems.forEach((x) => console.log('    ' + x));
    fails += problems.length;
    continue;
  }
  if (id === 'spair') {
    if (p.candles.length < 200 || !p.win?.y5 || !p.hedge || !p.meanReversion || !p.mom12) problems.push('sectores: par incompleto');
    if (!p.macro || p.macro.parts.length !== 5) problems.push('sectores: falta la sensibilidad macro');
    console.log(`${problems.length ? '✗' : '✓'} spair: ${p.a}/${p.b}, ${p.candles.length} velas, macro ${p.macro?.pred?.toFixed(1)}%`);
    problems.forEach((x) => console.log('    ' + x));
    fails += problems.length;
    continue;
  }
  if (id === 'spairs') {
    if (p.cells.length !== 110 || p.cells.some((c) => c.zPrice == null)) problems.push(`sectores: matriz con ${p.cells.length} celdas`);
    console.log(`${problems.length ? '✗' : '✓'} spairs: ${p.cells.length} pares de sectores`);
    problems.forEach((x) => console.log('    ' + x));
    fails += problems.length;
    continue;
  }
  if (id === 'pairs') {
    if (p.cells.length !== p.countries.length * (p.countries.length - 1)) problems.push(`matriz: ${p.cells.length} celdas`);
    if (p.cells.some((c) => c.zPrice == null)) problems.push('matriz: falta el z de precio');
    const ab = p.cells.find((c) => c.a === 'br' && c.b === 'mx'), ba = p.cells.find((c) => c.a === 'mx' && c.b === 'br');
    if (ab?.zPe != null && Math.abs(ab.zPe + ba.zPe) > 0.5) problems.push('matriz: el par invertido debería tener z de signo opuesto');
    console.log(`${problems.length ? '✗' : '✓'} pairs: ${p.cells.length} pares, con P/E ${p.cells.filter((c) => c.zPe != null).length}`);
    problems.forEach((x) => console.log('    ' + x));
    fails += problems.length;
    continue;
  }
  if (id === 'pair') {
    if (!p.win?.y5 || !p.win?.y10 || !p.trend) problems.push('par: faltan ventanas de 5/10 años o la tendencia');
    if (p.candles.length < 200 || !(p.stats.sd > 0) || !Number.isFinite(p.stats.z)) problems.push(`par: ${p.candles.length} velas, desvío ${p.stats.sd}`);
    if (p.candles.some((c) => c.h < Math.max(c.o, c.c) || c.l > Math.min(c.o, c.c))) problems.push('par: velas con máximo/mínimo incoherentes');
    console.log(`${problems.length ? '✗' : '✓'} pair: ${p.tickers.a}/${p.tickers.b}, ${p.candles.length} velas, z ${p.stats.z.toFixed(2)}`);
    problems.forEach((x) => console.log('    ' + x));
    fails += problems.length;
    continue;
  }
  if (id === 'cal') {
    const by = (re) => p.events.find((e) => e.ccy === 'USD' && re.test(e.title));
    const cpi = by(/^CPI m\/m$/), rs = by(/^Retail Sales/), cl = by(/Claims/), ifo = p.events.find((e) => /ifo/.test(e.title)), auct = p.events.filter((e) => e.kind === 'auct');
    if (!cpi?.actual || !/%$/.test(cpi.actual) || !cpi.surprise || !/FRED CPIAUCSL/.test(cpi.actualSrc)) problems.push('calendario: dato real de EE.UU. (FRED) o sorpresa');
    if (rs?.actual) problems.push('calendario: no debe tomar un dato de FRED publicado antes del evento');
    if (cl?.actual) problems.push('calendario: evento futuro con dato real');
    // Myfxbook: dato del ifo (sin fuente oficial), eventos de monedas que Forex Factory no cubre (sin decisiones de tasa ni impacto bajo) e impacto propio.
    if (ifo?.actual !== '91.2' || ifo?.surprise?.diff !== 0.7 || !/Myfxbook/.test(ifo?.actualSrc || '')) problems.push(`calendario: dato de Myfxbook (${ifo?.actual})`);
    const brl = p.events.find((e) => e.ccy === 'BRL' && e.title === 'Unemployment Rate'), inr = p.events.find((e) => e.ccy === 'INR' && e.title === 'GDP Growth Rate y/y');
    if (brl?.actual !== '5.4%' || brl?.forecast !== '5.5%' || inr?.impact !== 'high' || inr?.flag !== 'in') problems.push('calendario: eventos de Myfxbook de BRL/INR');
    if (p.events.some((e) => e.ccy === 'MXN' && /Rate Decision/.test(e.title)) || p.events.some((e) => /Copper/.test(e.title))) problems.push('calendario: Myfxbook no debe sumar decisiones de tasa ni eventos de impacto bajo');
    if (cl?.impact !== 'medium' || cpi?.impact !== 'high') problems.push('calendario: impacto propio (pedidos de desempleo = medio)');
    if (!p.errors.every((e) => !/Myfxbook/.test(e.source))) problems.push('calendario: error de Myfxbook');
    const two = auct.find((e) => /^2-Year Note/.test(e.title));
    // Esperado = promedio de las 6 previas (2,52…2,62 → 2,57), sin la 7.ª (9,99); anterior = la del mes previo; dato = resultado de TreasuryDirect.
    if (!two || two.forecast !== 'BTC 2.57' || !/4\.690% · BTC 2\.52/.test(two.previous || '') || !/4\.700% · BTC 2\.65/.test(two.actual || '')) problems.push(`calendario: licitación 2Y (${two?.actual} | ${two?.forecast} | ${two?.previous})`);
    if (p.events.some((e, i) => i && e.time < p.events[i - 1].time)) problems.push('calendario: orden por hora');
    // Dato oficial fuera de EE.UU.: StatCan (índice → m/m: 1,002 → 0,2%) y ONS (nivel 3,6%); el PMI no tiene fuente oficial.
    const ca = p.events.find((e) => e.ccy === 'CAD' && e.title === 'CPI m/m'), gb = p.events.find((e) => e.ccy === 'GBP' && e.title === 'CPI y/y');
    if (ca?.actual !== '0.2%' || !/StatCan v41690973/.test(ca?.actualSrc || '')) problems.push(`calendario: dato de StatCan (${ca?.actual})`);
    if (gb?.actual !== '3.6%' || gb?.surprise?.diff !== -0.1 || !/ONS D7G7/.test(gb?.actualSrc || '')) problems.push(`calendario: dato de ONS (${gb?.actual})`);
    if (p.events.find((e) => e.ccy === 'GBP' && /PMI/.test(e.title))?.actual) problems.push('calendario: PMI sin fuente oficial no debe tener dato');
    const jp = p.events.find((e) => e.ccy === 'JPY' && e.title === 'SPPI y/y');
    if (!/%$/.test(jp?.actual || '') || !/BoJ PRCS20_5200000000%/.test(jp?.actualSrc || '')) problems.push(`calendario: dato de la BoJ (${jp?.actual})`);
    console.log(`${problems.length ? '✗' : '✓'} cal: ${p.events.length} eventos, ${auct.length} licitaciones`);
    problems.forEach((x) => console.log('    ' + x));
    fails += problems.length;
    continue;
  }
  if (id === 'news') {
    const it = p.items, byT = (re) => it.find((i) => re.test(i.title));
    if (it.length !== 13) problems.push(`noticias: ${it.length} titulares (esperados 13: sin duplicado ni el de hace 60 h)`);
    if (it.some((x, i) => i && x.time > it[i - 1].time)) problems.push('noticias: no están ordenadas de la más nueva a la más vieja');
    const ar = byT(/riesgo país/);
    if (ar?.source !== 'Ámbito' || ar?.via !== 'Google Noticias' || ar?.title.includes(' - ') || !ar?.countries.includes('ar')) problems.push('noticias: medio de Google Noticias o país');
    if (!byT(/Lagarde/)?.tags.includes('cb') || !byT(/approval of application/)?.tags.includes('cb')) problems.push('noticias: comunicados de bancos centrales sin etiqueta');
    if (!byT(/Brazil inflation/)?.tags.includes('data') || !byT(/Brazil inflation/)?.countries.includes('br')) problems.push('noticias: etiqueta de dato o país (Brasil)');
    if (!byT(/Milei/)?.tags.includes('pol')) problems.push('noticias: etiqueta de política');
    const fj = p.sources.find((s) => s.key === 'fj');
    if (fj?.ok !== false || p.errors.length) problems.push('noticias: una fuente caída debe quedar "no disponible" sin error del panel');
    console.log(`${problems.length ? '✗' : '✓'} news: ${it.length} titulares, ${p.sources.filter((s) => s.ok).length}/${p.sources.length} fuentes`);
    problems.forEach((x) => console.log('    ' + x));
    fails += problems.length;
    continue;
  }
  if (id === 'rank') {
    const byId = Object.fromEntries(p.countries.map((c) => [c.id, c]));
    if (p.countries.length !== 8) problems.push(`ranking: ${p.countries.length} países (esperados 8)`);
    if (p.countries.some((c) => c.total == null || c.total < 0 || c.total > 100)) problems.push('ranking: total fuera de 0–100');
    if (!(byId.ar?.hist.mult > 2 && byId.ec?.hist.mult > 2 && byId.br?.hist.mult === 1 && byId.uy?.hist.mult === 1))
      problems.push('ranking: castigo por historial mal calculado');
    if (p.pillars.some((x) => x.key === 'hist') || p.pillars.reduce((s, x) => s + x.weight, 0) !== 85) problems.push('ranking: el historial ya no es un pilar');
    if (byId.cl?.raw.extShare != null) problems.push('ranking: Chile no debería usar la residencia del acreedor');
    if (byId.ec?.raw.fxShare !== 100 || byId.ec?.coverage !== 100) problems.push('ranking: Ecuador debería usar su dato propio (dolarizado = 100% en ME)');
    if (!p.fit || p.countries.some((c) => c.spread != null && c.spreadFit == null)) problems.push('ranking: falta el ajuste contra el spread');
    console.log(`${problems.length ? '✗' : '✓'} rank: ${p.countries.map((c) => `${c.rank}.${c.id}`).join(' ')}`);
    problems.forEach((x) => console.log('    ' + x));
    fails += problems.length;
    continue;
  }
  if (id === 'usd') {
    const withCurve = p.issuers.filter((i) => i.summary.n > 0);
    if (withCurve.length < 3) problems.push(`solo ${withCurve.length} emisores con curva`);
    if (!p.ust.length) problems.push('sin curva del Tesoro');
    if (!p.embi?.countries?.length) problems.push('sin EMBI');
    else if (p.embi.countries.some((c) => c.values.length !== p.embi.dates.length)) problems.push('EMBI: series desalineadas');
    else if (!p.embi.countries.find((c) => c.id === 'cl')?.chg?.m1 === undefined) problems.push('EMBI: sin variaciones');
    if (p.issuers.some((i) => i.bonds.some((b) => !b.stale && b.spread == null && b.years <= 30))) problems.push('bonos sin spread');
    console.log(`${problems.length ? '✗' : '✓'} usd: ${p.issuers.length} emisores, ${p.issuers.reduce((s, i) => s + i.bonds.length, 0)} bonos`);
    problems.forEach((x) => console.log('    ' + x));
    fails += problems.length;
    continue;
  }
  if (id !== 'world') {
    if (!p.equity?.msci?.perf) problems.push('sin bloque MSCI');
    if (!p.calendar.length && !['mx', 'pe', 'cl'].includes(id)) problems.push('agenda vacía'); // CL: calendario 2027 del BCCh sin cargar (pendiente 2)
    p.charts.forEach((c) => c.data.length || problems.push(`gráfico vacío: ${c.id}`));
    if (id === 'br' && !['IBGE – IPCA', 'IBGE – IPCA-15 (mitad de mes)', 'IBGE – PIB trimestral (Contas Nacionais)'].every((ev) => p.calendar.some((e) => e.event === ev))) problems.push('agenda BR sin IPCA / IPCA-15 / PIB');
  } else if (p.markets.some((m) => !m.perf)) problems.push('mercados sin datos');
  console.log(`${problems.length ? '✗' : '✓'} ${id}: ${(p.kpis || p.markets).length} items${p.path ? `, trayectoria ${p.path.path.length}` : ''}, agenda ${p.calendar?.length ?? '-'}`);
  problems.forEach((x) => console.log('    ' + x));
  fails += problems.length;
}
// IPC Colombia desde la UVR: con IPC mensual constante de 0,5% el a/a debe dar 1,005^12 − 1 = 6,17%.
{
  const { ipcFromUvr } = await import('../api/_lib/sources/co.js');
  const uvr = [];
  let v = 300;
  for (let t = Date.UTC(2023, 0, 16); t < Date.UTC(2026, 0, 16); t += 864e5) {
    const d = new Date(t);
    // Del 16 de t al 15 de t+1 la UVR acumula la variación mensual del IPC (interés compuesto diario).
    const diasPeriodo = Math.round((Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + (d.getUTCDate() >= 16 ? 1 : 0), 15) - Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - (d.getUTCDate() >= 16 ? 0 : 1), 15)) / 864e5);
    v *= 1.005 ** (1 / diasPeriodo);
    uvr.push({ d: d.toISOString().slice(0, 10), v });
  }
  const ipc = ipcFromUvr(uvr);
  assert.ok(ipc.length >= 20, 'ipcFromUvr: pocos meses');
  for (const p of ipc) assert.ok(Math.abs(p.v - 6.17) < 0.02, `ipcFromUvr ${p.d}: ${p.v}`);
  console.log(`✓ ipcFromUvr: ${ipc.length} meses, ${ipc[0].v}%`);
}
// TIR de bonos bullet: a la par (en fecha de cupón) rinde el cupón; bajo la par rinde más; ISMA→semestral.
{
  const { ytmBullet, ismaToSemi, isAmortizing } = await import('../api/_lib/sources/usd.js');
  assert.ok(Math.abs(ytmBullet(100, 6, '2036-05-15', '2026-05-15') - 6) < 1e-3, 'TIR a la par ≠ cupón');
  assert.ok(Math.abs(ytmBullet(100, 5, '2031-01-15', '2026-03-15') - 5) < 0.02, 'TIR a la par entre cupones');
  assert.ok(ytmBullet(90, 5, '2036-01-15', '2026-03-15') > 6.3, 'TIR bajo la par');
  assert.ok(Math.abs(ismaToSemi(6.09) - 6.0) < 0.01, 'ISMA→semestral');
  assert.ok(isAmortizing('Argentinien DL-Bonds 2020(20/31-35)') && !isAmortizing('Brasilien DL-Bonds 2025(25/56)'), 'detección de amortizables');
  const { modDurBullet } = await import('../api/_lib/sources/usd.js');
  const dur = modDurBullet(6, 6, '2036-05-15', '2026-05-15');
  assert.ok(dur > 7.2 && dur < 7.6, `duration 10 años al 6%: ${dur}`);
  console.log('✓ ytmBullet / ismaToSemi / modDurBullet');
  // Globales de Argentina con cronograma: a la par en fecha de pago y con cupón constante (GD29, 1%) rinde 1%; residual y vida promedio.
  const { SCHEDULES, ytmSchedule, cashflows } = await import('../api/_lib/sched.js');
  const g29 = ytmSchedule(100, SCHEDULES.US040114HX11, '2026-07-09');
  assert.ok(Math.abs(g29.ytm - 1) < 1e-3 && Math.abs(g29.residual - 60) < 1e-9, `GD29 a la par: ${g29.ytm}`);
  const c46 = cashflows(SCHEDULES.US040114HW38, '2026-12-09');
  assert.ok(Math.abs(c46.cf.reduce((a, f) => a + f.am, 0) - 100) < 1e-6 && c46.cf.at(-1).d === '2046-07-09', 'GD46: amortiza el 100% del residual');
  const g35 = ytmSchedule(63.24, SCHEDULES.US040114HT09, '2026-12-09');
  assert.ok(g35.ytm > 13 && g35.ytm < 15 && g35.wal > 6 && g35.wal < 7, `GD35 a 63,24: ${g35.ytm}`);
  console.log('✓ ytmSchedule (Globales de Argentina)');
}
// API del BCCh: fechas dd-mm-aaaa, NaN descartado, y error claro con token vencido.
{
  const { parseBdeApi } = await import('../api/_lib/sources/cl.js');
  const s = parseBdeApi({ Codigo: 0, Series: { Obs: [{ indexDateString: '19-11-2026', value: '4.5' }, { indexDateString: '18-11-2026', value: 'NaN' }] } }, 'X');
  assert.deepEqual(s, [{ d: '2026-11-19', v: 4.5 }]);
  assert.throws(() => parseBdeApi({ Codigo: -5, Descripcion: 'Invalid username or password' }, 'X'), /token inválido o vencido/);
  console.log('✓ parseBdeApi');
}
// BIS: el par fecha,valor se toma aunque haya comas en los campos de texto; NaN se descarta.
{
  const { parseBis } = await import('../api/_lib/bis.js');
  const s = parseBis('H\nD,IN,368,0,,Note: a, b; c.,4,RBI,x, y,Title,2026-10-16,5.5,A,F,\nD,IN,368,0,,n,4,RBI,x,T,2026-10-17,NaN,M,F,\nM,PE,771,0,,,,,,2026-09,4.54,F,,A\n');
  assert.deepEqual(s, [{ d: '2026-09-01', v: 4.54 }, { d: '2026-10-16', v: 5.5 }]);
  const { parseDaneMonth } = await import('../api/_lib/sources/co.js');
  const ev = parseDaneMonth('<a href="/index.php/calendario/icalrepeat.detail/2027/01/08/10/-/ipc"><strong> Índice de Precios al Consumidor (IPC)</strong></a><a href="/index.php/calendario/icalrepeat.detail/2027/01/09/11/-/x"><strong> Resultados del IPC sin alimentos ni regulados (IPC)</strong></a>');
  assert.deepEqual(ev.map((e) => e.date + ' ' + e.event), ['2027-01-08 DANE – IPC']);
  console.log('✓ parseBis / parseDaneMonth');
}
// Flujos de ETF: (Δcuotas) × NAV; ventanas y % de activos.
{
  const { computeFlows, parseHistorical } = await import('../api/_lib/sources/val.js');
  const h = parseHistorical('<ss:Worksheet ss:Name="Historical"><ss:Row><ss:Cell><ss:Data>As Of</ss:Data></ss:Cell></ss:Row>'
    + '<ss:Row><ss:Cell><ss:Data>Nov 19, 2026</ss:Data></ss:Cell><ss:Cell><ss:Data>10</ss:Data></ss:Cell><ss:Cell><ss:Data>--</ss:Data></ss:Cell><ss:Cell><ss:Data>1,200</ss:Data></ss:Cell></ss:Row>'
    + '<ss:Row><ss:Cell><ss:Data>Nov 18, 2026</ss:Data></ss:Cell><ss:Cell><ss:Data>9</ss:Data></ss:Cell><ss:Cell><ss:Data>--</ss:Data></ss:Cell><ss:Cell><ss:Data>1000</ss:Data></ss:Cell></ss:Row>'
    + '<ss:Row><ss:Cell><ss:Data>Jul 10, 2000</ss:Data></ss:Cell><ss:Cell><ss:Data>20</ss:Data></ss:Cell><ss:Cell><ss:Data>--</ss:Data></ss:Cell><ss:Cell><ss:Data>--</ss:Data></ss:Cell></ss:Row></ss:Worksheet>');
  assert.deepEqual(h, [{ d: '2026-11-18', nav: 9, so: 1000 }, { d: '2026-11-19', nav: 10, so: 1200 }]);
  const fl = computeFlows([{ d: '2025-11-01', nav: 10, so: 1e6 }, ...h.map((r) => ({ ...r, so: r.so * 1e3 }))]);
  // 1e6 → 1,0e6 (sin cambio) → 1,2e6: el último día entran 200.000 cuotas × 10 = USD 2 M; activos = 1,2e6 × 10 = USD 12 M.
  assert.ok(Math.abs(fl.flows.w1 - 2) < 1e-9 && Math.abs(fl.pct.w1 - 2 / 12 * 100) < 1e-9 && fl.aum === 12, 'computeFlows');
  console.log('✓ parseHistorical / computeFlows');
}
// Control de calidad de worldperatio: meses repetidos y ventana anterior al lanzamiento del ETF.
{
  const { wpeQuality } = await import('../api/_lib/sources/val.js');
  const months = (n, f) => Array.from({ length: n }, (_, i) => ({ d: `${2026 - Math.floor((n - 1 - i) / 12)}-${String(12 - ((n - 1 - i) % 12)).padStart(2, '0')}-01`.replace(/-(\d)-/, '-0$1-'), v: f(i) }))
    .sort((a, b) => (a.d < b.d ? -1 : 1));
  const clean = wpeQuality({ etf: 'EWZ', date: '2026-11-19', history: months(240, (i) => 10 + Math.sin(i)) });
  assert.ok(clean.y5.ok && clean.y10.ok && clean.y5.stale === 0, 'serie limpia marcada como mala');
  const stale = wpeQuality({ etf: 'EWZ', date: '2026-11-19', history: months(240, (i) => 10 + Math.floor(i / 4)) });
  assert.ok(!stale.y5.ok && stale.y5.stale > 0.5, 'serie con valores repetidos no detectada');
  const young = wpeQuality({ etf: 'XLC', date: '2026-11-19', history: months(240, (i) => 10 + Math.sin(i)) });
  assert.ok(young.y5.ok && !young.y10.ok && young.y10.preLaunch, 'ventana anterior al lanzamiento no detectada');
  console.log('✓ wpeQuality');
}
// Condiciones de mercado: percentil, semanas y variaciones.
{
  const { percentile, weekly, metric, spreadOf, weeklyMax } = await import('../api/_lib/sources/mkt.js');
  assert.deepEqual(spreadOf([{ d: '2026-01-05', v: 4.2 }, { d: '2026-01-06', v: 4.3 }], [{ d: '2026-01-02', v: 4.15 }]).map((p) => Math.round(p.v * 100)), [5, 15], 'spreadOf: último dato disponible del piso');
  assert.deepEqual(weeklyMax([{ d: '2026-01-05', v: 1 }, { d: '2026-01-06', v: 9 }, { d: '2026-01-07', v: 2 }]), [{ d: '2026-01-05', v: 9 }], 'weeklyMax');
  const days = Array.from({ length: 41 }, (_, i) => ({ d: new Date(Date.UTC(2026, 0, 5 + i)).toISOString().slice(0, 10), v: i }));
  assert.equal(percentile(days), 100, 'percentil del máximo');
  assert.equal(percentile([...days, { d: '2026-02-20', v: -1 }]), 0, 'percentil del mínimo');
  const w = weekly(days);
  assert.ok(w.length === 6 && w[0].d === '2026-01-11' && w.at(-1).d === '2026-02-14', 'última observación de cada semana (lunes a domingo)');
  const m = metric(days, { scale: 100 });
  assert.ok(m.last === 4000 && m.d1 === 100 && m.m1 === 3000, 'metric: escala y variaciones');
  console.log('✓ percentile / weekly / metric');
}
// Ranking: puntaje min-max contra el grupo y ajuste del spread.
{
  const { scoreIndicator, fitSpreads, justifiedSpreads } = await import('../api/_lib/sources/rank.js');
  const { historyLoad } = await import('../api/_lib/sovhist.js');
  assert.equal(historyLoad([2016], 2026, 10), 0.5, 'historyLoad: vida media');
  assert.equal(historyLoad([2026, 2030], 2026, 10), 0, 'historyLoad: solo defaults anteriores');
  // Spreads generados con b1 = −0,02 y b2 = 1: el justificado los reproduce y el default reciente pesa ×e.
  const pts = [0, 25, 50, 75, 100].map((x, i) => ({ id: String(i), score: x, h: i === 0 ? 1 : 0, spread: 500 * Math.exp(-0.02 * x + (i === 0 ? 1 : 0)) }));
  const j = justifiedSpreads(pts, { b1: -0.02, b2: 1 });
  assert.ok(pts.every((p) => Math.abs(j.fitted[p.id] / p.spread - 1) < 1e-9) && Math.abs(j.r2 - 1) < 1e-9, 'justifiedSpreads');
  assert.deepEqual(scoreIndicator({ a: 10, b: 20, c: 30 }, 'low'), { a: 100, b: 50, c: 0 });
  assert.deepEqual(scoreIndicator({ a: 10, b: 20 }, 'high'), {}, 'con menos de 3 países no se puntúa');
  const f = fitSpreads([0, 25, 50, 75, 100].map((x, i) => ({ id: String(i), score: x, spread: 1000 * Math.exp(-0.03 * x) })));
  assert.ok(Math.abs(f.b + 0.03) < 1e-9 && Math.abs(f.r2 - 1) < 1e-9, 'fitSpreads');
  console.log('✓ scoreIndicator / fitSpreads');
}
// Curva del Tesoro: reintento de las series de FRED que fallan y respaldo con Yahoo.
{
  const { ustCurve } = await import('../api/_lib/sources/usd.js');
  let calls = 0;
  const flaky = async (id) => { calls++; if (calls <= 6) throw new Error('429'); return [{ d: '2026-11-19', v: 4 }]; };
  const a = await ustCurve({ fredFn: flaky, yahooFn: async () => [], wait: 1 });
  assert.equal(a.length, 11, 'reintento de FRED');
  const down = async () => { throw new Error('caído'); };
  const b = await ustCurve({ fredFn: down, yahooFn: async (t) => [{ d: '2026-11-19', v: t === '^TNX' ? 4.4 : 4 }], wait: 1 });
  assert.deepEqual(b.map((p) => p.x), [0.25, 5, 10, 30], 'respaldo con Yahoo');
  assert.ok(b.every((p) => p.src === 'Yahoo'));
  await assert.rejects(ustCurve({ fredFn: down, yahooFn: async () => [], wait: 1 }), /incompleta/);
  console.log('✓ ustCurve (reintento y respaldo)');
}
// Noticias: clasificación por palabras clave y prefijo de FinancialJuice.
{
  const { classify, mergeNews, parseRss } = await import('../api/_lib/sources/news.js');
  const c = classify('Powell says the Fed will cut rates; let us see');
  assert.ok(c.tags.includes('cb') && c.countries.includes('us'));
  assert.ok(!classify('Tell us more about the plan').countries.includes('us'), '"us" pronombre no es EE.UU.');
  assert.deepEqual(classify('Petrobras sube y el real se aprecia').countries, ['br']);
  const now = Date.parse('2026-11-20T12:00:00Z');
  const items = parseRss('<rss><channel><item><title>FinancialJuice: US CPI &amp; core beat</title><pubDate>Fri, 20 Nov 2026 11:58:00 GMT</pubDate></item></channel></rss>');
  const m = mergeNews([{ feed: { key: 'fj', label: 'FinancialJuice', strip: /^FinancialJuice:\s*/i }, items }], now);
  assert.equal(m[0].title, 'US CPI & core beat');
  assert.ok(m[0].tags.includes('data'));
  // Misma noticia en dos medios → un titular con "+1 fuente"; generalista sin tema de mercado → afuera; "medio" que no es noticia → afuera.
  const { parseBsky, similarity } = await import('../api/_lib/sources/news.js');
  const T = (min) => new Date(now - min * 60e3).toISOString();
  const merged = mergeNews([
    { feed: { key: 'a', label: 'Bloomberg' }, items: [{ title: 'Brazil real slides as Haddad exit rumors hit local markets', time: T(30) }] },
    { feed: { key: 'b', label: 'Google Noticias', viaPublisher: true, finance: true }, items: [
      { title: 'Brazil real slides as rumors of Haddad exit hit markets - Reuters', time: T(20) },
      { title: 'Recipe of the day: apple pie - Cooking', time: T(10) },
      { title: 'European stocks fall as banks drop - Facebook', time: T(5) },
    ] },
  ], now);
  assert.equal(merged.length, 1, 'duplicado, receta y Facebook afuera');
  assert.ok(merged[0].source === 'Bloomberg' && merged[0].also?.[0]?.source === 'Reuters' && merged[0].countries.includes('br'), 'queda el primero, con el otro medio en "también en"');
  assert.ok(similarity('Fed holds rates steady', 'Apple launches new iPhone') < 0.2);
  assert.ok(!classify('Dax Shepard reveals new podcast').countries.includes('eu') && classify('DAX falls 2% as German exports slump').tags.includes('mkts'), 'DAX solo en mayúsculas');
  const bs = parseBsky({ feed: [{ post: { uri: 'at://did:x/app.bsky.feed.post/abc', record: { text: 'Oil jumps 3% after OPEC+ cut', createdAt: T(3) }, embed: { external: { uri: 'https://reut.rs/x', title: 'Oil jumps' } } } }, { reason: { $type: 'repost' }, post: { record: { text: 'repost', createdAt: T(1) } } }] }, 'reuters.com');
  assert.ok(bs.length === 1 && bs[0].link === 'https://reut.rs/x' && bs[0].title.startsWith('Oil jumps 3%'), 'Bluesky: post propio con el link de la nota, sin reposts');
  console.log('✓ classify / mergeNews');
}
// Colombia: TES 10Y diario de Suameca (fechas de Bogotá, sin corrimiento de día).
{
  const co = out.co.kpis.find((k) => k.key === 'y10');
  assert.ok(/cero cupón/.test(co.label) && /Suameca/.test(co.source), 'Colombia debería usar el TES diario de Suameca');
  assert.ok((Date.parse(co.date) - Date.parse(co.prevDate)) / 864e5 <= 3, 'TES 10Y: dato diario');
  assert.ok(![0, 6].includes(new Date(co.date + 'T12:00:00Z').getUTCDay()), 'TES 10Y: la fecha no debe caer en fin de semana');
  console.log('✓ Colombia TES 10Y diario (Suameca)');
}
// Colombia: todo desde Suameca (política, IPC, IBR, TES UVR) y expectativas de la EME (planilla histórica con hojas por nombre).
{
  const p = out.co, K = Object.fromEntries(p.kpis.map((k) => [k.key, k]));
  for (const k of ['policy', 'ibr_on', 'cpi', 'exp_cpi', 'exp_rate', 'exp_fx', 'be10', 'ibr3', 'y2', 'y10', 'r10', 'fx']) assert.ok(K[k]?.value != null, `Colombia: falta ${k}`);
  assert.equal(K.policy.value, 12.25);
  assert.ok(K.policy.date <= new Date().toISOString().slice(0, 10), 'Colombia: la tasa de política no debe tener fechas futuras');
  assert.ok(K.ibr3.value > 11.67 && K.ibr3.value < 12.3, `IBR 3M efectiva: ${K.ibr3.value}`);
  assert.ok(Math.abs(K.be10.value - ((1 + K.y10.value / 100) / (1 + K.r10.value / 100) - 1) * 100) < 0.01, 'implícita 10Y = (1+pesos)/(1+UVR)−1');
  assert.equal(K.exp_fx.value, 3415.5);
  assert.ok(p.path?.kind === 'survey' && p.path.path.length === 25 && p.path.path[0].rate === 12.25 && /^\d{4}-\d{2}$/.test(p.path.path[0].label), 'EME: trayectoria t…t+24');
  const e = p.expectations[0];
  assert.ok(e && e.rows.length === 3 && e.rows[0][1] === 0.29 && e.rows[2][3] === 3415.5, 'EME: tabla de medianas');
  const m = Number(e.asOf.slice(5, 7));
  assert.equal(e.rows[1][2], +((0.1225 - (12 - m) * 0.0013) * 100).toFixed(2), 'EME: tasa a diciembre = t+(12−m)');
  assert.equal(p.errors.length, 0, `Colombia sin errores: ${JSON.stringify(p.errors)}`);
  const { readSheetsByName } = await import('../api/_lib/xlsx.js');
  const emeBuf = Buffer.from(await (await mockFetch('https://suameca.banrep.gov.co/archivos/encuestas/x/series_historicas.xlsx')).arrayBuffer());
  assert.throws(() => readSheetsByName(emeBuf, ['NO EXISTE']), /faltan las hojas NO EXISTE/);
  console.log('✓ Colombia: Suameca + EME');
}
// Myfxbook: emparejar con Forex Factory, guardado por día y titulares de alto impacto.
{
  const { matchMfx, parseMyfxbook, myfxbookEvents, canon } = await import('../api/_lib/myfxbook.js');
  const T = '2026-11-30T13:00:00.000Z';
  const L = [
    { country: 'Germany', title: 'Inflation Rate MoM', time: T, previous: '-0.2%' }, { country: 'Germany', title: 'Harmonised Inflation Rate MoM', time: T, previous: '-0.1%' },
    { country: 'Germany', title: 'Inflation Rate YoY', time: T, previous: '2.8%' }, { country: 'Canada', title: 'GDP MoM', time: T, previous: '0.0%' },
    { country: 'Canada', title: 'GDP MoM', time: T, previous: '-0.3%' }, { country: 'China', title: 'NBS Manufacturing PMI', time: T, previous: '49.3' },
    { country: 'Euro Area', title: 'Inflation Rate YoY Flash', time: T, previous: '4.0%' },
  ];
  const m = (ccy, title, previous) => matchMfx({ ccy, title, time: '2026-11-30T07:29:00.000Z', previous }, L);
  assert.equal(m('EUR', 'German Prelim CPI m/m', '-0.2%')?.title, 'Inflation Rate MoM', 'alemán: IPC m/m, no el armonizado ni el a/a');
  assert.equal(m('CAD', 'GDP m/m', '-0.3%')?.previous, '-0.3%', 'Canadá: el anterior desempata entre dos "GDP m/m"');
  assert.equal(m('CNY', 'Manufacturing PMI', '49.3')?.title, 'NBS Manufacturing PMI');
  assert.equal(m('EUR', 'CPI Flash Estimate y/y', '4.0%')?.country, 'Euro Area', 'sin adjetivo = Eurozona');
  assert.equal(m('EUR', 'German Ifo Business Climate', '90.2'), null, 'sin evento parecido → null');
  assert.ok(canon('Prelim UoM Consumer Sentiment').has('umichsent') && canon('Michigan Consumer Sentiment Prel').has('umichsent'));
  const xml = await (await mockFetch('https://www.myfxbook.com/rss/forex-economic-calendar-events')).text();
  const parsed = parseMyfxbook(xml);
  assert.ok(parsed.length === 5 && !parsed.some((e) => /Albania/.test(e.title)) && parsed.find((e) => e.ccy === 'BRL')?.impact === 'medium', 'Myfxbook: países del panel con impacto');
  const day = parsed[0].time.slice(0, 10);
  await myfxbookEvents([day]);
  const kept = await myfxbookEvents([day], { fetchRss: false });
  // (El mock genera horas relativas a "ahora": si cambió el minuto entre lecturas puede haber el mismo evento con otra hora.)
  assert.ok(parsed.filter((e) => e.time.slice(0, 10) === day).every((e) => kept.events.some((k) => k.title === e.title && k.country === e.country)), 'Myfxbook: el día leído queda guardado');
  const { highImpact } = await import('../api/_lib/sources/news.js');
  assert.ok(highImpact({ title: 'Fed cuts rates by 25 basis points', tags: ['cb'] }).includes('Tasa de interés'));
  assert.ok(highImpact({ title: 'Copom mantém a Selic em 15%', tags: ['cb'] }).length);
  assert.equal(highImpact({ title: 'XRP Price Prediction as BoJ Signals Rate Hike', tags: ['cb'] }).length, 0, 'ruido: predicciones de precio');
  assert.equal(highImpact({ title: 'European petrol prices near Iran war lows', tags: ['mkts'] }).length, 0, '"war" solo no alcanza');
  assert.ok(highImpact({ title: 'Lagarde speaks on outlook', tags: ['cb'] }, 3).includes('En 3 medios'));
  console.log('✓ Myfxbook (emparejado, guardado) y noticias de alto impacto');
}
// India: encuesta SPF del RBI (lista de rondas + Annex 1–4) en el panel.
{
  const { fyQuarterEnd } = await import('../api/_lib/rbispf.js');
  assert.equal(fyQuarterEnd('Q4:2026-27'), '2027-03-31');
  assert.equal(fyQuarterEnd('Q1:2027-28'), '2027-06-30');
  const p = out.in, K = Object.fromEntries(p.kpis.map((k) => [k.key, k]));
  // La ronda 103 está solo en PDF en la lista: se encuentra por el comunicado "Forward Looking Surveys" (fecha de la lista: 4-dic).
  assert.ok(K.exp_cpi?.value === 4.8 && /SPF/.test(K.exp_cpi.label) && K.exp_cpi.date === '2026-12-04' && /ronda 103/.test(K.exp_cpi.source), `India: IPC esperado SPF (${K.exp_cpi?.value} ${K.exp_cpi?.date})`);
  // Repo: la decisión del MPC (6,00% el 4-dic) se suma a la serie del BIS, que viene atrasada.
  assert.ok(K.policy.value === 6 && K.policy.date === '2026-12-04' && /resolución del MPC/.test(K.policy.source) && /sube la repo a 6.00%/.test(K.policy.note), `India: repo con la decisión del MPC (${K.policy.value})`);
  // Encuesta de hogares: la ronda del 4-dic está solo en PDF y su página vacía → se usa la de oct (Table 3, mediana a 1 año 10,0%).
  assert.ok(K.exp_hh1y?.value === 10 && K.exp_hh1y.date === '2026-09-01' && /Households/.test(K.exp_hh1y.source) && /todavía no tiene la página/.test(K.exp_hh1y.note), `India: hogares a 1 año (${K.exp_hh1y?.value})`);
  assert.ok(K.exp_hh3m?.value === 9.9 && K.hh_perc?.value === 8.4, 'India: hogares 3 meses y percepción');
  const { parseMpcResolution, parseSpfList } = await import('../api/_lib/rbispf.js');
  assert.deepEqual(parseMpcResolution('Resolution of the Monetary Policy Committee September 29 to October 1, 2026 ... the MPC voted unanimously to keep the policy repo rate unchanged at 5.50 per cent.'), { rate: 5.5, date: '2026-10-01', move: 'mantiene' });
  assert.equal(parseSpfList("<b>Dec 04, 2026<b><img alt='PDF - Survey of Professional Forecasters – Results of the 103rd Round'>")[0].id, null);
  assert.ok(K.exp_rate?.value === 5.5 && /Repo esperada/.test(K.exp_rate.label), `India: repo esperada SPF (${K.exp_rate?.value})`);
  const t = p.expectations.find((e) => /ronda 103 \(mediana/.test(e.title));
  assert.ok(t && t.columns[1] === 'AF 2026-27' && t.rows.find((r) => /IPC general/.test(r[0]))?.[1] === 5.1, 'India: tabla anual del SPF');
  assert.ok(p.path?.kind === 'survey' && p.path.path.length === 4 && p.path.path[0].label === '2026-12', 'India: trayectoria de la repo por trimestre');
  console.log('✓ India: encuesta SPF del RBI');
}
// worldperatio: filtro de picos aislados (dato anómalo publicado) sin borrar cambios de nivel reales.
{
  const { cleanWorldPe } = await import('../api/_lib/worldpe.js');
  const mon = (vals) => vals.map((v, i) => ({ d: new Date(Date.UTC(2026, i - vals.length + 12, 1)).toISOString().slice(0, 10), v }));
  const w = cleanWorldPe({ pe: 0.26, date: '2026-12-07', history: mon([20, 21, 20, 10, 10.5, 11, 10.8, 40, 11, 10.9, 10.8, 0.26]), stats: { y5: { avg: 12, sd: 2, z: -5.9, label: 'Cheap' } } });
  assert.deepEqual(w.anomalies.map((a) => a.v), [40, 0.26, 0.26], 'picos aislados y el diario anómalo');
  assert.ok(w.history.some((p) => p.v === 10), 'el cambio de nivel real (20 → 10) se conserva');
  assert.ok(w.pe === 10.8 && Math.abs(w.stats.y5.z - (10.8 - 12) / 2) < 1e-9 && w.stats.y5.label === 'Fair', 'P/E diario y z recalculados');
  assert.ok(/anómalo/.test(w.anomalyNote || ''), 'aviso para la UI');
  console.log('✓ worldperatio: filtro de datos anómalos');
}
// Sectores: regresión múltiple y señales con el modelo s1.
{
  const { ols } = await import('../api/_lib/sectors.js');
  const X = Array.from({ length: 50 }, (_, i) => [Math.sin(i), Math.cos(i / 3)]);
  const b = ols(X, X.map(([x1, x2]) => 0.5 + 2 * x1 - 3 * x2));
  assert.ok(Math.abs(b[0] - 2) < 1e-9 && Math.abs(b[1] + 3) < 1e-9, `OLS (${b})`);
  const { sectorSignals } = await import('../src/signals.js');
  const sig = sectorSignals({ id: 'XLK', name: 'Tecnología' }, { id: 'XLU', name: 'Servicios públicos' },
    { win: { y5: { z: -1.6 } }, stats: { z: -1.6, chg13: -12 }, mom12: { score: 0.6, chg: 12 }, meanReversion: { stationary: true, halfLife: 30 } });
  assert.ok(sig.verdict.kind === 'strong' && sig.verdict.fav.id === 'XLK', `sectores: long/short con reversión y momentum de 12 meses (${sig.total})`);
  assert.equal(sig.factors.find((x) => x.key === 'mom').w, 0, 'sectores: momentum de 13 semanas informativo');
  console.log('✓ sectores: OLS y señales');
}
// Índice de sorpresas: escala, signo (desempleo invertido), exclusiones y separación actividad / inflación.
{
  const { scoreSurprises, surpriseIndex } = await import('../api/_lib/surprise.js');
  const ev = [
    { ccy: 'USD', country: 'United States', title: 'Retail Sales MoM', time: '2026-12-01T13:30:00.000Z', impact: 'high', actual: '0.6%', consensus: '0.2%' },
    { ccy: 'USD', country: 'United States', title: 'Unemployment Rate', time: '2026-12-04T13:30:00.000Z', impact: 'high', actual: '4.3%', consensus: '4.1%' },
    { ccy: 'USD', country: 'United States', title: '3-Month Bill Auction', time: '2026-12-01T16:30:00.000Z', impact: 'low', actual: '4.2%', consensus: '4.1%' },
    { ccy: 'USD', country: 'United States', title: 'CPI YoY', time: '2026-12-02T13:30:00.000Z', impact: 'high', actual: '3.1%', consensus: '2.9%' },
  ];
  const sc = scoreSurprises(ev);
  assert.equal(sc.length, 3, 'sin licitaciones');
  assert.ok(Math.abs(sc.find((x) => /Retail/.test(x.title)).s - 2) < 1e-9, 'ventas +0,4 pp / 0,2 = +2');
  assert.ok(Math.abs(sc.find((x) => /Unemployment/.test(x.title)).s + 1) < 1e-9, 'desempleo por encima = sorpresa negativa');
  assert.equal(sc.find((x) => /CPI/.test(x.title)).kind, 'inf', 'IPC en el índice de inflación');
  const act = surpriseIndex(sc, '2026-12-05', 'act').USD;
  assert.ok(act.n === 2 && act.last > 0 && act.last < 33 * 2, `índice de actividad (${act.last})`);
  console.log('✓ índice de sorpresas');
}
// Aviso de versión nueva: nombre del bundle en el index.html publicado.
{
  const { bundleIn } = await import('../src/version.js');
  assert.equal(bundleIn('<script type="module" crossorigin src="/assets/index-Caep4_cL.js"></script>'), '/assets/index-Caep4_cL.js');
  assert.equal(bundleIn('<html>sin bundle</html>'), null);
  console.log('✓ versión: bundle del index publicado');
}
// Fed: método FedWatch con una tira sintética (+25 pb en la 1.ª reunión, ~50% de +25 en la 2.ª) y el payload de EE.UU.
{
  const { fedWatch } = await import('../api/_lib/fedprobs.js');
  const strip = [{ month: '2027-01', implied: 4.0 }, { month: '2027-02', implied: 4.0 }, { month: '2027-03', implied: 4.0 + 0.125 * (14 / 31) }, { month: '2027-04', implied: 4.125 }];
  const fw = fedWatch({ strip, meetings: ['2027-01-31', '2027-03-17'], effr: 3.75, lower: 3.5, upper: 3.75, asOf: '2026-12-15' });
  // Enero: reunión el último día → posterior = febrero (4,00), previa = EFFR (3,75): +25 pb seguro.
  assert.ok(Math.abs(fw.meetings[0].hike - 1) < 1e-9 && fw.meetings[0].moves.length === 1, 'FedWatch: suba segura en la 1.ª reunión');
  const m2 = fw.meetings[1];
  assert.ok(Math.abs(m2.hike - 0.5) < 1e-6 && Math.abs(m2.hold - 0.5) < 1e-6, `FedWatch: 50/50 en la 2.ª reunión (${m2.hike})`);
  assert.ok(Math.abs(m2.cumHike - 1) < 1e-9 && m2.ranges.length === 2, 'FedWatch: distribución acumulada');
  const us = out.us;
  assert.ok(us.fedProbs?.futures?.meetings?.length > 0, 'EE.UU.: faltan las probabilidades de futuros');
  const pmk = us.fedProbs.polymarket;
  assert.ok(pmk.length === 1 && Math.abs(pmk[0].hold - 0.75) < 1e-9 && Math.abs(pmk[0].cut - 0.2) < 1e-9, 'Polymarket: lectura y normalización');
  assert.equal(pmk[0].date, us.fedProbs.futures.meetings[0].date, 'Polymarket: asignación a la reunión del FOMC');
  console.log('✓ Fed: FedWatch y Polymarket');
}
// Licitaciones del Tesoro: cronograma tentativo + anunciadas + resultados; sin letras.
{
  const auct = out.us.calendar.filter((e) => e.kind === 'auct');
  const by = (re) => auct.find((e) => re.test(e.event));
  assert.ok(!auct.some((e) => /semanas/.test(e.event)), 'Tesoro: las letras no van a la agenda');
  assert.ok(/USD 70\.000 M · cierre 13:00 ET/.test(by(/5 años \(Nota\)/)?.event || ''), 'Tesoro: monto y hora de la licitación anunciada');
  assert.ok(/FRN, reapertura\) · USD 28\.000 M · cierre 11:30 ET/.test(by(/FRN/)?.event || ''), 'Tesoro: FRN emparejada por plazo original');
  assert.ok(/tentativa/.test(by(/TIPS/)?.event || ''), 'Tesoro: licitación tentativa');
  const { auctionEvents } = await import('../api/_lib/treasury.js');
  const past = auctionEvents([{ term: '2-Year', type: 'NOTE', date: '2026-11-23' }], [], [{ securityType: 'Note', securityTerm: '2-Year', type: 'Note', floatingRate: 'No', auctionDate: '2026-11-23T00:00:00', offeringAmount: '69000000000', highYield: '4.700', bidToCoverRatio: '2.65' }]);
  assert.ok(/corte 4,700% · bid-to-cover 2,65/.test(past[0].event), 'Tesoro: resultado de la licitación');
  console.log('✓ Tesoro: licitaciones');
}
// Calendario: formato de números, transformaciones y hora de Nueva York.
{
  const { parseNum, transform, etIso, withSurprise } = await import('../api/_lib/sources/cal.js');
  assert.deepEqual(parseNum('-135.9B'), { v: -135.9, unit: 'B', dec: 1 });
  assert.deepEqual(parseNum('201K'), { v: 201, unit: 'K', dec: 0 });
  assert.equal(parseNum(''), null);
  const desc = [{ value: '110' }, { value: '100' }, ...Array(10).fill({ value: '99' }), { value: '88' }];
  assert.equal(transform(desc, 'diff'), 10);
  assert.ok(Math.abs(transform(desc, 'mom') - 10) < 1e-9 && Math.abs(transform(desc, 'yoy') - 25) < 1e-9);
  assert.equal(etIso('2026-11-24', '13:00'), '2026-11-24T18:00:00.000Z'); // EST
  assert.equal(etIso('2026-07-15', '13:00'), '2026-07-15T17:00:00.000Z'); // EDT
  const e = withSurprise({ forecast: '201K', previous: '203K' }, 215.4);
  assert.equal(e.actual, '215K'); assert.deepEqual(e.surprise, { diff: 14, unit: 'K', dir: 'up' });
  console.log('✓ calendario: formato, transformaciones y hora ET');
}
// América Latina: IPCA con consenso Focus (mes anterior a la publicación) e IPCA-15 sin consenso.
{
  const { brazilInflation } = await import('../api/_lib/latamCal.js');
  const ev = await brazilInflation(new Date().toISOString().slice(0, 10), new Date(Date.now() + 40 * 864e5).toISOString().slice(0, 10));
  const ipca = ev.find((e) => /^IPCA m\/m/.test(e.title)), i15 = ev.find((e) => /^IPCA-15/.test(e.title));
  assert.ok(ipca && ipca.forecast === '0.38%' && /Focus/.test(ipca.forecastNote) && ipca.actual == null, 'Brasil: IPCA con Focus');
  assert.ok(i15 && i15.forecast == null && /no releva/.test(i15.forecastNote), 'Brasil: IPCA-15 sin consenso');
  console.log('✓ calendario: Brasil (IBGE + Focus + SGS)');
}
// México y Colombia: dos filas (m/m y a/a) por publicación; EE.UU. semana siguiente desde el calendario de FRED; decisiones de bancos centrales.
{
  const { mexicoInflation, colombiaInflation } = await import('../api/_lib/latamCal.js');
  const mx = await mexicoInflation('2026-12-01', '2026-12-31');
  assert.ok(mx.length === 2 && mx[0].title === 'INPC m/m (noviembre)' && mx[0].previous && mx[1].title === 'INPC a/a (noviembre)' && mx[0].time === '2026-12-09T12:00:00.000Z', 'México: INPC (06:00 CDMX)');
  const co = await colombiaInflation('2026-12-01', '2026-12-10');
  assert.ok(co.length === 2 && /UVR/.test(co[0].forecastNote + co[0].actualSrc + 'UVR') && co[0].time === '2026-12-07T23:00:00.000Z', 'Colombia: IPC (18:00 Bogotá)');
  const { usNextWeek, cbEvents } = await import('../api/_lib/sources/cal.js');
  const d = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const nx = await usNextWeek(d(0), d(25), new Map());
  const cpi = nx.find((e) => e.title === 'CPI m/m');
  assert.ok(cpi && /%$/.test(cpi.previous || '') && cpi.forecast == null && /Forex Factory/.test(cpi.forecastNote), 'EE.UU. semana siguiente: CPI con anterior de FRED');
  assert.ok(!nx.some((e) => /Durable/.test(e.title)), 'EE.UU.: sin durables (release mixto)');
  const cb = cbEvents('2026-12-01', '2026-12-31', '2026-12-05');
  assert.ok(cb.some((e) => e.ccy === 'USD' && e.time.startsWith('2026-12-09')) && cb.every((e) => e.kind === 'cb'), 'Bancos centrales: FOMC del 9-dic (fuera de la semana de Forex Factory)');
  console.log('✓ calendario: México, Colombia, EE.UU. semana siguiente y bancos centrales');
}
// Acceso: middleware con usuarios por variable de entorno (contraseña directa o hash PBKDF2) y cookie firmada.
{
  const auth = await import('../api/_lib/auth.js');
  const { default: middleware } = await import('../middleware.js');
  const saved = { ...process.env };
  for (const k of Object.keys(process.env)) if (k.startsWith('AUTH_')) delete process.env[k];
  const req = (path, init = {}) => new Request(`https://panel.test${path}`, init);
  let r = await middleware(req('/'));
  assert.equal(r.status, 503, 'sin usuarios configurados el panel queda cerrado');
  process.env.AUTH_PASS_HDSP = 'clave-de-prueba';
  process.env.AUTH_PASS_JV = await auth.hashPassword('otra clave', 1000);
  r = await middleware(req('/?mock=0#val'));
  assert.equal(r.status, 302); assert.equal(r.headers.get('location'), 'https://panel.test/login?next=%2F%3Fmock%3D0');
  assert.equal((await middleware(req('/api/country?c=us'))).status, 401, 'la API también exige sesión');
  assert.equal((await middleware(req('/login'))).status, 200);
  const post = (user, password, next = '/') => middleware(req('/login', { method: 'POST', body: new URLSearchParams({ user, password, next }) }));
  assert.equal((await post('HDSP', 'mal')).status, 401, 'contraseña incorrecta');
  assert.equal((await post('NADIE', 'clave-de-prueba')).status, 401, 'usuario inexistente');
  r = await post('hdsp', 'clave-de-prueba', '//evil.com');
  assert.equal(r.status, 303); assert.equal(r.headers.get('location'), '/', 'no redirige afuera del sitio');
  const set = r.headers.getSetCookie();
  const session = set.find((c) => c.startsWith('pm_s='));
  assert.ok(/HttpOnly/.test(session) && /Secure/.test(session) && set.some((c) => c.startsWith('pm_u=HDSP')), 'cookies de sesión');
  const value = session.split(';')[0].slice(5);
  assert.equal(await middleware(req('/api/country?c=us', { headers: { cookie: `pm_s=${value}` } })), undefined, 'con sesión pasa');
  assert.equal(await auth.readSession(value.replace('HDSP', 'JV')), null, 'cookie adulterada');
  assert.equal(await auth.readSession(value, process.env, Date.now() + 31 * 864e5), null, 'sesión vencida');
  assert.equal(await auth.checkLogin('jv', 'otra clave'), 'JV', 'hash PBKDF2');
  const basic = (u, p) => ({ headers: { authorization: `Basic ${btoa(`${u}:${p}`)}` } });
  assert.equal(await middleware(req('/api/country?c=us', basic('HDSP', 'clave-de-prueba'))), undefined, 'Authorization: Basic correcto');
  assert.equal((await middleware(req('/api/country?c=us', basic('HDSP', 'mal')))).status, 401, 'Authorization: Basic incorrecto');
  process.env.AUTH_PASS_HDSP = 'nueva';
  assert.equal(await auth.readSession(value), null, 'al cambiar una contraseña se cierran las sesiones');
  for (const k of Object.keys(process.env)) if (k.startsWith('AUTH_')) delete process.env[k];
  Object.assign(process.env, Object.fromEntries(Object.entries(saved).filter(([k]) => k.startsWith('AUTH_'))));
  console.log('✓ acceso: login, sesión firmada, API protegida y cierre de sesiones');
}
// Mundo: en monedas, la variación del día es contra el cierre anterior de Yahoo (range=1d), no contra la barra diaria anterior.
{
  const fx = out.world.markets.find((m) => m.ticker.endsWith('=X'));
  assert.ok(fx?.perf?.prevClose && Math.abs(fx.perf.d1 - (fx.perf.last / fx.perf.prevClose - 1) * 100) < 1e-9, 'Mundo: variación de monedas contra el cierre anterior');
  const ars = out.world.markets.find((m) => m.ticker === 'ARS=X');
  assert.ok(ars.perf.last === 1605.5 && ars.perf.d1 === 0.31 && ars.quoteLabel === 'UST$T (A3)' && ars.spark.length > 10, 'USDARS: UST$T de A3 con historia del A3500');
  const { a3Dollar, parseSnapshot } = await import('../api/_lib/a3.js');
  const pre = a3Dollar({ totals: [{ id: 'UST$T000', value: 0, variation: 0 }, { id: 'BCRACOM3500', value: 1600, variation: -0.5, date: '2026-11-26T00:00:00' }] });
  // Durante la rueda A3 manda el UST$T con date null: la fecha es hoy (Buenos Aires), no "null" (tiraba toda la vista Mundo).
  const live = a3Dollar({ totals: [{ id: 'UST$T000', value: 1610, variation: 0.31, date: null }] });
  assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(live.date), `A3 sin fecha: ${live.date}`);
  assert.ok(pre.label === 'A3500 (BCRA)' && pre.last === 1600, 'sin operaciones de UST$T: A3500 rotulado');
  assert.equal(parseSnapshot('event: status\ndata: {}\n\nevent: snapshot\ndata: {"stream":"Dashboard","data":{"totals":[]}}\n\n').totals.length, 0);
  console.log('✓ Mundo: monedas contra el cierre anterior de Yahoo; USDARS de A3');
}
// Comparar: cociente, velas semanales y señales.
{
  const { ratioSeries, weeklyCandles, ratioStats } = await import('../api/_lib/sources/pair.js');
  const a = [{ d: '2026-11-16', v: 10 }, { d: '2026-11-17', v: 12 }, { d: '2026-11-18', v: 9 }, { d: '2026-11-20', v: 11 }, { d: '2026-11-23', v: 10 }];
  const b = [{ d: '2026-11-16', v: 5 }, { d: '2026-11-17', v: 4 }, { d: '2026-11-18', v: 3 }, { d: '2026-11-19', v: 5 }, { d: '2026-11-20', v: 5 }, { d: '2026-11-23', v: 5 }];
  const r = ratioSeries(a, b);
  assert.deepEqual(r.map((x) => x.v), [2, 3, 3, 2.2, 2], 'cociente solo con fechas comunes');
  const w = weeklyCandles(r);
  assert.equal(w.length, 2); assert.deepEqual([w[0].o, w[0].h, w[0].l, w[0].c], [2, 3, 2, 2.2], 'vela semanal con cierres diarios');
  const st = ratioStats(Array.from({ length: 60 }, (_, i) => ({ c: i < 59 ? 1 + (i % 2) * 0.2 : 0.7 })));
  assert.ok(st.z < -2 && st.pctile < 5, 'último cierre muy por debajo de la media');
  const { pairSignals } = await import('../src/signals.js');
  {
    // Modelo v2: P/E barato, cociente bajo que revierte (ADF), cociente que cayó (momentum en contra) y tasa que subió más (tasas en contra) → favorece a A.
    const K = (fx, cpi, pol) => ({ kpis: [{ key: 'fx', trend: { m3: fx } }, { key: 'cpi', trend: { m3: cpi } }, { key: 'policy', trend: { m3: pol } }] });
    const A = { id: 'br', name: 'Brasil', ...K(-4, -80, 50) }, B = { id: 'mx', name: 'México', ...K(3, 40, -25) };
    const P = (mr) => ({ win: { y5: { z: -1.8 } }, stats: { z: -1.8, pctile: 2, chg13: -6, aboveMa26: false }, meanReversion: { stationary: mr, halfLife: 20 },
      pe: { last: 0.7, win: { y10: { ok: true, z: -1.5, mean: 0.8, pctile: 5, years: 10 } } } });
    const sig = pairSignals(A, B, P(true));
    assert.equal(sig.verdict.kind, 'strong', `señal contundente (${sig.total})`); assert.equal(sig.verdict.fav.id, 'br');
    assert.equal(sig.factors.find((x) => x.key === 'rev').w, 30, 'reversión con peso si el cociente revierte');
    assert.equal(pairSignals(A, B, P(false)).factors.find((x) => x.key === 'rev').w, 0, 'reversión sin peso si no pasa el ADF');
    assert.ok(sig.factors.find((x) => x.key === 'mom').score > 0 && sig.factors.find((x) => x.key === 'mom').contrarian, 'momentum en contra: el que cayó favorece');
    assert.ok(sig.factors.filter((x) => x.info).every((x) => ['fx', 'cpi'].includes(x.key)), 'moneda e inflación solo informativos');
    const neu = pairSignals(A, B, { stats: { z: 1.5, pctile: 95, chg13: 8, aboveMa26: true } });
    assert.ok(neu.verdict.kind !== 'strong', 'con pocas señales no es contundente');
    const { hedgeRatio, meanReversion } = await import('../api/_lib/backtest.js');
    const days = (f) => Array.from({ length: 800 }, (_, i) => ({ d: new Date(Date.UTC(2023, 0, 2) + i * 864e5).toISOString().slice(0, 10), v: f(i) }));
    const hb = days((i) => 100 * Math.exp(0.01 * Math.sin(i / 3) + 0.0003 * i));
    const ha = days((i) => 50 * Math.exp(2 * 0.01 * Math.sin(i / 3) + 0.0006 * i));
    const h = hedgeRatio(ha, hb);
    assert.ok(h && Math.abs(h.beta - 2) < 0.15 && h.corr > 0.95, `beta 2 (${h?.beta})`);
    // AR(1) con φ = 0,8 y ruido pseudoaleatorio fijo (LCG): revierte a la media con vida media ln 0,5 / ln 0,8 ≈ 3 semanas.
    let seed = 7, x = 0;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31) - 0.5;
    const st = meanReversion(Array.from({ length: 261 }, () => Math.exp((x = 0.8 * x + 0.05 * rnd()))));
    assert.ok(st.stationary && st.halfLife > 1 && st.halfLife < 8, `serie AR(1): revierte (vida media ${st.halfLife})`);
    assert.ok(!meanReversion(Array.from({ length: 261 }, (_, i) => Math.exp(0.01 * i))).stationary, 'serie con tendencia: no revierte');
  }
  console.log('✓ Comparar: cociente, velas y señales');
}
// Valuación relativa: z por ventana, calidad del P/E, P/E relativo, tendencia y "caída por ganancias".
{
  const { zStats, windowQuality, relativePe, trendOf } = await import('../api/_lib/relval.js');
  const mon = (n, f) => Array.from({ length: n }, (_, i) => { const d = new Date(Date.UTC(2016, 11 + i, 1)); return { d: d.toISOString().slice(0, 10), v: f(i) }; });
  const st = zStats(mon(121, (i) => (i < 120 ? 1 + (i % 2) * 0.2 : 0.8)), 10);
  assert.ok(st && st.z < -1.5 && st.years === 10, 'z de 10 años');
  assert.equal(zStats(mon(40, () => 1), 10), null, 'sin historia suficiente no hay z');
  const W = (etf, f) => ({ etf, pe: f(240), date: '2026-11-25', history: mon(241, f) });
  assert.ok(windowQuality(W('EWZ', (i) => 10 + Math.sin(i)), 10).ok, 'serie sin repeticiones pasa');
  assert.ok(!windowQuality(W('EWZ', (i) => 10 + Math.floor(i / 3)), 10).ok, 'serie con meses repetidos no pasa');
  assert.ok(!windowQuality(W('INDA', (i) => 10 + Math.sin(i)), 20).ok, 'ventana anterior al lanzamiento no pasa');
  const pe = relativePe(W('EWZ', (i) => 8 + Math.sin(i / 5)), W('EWW', (i) => 14 + Math.cos(i / 7)));
  assert.ok(pe.win.y10?.ok && pe.win.y3?.ok && Math.abs(pe.last - pe.peA / pe.peB) < 1e-12, 'P/E relativo con el P/E diario al final');
  const up = trendOf(Array.from({ length: 520 }, (_, i) => ({ d: new Date(Date.UTC(2016, 10, 28) + i * 7 * 864e5).toISOString().slice(0, 10), v: Math.exp(0.1 * i / 52) })), 10);
  assert.ok(up.trending && Math.abs(up.perYear - 10.5) < 0.2, `tendencia de 10% anual (${up.perYear})`);
  const { pairSignals } = await import('../src/signals.js');
  const K = () => ({ kpis: [] });
  const sig = pairSignals({ id: 'br', name: 'Brasil', ...K() }, { id: 'mx', name: 'México', ...K() },
    { win: { y5: { z: -1.9 } }, stats: { z: -1.9, chg13: -10, aboveMa26: false }, pe: { last: 0.84, win: { y10: { ok: true, z: 0.5, mean: 0.75, pctile: 70, years: 10 } } } });
  assert.equal(sig.earningsDriven, 'a', 'precio barato pero P/E no: caída por ganancias');
  assert.ok(sig.factors.find((x) => x.key === 'val').score < 0, 'la valuación relativa usa el P/E');
  console.log('✓ valuación relativa: z, calidad, P/E relativo, tendencia y caída por ganancias');
}
{
  // Inflación: fuentes nacionales más nuevas que el BIS y nota del IPC de EE.UU. sin variación a 12 meses.
  const { parseIneiText, parseIneiList } = await import('../api/_lib/inei.js');
  const txt = 'en el presente mes varió en 1,08%, ... La tasa anual, correspondiente a los últimos doce meses, muestra una variación de 5,86% para el indicador Nacional y de 6,27% para el de Lima Metropolitana. Índice de Precios Noviembre Ene. - Nov.26 Dic.25 - Nov.26 Al Consumidor';
  const ie = parseIneiText(txt.replace('en el presente mes', 'Lima Metropolitana, en el presente mes'));
  assert.deepEqual(ie, { month: '2026-11', nacional: 5.86, lima: 6.27, limaM: 1.08 });
  assert.equal(parseIneiText(txt.replace(/Nov\.26 Dic\.25 - Nov\.26/, 'Set.26 Oct.25 - Set.26')).month, '2026-09', 'setiembre');
  assert.throws(() => parseIneiText('sin datos'), /doce meses/);
  assert.match(parseIneiList('<a href="/institucion/inei/informes-publicaciones/1-tupa">x</a><a href="/institucion/inei/informes-publicaciones/88-informe-de-precios-n-12">y</a>'), /88-informe-de-precios/);
  const { parseStatCpi } = await import('../api/_lib/sources/jp.js');
  const jp = parseStatCpi('Group/Item,All items\n202509,100.078,1\n202510,100.708,1\n202609,102.228,1\n202610,103.052,1\n');
  assert.deepEqual(jp.map((p) => p.d), ['2026-09-01', '2026-10-01']);
  assert.ok(Math.abs(jp[1].v - 2.3275) < 1e-3, 'Japón oct-26 = 2,33%');
  const { parseOecdCsv } = await import('../api/_lib/oecd.js');
  assert.deepEqual(parseOecdCsv('A,TIME_PERIOD,OBS_VALUE\nX,2026-10,6.09\n'), [{ d: '2026-10-01', v: 6.09 }]);
  const { splice } = await import('../api/_lib/util.js');
  assert.deepEqual(splice([{ d: '2026-08-01', v: 1 }, { d: '2026-09-01', v: 2 }], [{ d: '2026-09-01', v: 3 }]).map((p) => p.v), [1, 3]);
  const { cpiGapNote } = await import('../api/_lib/sources/us.js');
  assert.match(cpiGapNote([{ d: '2026-10-01', v: 1 }], [{ d: '2026-09-01', v: 3 }]), /2026-10/);
  assert.equal(cpiGapNote([{ d: '2026-10-01', v: 1 }], [{ d: '2026-10-01', v: 3 }]), undefined);
  const { crossCheckPe } = await import('../api/_lib/relval.js');
  const rel = { peA: 23.1, peB: 8.05, etfA: 'INDA', etfB: 'EPU', win: { y3: { z: 2.6, ok: true }, y10: { z: 2.8, ok: true } } };
  const cc = crossCheckPe(rel, { a: { ticker: 'INDA', pe: 24 }, b: { ticker: 'EPU', pe: 13.6 } });
  assert.equal(cc.crossCheck.ok, false, 'EPU de worldperatio 41% abajo de iShares');
  assert.equal(cc.win.y3.ok, false); assert.equal(cc.win.y10.ok, false);
  assert.ok(Math.abs(cc.crossCheck.isharesRel - 24 / 13.6) < 1e-9);
  assert.equal(crossCheckPe(rel, { a: { pe: 22 }, b: { pe: 8.5 } }).win.y3.ok, true, 'dentro del 30%: pasa');
  assert.equal(crossCheckPe(rel, {}).win.y3.ok, true, 'sin iShares no se controla');
  const { pairSignals } = await import('../src/signals.js');
  const sg = pairSignals({ id: 'in', name: 'India', kpis: [] }, { id: 'pe', name: 'Perú', kpis: [] },
    { pe: cc, win: { y5: { z: -1.48 } }, stats: { z: -1.48, chg13: 26.8 }, meanReversion: { stationary: false } });
  const vf = sg.factors.find((x) => x.key === 'val');
  assert.ok(vf.bad && vf.w === 0, 'P/E malo: informativo, fuera de la conclusión');
  assert.match(sg.factors.find((x) => x.key === 'mom').detail, /largo plazo es al revés.*a favor de India/);
  console.log('✓ inflación: INEI (Perú), Oficina de Estadística (Japón), OCDE (India) y nota del IPC de EE.UU.');
}
{
  // Informes diario y semanal (plantillas) con los payloads de prueba.
  const R = await import('../api/_lib/report.js');
  assert.equal(R.fmtChg(0.04, '%'), '0,0%', 'sin signo si redondea a cero');
  assert.equal(R.fmtChg(-12.6, 'pb'), '−13 pb');
  assert.equal(R.fmt(-1234.5, 1), '−1.234,5');
  assert.equal(R.prevBizDay('2026-12-14'), '2026-12-11', 'lunes → viernes');
  assert.equal(R.arDate('2026-12-17T02:00:00Z'), '2026-12-16', 'hora de Buenos Aires');
  const { prevFriday } = await import('../api/_lib/util.js');
  assert.equal(prevFriday('2026-12-17'), '2026-12-11', 'jueves → viernes de la semana pasada');
  assert.equal(prevFriday('2026-12-18'), '2026-12-11', 'viernes → viernes anterior');
  assert.equal(prevFriday('2026-12-14'), '2026-12-11', 'lunes → viernes anterior');
  assert.equal(prevFriday('2026-12-19'), '2026-12-18', 'sábado → ese viernes');
  const now = new Date();
  const futures = R.FUTURES.map((f, i) => ({ ...f, last: 100 + i, prev: 99 + i, time: now.toISOString() }));
  const inputs = { world: out.world, news: out.news, cal: out.cal, mkt: out.mkt, usd: out.usd, futures, now };
  const d = R.buildDaily(inputs);
  const open = d.sections.find((x) => x.id === 'open');
  if (!open || !open.groups.find((g) => g.title.startsWith('Futuros'))?.rows.length) problems2('informe diario: sin futuros');
  if (!d.sections.find((x) => x.id === 'agenda')) problems2('informe diario: sin agenda');
  if (!/Futuros del S&P \+1,0%/.test(d.headline)) problems2(`informe diario: titular ${d.headline}`);
  if (!d.text.startsWith('*Informe diario')) problems2('informe diario: texto');
  if (d.missing.length) problems2(`informe diario: faltan ${d.missing.join(', ')}`);
  // Sin fuentes: no se rompe y anota lo que falta.
  const empty = R.buildDaily({ now });
  assert.ok(empty.missing.includes('futuros') && empty.sections.length === 1, 'informe vacío: solo agenda');
  const prevDaily = { ...d, date: R.arDate(new Date(now - 8 * 864e5).toISOString()), snap: { ...d.snap, mkt: { ...d.snap.mkt, hy: (d.snap.mkt.hy ?? 300) - 20 }, gauge: 40 } };
  const w = R.buildWeekly({ ...inputs, dailies: [prevDaily, d] });
  const moves = w.sections.find((x) => x.id === 'moves');
  if (!moves?.groups.find((g) => g.title === 'Índices')?.rows.every((r) => r.chg != null)) problems2('informe semanal: índices sin variación de 7 días');
  const cond = w.sections.find((x) => x.id === 'conditions');
  const hyRow = cond.groups[0].rows.find((r) => r.code === 'hy');
  if (out.mkt?.credit?.length && (hyRow.chg == null || !hyRow.inv)) problems2('informe semanal: cambio del high yield contra el viernes (y en rojo si sube)');
  if (!moves.groups.find((g) => g.title.startsWith('Riesgo soberano'))?.rows.every((r) => r.inv)) problems2('informe semanal: EMBI sin colores invertidos');
  assert.equal(w.from, prevFriday(R.arDate(now.toISOString())), 'semanal: base en el viernes anterior');
  if (!w.sections.find((x) => x.id === 'next')) problems2('informe semanal: sin semana próxima');
  // Titulares repetidos: misma decisión de tasa del mismo banco central, redactada distinto, cuenta una vez.
  const t = now.toISOString();
  const nw = { items: [
    { title: 'ECB raises interest rates and inflation forecasts', impact: 'high', impactWhy: ['Tasa de interés'], time: t, source: 'A' },
    { title: 'European Central Bank raises rates by a quarter point', impact: 'high', impactWhy: ['Tasa de interés'], time: t, source: 'B', also: [{ source: 'C' }] },
    { title: 'A cuánto cotiza el dólar blue hoy, jueves', impact: 'high', impactWhy: ['En 3 medios'], time: t, source: 'D' },
  ] };
  const dn = R.buildDaily({ news: nw, now }).sections.find((x) => x.id === 'news');
  assert.equal(dn.items.length, 1, 'BCE una sola vez y sin la cotización del dólar');
  assert.equal(dn.items[0].nsrc, 2);
  out.rep = { id: 'rep', name: 'Informes', index: [{ kind: 'daily', date: d.date, title: d.title, headline: d.headline }, { kind: 'weekly', date: w.date, title: w.title, headline: w.headline }], daily: d, weekly: w, errors: [], mock: true };
  console.log(`✓ informes: diario (${d.sections.length} secciones) y semanal (${w.sections.length})`);
}
{
  // EDGAR: últimos 12 meses, acciones, ratios y forward de Yahoo.
  const E = await import('../api/_lib/edgar.js');
  const fact = (start, end, val, form = '10-Q', filed = end) => ({ start, end, val, form, filed });
  // Año fiscal calendario; dato al 3er trimestre: TTM = 2025 + 9M 2026 − 9M 2025.
  const rev = [fact('2025-01-01', '2025-12-31', 400, '10-K', '2026-02-01'), fact('2025-01-01', '2025-09-30', 290), fact('2026-01-01', '2026-09-30', 330), fact('2026-07-01', '2026-09-30', 115)];
  assert.equal(E.ttmOf(rev).val, 440, 'TTM con acumulado del año');
  const q = [['2025-10-01', '2025-12-31', 10], ['2026-01-01', '2026-03-31', 11], ['2026-04-01', '2026-06-30', 12], ['2026-07-01', '2026-09-30', 13]].map(([a, b, v]) => fact(a, b, v));
  assert.equal(E.ttmOf(q).val, 46, 'TTM con 4 trimestres');
  const scale = (k) => rev.map((f) => ({ ...f, val: f.val / k }));
  const facts = { facts: {
    'us-gaap': {
      Revenues: { units: { USD: rev } }, NetIncomeLoss: { units: { USD: scale(10) } },
      OperatingIncomeLoss: { units: { USD: scale(5) } }, DepreciationAndAmortization: { units: { USD: scale(20) } },
      CashAndCashEquivalentsAtCarryingValue: { units: { USD: [{ end: '2026-09-30', val: 50, form: '10-Q', filed: '2026-10-30' }] } },
      LongTermDebt: { units: { USD: [{ end: '2026-09-30', val: 80, form: '10-Q', filed: '2026-10-30' }] } },
    },
    dei: { EntityCommonStockSharesOutstanding: { units: { shares: [{ end: '2026-10-20', val: 6, form: '10-Q', filed: '2026-10-30' }, { end: '2026-10-20', val: 4, form: '10-Q', filed: '2026-10-30' }] } } },
  } };
  const f = E.fundamentals(facts);
  assert.equal(f.revenue, 440); assert.equal(f.netIncome, 44); assert.equal(f.ebitda, 88 + 22); assert.equal(f.shares, 10, 'suma de clases');
  const r = E.ratios({ price: 44, f, fwd: { eps: 5.5, revenue: 500 }, sic: '3571' });
  assert.equal(r.mcap, 440); assert.equal(r.pe, 10); assert.equal(r.ps, 1); assert.equal(r.peFwd, 8); assert.equal(+r.psFwd.toFixed(3), 0.88);
  assert.equal(+r.evEbitda.toFixed(3), +((440 + 80 - 50) / 110).toFixed(3), 'EV/EBITDA');
  assert.equal(E.ratios({ price: 44, f, sic: '6021' }).evEbitda, null, 'banco sin EV/EBITDA');
  assert.ok(E.ratios({ price: 44, f, sic: '6798' }).evEbitda != null, 'REIT con EV/EBITDA');
  assert.equal(E.ratios({ price: 44, f: { ...f, netIncome: -5 }, sic: '3571' }).pe, null, 'pérdida → sin P/E');
  assert.equal(E.ratios({ price: 44, f, sic: '3571', marketCap: 880 }).pe, 20, 'capitalización de Yahoo');
  const fw = E.forwardNtm([{ period: '0y', endDate: '2027-06-30', eps: 4, revenue: 100 }, { period: '+1y', endDate: '2028-06-30', eps: 6, revenue: 120 }], new Date('2026-12-30T00:00:00Z'));
  assert.ok(Math.abs(fw.eps - 5) < 0.02 && Math.abs(fw.revenue - 110) < 0.2, 'forward ponderado');
  const H = E.parseHoldings([['Fund Name:', 'The Technology Select Sector SPDR® Fund'], ['Ticker Symbol:', 'XLK'], ['Holdings:', 'As of 29-Dec-2026'], [],
    ['Name', 'Ticker', 'Identifier', 'SEDOL', 'Weight', 'Sector', 'Shares Held', 'Local Currency'],
    ['MICROSOFT CORP', 'MSFT', 'x', 'x', '11.3', '-', '1', 'USD'], ['APPLE INC', 'AAPL', 'x', 'x', '16.4', '-', '1', 'USD'],
    ['US DOLLAR', '-', '', '', '0.1', '-', '1', 'USD'], ['BERKSHIRE HATHAWAY INC CL B', 'BRK.B', 'x', 'x', '2', '-', '1', 'USD']]);
  assert.equal(H.asOf, '2026-12-29'); assert.deepEqual(H.items.map((x) => x.ticker), ['AAPL', 'MSFT', 'BRK.B'], 'tenencias por peso, sin caja');
  assert.equal(E.median([3, 1, null, 2]), 2);
  console.log('✓ EDGAR: TTM, acciones, ratios, forward y tenencias');
}
fs.writeFileSync(new URL('../src/mock-data.json', import.meta.url), JSON.stringify(out));
if (fails) process.exit(1);
console.log('OK – src/mock-data.json actualizado');
