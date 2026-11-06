// Botón de favorito (FR-039; US5 escenarios 1, 2 y 6): conmutador con aria-pressed y cambio
// optimista. Un visitante va a iniciar sesión y vuelve a la misma página; las cuentas de librería
// y de administración no lo ven (los favoritos son del lector).
import { HeartIcon } from '@phosphor-icons/react';
import { useLocation, useNavigate } from 'react-router';
import { useAuth } from '../hooks/useAuth.js';
import { useFavoriteToggle } from '../hooks/useFavorites.js';

const VARIANTS = {
  // Ficha del libro: icono y texto
  full: 'btn',
  // Tarjeta del catálogo: solo el icono, con el título en el nombre accesible
  icon: 'size-11 justify-center rounded-full',
};

function ToggleButton({ book, variant, pressed, disabled, onClick }) {
  const tone = pressed
    ? 'border-accent bg-accent-soft text-ink'
    : 'border-navy bg-white text-navy hover:bg-navy/5';
  return (
    <button
      type="button"
      aria-pressed={pressed}
      aria-label={variant === 'icon' ? `Favorito: ${book.title}` : undefined}
      title={
        variant === 'icon' ? (pressed ? 'Quitar de favoritos' : 'Guardar en favoritos') : undefined
      }
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex items-center disabled:opacity-70 ${VARIANTS[variant]} ${tone}`}
    >
      <HeartIcon
        weight={pressed ? 'fill' : 'duotone'}
        size={22}
        className="press-icon"
        aria-hidden="true"
      />
      {variant === 'full' && <span>Favorito</span>}
    </button>
  );
}

function ReaderFavoriteButton({ book, variant, onChange }) {
  const { isFavorite, pending, error, toggle } = useFavoriteToggle(book.id, book.is_favorite, {
    onChange,
  });
  return (
    <span className="relative inline-flex flex-col items-end gap-1">
      <ToggleButton
        book={book}
        variant={variant}
        pressed={isFavorite}
        disabled={pending}
        onClick={toggle}
      />
      {error && (
        <span
          role="alert"
          className={
            variant === 'icon'
              ? 'absolute top-full right-0 z-10 mt-1 w-max max-w-56 rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-danger-fg shadow'
              : 'text-sm font-semibold text-danger-fg'
          }
        >
          No se pudo guardar el favorito. Inténtalo de nuevo.
        </span>
      )}
    </span>
  );
}

function VisitorFavoriteButton({ book, variant }) {
  const navigate = useNavigate();
  const location = useLocation();
  const next = encodeURIComponent(location.pathname + location.search);
  return (
    <ToggleButton
      book={book}
      variant={variant}
      pressed={false}
      onClick={() => navigate(`/login?next=${next}`)}
    />
  );
}

/** `variant`: 'full' (ficha) o 'icon' (tarjeta). `onChange(isFavorite)` tras confirmarlo la API. */
export function FavoriteButton({ book, variant = 'full', onChange }) {
  const { user, status } = useAuth();
  if (status === 'loading') return null;
  if (!user) return <VisitorFavoriteButton book={book} variant={variant} />;
  if (user.role !== 'user') return null;
  return <ReaderFavoriteButton book={book} variant={variant} onChange={onChange} />;
}
