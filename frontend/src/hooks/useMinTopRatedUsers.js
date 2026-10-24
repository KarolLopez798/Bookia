// Mínimo de lectores distintos para entrar en Mejor calificados (GET /config, FR-046). Mientras
// llega se anuncia el valor por defecto de la API; el ranking lo filtra siempre la API
import { useEffect, useState } from 'react';
import { getConfig } from '../services/configService.js';

export const DEFAULT_MIN_TOP_RATED_USERS = 5;

export function useMinTopRatedUsers() {
  const [minUsers, setMinUsers] = useState(DEFAULT_MIN_TOP_RATED_USERS);

  useEffect(() => {
    let active = true;
    getConfig()
      .then((config) => {
        if (active && config?.min_top_rated_users) setMinUsers(config.min_top_rated_users);
      })
      .catch(() => {
        // Sin configuración se mantiene el valor por defecto
      });
    return () => {
      active = false;
    };
  }, []);

  return minUsers;
}
