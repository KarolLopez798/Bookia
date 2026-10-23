// Listado paginado de reservas con el filtro de estado en la URL (?status=; '' = todas). Lo usan
// las reservas del lector y las de la librería
import { useCallback } from 'react';
import { useSearchParams } from 'react-router';
import { useAdminList } from './useAdminList.js';

/** fetchReservations({status, page}) debe ser una función estable (un servicio). */
export function useReservations(fetchReservations, { defaultStatus = '' } = {}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const status = searchParams.get('status') ?? defaultStatus;
  const fetchPage = useCallback(
    ({ page }) => fetchReservations({ status: status || undefined, page }),
    [fetchReservations, status],
  );
  const list = useAdminList(fetchPage);
  // Cambiar de filtro vuelve a la primera página
  const setStatus = useCallback((value) => setSearchParams({ status: value }), [setSearchParams]);
  return { ...list, status, setStatus };
}
