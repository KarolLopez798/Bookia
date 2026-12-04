// «Reservar» en una oferta de la ficha (FR-026, US4 escenarios 1 y 12). El visitante va a iniciar
// sesión y vuelve a la ficha; las librerías y los administradores no reservan; sin existencias no
// aparece. El lector confirma con el precio antes de enviar la solicitud
import { BookmarkSimpleIcon, CheckCircleIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import { useAuth } from '../hooks/useAuth.js';
import { createReservation } from '../services/reservationsService.js';
import { formatPrice } from '../utils/formatPrice.js';
import { ConfirmDialog } from './ConfirmDialog.jsx';
import { EmailVerificationNotice, needsVerification } from './EmailVerificationNotice.jsx';

const ACTION = 'btn btn-primary';

export function ReserveButton({ book, offer, currency }) {
  const { user, status } = useAuth();
  const location = useLocation();
  const [dialog, setDialog] = useState(null);
  const [sent, setSent] = useState(false);

  if (!offer.can_reserve || status === 'loading') return null;
  if (!user) {
    const next = encodeURIComponent(location.pathname + location.search);
    return (
      <Link to={`/login?next=${next}`} className={ACTION}>
        Inicia sesión para reservar
      </Link>
    );
  }
  if (user.role !== 'user') return null;
  if (needsVerification(user)) return <EmailVerificationNotice action="reservar" />;
  if (sent) {
    return (
      <p role="status" className="flex items-center gap-1.5 text-[15px] font-semibold text-ok-fg">
        <CheckCircleIcon weight="duotone" size={20} aria-hidden="true" />
        <span>
          Solicitud enviada. <Link to="/me/reservations">Ver mis reservas</Link>
        </span>
      </p>
    );
  }

  async function confirm() {
    setDialog({ busy: true, error: null });
    try {
      await createReservation({ book_id: book.id, store_id: offer.store_id });
      setDialog(null);
      setSent(true);
    } catch (error) {
      setDialog({ busy: false, error });
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setDialog({ busy: false, error: null })}
        aria-label={`Reservar en ${offer.store_name}`}
        className={ACTION}
      >
        <BookmarkSimpleIcon weight="duotone" size={18} aria-hidden="true" />
        Reservar
      </button>
      <ConfirmDialog
        open={Boolean(dialog)}
        title={`¿Reservar «${book.title}»?`}
        confirmLabel="Enviar solicitud"
        busyLabel="Enviando…"
        tone="primary"
        onConfirm={confirm}
        onCancel={() => setDialog(null)}
        busy={dialog?.busy}
        error={dialog?.error}
      >
        <p>
          En <strong>{offer.store_name}</strong> por{' '}
          <strong>{formatPrice(offer.price_cents, currency)}</strong>.
        </p>
        <p className="mt-2 text-[15px] text-muted">
          La librería tiene que aceptar tu solicitud y hasta entonces no se aparta ningún ejemplar.
          Si la acepta, tendrás un plazo para recogerlo y pagarlo en la tienda.
        </p>
      </ConfirmDialog>
    </>
  );
}
