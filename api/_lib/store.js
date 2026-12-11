// Guardado chico entre pedidos: Runtime Cache de Vercel (clave-valor por región, con vencimiento; puede desalojar entradas si se llena,
// así que es "mejor esfuerzo", no una base de datos). Fuera de Vercel (local, tests) usa un Map en memoria.
import { getCache } from '@vercel/functions';

const mem = new Map();
const onVercel = () => !!process.env.VERCEL;
let cache = null;
const rc = () => (cache ||= getCache({ namespace: 'panel-macro' }));

export async function storeGet(key) {
  if (!onVercel()) {
    const e = mem.get(key);
    return e && e.exp > Date.now() ? e.v : undefined;
  }
  try { return await rc().get(key); } catch { return undefined; }
}

export async function storeSet(key, value, ttlSeconds) {
  if (!onVercel()) { mem.set(key, { v: value, exp: Date.now() + ttlSeconds * 1000 }); return; }
  try { await rc().set(key, value, { ttl: ttlSeconds, tags: ['calendar'] }); } catch { /* sin guardado: el dato del día sigue saliendo del feed */ }
}

/**
 * Último dato bueno de una fuente lenta o intermitente: si `fn` responde, se guarda (por defecto 30 días); si falla (timeout, 5xx),
 * se usa lo guardado y se avisa con `onStale(fecha)`. Para datos que cambian poco (trimestrales/anuales: Banco Mundial, FMI).
 */
export async function lastGood(key, fn, { ttl = 30 * 86400, onStale } = {}) {
  try {
    const v = await fn();
    await storeSet(`lg:${key}`, { v, at: new Date().toISOString() }, ttl);
    return v;
  } catch (e) {
    const saved = await storeGet(`lg:${key}`);
    if (saved?.v === undefined) throw e;
    onStale?.(saved.at, e);
    return saved.v;
  }
}
