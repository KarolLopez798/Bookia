// Listados de administración paginados con q y page en la URL (T061)
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';

/** fetchPage({q, page}) debe ser una función estable (definida fuera del componente). */
export function useAdminList(fetchPage) {
  const [searchParams, setSearchParams] = useSearchParams();
  const q = searchParams.get('q') ?? '';
  const page = Math.max(1, Number.parseInt(searchParams.get('page'), 10) || 1);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetchPage({ q: q || undefined, page })
      .then((result) => active && setData(result))
      .catch((loadError) => active && setError(loadError))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [fetchPage, q, page, reloadKey]);

  const setQuery = useCallback(
    (term) => setSearchParams(term ? { q: term } : {}, { replace: true }),
    [setSearchParams],
  );
  const setPage = useCallback(
    (nextPage) =>
      setSearchParams((current) => {
        const next = new URLSearchParams(current);
        if (nextPage > 1) next.set('page', String(nextPage));
        else next.delete('page');
        return next;
      }),
    [setSearchParams],
  );
  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  return { q, page, data, loading, error, setQuery, setPage, reload };
}
