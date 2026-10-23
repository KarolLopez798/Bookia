// Listado paginado de la API con la página en el estado local (favoritos y reseñas).
// `fetchPage({page})` debe ser estable (una función del servicio o un useCallback).
import { useCallback, useEffect, useState } from 'react';

export function usePagedResource(fetchPage) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetchPage({ page })
      .then((result) => {
        if (!active) return;
        // Si se borró el último elemento de la última página, se vuelve a la anterior
        if (result.items.length === 0 && page > 1) setPage(page - 1);
        else setData(result);
      })
      .catch((loadError) => active && setError(loadError))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [fetchPage, page, reloadKey]);

  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  return { page, setPage, data, loading, error, reload };
}
