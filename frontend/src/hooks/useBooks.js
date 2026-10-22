// Catálogo con el estado en la URL, para compartir búsquedas y usar Atrás:
// q, genre, author_id (+ author_name para mostrarlo), available, min_price, max_price y page
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { listBooks } from '../services/booksService.js';

export const FILTER_KEYS = [
  'q',
  'genre',
  'author_id',
  'author_name',
  'available',
  'min_price',
  'max_price',
];
const API_KEYS = ['q', 'genre', 'author_id', 'available', 'min_price', 'max_price'];

export function useBooks() {
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = Object.fromEntries(FILTER_KEYS.map((key) => [key, searchParams.get(key) ?? '']));
  const page = Math.max(1, Number.parseInt(searchParams.get('page'), 10) || 1);
  // Clave estable de los parámetros que van a la API, para no repetir peticiones
  const apiQuery = JSON.stringify(
    Object.fromEntries(API_KEYS.filter((key) => filters[key]).map((key) => [key, filters[key]])),
  );

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    listBooks({ ...JSON.parse(apiQuery), page })
      .then((result) => active && setData(result))
      .catch((loadError) => active && setError(loadError))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [apiQuery, page, reloadKey]);

  /** Cambia filtros en la URL. Cambiar cualquier filtro vuelve a la página 1. */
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
    ...filters,
    page,
    data,
    loading,
    error,
    hasFilters: API_KEYS.some((key) => filters[key]),
    setParams,
    clearFilters,
    reload,
  };
}
