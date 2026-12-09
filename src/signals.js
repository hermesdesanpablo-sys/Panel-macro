// Señales para Comparar (A vs B). Módulo sin JSX para poder testearlo en Node.
import { kpiByKey, fmtNum } from './format.js';
import { MODEL, SECTOR_MODEL } from './model.js';

const clamp = (v, a = -1, b = 1) => Math.max(a, Math.min(b, v));
/** Apreciación de la moneda local contra el USD en 3 meses (%, + = se aprecia). USDXXX sube = se deprecia; EURUSD y DXY al revés. */
const fxApprec3m = (p) => { const k = kpiByKey(p, 'fx'); const m3 = k?.trend?.m3; if (m3 == null) return null; return ['eu', 'us'].includes(p.id) ? m3 : -m3; };
/**
 * Señales A vs B (cada una de −1 a +1; + favorece a A), con el modelo de src/model.js (v3, calibrado con la prueba hacia atrás):
 * - Valuación relativa (30): z del P/E relativo A/B contra su historia (10 años si pasa el control de calidad; si no, 3). z −2 → +1.
 * - Reversión del precio relativo (30, solo si el cociente pasa la prueba de reversión a la media; si no, 0): z del cociente a 5 años.
 * - Momentum del cociente (20, en contra): el que más subió en 13 semanas tiende a rendir menos después.
 * - Tasas (20, en contra): el país que más bajó su tasa de política en 3 meses tiende a rendir menos.
 * - Tasa real, régimen del dólar y EMBI (15 cada uno, en contra), calculados en el servidor con el código de la prueba hacia atrás.
 * - Moneda, inflación y términos de intercambio: solo informativos (sin poder predictivo estable en la prueba).
 */
export function pairSignals(A, B, pair, extra = {}) {
  const k = (p, key) => kpiByKey(p, key)?.trend?.m3;
  const M = MODEL.factors;
  const f = [];
  const add = (key, label, raw, detail, extra = {}) => {
    const m = M[key];
    const w = extra.w ?? m.w;
    f.push({ key, label, w, raw, score: clamp(m.sign * raw), contrarian: m.sign < 0, info: !w, detail, ...extra });
  };
  const peW = pair?.pe && [pair.pe.win?.y10, pair.pe.win?.y3].find((w) => w?.ok);
  if (peW) add('val', `Valuación relativa (P/E ${A.name}/${B.name} vs ${peW.years} años)`, clamp(-peW.z / 2),
    `P/E relativo ${fmtNum(pair.pe.last, 2)} vs media ${fmtNum(peW.mean, 2)}: z = ${fmtNum(peW.z, 2)} (percentil ${fmtNum(peW.pctile, 0)})`);
  else if (pair?.pe) {
    // Datos de P/E malos (control contra iShares o de calidad de la serie): se muestra, pero no entra en la conclusión.
    const cc = pair.pe.crossCheck;
    f.push({ key: 'val', label: 'Valuación relativa (P/E): datos no confiables, fuera de la conclusión', w: 0, score: 0, info: true, bad: true,
      detail: cc?.issues?.length ? `${cc.issues.join('; ')}${cc.isharesRel ? `. P/E relativo con iShares hoy: ${fmtNum(cc.isharesRel, 2)} (sin historia para compararlo)` : ''}`
        : 'Ninguna ventana de la serie de worldperatio pasa el control de calidad (meses repetidos o anteriores al lanzamiento del ETF)' });
  }
  const px = pair?.win?.y5 || pair?.stats;
  const mr = pair?.meanReversion;
  if (px) {
    const ok = !!mr?.stationary;
    add('rev', 'Reversión del precio relativo (cociente vs media 5 años)', clamp(-px.z / 2),
      `z = ${fmtNum(px.z, 2)}${mr ? ` · prueba de reversión: ${ok ? `sí (vida media ~${fmtNum(mr.halfLife, 0)} semanas)` : 'no pasa (peso 0)'}` : ''}`, { w: ok ? M.rev.w : 0 });
  }
  if (pair?.stats) {
    const s = pair.stats;
    // El momentum mira solo 13 semanas; el largo plazo (z del cociente a 5 años) puede ir en sentido contrario: se aclara en el detalle.
    const up = s.chg13 > 0 ? A : B, dn = s.chg13 > 0 ? B : A;
    const lt = px && Math.abs(px.z) >= 0.5 ? ` En el largo plazo es al revés: el cociente está ${px.z < 0 ? 'debajo' : 'encima'} de su media de 5 años (z ${fmtNum(px.z, 2)}), a favor de ${px.z < 0 ? A.name : B.name} por reversión${mr?.stationary ? '' : ' (no cuenta: no pasa la prueba de reversión)'}.` : '';
    add('mom', 'Momentum del cociente (13 semanas, en contra)', clamp(s.chg13 / 10),
      `${up.name} le ganó a ${dn.name} ${fmtNum(Math.abs(s.chg13), 1)}% en 13 semanas; históricamente el que más sube después rinde menos, por eso favorece a ${dn.name}${Math.abs(s.chg13) >= 10 ? ' (puntaje al tope: ±10% o más ya es ±100)' : ''}.${px && Math.sign(-px.z) !== Math.sign(-s.chg13) ? lt : ''}`);
  }
  const ra = k(A, 'policy'), rb = k(B, 'policy');
  if (ra != null && rb != null) add('rates', 'Tendencia de la tasa de política (3 meses, en contra)', clamp((rb - ra) / 75),
    `${A.name} ${ra > 0 ? '+' : ''}${fmtNum(ra, 0)} pb · ${B.name} ${rb > 0 ? '+' : ''}${fmtNum(rb, 0)} pb: el que más baja tasas tiende a rendir menos`);
  // Factores calculados en el servidor con el mismo código que la prueba hacia atrás (semana actual).
  const ms = pair?.model?.s || {}, raw = pair?.model?.raw || {};
  const pct = (v) => `${v > 0 ? '+' : ''}${fmtNum(v, 1)}`;
  if (ms.real != null) add('real', 'Tasa real (política − inflación, en contra)', ms.real,
    `${A.name} ${pct(raw.realA)} pp · ${B.name} ${pct(raw.realB)} pp: el de tasa real más alta tendió a rendir menos`);
  if (ms.usd != null) add('usd', 'Régimen del dólar (3 meses, en contra)', ms.usd,
    `DXY ${pct(raw.dxy)}% en 3 meses; ${raw.em > 0 ? `${A.name} es emergente` : `${B.name} es emergente`}: después de una suba del dólar, los emergentes tendieron a recuperarse`);
  if (ms.embi != null) add('embi', 'Riesgo soberano: EMBI en 3 meses (en contra)', ms.embi,
    `${A.name} ${pct(raw.embiA)} pb · ${B.name} ${pct(raw.embiB)} pb: el que más bajó su spread tendió a rendir menos después`);
  if (ms.cot != null) add('cot', 'Posicionamiento especulativo en la moneda (CFTC, informativo, en contra)', ms.cot,
    `z del neto de los fondos apalancados (3 años): ${A.name} ${fmtNum(raw.cotA, 2)} · ${B.name} ${fmtNum(raw.cotB, 2)}; la moneda más cargada a la compra tendió a rendir menos, pero no mejora el modelo en las dos mitades`);
  if (ms.tot != null) add('tot', 'Términos de intercambio (3 meses, informativo)', ms.tot, `${A.name} ${pct(raw.totA)}% · ${B.name} ${pct(raw.totB)}% (commodities × exposición)`);
  // Crecimiento de ganancias implícito (MSCI): P/E actual / P/E forward − 1. Solo hay dato de hoy (sin historia): informativo.
  const g = (x) => (x?.pe > 0 && x?.peFwd > 0 ? (x.pe / x.peFwd - 1) * 100 : null);
  const ga = g(extra.msciA), gb = g(extra.msciB);
  if (ga != null && gb != null) f.push({ key: 'eps', label: 'Crecimiento de ganancias implícito (MSCI, informativo)', w: 0, score: clamp((ga - gb) / 15), info: true,
    detail: `${A.name} ${pct(ga)}% · ${B.name} ${pct(gb)}% (P/E actual / P/E forward − 1); sin historia para probarlo` });
  const fa = fxApprec3m(A), fb = fxApprec3m(B);
  if (fa != null && fb != null) add('fx', 'Moneda contra el USD (3 meses, informativo)', clamp((fa - fb) / 5), `${A.name} ${fa > 0 ? '+' : ''}${fmtNum(fa, 1)}% · ${B.name} ${fb > 0 ? '+' : ''}${fmtNum(fb, 1)}%`);
  const ia = k(A, 'cpi'), ib = k(B, 'cpi');
  if (ia != null && ib != null) add('cpi', 'Tendencia de la inflación (3 meses, informativo)', clamp((ib - ia) / 100), `${A.name} ${ia > 0 ? '+' : ''}${fmtNum(ia, 0)} pb · ${B.name} ${ib > 0 ? '+' : ''}${fmtNum(ib, 0)} pb`);
  const act = f.filter((x) => x.w > 0);
  const wsum = act.reduce((a, x) => a + x.w, 0);
  const total = wsum ? act.reduce((a, x) => a + x.w * x.score, 0) / wsum : 0;
  const agree = act.filter((x) => Math.sign(x.score) === Math.sign(total) && Math.abs(x.score) >= 0.15).length;
  const strong = Math.abs(total) >= MODEL.strong && agree >= Math.max(2, act.length - 1) && act.length >= 3;
  const fav = total > 0 ? A : B, other = total > 0 ? B : A;
  const verdict = strong ? { kind: 'strong', text: `Long ${fav.name} / short ${other.name}`, fav }
    : Math.abs(total) >= MODEL.tilt ? { kind: 'tilt', text: `Sesgo a favor de ${fav.name}`, fav }
    : { kind: 'neutral', text: 'Sin ventaja clara', fav: null };
  // Lectura: valuación y momentum en sentido opuesto = el cociente está barato pero sigue cayendo (o caro y subiendo).
  const v = f.find((x) => x.key === 'val'), r = f.find((x) => x.key === 'rev'), m = f.find((x) => x.key === 'mom');
  const ref = v || r;
  // Con el momentum en contra (v2), "barato y sigue cayendo" suma a favor: ya no es un conflicto.
  const conflict = false; void ref;
  // Precio barato pero P/E no: el cociente cayó por ganancias, no por valuación.
  const earningsDriven = v && r && r.score >= 0.4 && v.score < 0.15 ? 'a' : v && r && r.score <= -0.4 && v.score > -0.15 ? 'b' : null;
  return { factors: f, total, agree, verdict, conflict, earningsDriven, trend: pair?.trend || null };
}


/**
 * Señales entre dos sectores de EE.UU. (A vs B) con el modelo s1 (src/model.js): reversión del precio relativo 70 y momentum de 12 meses 30;
 * P/E relativo, momentum de 13 semanas y sensibilidad macro como informativos. `pair` = respuesta del endpoint spair.
 */
export function sectorSignals(A, B, pair) {
  const M = SECTOR_MODEL.factors;
  const f = [];
  const add = (key, label, raw, detail) => { const m = M[key]; f.push({ key, label, w: m.w, raw, score: clamp(m.sign * raw), info: !m.w, detail }); };
  const px = pair?.win?.y5 || pair?.stats;
  const mr = pair?.meanReversion;
  if (px) add('rev', 'Reversión del precio relativo (cociente vs media 5 años)', clamp(-px.z / 2),
    `z = ${fmtNum(px.z, 2)}${mr ? ` · prueba de reversión (ADF): ${mr.stationary ? `sí, vida media ~${fmtNum(mr.halfLife, 0)} semanas` : 'no pasa (la señal es menos confiable)'}` : ''}`);
  if (pair?.mom12) add('mom12', 'Momentum de 12 meses (sin el último)', pair.mom12.score, `${pair.mom12.chg > 0 ? '+' : ''}${fmtNum(pair.mom12.chg, 1)}% el cociente entre hace 12 meses y hace 1`);
  const peW = pair?.pe && [pair.pe.win?.y10, pair.pe.win?.y3].find((w) => w?.ok);
  if (peW) add('val', `Valuación relativa (P/E vs ${peW.years} años, informativo)`, clamp(-peW.z / 2), `P/E relativo ${fmtNum(pair.pe.last, 2)} vs media ${fmtNum(peW.mean, 2)}: z = ${fmtNum(peW.z, 2)}`);
  if (pair?.stats) add('mom', 'Momentum de 13 semanas (informativo)', clamp(pair.stats.chg13 / 10), `${pair.stats.chg13 > 0 ? '+' : ''}${fmtNum(pair.stats.chg13, 1)}%`);
  if (pair?.macro) {
    const top = [...pair.macro.parts].sort((x, y) => Math.abs(y.contrib) - Math.abs(x.contrib)).slice(0, 2);
    add('macro', 'Sensibilidad macro × tendencias de 13 semanas (informativo)', pair.macro.score,
      `explica ${pair.macro.pred > 0 ? '+' : ''}${fmtNum(pair.macro.pred, 1)}% del cociente; sobre todo ${top.map((p) => `${p.label} (${p.contrib > 0 ? '+' : ''}${fmtNum(p.contrib, 1)}%)`).join(' y ')}`);
  }
  const act = f.filter((x) => x.w > 0);
  const wsum = act.reduce((a, x) => a + x.w, 0);
  const total = wsum ? act.reduce((a, x) => a + x.w * x.score, 0) / wsum : 0;
  const agree = act.filter((x) => Math.sign(x.score) === Math.sign(total) && Math.abs(x.score) >= 0.15).length;
  const strong = Math.abs(total) >= SECTOR_MODEL.strong && agree === act.length && act.length >= 2;
  const fav = total > 0 ? A : B, other = total > 0 ? B : A;
  const verdict = strong ? { kind: 'strong', text: `Long ${fav.name} / short ${other.name}`, fav }
    : Math.abs(total) >= SECTOR_MODEL.tilt ? { kind: 'tilt', text: `Sesgo a favor de ${fav.name}`, fav }
    : { kind: 'neutral', text: 'Sin ventaja clara', fav: null };
  return { factors: f, total, agree, verdict };
}
