// OCDE (API SDMX, sin clave): IPC a/a mensual. Para India llega con el dato oficial del MOSPI unos días después de publicado,
// un mes antes que el BIS. Japón ya no está en este dataset; Perú nunca estuvo.
import { getText, clean } from './util.js';

const OECD = 'https://sdmx.oecd.org/public/rest/data/OECD.SDD.TPS,DSD_PRICES@DF_PRICES_ALL,1.0';
export const OECD_CPI_URL = 'https://data-explorer.oecd.org/vis?df[ds]=dsDisseminateFinalDMZ&df[id]=DSD_PRICES%40DF_PRICES_ALL&df[ag]=OECD.SDD.TPS';

/** CSV de la OCDE (columnas TIME_PERIOD y OBS_VALUE por nombre) → [{d, v}]. */
export function parseOecdCsv(text) {
  const lines = text.trim().split(/\r?\n/);
  const head = lines[0].split(',');
  const it = head.indexOf('TIME_PERIOD'), iv = head.indexOf('OBS_VALUE');
  if (it < 0 || iv < 0) throw new Error(`OCDE: respuesta inesperada (${lines[0].slice(0, 60)})`);
  return clean(lines.slice(1).map((l) => l.split(',')).map((r) => ({ d: `${r[it]}-01`, v: parseFloat(r[iv]) })));
}

/** IPC total a/a (sin desestacionalizar) de un país (código ISO3), desde `from` (AAAA-MM). */
export async function oecdCpi(iso3, from) {
  const url = `${OECD}/${iso3}.M.N.CPI.PA._T.N.GY?startPeriod=${from}&dimensionAtObservation=AllDimensions&format=csvfile`;
  // La API responde 500 de vez en cuando: hasta 3 intentos.
  for (let i = 0; ; i++) {
    try { return parseOecdCsv(await getText(url, { timeout: 20000, headers: { 'Accept-Language': 'en' } })); }
    catch (e) { if (i >= 2 || !/HTTP 5\d\d/.test(e.message)) throw e; await new Promise((r) => setTimeout(r, 1000 * (i + 1))); }
  }
}
