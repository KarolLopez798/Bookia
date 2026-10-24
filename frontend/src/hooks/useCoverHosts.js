// Dominios de portadas que admite la API (GET /api/config, T108). Lista vacía mientras llega:
// el formulario no los anuncia, pero la API sigue validando cover_url
import { useEffect, useState } from 'react';
import { getConfig } from '../services/configService.js';

export function useCoverHosts() {
  const [hosts, setHosts] = useState([]);

  useEffect(() => {
    let active = true;
    getConfig()
      .then(
        (config) => active && Array.isArray(config?.cover_hosts) && setHosts(config.cover_hosts),
      )
      .catch(() => {
        // Sin configuración no se muestra la lista; la API sigue rechazando otros dominios
      });
    return () => {
      active = false;
    };
  }, []);

  return hosts;
}
