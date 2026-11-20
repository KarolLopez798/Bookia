// Tarjeta del inventario de la librería en el móvil (H9): los mismos datos y acciones que
// InventoryRow, con las etiquetas de los campos a la vista en lugar de la cabecera de la tabla.
// «Guardar» es la acción principal; «Quitar» va al final para no pulsarlo por error
import { useInventoryItem } from '../hooks/useInventoryItem.js';
import { formatPrice } from '../utils/formatPrice.js';
import { AvailabilityBadge } from './AvailabilityBadge.jsx';
import { INVENTORY_INPUT, InventoryItemDetails, PriceReviewStatus } from './InventoryRow.jsx';

const LABEL = 'flex min-w-0 flex-col gap-1 text-sm font-semibold';

export function InventoryCard({ item, currency, onSave, onRemove, onEditLocal, readOnly = false }) {
  const { form, errors, error, saving, save, setField } = useInventoryItem(item, onSave);

  return (
    <li className="flex flex-col gap-3 rounded-md border border-line bg-white p-3.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <span className="block font-display text-lg leading-tight font-medium">{item.title}</span>
          <InventoryItemDetails item={item} />
        </div>
        <AvailabilityBadge available={item.available} />
      </div>
      <PriceReviewStatus item={item} currency={currency} />
      {error && (
        <span role="alert" className="text-sm font-semibold text-danger-fg">
          {error}
        </span>
      )}

      <div className="grid grid-cols-[1fr_1.3fr] gap-2.5">
        <label className={LABEL}>
          Stock
          <input
            type="text"
            inputMode="numeric"
            value={form.stock}
            readOnly={readOnly}
            onChange={setField('stock')}
            aria-label={`Stock de ${item.title}`}
            aria-invalid={errors.stock ? true : undefined}
            className={`${INVENTORY_INPUT} w-full ${errors.stock ? 'field-invalid' : ''}`}
          />
        </label>
        <label className={LABEL}>
          Precio de la tienda
          <input
            type="text"
            inputMode="decimal"
            value={form.price}
            readOnly={readOnly}
            onChange={setField('price')}
            aria-label={`Precio de la tienda de ${item.title}`}
            aria-invalid={errors.store_price_cents ? true : undefined}
            className={`${INVENTORY_INPUT} w-full ${errors.store_price_cents ? 'field-invalid' : ''}`}
          />
        </label>
      </div>

      <p className="flex justify-between gap-2 border-t border-line pt-2.5 text-[15px]">
        <span>Precio en tienda</span>
        <span className="font-bold tabular-nums">
          {formatPrice(item.effective_price_cents, currency)}
        </span>
      </p>

      {!readOnly && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={save}
            disabled={saving}
            aria-label={`Guardar ${item.title}`}
            className="btn btn-primary btn-sm flex-1"
          >
            {saving ? 'Guardando…' : 'Guardar'}
          </button>
          <button
            type="button"
            onClick={() => onEditLocal(item)}
            aria-label={`Ficha local de ${item.title}`}
            className="btn btn-ghost btn-sm"
          >
            Ficha local
          </button>
          <button
            type="button"
            onClick={() => onRemove(item)}
            aria-label={`Quitar ${item.title}`}
            className="btn btn-danger btn-sm"
          >
            Quitar
          </button>
        </div>
      )}
    </li>
  );
}
