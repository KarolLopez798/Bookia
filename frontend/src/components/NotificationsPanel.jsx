// Panel desplegable de notificaciones (T106): tarjetas pequeñas con todas las notificaciones del
// sistema, de la más reciente a la más antigua, sin salir de la página. Abrir una tarjeta la marca
// como leída y lleva a su destino; «Cargar más» añade la página siguiente. `align` dice hacia qué
// lado de la campana se abre, para que no se salga de la pantalla
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useNotifications } from '../hooks/useNotifications.js';
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../services/notificationsService.js';
import { formatDateTime } from '../utils/formatDate.js';

function NotificationCard({ notification, onOpen }) {
  const unread = !notification.read_at;
  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(notification)}
        className={`flex w-full flex-col gap-1 rounded-[14px] border px-3.5 py-2.5 text-left text-[15px] text-ink hover:bg-navy/5 ${
          unread ? 'border-accent bg-accent-soft' : 'border-line bg-white'
        }`}
      >
        <span className="flex items-center gap-2 text-xs text-muted">
          {unread && (
            <span className="rounded-full bg-accent px-2 py-0.5 font-bold text-white">Nueva</span>
          )}
          {formatDateTime(notification.created_at)}
        </span>
        <span>{notification.message}</span>
      </button>
    </li>
  );
}

export function NotificationsPanel({ id, align = 'right', onClose }) {
  const { count, refresh } = useNotifications();
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async (pageToLoad) => {
    setLoading(true);
    setError(null);
    try {
      const result = await listNotifications({ page: pageToLoad });
      setItems((current) => (pageToLoad === 1 ? result.items : [...current, ...result.items]));
      setPage(pageToLoad);
      setTotalPages(result.total_pages);
    } catch (loadError) {
      setError(loadError);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(1);
  }, [load]);

  async function open(notification) {
    if (!notification.read_at) {
      try {
        await markNotificationRead(notification.id);
      } catch {
        // Aunque falle, se navega: la notificación seguirá como no leída
      }
      refresh();
    }
    onClose({ restoreFocus: false });
    if (notification.link) navigate(notification.link);
  }

  async function markAll() {
    try {
      await markAllNotificationsRead();
      const now = new Date().toISOString();
      setItems((current) => current.map((item) => ({ ...item, read_at: item.read_at ?? now })));
    } catch (markError) {
      setError(markError);
    } finally {
      refresh();
    }
  }

  const hasUnread = count > 0 || items.some((item) => !item.read_at);
  return (
    <section
      id={id}
      aria-label="Notificaciones"
      className={`absolute top-full ${align === 'left' ? 'left-0' : 'right-0'} z-40 mt-2 flex max-h-[70vh] w-[min(22rem,calc(100vw-2rem))] flex-col gap-2.5 overflow-y-auto rounded-[20px] border border-line bg-paper p-3.5 text-ink shadow-[0_16px_32px_rgba(15,23,42,0.22)]`}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-lg font-semibold">Notificaciones</h2>
        {hasUnread && (
          <button
            type="button"
            onClick={markAll}
            className="rounded-full px-2.5 py-1 text-sm font-bold text-navy hover:bg-navy/5"
          >
            Marcar todas como leídas
          </button>
        )}
      </div>

      {error && (
        <p role="alert" className="text-sm font-semibold text-danger-fg">
          {error.message}
        </p>
      )}
      {items.length === 0 && !loading && !error && (
        <p className="py-3 text-center text-[15px] text-muted">No tienes notificaciones.</p>
      )}
      {items.length > 0 && (
        <ul className="flex flex-col gap-2">
          {items.map((notification) => (
            <NotificationCard key={notification.id} notification={notification} onOpen={open} />
          ))}
        </ul>
      )}
      {loading && (
        <p role="status" className="text-center text-sm text-muted">
          Cargando…
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5">
        {page < totalPages && !loading ? (
          <button
            type="button"
            onClick={() => load(page + 1)}
            className="rounded-full border-2 border-navy px-3.5 py-1 text-sm font-bold text-navy hover:bg-navy/5"
          >
            Cargar más
          </button>
        ) : (
          <span />
        )}
        <Link
          to="/notifications"
          onClick={() => onClose({ restoreFocus: false })}
          className="text-sm font-bold"
        >
          Ver todas
        </Link>
      </div>
    </section>
  );
}
