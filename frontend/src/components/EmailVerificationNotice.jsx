// Aviso de correo sin confirmar (V3, FR-013). La banda acompaña a toda la aplicación y el bloque
// sustituye a las acciones que lo exigen (reservar, reseñar, reportar y solicitar una librería)
import { EnvelopeSimpleIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { useAuth } from '../hooks/useAuth.js';
import { resendVerification } from '../services/accountService.js';

/** ¿La cuenta con sesión tiene el correo sin confirmar? */
export const needsVerification = (user) => user?.email_verified === false;

function ResendButton() {
  const [state, setState] = useState({ status: 'idle', message: '' });

  async function resend() {
    setState({ status: 'sending', message: '' });
    try {
      const { message } = await resendVerification();
      setState({ status: 'sent', message: `${message}. Mira también en spam.` });
    } catch (error) {
      setState({ status: 'idle', message: error.message });
    }
  }

  return (
    <>
      {state.status !== 'sent' && (
        <button
          type="button"
          onClick={resend}
          disabled={state.status === 'sending'}
          className="min-h-6 font-bold underline underline-offset-3"
        >
          {state.status === 'sending' ? 'Enviando…' : 'Reenviar correo'}
        </button>
      )}
      <span role="status">{state.message}</span>
    </>
  );
}

const BOX = 'flex flex-wrap items-center gap-x-3 gap-y-1 bg-warn-bg text-[15px] text-ink';

export function EmailVerificationBanner() {
  const { user } = useAuth();
  if (!needsVerification(user)) return null;
  return (
    <aside aria-label="Confirma tu correo" className="bg-warn-bg">
      <div className={`${BOX} mx-auto max-w-290 px-4 py-2.5 sm:px-6`}>
        <EnvelopeSimpleIcon weight="duotone" size={20} aria-hidden="true" />
        <span className="wrap-anywhere">
          Confirma tu correo con el enlace que enviamos a <strong>{user.email}</strong>.
        </span>
        <ResendButton />
      </div>
    </aside>
  );
}

/** `action`: lo que no se puede hacer todavía, en infinitivo («reservar», «escribir una reseña»). */
export function EmailVerificationNotice({ action }) {
  return (
    <div className={`${BOX} rounded-md px-4 py-3`}>
      <span>Confirma tu correo para {action}.</span>
      <ResendButton />
    </div>
  );
}
