// Fila editable del inventario: stock y precio propio en línea (T076). El precio vacío envía
// null y la tienda usa el precio de referencia del libro (FR-020)
import { useState } from 'react';
import { formatPrice } from '../utils/formatPrice.js';
import { inventoryToForm, parseInventoryInput } from '../utils/storeForm.js';
import { AvailabilityBadge } from './AvailabilityBadge.jsx';
import { authorNames } from './BookCard.jsx';

const CELL = 'px-4.5 py-3 align-top';
const INPUT = 'min-h-10.5 rounded-xl border-2 px-2.5 text-ink';

export function InventoryRow({ item, currency, onSave, onRemove }) {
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
          {authorNames(item.authors)} · ISBN {item.isbn}
        </span>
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
          placeholder="—"
          onChange={(event) => setForm({ ...form, price: event.target.value })}
          aria-label={`Precio propio de ${item.title}`}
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
      </td>
    </tr>
  );
}
