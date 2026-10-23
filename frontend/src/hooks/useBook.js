// Detalle de un libro con su disponibilidad por establecimiento
import { useCallback, useEffect, useState } from 'react';
import { getBook } from '../services/booksService.js';

// Un id inexistente da 404 y uno mal formado, 400: para el visitante ambos son "no encontrado"
const isNotFound = (error) => error?.status === 404 || error?.code === 'VALIDATION_ERROR';

export function useBook(id) {
  const [book, setBook] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    getBook(id)
      .then((result) => active && setBook(result))
      .catch((loadError) => active && setError(loadError))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [id, reloadKey]);

  const reload = useCallback(() => setReloadKey((key) => key + 1), []);
  // Vuelve a pedir el libro sin mostrar la carga (M5: el promedio tras publicar una reseña);
  // si falla, se mantiene lo que ya se muestra
  const refresh = useCallback(
    () =>
      getBook(id)
        .then(setBook)
        .catch(() => {}),
    [id],
  );

  return { book, loading, error, notFound: isNotFound(error), reload, refresh };
}
