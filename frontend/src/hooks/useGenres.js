// Lista de categorías (los géneros de V1) para los selectores y la página de categorías
import { useEffect, useState } from 'react';
import { listGenres } from '../services/configService.js';

export function useGenres() {
  const [genres, setGenres] = useState([]);
  const [error, setError] = useState(null);
  useEffect(() => {
    let active = true;
    listGenres()
      .then((result) => active && setGenres(result))
      .catch((loadError) => active && setError(loadError));
    return () => {
      active = false;
    };
  }, []);
  return { genres, error };
}
