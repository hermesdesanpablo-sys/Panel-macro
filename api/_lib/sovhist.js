// Historial de pago soberano: castigo multiplicativo sobre el spread "justificado" del ranking de emisores.
// h = Σ 0,5^((año − año del default) / vida media) sobre los defaults de mercado anteriores al año; multiplicador = exp(b2 · h).
// La vida media y b2 salen del ajuste en panel (scripts/fit-rank.mjs → rank-model.json): 16 países del EMBI, 2008–2025.
//
// LISTA PRELIMINAR: defaults con acreedores comerciales (bonos o préstamos bancarios) posteriores a 1990, de registro público.
// Pendiente de reemplazar por la base BoC-BoE (con montos), cuando Hermes la pase: el servidor del Banco de Canadá bloquea la descarga automática.
export const DEFAULT_EVENTS = {
  ar: [2001, 2014, 2020], // default de 2001; holdouts / "default selectivo" de 2014; reestructuración de 2020
  ec: [1999, 2008, 2020], // Brady 1999; Global 2012/2030 en 2008; reestructuración de 2020
  do: [2005], // canje de bonos de 2005
};
// Uruguay 2003 no cuenta (Hermes, 11-dic-2026): canje voluntario con calificación de default selectivo, sin quita ni impacto en la deuda.
export const DEFAULTS_SOURCE = 'preliminar (registro público de defaults con acreedores comerciales posteriores a 1990; a reemplazar por BoC-BoE)';

/** Carga del historial al año `year`: suma de defaults pasados que decaen con vida media `halfLife` (años). */
export function historyLoad(events = [], year, halfLife) {
  return events.filter((d) => d < year).reduce((s, d) => s + Math.pow(0.5, (year - d) / halfLife), 0);
}
