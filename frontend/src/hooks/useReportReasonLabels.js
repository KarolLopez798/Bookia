// Textos de los motivos de reporte (GET /config, decisión D12). Mientras llegan, o si fallan, se
// muestra el código del motivo
import { useEffect, useState } from 'react';
import { getConfig } from '../services/configService.js';

export function useReportReasonLabels() {
  const [labels, setLabels] = useState({});

  useEffect(() => {
    let active = true;
    getConfig()
      .then((config) => {
        if (!active) return;
        const reasons = config?.report_reasons ?? [];
        setLabels(Object.fromEntries(reasons.map(({ code, label }) => [code, label])));
      })
      .catch(() => {
        // Sin configuración se muestran los códigos
      });
    return () => {
      active = false;
    };
  }, []);

  return labels;
}
