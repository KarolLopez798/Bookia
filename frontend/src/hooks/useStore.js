// Carga un establecimiento (formulario de edición e inventario)
import { useCallback, useEffect, useState } from 'react';
import { getStore } from '../services/storesService.js';

// Un id inexistente da 404 y uno mal formado, 400: en ambos casos se muestra "no encontrado"
const isNotFound = (error) => error?.status === 404 || error?.code === 'VALIDATION_ERROR';

export function useStore(id) {
  const [store, setStore] = useState(null);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setError(null);
    getStore(id)
      .then((result) => active && setStore(result))
      .catch((loadError) => active && setError(loadError));
    return () => {
      active = false;
    };
  }, [id, reloadKey]);

  const reload = useCallback(() => setReloadKey((key) => key + 1), []);
  return { store, error, notFound: isNotFound(error), reload };
}
