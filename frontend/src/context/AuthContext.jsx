// Estado global de la sesión (research R14): se inicializa con GET /api/auth/me
import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import * as authService from '../services/authService.js';
import { UNAUTHORIZED_EVENT } from '../services/apiClient.js';
import { removeBrowserSubscription } from '../services/notificationSettingsService.js';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState('loading');

  const applyUser = useCallback((nextUser) => {
    setUser(nextUser);
    setStatus(nextUser ? 'authenticated' : 'anonymous');
  }, []);

  useEffect(() => {
    let active = true;
    authService
      .me()
      .then((currentUser) => active && applyUser(currentUser))
      .catch(() => active && applyUser(null));
    return () => {
      active = false;
    };
  }, [applyUser]);

  // Un 401 en cualquier petición significa que la sesión caducó o la cuenta se desactivó:
  // las rutas protegidas redirigen al login al quedarse sin usuario
  useEffect(() => {
    const onUnauthorized = () => applyUser(null);
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, [applyUser]);

  const login = useCallback(
    async (email, password) => {
      const loggedUser = await authService.login(email, password);
      applyUser(loggedUser);
      return loggedUser;
    },
    [applyUser],
  );

  const register = useCallback(
    async (fields) => {
      const newUser = await authService.register(fields);
      applyUser(newUser);
      return newUser;
    },
    [applyUser],
  );

  const logout = useCallback(async () => {
    try {
      // Antes de perder la sesión, este navegador deja de recibir los avisos de la cuenta (V3)
      await removeBrowserSubscription().catch(() => {});
      await authService.logout();
    } finally {
      applyUser(null);
    }
  }, [applyUser]);

  const value = useMemo(
    () => ({ user, status, login, register, logout, setUser: applyUser }),
    [user, status, login, register, logout, applyUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
