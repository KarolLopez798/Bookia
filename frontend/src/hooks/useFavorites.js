// Favoritos del lector (FR-039): el conmutador de cada libro y la lista de «Mis favoritos»
import { useCallback, useState } from 'react';
import { addFavorite, listFavorites, removeFavorite } from '../services/favoritesService.js';
import { usePagedResource } from './usePagedResource.js';

/**
 * Estado de favorito de un libro con cambio optimista: la interfaz cambia al momento y vuelve
 * al estado anterior si la API falla. `onChange(isFavorite)` se llama cuando la API confirma.
 * Para otro libro, el componente que lo usa debe montarse de nuevo (key={book.id}).
 */
export function useFavoriteToggle(bookId, initial = false, { onChange } = {}) {
  const [isFavorite, setIsFavorite] = useState(Boolean(initial));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);

  const toggle = useCallback(async () => {
    if (pending) return;
    const next = !isFavorite;
    setIsFavorite(next);
    setPending(true);
    setError(null);
    try {
      await (next ? addFavorite(bookId) : removeFavorite(bookId));
      onChange?.(next);
    } catch (toggleError) {
      setIsFavorite(!next);
      setError(toggleError);
    } finally {
      setPending(false);
    }
  }, [bookId, isFavorite, pending, onChange]);

  return { isFavorite, pending, error, toggle };
}

/** Página de los favoritos del lector de la sesión, con su disponibilidad actual. */
export function useMyFavorites() {
  return usePagedResource(listFavorites);
}
