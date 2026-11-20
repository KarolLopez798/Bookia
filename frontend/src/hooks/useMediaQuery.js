// Estado de una media query que se actualiza al cambiar el ancho (por ejemplo, al girar el móvil).
// Sin matchMedia (pruebas con jsdom) devuelve `fallback`
import { useCallback, useSyncExternalStore } from 'react';

// `lg` de Tailwind: por debajo, las tablas anchas pasan a tarjetas (H9). A 768 px las tablas del
// inventario (860 px) y de libros (760 px más los márgenes) todavía se desplazaban
export const WIDE_QUERY = '(min-width: 1024px)';

export function useMediaQuery(query, fallback = true) {
  const subscribe = useCallback(
    (onChange) => {
      if (!window.matchMedia) return () => {};
      const list = window.matchMedia(query);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    [query],
  );
  const getSnapshot = () => (window.matchMedia ? window.matchMedia(query).matches : fallback);
  return useSyncExternalStore(subscribe, getSnapshot, () => fallback);
}
