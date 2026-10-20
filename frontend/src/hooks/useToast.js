// Mensaje de confirmación tras guardar o borrar. Puede llegar con la navegación
// (navigate(ruta, {state: {toast}})) o mostrarse en la propia página con show().
import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';

export const TOAST_DURATION_MS = 4000;

export function useToast() {
  const location = useLocation();
  const navigate = useNavigate();
  const [message, setMessage] = useState(null);
  const incoming = location.state?.toast;

  // Se consume el mensaje de la navegación para que no reaparezca al recargar o volver
  useEffect(() => {
    if (!incoming) return;
    setMessage(incoming);
    navigate(`${location.pathname}${location.search}`, { replace: true, state: null });
  }, [incoming, location.pathname, location.search, navigate]);

  useEffect(() => {
    if (!message) return undefined;
    const timer = setTimeout(() => setMessage(null), TOAST_DURATION_MS);
    return () => clearTimeout(timer);
  }, [message]);

  const dismiss = useCallback(() => setMessage(null), []);
  return { message, show: setMessage, dismiss };
}
