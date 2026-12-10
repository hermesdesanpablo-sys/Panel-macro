// Cronogramas de bonos que amortizan y tienen cupón escalonado (onvista calcula su TIR como si fueran bullet: rinde de menos y la duration sale larga).
// Globales de Argentina 2020 (ley Nueva York), prospecto del canje de 2020: cupón escalonado por año que empieza el 9-jul y amortización
// en cuotas semestrales iguales (9-ene / 9-jul). Cupón = tasa del período sobre el valor residual al inicio del período.
// Precio: limpio por 100 de valor residual (como cotizan las bolsas alemanas).
const sem = (from, n, pct) => Array.from({ length: n }, (_, i) => {
  const [y, m] = from.split('-').map(Number);
  const k = (m === 1 ? 0 : 1) + i;
  return [`${y + Math.floor(k / 2)}-${k % 2 ? '07' : '01'}-09`, pct];
});
export const SCHEDULES = {
  US040114HX11: { name: 'GD29', coupons: [['2020-07-09', 1]], amort: sem('2025-01', 10, 10) },
  US040114HS26: { name: 'GD30', coupons: [['2020-07-09', 0.125], ['2021-07-09', 0.5], ['2023-07-09', 0.75], ['2027-07-09', 1.75]], amort: [['2024-07-09', 4], ...sem('2025-01', 12, 8)] },
  US040114HT09: { name: 'GD35', coupons: [['2020-07-09', 0.125], ['2021-07-09', 1.125], ['2022-07-09', 1.5], ['2023-07-09', 3.625], ['2024-07-09', 4.125], ['2027-07-09', 4.75], ['2028-07-09', 5]], amort: sem('2031-01', 10, 10) },
  US040114HU71: { name: 'GD38', coupons: [['2020-07-09', 0.125], ['2021-07-09', 2], ['2022-07-09', 3.875], ['2023-07-09', 4.25], ['2024-07-09', 5]], amort: sem('2027-07', 22, 100 / 22) },
  US040114HV54: { name: 'GD41', coupons: [['2020-07-09', 0.125], ['2021-07-09', 2.5], ['2022-07-09', 3.5], ['2029-07-09', 4.875]], amort: sem('2028-01', 28, 100 / 28) },
  US040114HW38: { name: 'GD46', coupons: [['2020-07-09', 0.125], ['2021-07-09', 1.125], ['2022-07-09', 1.5], ['2023-07-09', 3.625], ['2024-07-09', 4.125], ['2027-07-09', 4.375], ['2028-07-09', 5]], amort: sem('2025-01', 44, 100 / 44) },
};

const d30 = (a, b) => { // días 30/360 (US)
  const [y1, m1, x1] = a.split('-').map(Number), [y2, m2, x2] = b.split('-').map(Number);
  return 360 * (y2 - y1) + 30 * (m2 - m1) + (Math.min(x2, 30) - Math.min(x1, 30));
};
const rateAt = (s, payDate) => { let r = 0; for (const [from, c] of s.coupons) if (payDate > from) r = c; return r; };

/** Flujos futuros por 100 de residual + cupón corrido. Devuelve { cf: [{d, t, v}], residual, accrued, wal }. */
export function cashflows(s, settleIso) {
  const pays = [...new Set([...s.amort.map(([d]) => d)])].sort();
  const first = pays[0], last = pays.at(-1);
  // Fechas de pago semestrales desde 2020-07-09 hasta el vencimiento.
  const dates = [];
  for (let y = 2021; ; y++) { for (const m of ['01', '07']) { const d = `${y}-${m}-09`; if (d > last) break; dates.push(d); } if (`${y}-07-09` >= last) break; }
  let out = 100;
  for (const d of dates) if (d <= settleIso) out -= s.amort.filter(([x]) => x === d).reduce((a, [, v]) => a + v, 0);
  if (out <= 1e-9) return null;
  const prev = [...dates].reverse().find((d) => d <= settleIso) || '2020-07-09';
  const next = dates.find((d) => d > settleIso);
  const accrued = (rateAt(s, next) / 2) * (d30(prev, settleIso) / 180); // por 100 de residual
  const cf = [];
  let rem = out;
  for (const d of dates.filter((x) => x > settleIso)) {
    const a = s.amort.filter(([x]) => x === d).reduce((x, [, v]) => x + v, 0);
    cf.push({ d, t: d30(settleIso, d) / 360, v: ((rem * rateAt(s, d)) / 200 + a) / out * 100, am: a / out * 100 });
    rem -= a;
  }
  const wal = cf.reduce((x, f) => x + f.t * f.am, 0) / 100;
  return { cf, residual: out, accrued, wal, first, last };
}

/** TIR semestral (%) y duration modificada desde el precio limpio por 100 de residual. */
export function ytmSchedule(clean, s, settleIso) {
  const c = cashflows(s, settleIso);
  if (!c || !(clean > 0)) return null;
  const dirty = clean + c.accrued;
  const pv = (y) => c.cf.reduce((a, f) => a + f.v / Math.pow(1 + y / 2, 2 * f.t), 0);
  let lo = -0.5, hi = 2;
  if (pv(hi) > dirty || pv(lo) < dirty) return null;
  for (let i = 0; i < 100; i++) { const m = (lo + hi) / 2; if (pv(m) > dirty) lo = m; else hi = m; }
  const y = (lo + hi) / 2;
  const mac = c.cf.reduce((a, f) => a + f.t * f.v / Math.pow(1 + y / 2, 2 * f.t), 0) / dirty;
  return { ytm: y * 100, dur: mac / (1 + y / 2), wal: c.wal, residual: c.residual, accrued: c.accrued };
}
