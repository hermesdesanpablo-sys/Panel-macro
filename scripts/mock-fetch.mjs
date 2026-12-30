// fetch falso que imita el FORMATO de cada API con datos sintéticos.
// Sirve para testear los parsers sin red y para generar datos de ejemplo de la UI.
// Los valores NO son reales.

const DAY = 864e5;
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5);
const iso = (t) => new Date(t).toISOString().slice(0, 10);

function walk(start, n, vol, freq = 'D', level = start) {
  const out = [];
  let v = level;
  const now = Date.now();
  for (let i = n; i >= 0; i--) {
    const t = freq === 'M' ? Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth() - i - 1, 1) : now - i * DAY;
    if (freq === 'D' && [0, 6].includes(new Date(t).getUTCDay())) continue;
    v = v * (1 + rnd() * vol);
    out.push({ d: iso(t), v });
  }
  return out;
}
function steps(levels, n) {
  const out = [];
  const now = Date.now();
  for (let i = n; i >= 0; i--) {
    const t = now - i * DAY;
    if ([0, 6].includes(new Date(t).getUTCDay())) continue;
    out.push({ d: iso(t), v: levels[Math.min(levels.length - 1, Math.floor(((n - i) / n) * levels.length))] });
  }
  return out;
}
function index(level, n, yoy) {
  const out = [];
  const now = new Date();
  for (let i = n; i >= 0; i--) {
    const t = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i - 1, 1);
    out.push({ d: iso(t), v: level * Math.pow(1 + yoy / 100, (n - i) / 12) * (1 + rnd() * 0.002) });
  }
  return out;
}
const dmy = (d) => d.split('-').reverse().join('/');
const json = (o) => new Response(JSON.stringify(o), { status: 200, headers: { 'Content-Type': 'application/json' } });
const text = (s) => new Response(s, { status: 200 });

// niveles plausibles por serie (ilustrativos)
const SGS = {
  432: () => steps([15, 15, 14.5, 14, 13.75], 730),
  13522: () => walk(5, 36, 0.03, 'M', 4.6),
  433: () => walk(0.3, 12, 0.3, 'M', 0.3),
  7478: () => walk(0.3, 12, 0.3, 'M', 0.3),
  1: () => walk(5.5, 400, 0.006),
  13621: () => walk(350000, 400, 0.002),
  24369: () => walk(6, 24, 0.02, 'M', 5.8),
  1178: () => steps([14.9, 13.65], 400),
};
const FRED = {
  ...Object.fromEntries(['DGS1MO', 'DGS3MO', 'DGS6MO', 'DGS1', 'DGS3', 'DGS5', 'DGS7', 'DGS20', 'DGS30'].map((id, i) => [id, () => walk(3.6 + i * 0.12, 20, 0.004)])),
  DFEDTARU: () => steps([4.5, 4.25, 4.0, 3.75], 1100),
  // Condiciones de mercado (?c=mkt): spreads ICE BofA (3 años en FRED), Baa, índices de condiciones financieras, prima por plazo.
  ...Object.fromEntries([['BAMLH0A0HYM2', 3.2], ['BAMLH0A3HYC', 9], ['BAMLC0A0CM', 0.9], ['BAMLC0A4CBBB', 1.1], ['BAMLEMCBPIOAS', 1.8], ['BAMLEMHBHYCRPIOAS', 3.8]]
    .map(([id, lv]) => [id, () => walk(lv, 1100, 0.01)])),
  BAA10Y: () => walk(1.8, 3000, 0.005),
  ...Object.fromEntries([['SOFR', 4.14], ['SOFR99', 4.22], ['EFFR', 4.14], ['IORB', 4.15], ['DCPF3M', 4.38], ['DTB3', 4.26], ['RPONTTLD', 0.01], ['RRPONTSYD', 50]]
    .map(([id, lv]) => [id, () => walk(lv, 1200, 0.002)])),
  WRESBAL: () => walk(3000000, 400, 0.01),
  WTREGEN: () => walk(850000, 400, 0.01),
  ...Object.fromEntries([['NFCI', -0.4], ['ANFCI', -0.4], ['STLFSI4', -0.5], ['THREEFYTP10', 0.6], ['DFII10', 2], ['T10YIE', 2.2]].map(([id, lv]) => [id, () => walk(lv, 3000, 0.002)])),
  // India (OCDE vía FRED, mensuales).
  IRSTCI01INM156N: () => walk(5.4, 36, 0.01, 'M'),
  INDIR3TIB01STM: () => walk(5.7, 36, 0.01, 'M'),
  INDIRLTLT01STM: () => walk(6.5, 36, 0.005, 'M'),
  DFEDTARL: () => steps([4.25, 4.0, 3.75, 3.5], 1100),
  EFFR: () => steps([3.83, 3.64], 400),
  CPIAUCSL: () => index(300, 40, 2.9),
  RSAFS: () => index(700000, 40, 3),
  CPILFESL: () => index(310, 40, 3.0),
  PCEPILFE: () => index(120, 40, 2.7),
  DGS2: () => walk(3.6, 400, 0.01),
  DGS10: () => walk(4.2, 400, 0.008),
  T5YIE: () => walk(2.4, 400, 0.01),
  EXPINF1YR: () => walk(2.6, 30, 0.02, 'M'),
  UNRATE: () => walk(4.3, 26, 0.02, 'M'),
};
const ECB = {
  DFR: () => steps([2.25, 2.0, 2.0, 2.25], 1100),
  '000000': () => walk(2.2, 36, 0.05, 'M'),
  XEF000: () => walk(2.4, 36, 0.03, 'M'),
  'SP00.A': () => walk(1.14, 400, 0.004),
  EU000A2X2A25: () => walk(1.92, 120, 0.002),
  SR_2Y: () => walk(2.1, 400, 0.01),
  SR_10Y: () => walk(2.8, 400, 0.008),
  UNEHRT: () => walk(6.3, 26, 0.01, 'M'),
  'LT.Q.AVG': () => [['2024-Q1', 2.0], ['2024-Q2', 2.0], ['2024-Q3', 2.0], ['2024-Q4', 2.02], ['2025-Q1', 2.0], ['2025-Q2', 2.03], ['2025-Q3', 2.02], ['2025-Q4', 2.05], ['2026-Q1', 2.04], ['2026-Q2', 2.06], ['2026-Q3', 2.08]].map(([d, v]) => ({ d, v })),
};
const SIE = {
  SP30577: () => walk(0.3, 26, 0.2, 'M', 0.1),
  SF61745: () => steps([7.0, 6.75, 6.5, 6.25], 1100),
  SF43718: () => walk(18.5, 1100, 0.005),
  SF43936: () => walk(6.3, 1100, 0.004),
  SF43783: () => walk(6.5, 1100, 0.003),
  SP30578: () => walk(3.8, 36, 0.04, 'M'),
  SF43883: () => walk(8.0, 30, 0.02, 'M'),
  SF44071: () => walk(9.2, 30, 0.02, 'M'),
};
// Encuesta Banxico (mensual): cualquier SR… devuelve una serie mensual plausible.
const SIE_SURVEY_LEVEL = (id) => (['SR14770', 'SR14777'].includes(id) ? 18.5 : ['SR14448', 'SR14455'].includes(id) ? 1.5 : /^SR14(6|7)/.test(id) ? 6.5 : 3.8);
const VALET = {
  V39079: () => steps([2.75, 2.5, 2.25], 1100),
  'AVG.INTWO': () => walk(2.24, 120, 0.001),
  FXUSDCAD: () => walk(1.38, 400, 0.003),
  'BD.CDN.2YR.DQ.YLD': () => walk(2.6, 400, 0.01),
  'BD.CDN.10YR.DQ.YLD': () => walk(3.3, 400, 0.008),
  V41690973: () => index(160, 50, 2.2),
  CPI_TRIM: () => walk(2.8, 36, 0.03, 'M'),
  CPI_MEDIAN: () => walk(2.9, 36, 0.03, 'M'),
  'BD.CDN.LONG.DQ.YLD': () => walk(3.9, 400, 0.006),
  'BD.CDN.RRB.DQ.YLD': () => walk(1.8, 400, 0.008),
};
const YLEVEL = { EWZ: 30, '^BVSP': 150000, EUSA: 110, '^GSPC': 6700, EZU: 58, '^STOXX50E': 5600, EWW: 64, '^MXX': 62000, EWC: 48, '^GSPTSE': 30000, ACWI: 140, URTH: 180, EEM: 52, ILF: 30, '^N225': 48000, '^VIX': 17, '^TNX': 4.2, '^IRX': 3.6, 'DX-Y.NYB': 99, 'EURUSD=X': 1.15, 'BRL=X': 5.4, 'MXN=X': 18.4, 'CAD=X': 1.39, 'BZ=F': 64, 'GC=F': 4000, 'HG=F': 5, 'ZS=F': 1100, COLO: 27, 'ICOLCAP.CL': 15000, 'COP=X': 3900, EWJ: 80, 'JPY=X': 150, ECH: 30, ARGT: 70 };

/** XLSX mínimo (ZIP sin compresión) con una hoja y textos compartidos, para imitar planillas reales. */
/** xlsx mínimo (sin compresión). Acepta varias hojas: mockXlsx(hoja1, hoja2, …), cada una un array de filas, o { name, rows }
 *  para hojas con nombre (agrega workbook.xml y sus relaciones, como las planillas reales). */
function mockXlsx(...input) {
  const named = input.every((x) => x && !Array.isArray(x) && x.rows);
  const sheets = input.map((x) => (Array.isArray(x) ? x : x.rows));
  const strings = [];
  const si = (t) => { let k = strings.indexOf(t); if (k < 0) { strings.push(t); k = strings.length - 1; } return k; };
  const col = (i) => (i >= 26 ? String.fromCharCode(64 + Math.floor(i / 26)) : '') + String.fromCharCode(65 + (i % 26));
  const sheetXml = (rows) => '<worksheet><sheetData>' + rows.map((r, ri) => `<row r="${ri + 1}">` + r.map((v, ci) =>
    /^-?\d+(\.\d+)?$/.test(v) ? `<c r="${col(ci)}${ri + 1}"><v>${v}</v></c>` : `<c r="${col(ci)}${ri + 1}" t="s"><v>${si(v)}</v></c>`).join('') + '</row>').join('') + '</sheetData></worksheet>';
  const xmls = sheets.map(sheetXml);
  const sst = '<sst>' + strings.map((t) => `<si><t>${t}</t></si>`).join('') + '</sst>';
  const book = named ? [
    ['xl/workbook.xml', '<workbook><sheets>' + input.map((x, i) => `<sheet name="${x.name}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') + '</sheets></workbook>'],
    ['xl/_rels/workbook.xml.rels', '<Relationships>' + input.map((x, i) => `<Relationship Id="rId${i + 1}" Type="worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') + '</Relationships>'],
  ] : [];
  const files = [...xmls.map((x, i) => [`xl/worksheets/sheet${i + 1}.xml`, x]), ['xl/sharedStrings.xml', sst], ...book].map(([n, c]) => [Buffer.from(n), Buffer.from(c)]);
  const parts = [], central = [];
  let off = 0;
  for (const [name, data] of files) {
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(name.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(name.length, 28); ch.writeUInt32LE(off, 42);
    parts.push(lh, name, data); central.push(ch, name);
    off += 30 + name.length + data.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, cd, end]);
}

/** PDF mínimo válido (Helvetica, texto sin comprimir), una línea por renglón. */
function mockPdf(lines) {
  const esc = (x) => x.replace(/[—–]/g, '-').replace(/([()\\])/g, '\\$1');
  const content = `BT /F1 10 Tf 14 TL 40 760 Td ${lines.map((l) => `(${esc(l)}) Tj T*`).join(' ')} ET`;
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let pdf = '%PDF-1.4\n';
  const off = objs.map((o, i) => { const at = pdf.length; pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; return at; });
  const xref = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${off.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new Response(Buffer.from(pdf, 'latin1'), { status: 200, headers: { 'content-type': 'application/pdf' } });
}

export async function mockFetch(input, init = {}) {
  const url = new URL(typeof input === 'string' ? input : input.url);
  const u = url.toString();

  // Rama data: foto de tenencias de ETF (formato de scripts/holdings.mjs, números sintéticos).
  if (url.host === 'raw.githubusercontent.com' && u.endsWith('/holdings/latest.json')) return json(mockHoldings());

  // Noticias: RSS sintético por fuente (horas relativas a ahora). FinancialJuice "no responde" para probar fuentes caídas.
  const NEWS_HOSTS = ['feeds.bloomberg.com', 'feeds.content.dowjones.io', 'www.federalreserve.gov', 'www.ecb.europa.eu', 'news.google.com', 'www.financialjuice.com'];
  if (NEWS_HOSTS.includes(url.host)) {
    if (url.host === 'www.financialjuice.com') return new Response('Too Many Requests', { status: 429 });
    const t = (min) => new Date(Date.now() - min * 60e3).toUTCString();
    const item = (title, min, desc = '') => `<item><title><![CDATA[${title}]]></title><link>https://example.com/${encodeURIComponent(title).slice(0, 40)}</link>`
      + `<pubDate>${t(min)}</pubDate><description><![CDATA[${desc}]]></description></item>`;
    const rss = (...items) => text(`<?xml version="1.0"?><rss version="2.0"><channel><title>Mock</title>${items.join('')}</channel></rss>`);
    const k = url.host === 'news.google.com' ? (u.includes('hl=es') ? 'gn-es' : 'gn-en') : url.host === 'feeds.bloomberg.com' ? url.pathname.split('/')[1] : url.host === 'feeds.content.dowjones.io' ? url.pathname.split('/').pop() : url.host;
    const ITEMS = {
      markets: [item('Treasury Yields Climb as Traders Pare Fed Rate-Cut Bets', 4, 'Two-year yields rose after strong US payrolls data.'), item('Emerging-market bonds rally as dollar weakens', 75)],
      economics: [item('Brazil inflation slows more than expected, boosting Selic cut bets', 12), item('Japan Exports Rise for Third Month as Yen Stays Weak', 300)],
      politics: [item('Milei Seeks Congress Support for Budget Ahead of Bond Payments', 30), item('Treasury Yields Climb as Traders Pare Fed Rate-Cut Bets', 6)],
      RSSMarketsMain: [item('Stocks Edge Higher on Wall Street; Nasdaq Leads', 8)],
      RSSWorldNews: [item('China Steps Up Stimulus as Property Slump Drags On', 95)],
      mw_topstories: [item('Oil prices slip as OPEC+ weighs output increase', 20), item('Old headline outside the window', 60 * 60)],
      'www.federalreserve.gov': [item('Federal Reserve Board announces approval of application', 200)],
      'www.ecb.europa.eu': [item('Monetary policy statement by Christine Lagarde', 400)],
      'gn-es': [item('El riesgo país de Argentina cae a mínimos del año - Ámbito', 15), item('Banxico recorta la tasa de interés en 25 puntos básicos - El Economista', 45)],
      'gn-en': [item('Chile peso gains as copper rallies - Reuters', 50)],
    };
    return rss(...(ITEMS[k] || []));
  }
  // BanRep Suameca: series por id (fechas en epoch ms de la medianoche de Bogotá), catálogo de encuestas y la planilla histórica de la EME.
  if (url.host === 'suameca.banrep.gov.co') {
    const bogota = (t) => Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()) + 5 * 3600e3; // 00:00 en Bogotá
    if (u.includes('consultaMenuXopcion') && url.searchParams.get('opcion') === 'ENCUESTAS') {
      return json([{ id: 10001, nombre: '1. Encuestas sobre expectativas económicas', menuHijos: [{ id: 100011, nombre: '1.1. Encuesta mensual de expectativas de analistas económicos (EME) <br><span>Periodicidad: Mensual</span>',
        listaDocumento: [{ id: 1132, idSerie: 17000, tipo: 'DATOS', descripcion: 'Serie histórica (disponible desde 2001)', nombreAdjunto: 'https://suameca.banrep.gov.co/archivos/encuestas/encuesta_mensual_analistas_economicos/series_historicas.xlsx' }] }] }]);
    }
    if (u.endsWith('/series_historicas.xlsx')) {
      // Una encuesta por mes (día 18), últimos 60 meses; valores en decimal, como la planilla real.
      const dates = Array.from({ length: 60 }, (_, k) => { const t = new Date(); return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() - 59 + k, 18)); }).filter((t) => t <= new Date());
      const serial = (t) => String(Math.round((t - Date.UTC(1899, 11, 30)) / DAY));
      const trio = (v) => [String(v), '0.002', String(v)]; // promedio, desvío, mediana
      const infl = [['Expectativa de inflación total'], ['Resultados históricos de la encuesta mensual de expectativas económicas'],
        ['', 'EXPECTATIVAS DE INFLACION MENSUAL', '', '', 'EXPECTATIVAS DE INFLACIÓN PARA DICIEMBRE PRESENTE AÑO', '', '', 'EXPECTATIVAS DE INFLACIÓN A DOCE MESES ', '', '', 'EXPECTATIVAS DE INFLACIÓN PARA DICIEMBRE DEL SIGUIENTE AÑO', '', '', 'EXPECTATIVAS DE INFLACIÓN A VEINTICUATRO MESES', '', ''],
        ['FECHA ENCUESTA', ...Array(5).fill(['PROMEDIO', 'DESVIACIÓN ESTÁNDAR', 'MEDIANA']).flat()],
        ...dates.map((t, i) => [serial(t), ...trio(0.0029), ...trio(0.0679), ...trio(+(0.06 - i * 0.0001).toFixed(4)), ...trio(0.0526), ...trio(0.0402)])];
      const trm = [['Expectativa de la tasa representativa del mercado (TRM), pesos por dólar'], ['Resultados históricos'], ['Nota 1: …'],
        ['', 'Fin de mes', '', '', 'Fin de año', '', '', ' + 12  meses*', '', '', 'Fin del siguiente año', '', '', '+ 24 meses', '', ''],
        ['FECHA ENCUESTA', ...Array(5).fill(['Media', 'Desv. Estandar', 'Mediana']).flat()],
        ...dates.map((t) => [serial(t), ...trio(3290), ...trio(3300), ...trio(3415.5), ...trio(3445), ...trio(3500)])];
      const tpm = [['Expectativa de la tasa de política monetaria'], ['Resultados históricos'], ['Nota 1: t hace referencia al mes en el que se hace la encuesta'],
        ['', ...Array.from({ length: 25 }, (_, k) => [k === 0 ? 't' : `t+${k} ${k === 1 ? 'mes' : 'meses'}`, '', '']).flat()],
        ['FECHA ENCUESTA', ...Array(25).fill(['Media', 'Desv. Estandar', 'Mediana']).flat()],
        ...dates.map((t) => [serial(t), ...Array.from({ length: 25 }, (_, k) => trio(+(0.1225 - k * 0.0013).toFixed(4))).flat()])];
      const buf = mockXlsx({ name: 'INFLACION_TOTAL', rows: infl }, { name: 'INFLACION_SIN_ALIMENTOS', rows: [['(no se usa)']] }, { name: 'TRM', rows: trm }, { name: 'TASA DE INTERVENCION BR', rows: tpm });
      return new Response(buf, { status: 200, headers: { 'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' } });
    }
    const id = Number(url.searchParams.get('idSerie'));
    // [nombre, nivel, frecuencia]: D diaria (hábiles), M fin de mes, A 31-dic. 59 = tasa de política (escalón), 850 = UVR (crece 0,5% por mes).
    const S = { 59: ['Tasa de política monetaria', 12.25, 'D'], 241: ['IBR overnight, nominal', 11.42, 'D'], 243: ['IBR a 3 meses, nominal', 11.67, 'D'],
      15270: ['Inflación total anual', 6.3, 'M'], 853: ['Meta de inflación', 3, 'A'], 850: ['Unidad de Valor Real (UVR)', 400, 'U'], 1: ['Tasa Representativa del Mercado (TRM)', 3630, 'D'],
      15272: ['Cero Cupón TES pesos - 1 año', 9.5, 'T'], 15273: ['Cero Cupón TES pesos - 5 años', 11, 'T'], 15274: ['Cero Cupón TES pesos - 10 años', 12, 'T'],
      15275: ['Cero Cupón TES UVR - 1 año', 5, 'T'], 15276: ['Cero Cupón TES UVR - 5 años', 6.9, 'T'], 15277: ['Cero Cupón TES UVR - 10 años', 7, 'T'] }[id];
    if (!S) return json([]);
    const [nombre, base, f] = S;
    const data = [];
    if (f === 'M' || f === 'A') {
      for (let k = 72; k >= 1; k--) { const t = new Date(); const e = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() - k + 1, 0)); if (f === 'M' || e.getUTCMonth() === 11) data.push([bogota(e), +(base + (f === 'M' ? Math.sin(k / 9) : 0)).toFixed(2)]); }
      if (f === 'A') data.push([bogota(new Date(Date.UTC(new Date().getUTCFullYear(), 11, 31))), base]); // la meta del año viene fechada el 31-dic
    } else {
      // T: curva cero cupón (hasta hace una semana); U: UVR diaria con ~1 mes de adelanto; D: hasta hoy (+2 días en la tasa de política, como la API).
      const [ini, fin] = f === 'T' ? [900, 7] : f === 'U' ? [1200, -30] : [900, id === 59 ? -2 : 0];
      for (let i = ini; i >= fin; i--) {
        const t = new Date(Date.now() - i * 864e5);
        if (f !== 'U' && id !== 59 && [0, 6].includes(t.getUTCDay())) continue;
        const v = f === 'U' ? base * 1.005 ** ((1200 - i) / 30.4) : id === 59 ? (i > 200 ? 9.25 : base) : base + Math.sin(i / 40);
        data.push([bogota(t), +v.toFixed(f === 'U' ? 4 : 3)]);
      }
    }
    return json([{ id, nombre, fechaUltimoCargue: '17 de noviembre de 2026', data }]);
  }
  // Tesoro de EE.UU.: cronograma tentativo (PDF), licitaciones anunciadas y resultados (TreasuryDirect).
  if (url.host === 'home.treasury.gov' && u.includes('Tentative-Auction-Schedule')) {
    const DW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const f = (n) => { const d = new Date(Date.now() + n * DAY); return `${DW[d.getUTCDay()]}, ${MN[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2, '0')}, ${d.getUTCFullYear()}`; };
    return mockPdf(['Tentative Auction Schedule of U.S. Treasury Securities', 'Security Type Announcement Date Auction Date Settlement Date Maturity Date',
      `2-Year NOTE ${f(-5)} ${f(-1)} ${f(6)} ${f(730)}`, `13-Week BILL ${f(-3)} ${f(1)} ${f(4)} ${f(95)}`,
      `5-Year NOTE ${f(-4)} ${f(1)} ${f(7)} ${f(1800)}`, `10-Year TIPS R T ${f(10)} ${f(15)} ${f(20)} ${f(3600)}`, `2-Year FRN R ${f(-4)} ${f(1)} ${f(4)} ${f(700)}`]);
  }
  if (url.host === 'www.treasurydirect.gov' && u.includes('/TA_WS/securities/')) {
    const d = (n) => `${iso(Date.now() + n * DAY)}T00:00:00`;
    if (u.includes('/upcoming')) return json([
      { securityType: 'Note', securityTerm: '5-Year', type: 'Note', floatingRate: 'No', competitiveAuctionCloseDate: d(1), competitiveAuctionCloseTime: '01:00 PM', offeringAmount: '70000000000' },
      { securityType: 'Note', securityTerm: '1-Year 11-Month', originalSecurityTerm: '2-Year', type: 'FRN', floatingRate: 'Yes', competitiveAuctionCloseDate: d(1), competitiveAuctionCloseTime: '11:30 AM', offeringAmount: '28000000000' },
      { securityType: 'Bill', securityTerm: '13-Week', type: 'Bill', competitiveAuctionCloseDate: d(1), offeringAmount: '90000000000' },
    ]);
    if (url.searchParams.get('type') === 'Note') return json([0, 1, 2, 3, 4, 5, 6, 7].map((k) => ({ securityType: 'Note', securityTerm: '2-Year', type: 'Note', floatingRate: 'No',
      auctionDate: d(-1 - 30 * k), offeringAmount: '69000000000', highYield: (4.7 - k / 100).toFixed(3), bidToCoverRatio: k === 7 ? '9.99' : (2.5 + k * 0.02).toFixed(2) })));
    if (url.searchParams.get('type')) return json([]);
    return json([{ securityType: 'Note', securityTerm: '2-Year', type: 'Note', floatingRate: 'No', auctionDate: d(-1), offeringAmount: '69000000000', highYield: '4.700', bidToCoverRatio: '2.65' }]);
  }
  // Polymarket (API Gamma): un evento "Fed Decision in <mes>?" para la próxima reunión del FOMC y uno ajeno que se ignora.
  // CFTC COT (Socrata): filas semanales (martes) desde la fecha pedida, para cada código de la consulta.
  if (url.host === 'publicreporting.cftc.gov') {
    const where = url.searchParams.get('$where') || '';
    const codes = [...where.matchAll(/'([0-9A-Z]{6})'/g)].map((m) => m[1]);
    const from = Date.parse(`${(where.match(/>='(\d{4}-\d{2}-\d{2})'/) || [])[1] || '2016-01-01'}T00:00:00Z`);
    const dis = url.pathname.includes('72hh-3qpy');
    const [L, S] = dis ? ['m_money_positions_long_all', 'm_money_positions_short_all'] : ['lev_money_positions_long', 'lev_money_positions_short'];
    const rows = [];
    codes.forEach((code, ci) => {
      let t = from + ((9 - new Date(from).getUTCDay()) % 7) * DAY; // primer martes
      for (let i = 0; t < Date.now(); i++, t += 7 * DAY) {
        const net = Math.sin(i / 20 + ci) * 30000 + rnd() * 8000;
        rows.push({ cftc_contract_market_code: code, report_date_as_yyyy_mm_dd: `${iso(t)}T00:00:00.000`, open_interest_all: '200000',
          [L]: String(Math.round(60000 + net / 2)), [S]: String(Math.round(60000 - net / 2)),
          ...(dis ? {} : { asset_mgr_positions_long: '50000', asset_mgr_positions_short: '40000' }) });
      }
    });
    return json(rows);
  }
  if (url.host === 'gamma-api.polymarket.com') {
    const { POLICY_MEETINGS } = await import('../api/_lib/calendar.js');
    const next = POLICY_MEETINGS.us.dates.find((x) => x > iso(Date.now()));
    const mon = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][Number(next.slice(5, 7)) - 1];
    const mk = (t, p, closed = false) => ({ groupItemTitle: t, outcomePrices: JSON.stringify([String(p), String(1 - p)]), closed });
    return json([
      { slug: 'fed-decision-test', title: `Fed Decision in ${mon}?`, volume: '1000000', liquidity: '50000',
        markets: [mk('50+ bps decrease', 0.01), mk('25 bps decrease', 0.19), mk('No change', 0.75), mk('25 bps increase', 0.04), mk('50+ bps increase', 0.01)] },
      { slug: 'how-many-cuts', title: 'How many Fed rate cuts in 2027?', markets: [mk('3', 0.2)] },
    ]);
  }
  // Forex Factory: planilla semanal (consenso y anterior, sin dato real). Horas relativas a ahora, en ET (-05:00).
  if (url.host === 'nfs.faireconomy.media') {
    const at = (h) => new Date(Date.now() + h * 3600e3 - 5 * 3600e3).toISOString().replace(/\.\d+Z$/, '-05:00');
    return json([
      { title: 'CPI m/m', country: 'USD', date: at(-1), impact: 'High', forecast: '0.3%', previous: '0.4%' },
      { title: 'Retail Sales m/m', country: 'USD', date: at(-0.5), impact: 'High', forecast: '0.2%', previous: '0.5%' },
      { title: 'Unemployment Claims', country: 'USD', date: at(20), impact: 'Medium', forecast: '201K', previous: '203K' },
      { title: 'German ifo Business Climate', country: 'EUR', date: at(-3), impact: 'Medium', forecast: '90.5', previous: '90.2' },
      { title: 'Flash Manufacturing PMI', country: 'USD', date: at(-30), impact: 'Medium', forecast: '54.5', previous: '56.0' },
      { title: 'CPI m/m', country: 'CAD', date: at(-2), impact: 'High', forecast: '0.1%', previous: '0.4%' },
      { title: 'CPI y/y', country: 'GBP', date: at(-2), impact: 'High', forecast: '3.7%', previous: '3.8%' },
      { title: 'SPPI y/y', country: 'JPY', date: at(-2), impact: 'Low', forecast: '3.6%', previous: '3.7%' },
      { title: 'Flash Manufacturing PMI', country: 'GBP', date: at(-2), impact: 'Medium', forecast: '53.0', previous: '52.8' },
      { title: 'Bank Holiday', country: 'JPY', date: at(30), impact: 'Holiday', forecast: '', previous: '' },
    ]);
  }
  // RBI: lista de rondas del SPF (fechas en <b>Mon DD, AAAA<b>) y la página de cada ronda con los Annex 1–4.
  if (url.host === 'www.rbi.org.in' && u.includes('BimonthlyPublications.aspx') && !u.includes('Households')) {
    const row = (date, id, n) => `<tr><td class="tableheader" colspan="4"><b>${date}<b></td></tr><tr><td><a class='link2' href=PublicationsView.aspx?id=${id}>Survey of Professional Forecasters on Macroeconomic Indicators– Results of the ${n} Round</a></td></tr>`;
    return text(`<table><tr><td class="tableheader"><b>Dec 04, 2026<b></td></tr><tr><td>Survey of Professional Forecasters on Macroeconomic Indicators – Results of the 103rd Round</td><td><a href='x.PDF'><img alt='PDF - Survey of Professional Forecasters on Macroeconomic Indicators – Results of the 103rd Round'></a></td></tr>${row('Oct 07, 2026', 24086, '102nd')}${row('Aug 05, 2026', 24072, '101st')}</table>`);
  }
  // RBI: lista de la encuesta de hogares (IESH); la ronda del 4-dic solo en PDF.
  if (url.host === 'www.rbi.org.in' && u.includes('BimonthlyPublications.aspx') && u.includes('Households')) {
    return text(`<table><tr><td class="tableheader"><b>Dec 04, 2026<b></td></tr><tr><td>Households’ Inflation Expectations Survey</td></tr>
      <tr><td class="tableheader"><b>Oct 07, 2026<b></td></tr><tr><td><a class='link2' href=PublicationsView.aspx?id=24089>Households’ Inflation Expectations Survey</a></td></tr></table>`);
  }
  // RBI: comunicados (lista y detalle): resolución del MPC y "Forward Looking Surveys" con el link a la página de la ronda 103.
  if (url.host === 'www.rbi.org.in' && u.includes('BS_PressReleaseDisplay.aspx')) {
    const prid = url.searchParams.get('prid');
    if (!prid) return text(`<a class='link2' href=BS_PressReleaseDisplay.aspx?prid=64123>RBI releases the results of Forward Looking Surveys</a>
      <a class='link2' href=BS_PressReleaseDisplay.aspx?prid=64116>Monetary Policy Statement, 2026-27 Resolution of the Monetary Policy Committee  December 2 to 4, 2026</a>`);
    if (prid === '64123') return text(`<p>Forward Looking Surveys</p><a href="https://www.rbi.org.in/scripts/PublicationsView.aspx?id=24132">IESH</a><a href="https://www.rbi.org.in/scripts/PublicationsView.aspx?id=24131">SPF</a>`);
    return text(`<h2>Monetary Policy Statement, 2026-27 Resolution of the Monetary Policy Committee December 2 to 4, 2026</h2>
      <p>2. After a detailed assessment ..., the MPC voted to increase the policy repo rate under the liquidity adjustment facility (LAF) by 50 bps to 6.00 per cent. Consequently, ...</p>`);
  }
  if (url.host === 'www.rbi.org.in' && u.includes('PublicationsView.aspx')) {
    if (u.endsWith('24132')) return text('<html><body>Households’ Inflation Expectations Survey (página todavía vacía)</body></html>');
    if (u.endsWith('24089')) {
      const r = (m, p, a, b) => `<tr><td>${m}</td>${[p + 0.7, 0.1, p, 0.1, a + 0.6, 0.1, a, 0.2, b, 0.1, b, 0.1].map((x) => `<td>${x.toFixed(1)}</td>`).join('')}</tr>`;
      return text(`<html><body><p>Households’ Inflation Expectations Survey</p><p>Table 3: Household Inflation Expectations – Current Perception, Three Months and One Year Ahead Expectations</p>
        <table><tr><td></td><td>Current Perception</td></tr>${r('Jul-26', 7.8, 9.2, 9.4)}${r('Sep-26', 8.4, 9.9, 10.0)}</table><p>Table 4: ...</p></body></html>`);
    }
    const late = u.endsWith('24086') || u.endsWith('24131');
    const r103 = u.endsWith('24131') ? '<p>Survey of Professional Forecasters on Macroeconomic Indicators – Results of the 103rd Round</p>' : '';
    const tr = (...c) => `<tr>${c.map((x) => `<td>${x}</td>`).join('')}</tr>`;
    const annual = (fy, cpi) => `<table>${tr(`Annex ${fy === '2026-27' ? 1 : 2}: Annual Forecasts for ${fy}`)}${tr('', 'Key Macroeconomic Indicators', `Annual Forecasts for ${fy}`)}${tr('Mean', 'Median', 'Max', 'Min')}
      ${tr('1', 'GDP at constant prices: Annual Growth (per cent)', '7.1', '7.1', '7.6', '6.1', '7.0', '7.2')}${tr('9', 'Yield on 10-Year G-Sec of Central Govt. (end-period)', '7.2', '7.2', '7.6', '6.4', '7.1', '7.3')}
      ${tr('15', 'Inflation based on CPI Combined: Headline', cpi, cpi, '5.5', '3.9', '5.0', '5.1')}${tr('16', 'Inflation based on Core: CPI excluding Food and Fuel#', '4.3', '4.3', '4.8', '4.0', '4.2', '4.5')}</table>`;
    return text(`<html><body>${r103}${annual('2026-27', '5.1')}${annual('2027-28', '4.5')}
      <table>${tr('Annex 3: Quarterly Forecasts from Q2:2026-27 to Q2:2027-28')}${tr('', 'Key Macroeconomic Indicators', 'Quarterly Forecasts')}${tr('Q2: 2026-27', 'Q3: 2026-27', 'Q4: 2026-27')}
        ${tr('Mean', 'Median', 'Max', 'Min', 'Mean', 'Median', 'Max', 'Min', 'Mean', 'Median', 'Max', 'Min')}${tr('10', 'Policy Repo Rate (end-period)', '-', '-', '-', '-', '5.62', '5.75', '6.00', '5.25', '5.76', '5.75', '6.25', '5.25')}
        ${tr('Q1: 2027-28', 'Q2: 2027-28')}${tr('10', 'Policy Repo Rate (end-period)', '5.80', '5.75', '6.25', '5.00', '5.77', late ? '5.50' : '5.75', '6.25', '5.00')}</table>
      <table>${tr('Annex 4: Forecasts of CPI Combined Inflation')}${tr('', 'CPI Combined (General)', 'Core')}
        ${['Q2:2026-27', 'Q3:2026-27', 'Q4:2026-27', 'Q1:2027-28', 'Q2:2027-28'].map((q, i) => tr(q, '5', (4.9 + i * 0.1 - (late && i === 4 ? 0.5 : 0)).toFixed(1), '6', '4', '4.3', '4.2', '5', '3.9')).join('')}</table>
      <table>${tr('Annex 5: Forecasts of WPI Inflation')}</table></body></html>`);
  }
  // Myfxbook: RSS del calendario del día (GMT) con anterior, consenso y dato real; impacto como clase del ícono.
  if (url.host === 'www.myfxbook.com' && u.includes('/rss/forex-economic-calendar-events')) {
    const gmt = (h) => new Date(Date.now() + h * 3600e3).toUTCString().replace(/:\d\d GMT$/, ' GMT');
    const esc = (x) => x.replace(/&/g, '&#38;').replace(/</g, '&#60;').replace(/>/g, '&#62;').replace(/"/g, '&#34;').replace(/'/g, '&#39;');
    const item = (title, h, imp, prev, cons, act) => `<item><title>${title}</title><link>https://www.myfxbook.com/forex-economic-calendar/x/${encodeURIComponent(title)}</link><pubDate>${gmt(h)}</pubDate><description>${esc(
      `<table><tr><th>Time left</th><th>Impact</th><th>Previous</th><th>Consensus</th><th>Actual</th></tr><tr><td>-10 seconds</td><td><span class="sprite sprite-common sprite-${imp}-impact"></span></td><td> ${prev} </td><td> ${cons} </td><td> ${act} </td></tr></table>`)}</description></item>`;
    return text(`<?xml version="1.0"?><rss version="2.0"><channel><title>Calendar Events</title>
      ${item('Germany Ifo Business Climate', -3, 'medium', '90.2', '90.5', '91.2')}
      ${item('Brazil Unemployment Rate', -1, 'medium', '5.6%', '5.5%', '5.4%')}
      ${item('Mexico Interest Rate Decision', -1, 'high', '7.00%', '6.75%', '6.75%')}
      ${item('India GDP Growth Rate YoY', -1, 'high', '7.8%', '7.6%', '7.9%')}
      ${item('Albania Flag Day', -1, 'none', '', '', '')}
      ${item('Chile Copper Production YoY', -1, 'low', '-15.1%', '-11.0%', '-7.2%')}
    </channel></rss>`);
  }
  // StatCan WDS (POST con vectores) y ONS (series temporales): dato publicado hoy, con fecha de publicación.
  if (url.host === 'www150.statcan.gc.ca' && u.includes('getDataFromVectorsAndLatestNPeriods')) {
    const body = JSON.parse(init.body || '[]');
    return json(body.map(({ vectorId }) => ({ status: 'SUCCESS', object: { vectorId, productId: 18100004, vectorDataPoint: Array.from({ length: 14 }, (_, k) => {
      const d = new Date(Date.now() - (13 - k) * 31 * DAY);
      return { refPer: `${iso(d).slice(0, 7)}-01`, value: +(150 * 1.002 ** k).toFixed(1), releaseTime: k === 13 ? `${iso(Date.now())}T08:30` : '2020-01-01T08:30' };
    }) } })));
  }
  if (url.host === 'www.ons.gov.uk' && u.endsWith('/data')) {
    return json({ description: { title: 'CPI ANNUAL RATE', releaseDate: `${iso(Date.now())}T00:00:00.000Z` }, months: [{ date: '2026 SEP', value: '3.8' }, { date: '2026 OCT', value: '3.6' }], quarters: [] });
  }
  // A3 Mercados: stream SSE de la portada (snapshot con UST$T000, BCRACOM3500 y DOLARMTR).
  if (url.host === 'a3mercados.com.ar' && u.includes('/api/market-data/stream')) {
    const totals = [
      { id: 'BCRACOM3500', value: 1600.6872, variation: -0.49, date: `${iso(Date.now())}T00:00:00`, currency: 'ARS' },
      { id: 'UST$T000', value: 1605.5, variation: 0.31, date: `${iso(Date.now())}T00:00:00`, currency: 'ARS' },
      { id: 'DOLARMTR', value: 1598, variation: 0, date: `${iso(Date.now())}T00:00:00`, currency: 'ARS' },
    ];
    return text(`retry: 15000\n\nevent: status\ndata: {"stream":"Dashboard","status":"connected"}\n\nevent: snapshot\ndata: ${JSON.stringify({ stream: 'Dashboard', data: { agro: [], dollar: [], totals } })}\n\n`);
  }
  if (url.host === 'www.finanzas.gob.ec' && u.includes('deuda-publica-nueva-metodologia')) {
    // Página del boletín: links de descarga (los ids no van en orden; el último mes se elige por el rótulo).
    const a = (id, t) => `<a class="download-link" href="https://www.finanzas.gob.ec/wp-content/plugins/download-monitor/download.php?id=${id}">${t}</a>`;
    return text(`<html>${a(18301, 'Base de Datos<br>Bolet&iacute;n de Deuda Mayo 2026')}${a(18303, 'Perfil Vencimientos CP<br>Externa Interna Mayo 2026')}`
      + `${a(18695, 'Base de Datos Boletín de Deuda Agosto 2026')}${a(18694, 'Perfil Vencimientos CP Externa Interna Agosto 2026')}</html>`);
  }
  if (url.host === 'www.finanzas.gob.ec' && u.includes('download.php')) {
    const id = url.searchParams.get('id');
    const filler = Array.from({ length: 16 }, () => [['x']]);
    if (id === '18695') {
      // Base de datos: hoja "1." (sheet2) con el indicador deuda/PIB, en miles de USD.
      return new Response(mockXlsx([['INDICE']], [['', 'Indicador de la Deuda Pública'], ['', 'Cifras en miles de dólares USD.'], ['', '', 'AGOSTO'],
        ['', 'Total Deuda Externa ', '52000000'], ['', 'Total Deuda Interna', '16000000'], ['', 'DEUDA PÚBLICA TOTAL ', '68000000'], ['', 'PIB NOMINAL', '136000000']]), { status: 200 });
    }
    if (id === '18694') {
      // Perfil CP: hoja "16." (sheet17), fila de capital total y meses desde septiembre de 2026, más columnas de totales.
      const M = ['SEPTIEMBRE 2026', 'OCTUBRE 2026', 'NOVIEMBRE 2026', 'DICIEMBRE 2026', 'ENERO 2027', 'FEBRERO 2027', 'MARZO 2027', 'ABRIL 2027', 'MAYO 2027', 'JUNIO 2027', 'JULIO 2027', 'AGOSTO 2027', 'SEPTIEMBRE 2027', 'TOTAL 2027'];
      return new Response(mockXlsx(...filler, [['DEUDA TOTAL PRINCIPAL'], ['CAPITAL DEUDA EXTERNA + INTERNA', ...M.map((_, i) => String(i < 12 ? 500000000 : 999000000000))], ['CAPITAL DEUDA EXTERNA', ...M]]), { status: 200 });
    }
    return new Response('not found', { status: 404 });
  }

  if (url.host === 'www.bankofcanada.ca' && u.includes('BoC-BoE-Database')) {
    // Base de defaults BoC-BoE: hoja 1 resumen, hoja 2 "Debt_2026.csv" con metadatos arriba y una fila por país y año.
    // Columnas en el orden real hasta DEBT_LC_DEBT. AR: holdouts en default hasta 2025; EC: default 2020; PE: arrastre chico (bajo el umbral).
    const H = ['k2', 'k3', 'DEBT_COUNTRY', 'DEBT_COUNTRY_GROUP', 'DEBT_YEAR', 'DEBT_TOTAL_2026', 'DEBT_IMF_2026', 'DEBT_IBRD_2026', 'DEBT_IDA_2026', 'DEBT_IADB_2026',
      'DEBT_PARIS_CLUB_2026', 'DEBT_CHINA_2026', 'DEBT_OTHER_OFFICIAL_CREDITORS_2026', 'DEBT_PRIVATE_CREDITORS_2026', 'DEBT_FC_BANK_LOANS_2026', 'DEBT_FC_BONDS_2026', 'DEBT_LC_DEBT_2026'];
    const rows = [['TERMS AND CONDITIONS'], ['OBSERVATIONS'], H];
    const amt = { Argentina: (y) => (y >= 2001 ? 2350 : 0), Ecuador: (y) => (y === 2020 ? 17000 : y > 2020 ? 300 : 0), Peru: (y) => (y >= 2017 ? 60 : 0), Uruguay: (y) => (y === 2003 ? 4900 : 0) };
    for (const c of ['Argentina', 'Brazil', 'Chile', 'Colombia', 'Mexico', 'Peru', 'Uruguay', 'Ecuador']) {
      for (let y = 1995; y <= 2025; y++) {
        const a = String((amt[c] || (() => 0))(y));
        // Brasil: atraso con "otros oficiales" (no cuenta como default comercial).
        rows.push([`X_${y}`, `X_${y}`, c, 'Emerging/frontier markets', String(y), a, '0', '0', '', '', '0', '', c === 'Brazil' && y === 2022 ? '12564' : '0', '0', '0', a, '0']);
      }
    }
    return new Response(mockXlsx([['Database of Sovereign Defaults']], rows), { status: 200 });
  }

  if (url.host === 'api.bcb.gov.br') {
    const code = Number(u.match(/sgs\.(\d+)/)[1]);
    return json((SGS[code] || (() => []))().map((p) => ({ data: dmy(p.d), valor: p.v.toFixed(2) })));
  }
  if (url.host === 'olinda.bcb.gov.br') {
    const d1 = iso(Date.now() - 4 * DAY), d0 = iso(Date.now() - 11 * DAY);
    if (u.includes('Inflacao12Meses')) {
      return json({ value: walk(4.1, 400, 0.008).map((p) => ({ Data: p.d, Mediana: +p.v.toFixed(2) })) });
    }
    if (decodeURIComponent(u).includes('Data ge')) {
      const value = [];
      const lv = { IPCA: 4.0, Selic: 12.25, 'Câmbio': 5.55 };
      for (const [ind, l] of Object.entries(lv)) walk(l, 400, ind === 'Selic' ? 0.004 : 0.005).forEach((p) => value.push({ Indicador: ind, Data: p.d, Mediana: +p.v.toFixed(2) }));
      return json({ value });
    }
    if (u.includes('ExpectativaMercadoMensais')) {
      const ref = decodeURIComponent(u).match(/DataReferencia eq '(\d\d\/\d{4})'/)?.[1];
      return json({ value: [{ Indicador: 'IPCA', Data: iso(Date.now() - 5 * DAY), DataReferencia: ref, Mediana: 0.38, Media: 0.37, numeroRespondentes: 140, baseCalculo: 0 }] });
    }
    if (u.includes('ExpectativasMercadoSelic')) {
      const value = [];
      for (const d of [d1, d0]) ['R8/2026', 'R1/2027', 'R2/2027', 'R3/2027', 'R4/2027', 'R5/2027', 'R6/2027', 'R7/2027', 'R8/2027'].forEach((r, i) => value.push({ Data: d, Reuniao: r, Mediana: 13.75 - Math.min(i, 5) * 0.25 }));
      return json({ value });
    }
    const y = new Date().getUTCFullYear();
    const base = { IPCA: [4.4, 4.0, 3.6], Selic: [13.5, 12.25, 11], 'Câmbio': [5.45, 5.55, 5.6], 'PIB Total': [2.1, 1.7, 1.9] };
    const value = [];
    for (const [ind, vals] of Object.entries(base)) vals.forEach((m, i) => value.push({ Indicador: ind, Data: d1, DataReferencia: String(y + i), Mediana: m }));
    return json({ value });
  }
  if (url.host === 'servicodados.ibge.gov.br') {
    // Nombres reales del calendario del IBGE (nombre completo, no la sigla).
    const it = (n, k) => ({ nome_produto: n, data_divulgacao: dmy(iso(Date.now() + k * DAY)) + ' 09:00:00' });
    return json({ items: [it('Índice Nacional de Preços ao Consumidor Amplo 15', 8), it('Índice Nacional de Preços ao Consumidor Amplo', 22), it('Índice Nacional de Preços ao Consumidor', 22), it('Sistema de Contas Nacionais Trimestrais', 15)] });
  }
  if (url.host === 'api.stlouisfed.org') {
    if (u.includes('/release/dates')) {
      // Formato real: una fecha por release consultado (sin release_name).
      const rid = Number(url.searchParams.get('release_id'));
      const off = { 10: 20, 50: 16, 54: 9 }[rid];
      return json({ release_dates: off ? [{ release_id: rid, date: iso(Date.now() + off * DAY) }] : [] });
    }
    const id = url.searchParams.get('series_id');
    let obs = (FRED[id] || (() => []))().map((p) => ({ date: p.d, value: p.v.toFixed(3) }));
    // Calendario económico: pide las últimas observaciones (desc) y mira la fecha de publicación (realtime_start).
    if (url.searchParams.get('sort_order') === 'desc') {
      const pub = iso(Date.now() - ({ RSAFS: 10 }[id] || 0) * DAY); // RSAFS: dato viejo (publicado hace 10 días)
      obs = obs.reverse().slice(0, Number(url.searchParams.get('limit') || 1e9)).map((o) => ({ ...o, realtime_start: pub }));
    }
    return json({ observations: obs });
  }
  if (url.host === 'data-api.ecb.europa.eu') {
    // SPF por año calendario de pronóstico: encuestas trimestrales de los dos años previos al horizonte.
    const spfY = u.match(/SPF\/Q\.U2\.HICP\.POINT\.(\d{4})\.Q\.AVG/);
    if (spfY) {
      const y = Number(spfY[1]), now = iso(Date.now());
      const rows = [y - 2, y - 1].flatMap((yy) => [1, 2, 3, 4].map((q) => `${yy}-Q${q}`)).filter((p) => `${p.slice(0, 4)}-${String((Number(p.slice(6)) - 1) * 3 + 1).padStart(2, '0')}` <= now.slice(0, 7));
      return text('KEY,FREQ,TITLE_COMPL,TIME_PERIOD,OBS_VALUE\n' + rows.map((p, i) => `K,Q,"SPF, ${y}",${p},${(2.3 - i * 0.03).toFixed(4)}`).join('\n') + '\n');
    }
    if (u.includes('.IF_') && u.includes('startPeriod')) {
      return text('KEY,FREQ,TITLE,TIME_PERIOD,OBS_VALUE\n' + walk(2.0, 400, 0.01).map((p) => `K,B,x,${p.d},${p.v.toFixed(4)}`).join('\n') + '\n');
    }
    if (u.includes('.IF_')) {
      const t = u.match(/IF_(\w+)/)[1];
      const v = { '3M': 2.0, '6M': 1.98, '9M': 1.97, '1Y': 2.0, '18M': 2.08, '2Y': 2.18 }[t];
      return text(`KEY,FREQ,TITLE,TIME_PERIOD,OBS_VALUE\nYC.B.X,B,"Forward, ${t}",${iso(Date.now() - DAY)},${v}\n`);
    }
    const k = Object.keys(ECB).find((x) => u.includes(x));
    const rows = (ECB[k] || (() => []))();
    const per = (d) => (k === 'LT.Q.AVG' ? d : ['000000', 'XEF000', 'UNEHRT'].includes(k) ? d.slice(0, 7) : d);
    return text('KEY,FREQ,TITLE_COMPL,TIME_PERIOD,OBS_VALUE\n' + rows.map((p) => `K,D,"Serie, con coma",${per(p.d)},${p.v.toFixed(4)}`).join('\n') + '\n');
  }
  if (url.host === 'www.banxico.org.mx') {
    const ids = u.match(/series\/([^/]+)\/datos/)[1].split(',');
    const gen = (id) => SIE[id] || (id.startsWith('SR') ? () => walk(SIE_SURVEY_LEVEL(id), 26, 0.01, 'M') : () => []);
    return json({ bmx: { series: ids.map((id) => ({ idSerie: id, titulo: id, datos: gen(id)().map((p) => ({ fecha: dmy(p.d), dato: p.v.toFixed(4) })) })) } });
  }
  if (url.host === 'www.bankofcanada.ca') {
    const id = decodeURIComponent(u.match(/observations\/([^/]+)\/json/)[1]);
    return json({ observations: (VALET[id] || (() => []))().map((p) => ({ d: p.d, [id]: { v: p.v.toFixed(4) } })) });
  }
  if (url.host === 'query1.finance.yahoo.com') {
    const t = decodeURIComponent(u.match(/chart\/([^?]+)/)[1]);
    let s;
    const zq = t.match(/^ZQ([A-Z])(\d\d)\.CBT$/);
    if (zq) {
      const months = 'FGHJKMNQUVXZ'.indexOf(zq[1]) + Number(zq[2]) * 12 - ((new Date().getUTCFullYear() % 100) * 12 + new Date().getUTCMonth());
      const target = 100 - (3.64 - Math.min(months, 8) * 0.04);
      s = u.includes('range=1y') ? walk(target, 370, 0.0004).map((p, i, a) => ({ d: p.d, v: p.v + (a.length - i) * 0.0012 })) : [{ d: iso(Date.now() - DAY), v: target }];
    } else if (YLEVEL[t]) s = walk(YLEVEL[t], u.includes('range=10y') ? 3660 : u.includes('range=5y') ? 1830 : 370, 0.01);
    else if (t === 'NOEXISTE') return new Response('{"chart":{"result":null}}', { status: 404 });
    else s = walk(100, u.includes('range=10y') ? 3660 : u.includes('range=5y') ? 1830 : 370, 0.01); // resto (y ETF a 5/10 años para Comparar): nivel genérico
    return json({ chart: { result: [{ meta: { regularMarketPrice: s[s.length - 1].v, regularMarketTime: Date.parse(s[s.length - 1].d) / 1000, ...(u.includes('range=1d') ? { previousClose: s[s.length - 1].v / 1.01 } : {}) }, timestamp: s.map((p) => Date.parse(p.d) / 1000), indicators: { quote: [{ close: s.map((p) => p.v) }] } }] } });
  }
  if (url.host === 'www.datos.gov.co') {
    return json(walk(3900, 400, 0.005).map((p) => ({ valor: p.v.toFixed(2), vigenciadesde: p.d + 'T00:00:00.000' })));
  }
  if (url.host === 'api.bcra.gob.ar') {
    // API de estadísticas v4 del BCRA: results[0].detalle = [{fecha, valor}] (de la más nueva a la más vieja).
    const id = Number(u.match(/monetarias\/(\d+)/)[1]);
    const lv = { 1: 45000, 5: 1500, 7: 23, 44: 24, 150: 20, 27: 2, 28: 33, 29: 22, 1187: 700, 1188: 1950 }[id] ?? 10;
    const monthly = [27, 28, 29].includes(id);
    const s = monthly ? walk(lv, 30, 0.02, 'M') : walk(lv, 500, 0.003);
    return json({ status: 200, results: [{ idVariable: id, detalle: s.reverse().map((p) => ({ fecha: p.d, valor: p.v })) }] });
  }
  if (url.host === 'www.bcra.gob.ar') {
    if (u.endsWith('.xlsx')) {
      // Planilla del REM: título de sección en la col. B, filas con período (serial Excel o texto), referencia y mediana.
      const ser = (d) => String(Math.round((Date.parse(d) - Date.UTC(1899, 11, 30)) / DAY));
      const y = new Date().getUTCFullYear();
      const months = walk(1, 6, 0, 'M').map((p) => ser(p.d));
      const sec = (t, ref, lvl) => [['', t], ['', 'Período', 'Referencia', 'Mediana'], ...months.map((m) => ['', m, ref, String(lvl)]), ['', 'próx. 12 meses', ref, String(lvl * 1.1)], ['', 'próx. 24 meses', ref, String(lvl * 0.9)], ['', String(y), ref, String(lvl)], ['', String(y + 1), ref, String(lvl * 0.8)]];
      const rows = [['', 'Relevamiento de Expectativas'], ...sec('Precios minoristas (IPC nivel general; INDEC)', 'var. %', 1.8), ...sec('Precios minoristas (IPC núcleo; INDEC)', 'var. %', 1.7),
        ...sec('Tasa de interés (TAMAR)', 'TNA; %', 24), ...sec('Tipo de cambio nominal', '$/USD', 1600), ...sec('PIB a precios constantes', 'var. %', 2), ['', 'Fuente: REM - BCRA (oct-26)']];
      return new Response(mockXlsx(rows), { status: 200 });
    }
    return text('<a href="/archivos/Pdfs/PublicacionesEstadisticas/informes/relevamiento-expectativas-mercado-tablas-2026-10.xlsx">Tablas</a>');
  }
  if (url.host === 'apis.datos.gob.ar') {
    // API de series de tiempo de Argentina: data = [[fecha, v1, v2, ...]] mensual.
    const ids = url.searchParams.get('ids').split(',');
    const rows = walk(1, 48, 0, 'M').map((p, i) => [p.d, ...ids.map((id, k) => (k === 0 ? 1.2e6 : 0.2e6) * 1.03 ** i * (1 + Math.sin(i / 3 + k) * 0.5))]);
    return json({ data: rows, meta: [] });
  }
  if (url.host === 'ec.europa.eu') {
    // Eurostat JSON-stat: dimension.time.category.index + value por posición.
    const qs = ['2023-Q1', '2023-Q2', '2023-Q3', '2023-Q4', '2024-Q1', '2024-Q2', '2024-Q3', '2024-Q4', '2025-Q1', '2025-Q2'];
    const isDebt = u.includes('ggdebt');
    return json({ dimension: { time: { category: { index: Object.fromEntries(qs.map((q, i) => [q, i])) } } }, value: Object.fromEntries(qs.map((q, i) => [String(i), isDebt ? 88 + i * 0.1 : -3 + Math.sin(i) * 0.5])) });
  }
  if (url.host === 'api.imf.org') {
    // SDMX-JSON 3.0 del WEO: dimensiones COUNTRY/INDICATOR/FREQUENCY y observaciones por índice de año.
    const key = decodeURIComponent(u.match(/WEO\/\+\/([^?]+)/)[1]).split('.');
    const cs = key[0].split('+'), inds = key[1].split('+');
    const years = Array.from({ length: 2031 - 2004 + 1 }, (_, i) => String(2004 + i));
    const base = { BCA_NGDPD: -1.5, GGXCNL_NGDP: -3, GGXONLB_NGDP: 0.5, GGXWDG_NGDP: 60, NGSD_NGDP: 20, NID_NGDP: 21.5, NGDP: 1000, NGDP_RPCH: 2, PCPIPCH: 3, PCPIEPCH: 2.8 };
    const series = {};
    cs.forEach((c, ci) => inds.forEach((ind, ii) => {
      series[`${ci}:${ii}:0`] = {
        attributes: [0, 0, 0, '9/30/2026'],
        observations: Object.fromEntries(years.map((y, t) => [t, [String(ind === 'NGDP' ? base.NGDP * 1.07 ** t : base[ind] + Math.sin(t / 3 + ci) * (ind === 'GGXWDG_NGDP' ? 8 : 1))]])),
      };
    }));
    return json({ data: { structures: [{ dimensions: { series: [{ id: 'COUNTRY', values: cs.map((id) => ({ id })) }, { id: 'INDICATOR', values: inds.map((id) => ({ id })) }, { id: 'FREQUENCY', values: [{ id: 'A' }] }],
      observation: [{ id: 'TIME_PERIOD', values: years.map((value) => ({ value })) }] }, attributes: { series: [{ id: 'SCALE' }, { id: 'DECIMALS_DISPLAYED' }, { id: 'OVERLAP' }, { id: 'COUNTRY_UPDATE_DATE' }] } }],
      dataSets: [{ series }] } });
  }
  if (url.host === 'api.worldbank.org') {
    const codes = u.match(/country\/([^/]+)\/indicator/)[1].split(';');
    if (url.searchParams.get('source') === '20') {
      // QPSD trimestral (% del PBI): un dato por país (mrnev=1). Total 60; moneda extranjera 15; externos 20; corto plazo 3; largo que vence 6.
      // India y Ecuador no reportan (como en la base real); el presupuestario central (BC) no tiene corto plazo (la API responde 400).
      const ind = u.match(/indicator\/([^?]+)/)[1];
      if (ind === 'DP.DOD.DSTC.CR.BC.Z1') return new Response('<?xml version="1.0"?><error/>', { status: 400 });
      const V = { DECT: 60, DECF: 15, DECN: 45, DECD: 40, DECX: 20, DSTC: 3, 'DLTC.CR.L1': 6 };
      const key = Object.keys(V).find((k) => ind.includes(`.${k}.`));
      return json([{ page: 1 }, codes.filter((c) => !['IND', 'ECU'].includes(c)).map((c) => ({ countryiso3code: c, date: '2026Q2', value: V[key] }))]);
    }
    const rows = codes.flatMap((c, i) => Array.from({ length: 21 }, (_, k) => ({ countryiso3code: c, date: String(2005 + k), value: 2 + Math.sin(k / 4 + i) * 3 })));
    return json([{ page: 1, lastupdated: '2026-11-11' }, rows]);
  }
  if (url.host === 'si3.bcentral.cl') {
    // Cuadro de la BDE (HTML): encabezados con fechas ("17.Nov.2026" o "Nov.2026") y una fila por serie (data-serie).
    const M = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    const daily = /TPMyTASAS|DOLAR_OBS|EXE_EOF/.test(u);
    const pts = daily ? walk(1, 300, 0) : walk(1, 40, 0, 'M');
    const head = pts.map((p) => { const [y, m, d] = p.d.split('-'); return daily ? `${Number(d)}.${M[+m - 1]}.${y}` : `${M[+m - 1]}.${y}`; });
    const y0 = new Date().getUTCFullYear();
    const lv = (c) => (/TCO/.test(c) ? 950 : /IBC/.test(c) ? 9000 : /IMC\.IND/.test(c) ? 110 : /BUF/.test(c) ? 2.5 : /BCLP/.test(c) ? 5.5 : /TPM/.test(c) ? 4.5 : /PIB/.test(c) ? 2 : 3.5);
    const codes = ['F022.TPM.TIN.D001.NO.Z.D', 'F022.BCLP.TIS.AN02.NO.Z.D', 'F022.BCLP.TIS.AN10.NO.Z.D', 'F022.BUF.TIS.AN10.UF.Z.D', 'F073.TCO.PRE.Z.D',
      'F074.IPC.IND.Z.EP09.C.M', 'F013.IBC.IND.N.7.LAC.CL.CLP.BLO.M', 'F032.IMC.IND.Z.Z.EP18.Z.Z.0.M', 'F089.IPC.V12.14.M', 'F089.IPC.V12.15.M',
      'F089.EOF.VII.12MS.D', 'F089.EOF.TPM.12MS.D', ...['11', '31', '26', '14', '30', '15', '35'].map((k) => `F089.TPM.TAS.${k}.M`),
      ...[y0, y0 + 1].flatMap((y) => [`F089.IPC.V12.${y}.M`, `F089.PIB.V12.${y}.M`])];
    const fmt = (v) => v.toFixed(2).replace('.', ',');
    const rows = codes.map((c, k) => `<tr><td><input data-serie="${c}" /></td><td><span class="sname">${c}</span></td>` +
      pts.map((p, i) => `<td class="ar col">${fmt(lv(c) * (1 + Math.sin(i / 15 + k) * 0.03))}</td>`).join('') + '</tr>').join('');
    return text(`<table><tr><th>Sel.</th><th>Serie</th>${head.map((h) => `<th>${h}</th>`).join('')}</tr>${rows}</table>`);
  }
  if (url.host === 'cdn.bancentral.gov.do') {
    // Planilla EMBI del BCRD: misma estructura (título, fila "Fecha", fechas seriales de Excel, valores en pp, "N/A").
    const head = ['Fecha', 'Global', 'LATINO', 'REP DOM', 'Argentina', 'Brasil', 'Chile', 'Colombia', 'México', 'Perú', 'Venezuela'];
    const lv = [2.0, 2.1, 1.9, 7.5, 2.0, 1.0, 2.3, 2.2, 1.2, 50];
    const rows = [['EMBI Global Diversified Subindices'], head];
    const n = 900;
    for (let i = n; i >= 0; i--) {
      const t = Date.now() - i * DAY;
      if ([0, 6].includes(new Date(t).getUTCDay())) continue;
      rows.push([String(Math.round((t - Date.UTC(1899, 11, 30)) / DAY)), ...lv.map((v, k) => (k === 9 && i > 600 ? 'N/A' : String(v * (1 + Math.sin(i / 40 + k) * 0.1))))]);
    }
    return new Response(mockXlsx(rows), { status: 200 });
  }
  if (url.host === 'api.onvista.de') {
    // Snapshot de un bono soberano en USD: rendimiento creciente con el plazo según el ISIN (determinístico).
    const isin = decodeURIComponent(u.match(/ISIN:([A-Z0-9]+)/)[1]);
    const h = [...isin].reduce((a, c) => a + c.charCodeAt(0), 0);
    const years = 1 + (h % 28);
    const mat = new Date(Date.now() + years * 365.25 * DAY).toISOString();
    const ytm = 5 + (h % 4) + years * 0.08;
    return json({
      bondsDetails: { officialName: `Bono ${isin}`, isoCurrency: 'USD', coupon: 5 + (h % 5), nameTypeCoupon: 'Fest' },
      bondsBaseData: { datetimeMaturity: mat, perpetual: false, inDefault: false },
      bondsIssuer: { isoCountry: 'XX', nameTypeIssuer: 'öffentlich' },
      bondsFigures: { priceForCalculation: 95 + (h % 10), datetimePriceForCalculation: new Date(Date.now() - DAY).toISOString(), yieldToMaturity: ytm, modifyDuration: Math.min(years * 0.8, 15) },
      quote: { last: 96 },
    });
  }
  if (url.host === 'www.tesourotransparente.gov.br') {
    // CSV del Tesouro Direto: fechas de la más nueva a la más vieja (como el real), separador ';' y coma decimal.
    const y0 = new Date().getUTCFullYear();
    const bonds = [
      ['Tesouro Prefixado', `01/01/${y0 + 1}`, 13.6], ['Tesouro Prefixado', `01/01/${y0 + 2}`, 14.4], ['Tesouro Prefixado', `01/01/${y0 + 3}`, 14.9],
      ['Tesouro Prefixado com Juros Semestrais', `01/01/${y0 + 7}`, 15.3], ['Tesouro Prefixado com Juros Semestrais', `01/01/${y0 + 11}`, 15.2],
      ['Tesouro IPCA+ com Juros Semestrais', `15/05/${y0 + 9}`, 7.7], ['Tesouro IPCA+', `15/08/${y0 + 12}`, 7.6],
    ];
    const lines = ['Tipo Titulo;Data Vencimento;Data Base;Taxa Compra Manha;Taxa Venda Manha;PU Compra Manha;PU Venda Manha;PU Base Manha'];
    for (const p of walk(1, 500, 0.002).reverse()) for (const [t, v, r] of bonds) lines.push(`${t};${v};${dmy(p.d)};${(r * p.v).toFixed(2).replace('.', ',')};0;0;0;0`);
    return text(lines.join('\r\n'));
  }
  if (url.host === 'www.stat-search.boj.or.jp') {
    const code = url.searchParams.get('code');
    const s = code.startsWith('TK') ? walk(2.5, 12, 0.02, 'M').filter((_, i) => i % 3 === 0) : steps([0.25, 0.5, 0.75, 1.0], 1100);
    const fmt = code.startsWith('TK') ? (d) => Number(d.slice(0, 4) + '0' + (Math.floor((+d.slice(5, 7) - 1) / 3) + 1)) : (d) => Number(d.replace(/-/g, ''));
    // Precios (PR01/PR02, variación a/a publicada): mensual, actualizado hoy (fecha de Tokio, como informa la BoJ).
    if (/^PRC/.test(code)) {
      const m = walk(3, 24, 0.05, 'M');
      return json({ STATUS: 200, RESULTSET: [{ SERIES_CODE: code, FREQUENCY: 'MONTHLY', LAST_UPDATE: Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tokyo' }).format(new Date()).replace(/-/g, '')), VALUES: { SURVEY_DATES: m.map((p) => Number(p.d.slice(0, 7).replace('-', ''))), VALUES: m.map((p) => +p.v.toFixed(1)) } }] });
    }
    return json({ STATUS: 200, RESULTSET: [{ SERIES_CODE: code, FREQUENCY: code.startsWith('TK') ? 'QUARTERLY' : 'DAILY', VALUES: { SURVEY_DATES: s.map((p) => fmt(p.d)), VALUES: s.map((p) => +p.v.toFixed(3)) } }] });
  }
  // Japón: CSV de la Oficina de Estadística (índice base 2025, desde ene-2025; columna 2 = "All items").
  if (url.host === 'www.stat.go.jp' && u.includes('/csv/zmi2025aa.csv')) {
    const rows = index(100, 22, 2.3).map((p) => `${p.d.slice(0, 4)}${p.d.slice(5, 7)},${p.v.toFixed(3)},101.0`);
    return text(`Group/Item,All items,Food\nWeight,10000,2754\n${rows.join('\n')}\n`);
  }
  // OCDE: IPC a/a mensual (CSV con columnas por nombre).
  if (url.host === 'sdmx.oecd.org') {
    const area = u.match(/1\.0\/([A-Z]{3})\./)[1];
    return text('DATAFLOW,REF_AREA,FREQ,METHODOLOGY,MEASURE,UNIT_MEASURE,EXPENDITURE,ADJUSTMENT,TRANSFORMATION,TIME_PERIOD,OBS_VALUE,OBS_STATUS\n'
      + walk(5.5, 20, 0.02, 'M').map((p) => `X,${area},M,N,CPI,PA,_T,N,GY,${p.d.slice(0, 7)},${p.v.toFixed(4)},A`).join('\n') + '\n');
  }
  // Perú – INEI: lista de publicaciones en gob.pe → página → PDF del Informe de Precios (dato del mes anterior).
  if (url.host === 'www.gob.pe' && u.includes('informes-publicaciones?')) {
    return text('<a href="/institucion/inei/informes-publicaciones/2053109-tupa">TUPA</a><a class="card__mock mr-10" href="/institucion/inei/informes-publicaciones/999-informe-de-precios-n-12-variacion-de-los-indicadores-de-precios-de-la-economia">Informe de Precios</a>');
  }
  if (url.host === 'www.gob.pe' && u.includes('/999-informe-de-precios')) {
    return text('<a href="https://cdn.www.gob.pe/uploads/document/file/1/999-informe-de-precios.pdf?v=1">Descargar</a>');
  }
  if (url.host === 'cdn.www.gob.pe') {
    const now = new Date(), prev = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)), yAgo = new Date(Date.UTC(prev.getUTCFullYear() - 1, prev.getUTCMonth() + 1, 1));
    const ab = (d) => `${['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Set', 'Oct', 'Nov', 'Dic'][d.getUTCMonth()]}.${String(d.getUTCFullYear()).slice(2)}`;
    return mockPdf([
      'el Indice de Precios al Consumidor de Lima Metropolitana, en el presente mes vario en 1,08%, registrando una variacion acumulada de 6,01%.',
      'La tasa anual, correspondiente a los ultimos doce meses, muestra una variacion de 5,86% para el indicador Nacional',
      'y de 6,27% para el de Lima Metropolitana.',
      `Indice de Precios Ene. - ${ab(prev)} ${ab(yAgo)} - ${ab(prev)}`,
    ]);
  }
  if (url.host === 'www.mof.go.jp') {
    const rows = walk(1, 420, 0.004).map((p) => `${p.d.replace(/-0?/g, '/')},${[1.6, 1.85, 2.0, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.8, 3.3, 3.6, 3.9, 4.0, 4.0].map((r) => (r * p.v).toFixed(3)).join(',')}`);
    return text(`Interest Rate,,,,,,,,,,,,,,,(Unit : %)\nDate,1Y,2Y,3Y,4Y,5Y,6Y,7Y,8Y,9Y,10Y,15Y,20Y,25Y,30Y,40Y\n${rows.join('\n')}\n`);
  }
  if (url.host === 'stats.bis.org') {
    // Formato real: campos de texto con comas y punto y coma antes de TIME_PERIOD,OBS_VALUE; NaN en feriados.
    const area = u.match(/\/(?:D|M)\.([A-Z]{2})/)[1];
    if (u.includes('WS_CBPOL')) {
      // Como el BIS real, la serie diaria llega con ~1 mes de atraso.
      const rows = steps([5.0, 4.75, 4.5, 4.25], 1100).filter((p) => p.d <= iso(Date.now() - 30 * DAY)).map((p, i) => `D,${area},368,0,,From 3 Apr 2001 onwards: official rate; see notes.,4,Central bank,Notes, with commas, Central bank policy rates - Daily,${p.d},${i % 50 === 7 ? 'NaN' : p.v},A,F,`);
      return text('FREQ,REF_AREA,UNIT_MEASURE,UNIT_MULT,TIME_FORMAT,COMPILATION,DECIMALS,SOURCE_REF,SUPP_INFO_BREAKS,TITLE,TIME_PERIOD,OBS_VALUE,OBS_STATUS,OBS_CONF,OBS_PRE_BREAK\n' + rows.join('\n') + '\n');
    }
    // Como el BIS real, el IPC llega con ~2 meses de atraso (el último mes queda para la fuente nacional).
    return text('FREQ,REF_AREA,UNIT_MEASURE,UNIT_MULT,TIME_FORMAT,BREAKS,COVERAGE,DECIMALS,TITLE_TS,TIME_PERIOD,OBS_VALUE,OBS_CONF,OBS_PRE_BREAK,OBS_STATUS\n' + walk(2.5, 40, 0.03, 'M').slice(0, -1).map((p) => `M,${area},771,0,,,,,,${p.d.slice(0, 7)},${p.v.toFixed(3)},F,,A`).join('\n') + '\n');
  }
  if (url.host === 'www.blackrock.com') {
    const pid = Number(url.searchParams.get('portfolioId'));
    if (u.includes('get-product-data')) {
      // Componente fundamentalsAndRisk: objetos { name, formattedValue, value, asOfDate } anidados.
      const f = (name, value, monthly = false) => ({ name, visible: true, formattedValue: String(value), value,
        asOfDate: Number((monthly ? iso(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 0)) : iso(Date.now() - DAY)).replace(/-/g, '')) });
      return json({ productId: pid, componentsByNameMap: { fundamentalsAndRisk: { containersByNameMap: { default: { attributesByNameMap: {
        priceEarnings: f('priceEarnings', 10 + (pid % 17)), priceBook: f('priceBook', 1 + (pid % 7) / 3), twelveMonTrlYld: f('twelveMonTrlYld', 2 + (pid % 5) / 2, true), numHoldings: f('numHoldings', 50),
        thirtyDaySecYield: f('thirtyDaySecYield', 1.5 + (pid % 4) / 3, true), beta3Yr: f('beta3Yr', 0.6 + (pid % 5) / 10, true), standardDeviation3Yr: f('standardDeviation3Yr', 15 + (pid % 9), true) } } } } } });
    }
    // Planilla SpreadsheetML: hoja Holdings y luego Historical (de la fecha más nueva a la más vieja).
    const row = (cells) => `<ss:Row>${cells.map((c) => `<ss:Cell><ss:Data ss:Type="String">${c}</ss:Data></ss:Cell>`).join('')}</ss:Row>`;
    const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const us = (d) => `${M[+d.slice(5, 7) - 1]} ${d.slice(8)}, ${d.slice(0, 4)}`;
    let so = 100e6 + (pid % 13) * 1e6;
    const hist = walk(30, 420, 0.01).map((p, i) => ({ ...p, so: (so += (i % 9 === 0 ? 1 : i % 7 === 0 ? -1 : 0) * 0.4e6) })).reverse();
    return text(`<?xml version="1.0"?><ss:Workbook><ss:Worksheet ss:Name="Holdings"><ss:Table>${row(['Ticker', 'Name'])}${row(['ABC', 'Empresa'])}</ss:Table></ss:Worksheet>`
      + `<ss:Worksheet ss:Name="Historical"><ss:Table>${row(['As Of', 'NAV per Share', 'Ex-Dividends', 'Shares Outstanding', 'Non-FV NAV'])}`
      + hist.map((p) => row([us(p.d), p.v.toFixed(4), '--', String(p.so), p.v.toFixed(4)])).join('') + `</ss:Table></ss:Worksheet></ss:Workbook>`);
  }
  if (url.host === 'worldperatio.com') {
    // Misma estructura que la página real: título, P/E y fecha, ETF, serie mensual (Highcharts) y tabla de estadísticas.
    const LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const now = new Date(Date.now() - DAY);
    const date = `${now.getUTCDate()} ${LONG[now.getUTCMonth()]} ${now.getUTCFullYear()}`;
    const hist = walk(12, 260, 0.04, 'M');
    const pe = hist.at(-1).v;
    const row = (y, avg, sd) => `<tr><td><b>Last ${y}Y</b></td><td>${avg}</td><td>${sd}</td><td>[${(avg - 2 * sd).toFixed(2)} · <font>${(avg - sd).toFixed(2)} , ${(avg + sd).toFixed(2)}</font> · ${(avg + 2 * sd).toFixed(2)}]</td>`
      + `<td><div class="pe-range"></div></td><td>${((pe - avg) / sd >= 0 ? '+' : '') + ((pe - avg) / sd).toFixed(2)} &sigma;</td><td><div class="w3-tag">Fair</div></td></tr>`;
    return text(`<html><h1>Test Stock Market: current P/E Ratio</h1><a>Homepage</a><h2>Test Stock Market: current P/E Ratio</h2><span>Test Stock Market</span>`
      + `<span>P/E Ratio</span><span>${pe.toFixed(2)}</span><span>${date}</span><p>P/E Ratio is calculated on the <b>ETF</b> Etf</p>`
      + `<script>detailPE_data = [${hist.map((p) => `[Date.UTC(${p.d.slice(0, 4)}, ${+p.d.slice(5, 7) - 1}, 1),${p.v.toFixed(4)}]`).join(',')}];</script>`
      + `<table>${row(1, 12.5, 0.9)}${row(5, 11.8, 1.6)}${row(10, 12.1, 1.9)}${row(20, 12.4, 2.1)}</table></html>`);
  }
  if (url.host === 'www.msci.com') {
    // PDF mínimo válido (fuente Helvetica, texto sin comprimir) con la leyenda y la sección FUNDAMENTALS del factsheet real.
    const lines = ['CUMULATIVE INDEX PERFORMANCE — NET RETURNS (USD)', '(OCT 2011 – OCT 2026)', 'MSCI Test', 'MSCI Emerging Markets', 'MSCI ACWI', 'ANNUAL PERFORMANCE (%)',
      'FUNDAMENTALS (OCT 30, 2026)', 'Div Yld (%) P/E P/E Fwd P/BV', '5.80 8.89 7.58 1.71', '2.19 13.68 12.10 2.20', '1.61 20.82 15.64 3.71', 'INDEX RISK AND RETURN CHARACTERISTICS'];
    return mockPdf(lines);
  }
  if (url.host === 'www.ssga.com') {
    const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const t = new Date(Date.now() - DAY);
    if (u.includes('spdr-product-data')) {
      // Planilla de productos: aviso, encabezado (con columnas reales) y una fila por ETF con valores formateados ("$", " M", "%").
      const H = ['As of** ', 'Ticker', 'Name', 'NAV', 'Shares Outstanding', 'Total Net Assets', '30 Day SEC Yield', 'Index Dividend Yield',
        'Est 3-5 Year EPS Growth', 'Number of Holdings', 'Price/Book Ratio', 'Price/Earnings Ratio FY1', 'Weighted Average Market Cap'];
      const asOf = `${M[t.getUTCMonth()]} ${t.getUTCDate()} ${t.getUTCFullYear()}`;
      const tk = ['XLK', 'XLC', 'XLY', 'XLP', 'XLE', 'XLF', 'XLV', 'XLI', 'XLB', 'XLRE', 'XLU', 'SPY', 'GLD'];
      return new Response(mockXlsx([['Past performance is not a reliable indicator...'], H,
        ...tk.map((x, i) => [asOf, `${x}®`, `State Street® ${x} ETF`, `$${(50 + i * 7).toFixed(2)}`, `${(100 + i * 9).toFixed(2)} M`, `$${(9000 + i * 900).toFixed(2)} M`,
          `${(1 + i / 10).toFixed(2)}%`, `${(1.2 + i / 8).toFixed(2)}%`, `${(6 + i).toFixed(2)}%`, String(30 + i * 4), (2 + i / 3).toFixed(2), x === 'GLD' ? '-' : (14 + i).toFixed(2), `$${(200000 + i * 1e4).toFixed(2)} M`])]), { status: 200 });
    }
    // Histórico de NAV: fondo, ticker, encabezado y filas de la más nueva a la más vieja (fechas dd-Mmm-aaaa, números en notación E).
    const tick = u.match(/navhist-us-en-([a-z]+)\.xlsx/)[1].toUpperCase();
    let so = 1.5e8 + tick.length * 1e6;
    const hist = walk(60, 420, 0.01).map((p, i) => ({ ...p, so: (so += (i % 8 === 0 ? 1 : i % 5 === 0 ? -1 : 0) * 0.5e6) })).reverse();
    const dmy = (d) => `${d.slice(8)}-${M[+d.slice(5, 7) - 1]}-${d.slice(0, 4)}`;
    return new Response(mockXlsx([['Fund Name:', `State Street® ${tick}`], ['Ticker Symbol:', tick], ['Date', 'NAV', 'Shares Outstanding', 'Total Net Assets'],
      ...hist.map((p) => [dmy(p.d), p.v.toFixed(6), p.so.toExponential(8).replace('e+', 'E'), (p.so * p.v).toExponential(12).replace('e+', 'E')])]), { status: 200 });
  }
  if (url.host === 'www.dane.gov.co') {
    // Vista mensual del calendario: links icalrepeat.detail/AAAA/MM/DD/<id>/-/<slug> con el título en <strong>.
    const [, y, m] = u.match(/month\.calendar\/(\d{4})\/(\d{2})/);
    const ev = (d, t) => `<a class="cal_titlelink" href="/index.php/calendario/icalrepeat.detail/${y}/${m}/${d}/1/-/x"><strong> ${t}</strong></a>`;
    return text(`<html>${ev('07', 'Índice de Precios al Consumidor (IPC)')}${ev('07', 'Boletín diario de Precios de Alimentos (SIPSA)')}${ev('17', 'Producto Interno Bruto (PIB)')}${ev('18', 'Indicador de Seguimiento a la Economía (ISE)')}</html>`);
  }
  return new Response('not mocked: ' + u, { status: 404 });
}

/** Foto sintética de tenencias: 12 ETF × 10 empresas con ratios (algunos n/d, una financiera y un forward viejo). */
function mockHoldings() {
  const etfs = {}, companies = {};
  ['SPY', 'XLK', 'XLF', 'XLV', 'XLY', 'XLC', 'XLI', 'XLP', 'XLE', 'XLU', 'XLRE', 'XLB'].forEach((e, i) => {
    const top = Array.from({ length: 10 }, (_, k) => ({ ticker: `${e.slice(0, 3)}${String.fromCharCode(65 + k)}`, name: `EMPRESA ${e} ${k + 1} INC`, weight: +(14 - k * 1.2).toFixed(2) }));
    for (const [k, h] of top.entries()) {
      const pe = 12 + ((i * 7 + k * 5) % 30), fin = e === 'XLF';
      companies[h.ticker] = {
        ticker: h.ticker, cik: 1000 + i * 10 + k, name: h.name.replace(' INC', ' Inc.'), sic: fin ? '6021' : '3571', sicDesc: fin ? 'National Commercial Banks' : 'Electronic Computers',
        price: 100 + k * 10, f: { end: '2026-09-30', ebitdaHow: 'operativo + amortizaciones' }, fwd: { analysts: 20 + k, asOf: '2026-12-29', stale: k === 9 },
        financial: fin, r: { mcap: (200 - k * 15) * 1e9, ev: (210 - k * 15) * 1e9, pe: k === 7 ? null : pe, peFwd: pe * 0.85, ps: 2 + k * 0.4, psFwd: 1.8 + k * 0.35, evEbitda: fin ? null : pe * 0.7 },
      };
    }
    const med = (k) => { const v = top.map((h) => companies[h.ticker].r[k]).filter((x) => x != null).sort((a, b) => a - b); return v.length ? v[Math.floor(v.length / 2)] : null; };
    etfs[e] = { name: `Fondo ${e}`, asOf: '2026-12-29', count: 60, top, median: Object.fromEntries(['pe', 'peFwd', 'ps', 'psFwd', 'evEbitda'].map((k) => [k, med(k)])) };
  });
  return { date: '2026-12-29', generatedAt: '2026-12-29T22:00:00Z', etfs, companies, errors: [{ source: 'EDGAR XLRJ', message: 'sin CIK' }] };
}
