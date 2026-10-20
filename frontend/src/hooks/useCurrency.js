// Moneda configurada en la API (GET /api/config); MXN mientras llega, igual que el backend
import { useEffect, useState } from 'react';
import { getConfig } from '../services/configService.js';

export const DEFAULT_CURRENCY = 'MXN';

export function useCurrency() {
  const [currency, setCurrency] = useState(DEFAULT_CURRENCY);

  useEffect(() => {
    let active = true;
    getConfig()
      .then((config) => active && config?.currency && setCurrency(config.currency))
      .catch(() => {
        // Sin configuración se mantiene la moneda por defecto; los precios siguen en centavos
      });
    return () => {
      active = false;
    };
  }, []);

  return currency;
}
