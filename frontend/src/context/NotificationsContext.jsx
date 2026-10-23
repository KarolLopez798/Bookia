// Contador de notificaciones no leídas (research V2-R9 y V2-R16): se consulta al navegar y cada
// NOTIFICATION_POLL_MS (GET /config) solo mientras la pestaña está visible. Va dentro del router
// porque escucha la navegación; sin `children`, muestra la ruta hija (Outlet)
import { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router';
import { useAuth } from '../hooks/useAuth.js';
import { getConfig } from '../services/configService.js';
import { getUnreadCount } from '../services/notificationsService.js';

export const NotificationsContext = createContext(null);
export const DEFAULT_POLL_MS = 60000;

const isVisible = () => document.visibilityState !== 'hidden';

export function NotificationsProvider({ children }) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const [count, setCount] = useState(0);
  const [pollMs, setPollMs] = useState(DEFAULT_POLL_MS);
  const userId = user?.id ?? null;
  // Evita que una respuesta tardía de otra sesión cambie el contador (va antes que los demás
  // efectos, que se ejecutan en orden de declaración)
  const sessionRef = useRef(userId);
  useEffect(() => {
    sessionRef.current = userId;
  }, [userId]);

  const refresh = useCallback(async () => {
    const requestedFor = sessionRef.current;
    if (!requestedFor) return;
    try {
      const result = await getUnreadCount();
      if (sessionRef.current === requestedFor) setCount(result?.count ?? 0);
    } catch {
      // Sin red o con la sesión caducada se mantiene el último valor hasta la siguiente consulta
    }
  }, []);

  useEffect(() => {
    let active = true;
    getConfig()
      .then(
        (config) =>
          active && config?.notification_poll_ms && setPollMs(config.notification_poll_ms),
      )
      .catch(() => {
        // Sin configuración se usa el intervalo por defecto
      });
    return () => {
      active = false;
    };
  }, []);

  // Al iniciar sesión y en cada navegación
  useEffect(() => {
    if (userId) refresh();
    else setCount(0);
  }, [userId, pathname, refresh]);

  // Polling solo con la pestaña visible: se detiene al ocultarla y se reanuda al volver
  useEffect(() => {
    if (!userId) return undefined;
    let timer = null;
    const start = () => {
      if (timer === null) timer = setInterval(refresh, pollMs);
    };
    const stop = () => {
      clearInterval(timer);
      timer = null;
    };
    const onVisibilityChange = () => {
      if (isVisible()) {
        refresh();
        start();
      } else {
        stop();
      }
    };
    if (isVisible()) start();
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [userId, pollMs, refresh]);

  const value = useMemo(() => ({ count, refresh }), [count, refresh]);
  return (
    <NotificationsContext.Provider value={value}>
      {children ?? <Outlet />}
    </NotificationsContext.Provider>
  );
}
