// Fila editable del inventario de la librería: stock y precio de la tienda en línea, y acceso a la
// ficha local (FR-021). En V2 el precio es obligatorio. readOnly: librería suspendida (FR-037).
// Un precio en revisión (T111) se anuncia bajo el título. En el móvil se usa InventoryCard (H9)
import { useInventoryItem } from '../hooks/useInventoryItem.js';
import { formatPrice } from '../utils/formatPrice.js';
import { ITEM_CONDITION_LABELS } from '../utils/storeForm.js';
import { AvailabilityBadge } from './AvailabilityBadge.jsx';
import { authorNames } from './BookCard.jsx';

const CELL = 'px-4.5 py-3 align-top';
export const INVENTORY_INPUT = 'field field-sm';

export function PriceReviewStatus({ item, currency }) {
  if (item.pending_price_cents == null) return null;
  const pending = formatPrice(item.pending_price_cents, currency);
  return (
    <span className="mt-1 block text-sm font-semibold text-ink">
      {item.is_listed === false
        ? `Sin publicar: el precio de ${pending} espera la revisión del administrador`
        : `Precio de ${pending} en revisión; se sigue mostrando ${formatPrice(item.store_price_cents, currency)}`}
    </span>
  );
}

/** Autores, ISBN, estado del ejemplar y notas de la edición. */
export function InventoryItemDetails({ item }) {
  return (
    <>
      <span className="text-sm text-muted">
        {authorNames(item.authors)}
        {item.isbn && ` · ISBN ${item.isbn}`}
      </span>
      <span className="block text-sm text-muted">
        {ITEM_CONDITION_LABELS[item.item_condition] ?? 'Nuevo'}
        {item.edition_notes && ` · ${item.edition_notes}`}
      </span>
    </>
  );
}

export function InventoryRow({ item, currency, onSave, onRemove, onEditLocal, readOnly = false }) {
  const { form, errors, error, saving, save, setField } = useInventoryItem(item, onSave);

  return (
    <tr className="border-t border-line">
      <td className={CELL}>
        <span className="block font-display text-[17px] font-medium">{item.title}</span>
        <InventoryItemDetails item={item} />
        <PriceReviewStatus item={item} currency={currency} />
        {error && (
          <span role="alert" className="mt-1 block text-sm font-semibold text-danger-fg">
            {error}
          </span>
        )}
      </td>
      <td className={CELL}>
        <input
          type="text"
          inputMode="numeric"
          value={form.stock}
          readOnly={readOnly}
          onChange={setField('stock')}
          aria-label={`Stock de ${item.title}`}
          aria-invalid={errors.stock ? true : undefined}
          className={`${INVENTORY_INPUT} w-21 ${errors.stock ? 'field-invalid' : ''}`}
        />
      </td>
      <td className={CELL}>
        <input
          type="text"
          inputMode="decimal"
          value={form.price}
          readOnly={readOnly}
          onChange={setField('price')}
          aria-label={`Precio de ${item.title}`}
          aria-invalid={errors.store_price_cents ? true : undefined}
          className={`${INVENTORY_INPUT} w-28 ${errors.store_price_cents ? 'field-invalid' : ''}`}
        />
      </td>
      <td className={`${CELL} text-right font-bold tabular-nums`}>
        {formatPrice(item.effective_price_cents, currency)}
      </td>
      <td className={CELL}>
        <AvailabilityBadge available={item.available} />
      </td>
      <td className="px-4.5 py-2 text-right whitespace-nowrap">
        {!readOnly && (
          <>
            <button
              type="button"
              onClick={save}
              disabled={saving}
              aria-label={`Guardar ${item.title}`}
              className="btn btn-secondary btn-sm"
            >
              {saving ? 'Guardando…' : 'Guardar'}
            </button>
            <button
              type="button"
              onClick={() => onRemove(item)}
              aria-label={`Quitar ${item.title}`}
              className="btn btn-danger btn-sm"
            >
              Quitar
            </button>
            <button
              type="button"
              onClick={() => onEditLocal(item)}
              aria-label={`Ficha local de ${item.title}`}
              className="btn btn-ghost btn-sm"
            >
              Ficha local
            </button>
          </>
        )}
      </td>
    </tr>
  );
}
