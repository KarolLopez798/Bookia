// Acceso al contador de notificaciones no leídas: {count, refresh}
import { useContext } from 'react';
import { NotificationsContext } from '../context/NotificationsContext.jsx';

export function useNotifications() {
  const context = useContext(NotificationsContext);
  if (!context) throw new Error('useNotifications debe usarse dentro de NotificationsProvider');
  return context;
}
