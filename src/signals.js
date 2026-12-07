// Señales para Comparar (A vs B). Módulo sin JSX para poder testearlo en Node.
import { kpiByKey, fmtNum } from './format.js';
import { MODEL, SECTOR_MODEL } from './model.js';

const clamp = (v, a = -1, b = 1) => Math.max(a, Math.min(b, v));
/** Apreciación de la moneda local contra el USD en 3 meses (%, + = se aprecia). USDXXX sube = se deprecia; EURUSD y DXY al revés. */
const fxApprec3m = (p) => { const k = kpiByKey(p, 'fx'); const m3 = k?.trend?.m3; if (m3 == null) return null; return ['eu', 'us'].includes(p.id) ? m3 : -m3; };
/**
 * Señales A vs B (cada una de −1 a +1; + favorece a A), con el modelo v2 de src/model.js (calibrado con la prueba hacia atrás):
 * - Valuación relativa (30): z del P/E relativo A/B contra su historia (10 años si pasa el control de calidad; si no, 3). z −2 → +1.
 * - Reversión del precio relativo (30, solo si el cociente pasa la prueba de reversión a la media; si no, 0): z del cociente a 5 años.
 * - Momentum del cociente (20, en contra): el que más subió en 13 semanas tiende a rendir menos después.
 * - Tasas (20, en contra): el país que más bajó su tasa de política en 3 meses tiende a rendir menos.
 * - Moneda e inflación: solo informativos (sin poder predictivo estable en la prueba).
 */
export function pairSignals(A, B, pair) {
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
  const px = pair?.win?.y5 || pair?.stats;
  const mr = pair?.meanReversion;
  if (px) {
    const ok = !!mr?.stationary;
    add('rev', 'Reversión del precio relativo (cociente vs media 5 años)', clamp(-px.z / 2),
      `z = ${fmtNum(px.z, 2)}${mr ? ` · prueba de reversión: ${ok ? `sí (vida media ~${fmtNum(mr.halfLife, 0)} semanas)` : 'no pasa (peso 0)'}` : ''}`, { w: ok ? M.rev.w : 0 });
  }
  if (pair?.stats) {
    const s = pair.stats;
    add('mom', 'Momentum del cociente (13 semanas, en contra)', clamp(s.chg13 / 10), `${s.chg13 > 0 ? '+' : ''}${fmtNum(s.chg13, 1)}%: históricamente, el que más sube después rinde menos`);
  }
  const ra = k(A, 'policy'), rb = k(B, 'policy');
  if (ra != null && rb != null) add('rates', 'Tendencia de la tasa de política (3 meses, en contra)', clamp((rb - ra) / 75),
    `${A.name} ${ra > 0 ? '+' : ''}${fmtNum(ra, 0)} pb · ${B.name} ${rb > 0 ? '+' : ''}${fmtNum(rb, 0)} pb: el que más baja tasas tiende a rendir menos`);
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
