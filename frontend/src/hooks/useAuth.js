// Acceso a la sesión: {user, status: 'loading'|'authenticated'|'anonymous', login, register,
// logout, setUser}
import { useContext } from 'react';
import { AuthContext } from '../context/AuthContext.jsx';

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return context;
}
