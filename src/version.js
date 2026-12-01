// Aviso de versión nueva: la página se carga una sola vez y "Recargar" solo trae datos nuevos, así que después de un deploy el
// navegador puede seguir mostrando el código viejo. Se compara el bundle que está corriendo (/assets/index-<hash>.js) con el que
// referencia hoy el index.html publicado; si cambió, se avisa para recargar la página.
import { useEffect, useState, useCallback } from 'react';

/** Nombre del bundle principal en un HTML (o null). */
export const bundleIn = (html) => /\/assets\/index-[\w-]+\.js/.exec(html || '')?.[0] || null;

const running = () => (typeof document === 'undefined' ? null : bundleIn(document.querySelector('script[type="module"][src*="/assets/index-"]')?.getAttribute('src')));

/** true cuando el sitio publicado tiene otro bundle que el que corre en esta pestaña. En desarrollo (sin bundle) no hace nada. */
export function useNewVersion() {
  const [isNew, setNew] = useState(false);
  const check = useCallback(async () => {
    const mine = running();
    if (!mine || isNew) return;
    try {
      const r = await fetch(`/?v=${Date.now()}`, { cache: 'no-store', credentials: 'same-origin' });
      if (!r.ok) return;
      const live = bundleIn(await r.text());
      if (live && live !== mine) setNew(true);
    } catch { /* sin red: se vuelve a probar en el próximo control */ }
  }, [isNew]);
  useEffect(() => {
    check();
    const t = setInterval(() => document.visibilityState === 'visible' && check(), 5 * 60_000);
    const onFocus = () => check();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(t); window.removeEventListener('focus', onFocus); };
  }, [check]);
  return [isNew, check];
}
