// Fila editable del inventario de la librería: stock y precio de la tienda en línea, y acceso a la
// ficha local (FR-021). En V2 el precio es obligatorio. readOnly: librería suspendida (FR-037).
// Un precio en revisión (T111) se anuncia bajo el título
import { useState } from 'react';
import { formatPrice } from '../utils/formatPrice.js';
import { ITEM_CONDITION_LABELS, inventoryToForm, parseInventoryInput } from '../utils/storeForm.js';
import { AvailabilityBadge } from './AvailabilityBadge.jsx';
import { authorNames } from './BookCard.jsx';

const CELL = 'px-4.5 py-3 align-top';
const INPUT = 'min-h-10.5 rounded-xl border-2 px-2.5 text-ink';

function PriceReviewStatus({ item, currency }) {
  if (item.pending_price_cents == null) return null;
  const pending = formatPrice(item.pending_price_cents, currency);
  return (
    <span className="mt-1 block text-sm font-semibold text-accent-dark">
      {item.is_listed === false
        ? `Sin publicar: el precio de ${pending} espera la revisión del administrador`
        : `Precio de ${pending} en revisión; se sigue mostrando ${formatPrice(item.store_price_cents, currency)}`}
    </span>
  );
}

export function InventoryRow({ item, currency, onSave, onRemove, onEditLocal, readOnly = false }) {
  const [form, setForm] = useState(inventoryToForm(item));
  const [errors, setErrors] = useState({});
  const [saveError, setSaveError] = useState(null);
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    const { errors: inputErrors, input } = parseInventoryInput(form);
    setErrors(inputErrors);
    setSaveError(null);
    if (Object.keys(inputErrors).length > 0) return;
    setSaving(true);
    try {
      const saved = await onSave(item, input);
      setForm(inventoryToForm(saved));
    } catch (error) {
      setSaveError(error);
    } finally {
      setSaving(false);
    }
  }

  const rowError = errors.stock ?? errors.store_price_cents ?? saveError?.message;

  return (
    <tr className="border-t border-line">
      <td className={CELL}>
        <span className="block font-display text-[17px] font-semibold">{item.title}</span>
        <span className="text-sm text-muted">
          {authorNames(item.authors)}
          {item.isbn && ` · ISBN ${item.isbn}`}
        </span>
        <span className="block text-sm text-muted">
          {ITEM_CONDITION_LABELS[item.item_condition] ?? 'Nuevo'}
          {item.edition_notes && ` · ${item.edition_notes}`}
        </span>
        <PriceReviewStatus item={item} currency={currency} />
        {rowError && (
          <span role="alert" className="mt-1 block text-sm font-semibold text-danger-fg">
            {rowError}
          </span>
        )}
      </td>
      <td className={CELL}>
        <input
          type="text"
          inputMode="numeric"
          value={form.stock}
          readOnly={readOnly}
          onChange={(event) => setForm({ ...form, stock: event.target.value })}
          aria-label={`Stock de ${item.title}`}
          aria-invalid={errors.stock ? true : undefined}
          className={`${INPUT} w-21 ${errors.stock ? 'border-danger bg-red-50' : 'border-field'}`}
        />
      </td>
      <td className={CELL}>
        <input
          type="text"
          inputMode="decimal"
          value={form.price}
          readOnly={readOnly}
          onChange={(event) => setForm({ ...form, price: event.target.value })}
          aria-label={`Precio de ${item.title}`}
          aria-invalid={errors.store_price_cents ? true : undefined}
          className={`${INPUT} w-28 ${errors.store_price_cents ? 'border-danger bg-red-50' : 'border-field'}`}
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
              onClick={handleSave}
              disabled={saving}
              aria-label={`Guardar ${item.title}`}
              className="min-h-10 rounded-full border-2 border-navy bg-white px-3.5 font-bold text-navy hover:bg-navy/5 disabled:opacity-60"
            >
              {saving ? 'Guardando…' : 'Guardar'}
            </button>
            <button
              type="button"
              onClick={() => onRemove(item)}
              aria-label={`Quitar ${item.title}`}
              className="min-h-10 rounded-full px-3 font-bold text-danger hover:bg-danger-bg"
            >
              Quitar
            </button>
            <button
              type="button"
              onClick={() => onEditLocal(item)}
              aria-label={`Ficha local de ${item.title}`}
              className="min-h-10 rounded-full px-3 font-bold text-navy hover:bg-navy/5"
            >
              Ficha local
            </button>
          </>
        )}
      </td>
    </tr>
  );
}
