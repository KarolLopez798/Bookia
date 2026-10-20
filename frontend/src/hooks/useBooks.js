// Catálogo con el estado en la URL (q, genre y page), para compartir búsquedas y usar Atrás
// (contracts/ui-routes.md § Comportamiento común)
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { listBooks } from '../services/booksService.js';

export function useBooks() {
  const [searchParams, setSearchParams] = useSearchParams();
  const q = searchParams.get('q') ?? '';
  const genre = searchParams.get('genre') ?? '';
  const page = Math.max(1, Number.parseInt(searchParams.get('page'), 10) || 1);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    listBooks({ q: q || undefined, genre: genre || undefined, page })
      .then((result) => active && setData(result))
      .catch((loadError) => active && setError(loadError))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [q, genre, page, reloadKey]);

  /** Cambia filtros en la URL. Cambiar la búsqueda o el género vuelve a la página 1. */
  const setParams = useCallback(
    (changes, { replace = false } = {}) => {
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);
          for (const [key, value] of Object.entries(changes)) {
            if (value === undefined || value === null || value === '') next.delete(key);
            else next.set(key, String(value));
          }
          if (!('page' in changes)) next.delete('page');
          if (next.get('page') === '1') next.delete('page');
          return next;
        },
        { replace },
      );
    },
    [setSearchParams],
  );

  const clearFilters = useCallback(() => setSearchParams({}), [setSearchParams]);
  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  return {
    q,
    genre,
    page,
    data,
    loading,
    error,
    hasFilters: Boolean(q || genre),
    setParams,
    clearFilters,
    reload,
  };
}
