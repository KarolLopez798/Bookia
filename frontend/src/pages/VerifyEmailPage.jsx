// Confirmar el correo con el enlace recibido (/verifyEmail/:token; V3, FR-012). Abrirlo dos veces
// no es un error: la API responde lo mismo si la cuenta ya está confirmada
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { AccountCard } from '../components/AccountCard.jsx';
import { ErrorMessage } from '../components/ErrorMessage.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { verifyEmail } from '../services/accountService.js';
import { me } from '../services/authService.js';

export function VerifyEmailPage() {
  const { token } = useParams();
  const { user, setUser } = useAuth();
  const [status, setStatus] = useState('checking');
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    verifyEmail(token)
      .then(async () => {
        if (active) setStatus('done');
        // El enlace puede ser de otra cuenta: el estado de la sesión lo dice la API
        const current = await me().catch(() => null);
        if (active && current) setUser(current);
      })
      .catch((verifyError) => active && setError(verifyError));
    return () => {
      active = false;
    };
  }, [token, setUser]);

  return (
    <AccountCard title="Confirmar correo">
      {error ? (
        <>
          <ErrorMessage>{error.message}</ErrorMessage>
          <p>
            {user
              ? 'Puedes pedir otro con «Reenviar correo», en el aviso de arriba.'
              : 'Inicia sesión y pide que te reenviemos el correo.'}
          </p>
        </>
      ) : (
        <p role="status">
          {status === 'done'
            ? 'Listo, tu correo está confirmado. Ya puedes reservar libros y escribir reseñas.'
            : 'Confirmando tu correo…'}
        </p>
      )}
      {(error || status === 'done') && (
        <Link to={user ? '/books' : '/login'} className="btn btn-primary">
          {user ? 'Explorar el catálogo' : 'Iniciar sesión'}
        </Link>
      )}
    </AccountCard>
  );
}
