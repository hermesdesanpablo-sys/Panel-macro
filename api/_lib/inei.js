// Perú – INEI: IPC del último mes desde el "Informe de Precios Nº N – <Mes> <Año>" (PDF mensual, publicado el día 1 del mes siguiente
// al dato; el informe de "Diciembre 2026" trae noviembre). El BIS republica el IPC con ~2 meses de atraso: se usa para la historia.
// Ruta: buscador de publicaciones del INEI en gob.pe → página de la publicación → PDF en cdn.www.gob.pe. La API del BCRP no se usa (anti-bots).
import { extractText, getDocumentProxy } from 'unpdf';
import { getText, getBuffer } from './util.js';

const GOB = 'https://www.gob.pe';
export const INEI_LIST = `${GOB}/institucion/inei/informes-publicaciones?term=indicadores+de+precios+de+la+econom%C3%ADa&sort_by=recent`;
const MES = { ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6, jul: 7, ago: 8, set: 9, sep: 9, oct: 10, nov: 11, dic: 12 };
const num = (s) => parseFloat(s.replace(',', '.'));

/** Link a la publicación más nueva "Informe de Precios Nº …" de la lista de gob.pe. */
export function parseIneiList(html) {
  const m = [...html.matchAll(/href="(\/institucion\/inei\/informes-publicaciones\/\d+-informe-de-precios[^"]*)"/g)].map((x) => x[1]);
  if (!m.length) throw new Error('INEI: no aparece el Informe de Precios en la lista de gob.pe');
  return GOB + m[0];
}

/** Texto del informe → { month: 'AAAA-MM', lima, nacional, limaM } (variaciones en %). */
export function parseIneiText(text) {
  const t = text.replace(/\s+/g, ' ');
  const a = t.match(/doce meses, muestra una variaci.n de (-?[\d,]+)% para el indicador Nacional y de (-?[\d,]+)% para el de Lima Metropolitana/i);
  if (!a) throw new Error('INEI: no se encontró la variación de doce meses en el informe');
  // Encabezado de la tabla: "Nov.25 - Oct.26" (período anual) → mes del dato.
  const p = t.match(/([A-Z][a-z]{2})\.(\d{2}) - ([A-Z][a-z]{2})\.(\d{2})/g)?.map((s) => s.match(/([A-Z][a-z]{2})\.(\d{2}) - ([A-Z][a-z]{2})\.(\d{2})/))
    .find((x) => x[2] !== x[4]);
  if (!p || !MES[p[3].toLowerCase()]) throw new Error('INEI: no se encontró el mes del dato');
  const month = `20${p[4]}-${String(MES[p[3].toLowerCase()]).padStart(2, '0')}`;
  const m = t.match(/Lima Metropolitana, en el presente mes vari. en (-?[\d,]+)%/i);
  return { month, nacional: num(a[1]), lima: num(a[2]), limaM: m ? num(m[1]) : null };
}

let memo = null; // { t, v }: el informe sale una vez por mes; se guarda 6 h en memoria.

/** Último IPC de Lima Metropolitana publicado por el INEI. */
export async function ineiCpi() {
  if (memo && Date.now() - memo.t < 6 * 3600e3) return memo.v;
  const v = await ineiCpiFetch();
  memo = { t: Date.now(), v };
  return v;
}

async function ineiCpiFetch() {
  const pub = parseIneiList(await getText(INEI_LIST, { timeout: 25000 }));
  const page = await getText(pub, { timeout: 25000 });
  const pdfUrl = page.match(/https:\/\/cdn\.www\.gob\.pe\/uploads\/document\/file\/[^"' ]+\.pdf[^"' ]*/)?.[0]?.replace(/&amp;/g, '&');
  if (!pdfUrl) throw new Error('INEI: la publicación no tiene PDF');
  const pdf = await getDocumentProxy(new Uint8Array(await getBuffer(pdfUrl, { timeout: 40000 })));
  const { text } = await extractText(pdf, { mergePages: true });
  return { ...parseIneiText(text), url: pub };
}
