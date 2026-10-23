// Carga la librería de la sesión (GET /api/myStore) para el panel, el inventario y los ajustes
import { useCallback, useEffect, useState } from 'react';
import { getMyStore } from '../services/myStoreService.js';

export function useMyStore() {
  const [store, setStore] = useState(null);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setError(null);
    getMyStore()
      .then((result) => active && setStore(result))
      .catch((loadError) => active && setError(loadError));
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const reload = useCallback(() => setReloadKey((key) => key + 1), []);
  return { store, error, reload, setStore, suspended: store?.status === 'suspended' };
}
