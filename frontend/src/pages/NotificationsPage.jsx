// Notificaciones de la cuenta (/notifications; FR-034 y FR-035): las no leídas se marcan con
// texto, se pueden abrir (y quedan leídas), marcar una a una o todas a la vez
import { useCallback, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { EmptyState } from '../components/EmptyState.jsx';
import { ErrorMessage } from '../components/ErrorMessage.jsx';
import { Pagination } from '../components/Pagination.jsx';
import { Toast } from '../components/Toast.jsx';
import { useAdminList } from '../hooks/useAdminList.js';
import { useNotifications } from '../hooks/useNotifications.js';
import { useToast } from '../hooks/useToast.js';
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../services/notificationsService.js';
import { formatDateTime } from '../utils/formatDate.js';

const SECONDARY =
  'min-h-10.5 rounded-full border-2 border-navy bg-white px-4 font-bold text-navy hover:bg-navy/5';

function NotificationItem({ notification, onRead, onOpen }) {
  const unread = !notification.read_at;
  return (
    <li
      className={`flex flex-col gap-2 rounded-[20px] border bg-white p-5 ${
        unread ? 'border-2 border-accent' : 'border-line'
      }`}
    >
      <div className="flex flex-wrap items-center gap-2">
        {unread && (
          <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-sm font-bold text-accent-dark">
            Nueva
          </span>
        )}
        <span className="text-sm text-muted">{formatDateTime(notification.created_at)}</span>
      </div>
      <p>{notification.message}</p>
      <div className="flex flex-wrap gap-2">
        {notification.link && (
          <Link
            to={notification.link}
            onClick={(event) => onOpen(event, notification)}
            className="inline-flex min-h-10.5 items-center rounded-full bg-navy px-4 font-bold text-white no-underline hover:bg-navy/90 hover:text-white"
          >
            Ver
          </Link>
        )}
        {unread && (
          <button type="button" onClick={() => onRead(notification)} className={SECONDARY}>
            Marcar como leída
          </button>
        )}
      </div>
    </li>
  );
}

export function NotificationsPage() {
  const fetchPage = useCallback(({ page }) => listNotifications({ page }), []);
  const { page, data, loading, error, setPage, reload } = useAdminList(fetchPage);
  const { count, refresh } = useNotifications();
  const navigate = useNavigate();
  const toast = useToast();
  const [actionError, setActionError] = useState(null);

  // Tras marcar (con éxito o no) se recargan la lista y el contador con el estado real
  async function run(action, message) {
    setActionError(null);
    try {
      await action();
      if (message) toast.show(message);
    } catch (markError) {
      setActionError(markError);
    } finally {
      reload();
      refresh();
    }
  }

  const markRead = (notification) => run(() => markNotificationRead(notification.id));

  // Abrir un aviso lo marca como leído antes de navegar a su enlace
  async function open(event, notification) {
    event.preventDefault();
    if (!notification.read_at) {
      try {
        await markNotificationRead(notification.id);
      } catch {
        // Aunque falle, se navega: la notificación seguirá como no leída
      }
    }
    navigate(notification.link);
  }

  const markAll = () => run(markAllNotificationsRead, 'Notificaciones marcadas como leídas');

  const hasUnread = count > 0 || Boolean(data?.items.some((item) => !item.read_at));
  return (
    <div className="mx-auto flex max-w-290 flex-col gap-5 px-4 pt-9 pb-16 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-[40px] leading-tight font-semibold">Notificaciones</h1>
        {hasUnread && (
          <button type="button" onClick={markAll} className={SECONDARY}>
            Marcar todas como leídas
          </button>
        )}
      </div>
      {actionError && <ErrorMessage>{actionError.message}</ErrorMessage>}

      {error ? (
        <ErrorMessage
          action={
            <button type="button" onClick={reload} className="font-bold underline">
              Reintentar
            </button>
          }
        >
          {error.message}
        </ErrorMessage>
      ) : loading && !data ? (
        <p role="status" className="text-muted">
          Cargando tus notificaciones…
        </p>
      ) : data.items.length === 0 ? (
        <EmptyState
          title="No tienes notificaciones"
          description="Aquí verás los avisos sobre tus reservas y tus solicitudes."
          action={
            <Link
              to="/books"
              className="inline-flex min-h-11.5 items-center rounded-full bg-accent px-5.5 font-bold text-white no-underline hover:bg-accent-dark hover:text-white"
            >
              Explorar el catálogo
            </Link>
          }
        />
      ) : (
        <>
          <ul className="flex flex-col gap-3">
            {data.items.map((notification) => (
              <NotificationItem
                key={notification.id}
                notification={notification}
                onRead={markRead}
                onOpen={open}
              />
            ))}
          </ul>
          <Pagination page={page} totalPages={data.total_pages} onChange={setPage} />
        </>
      )}
      <Toast message={toast.message} onDismiss={toast.dismiss} />
    </div>
  );
}
