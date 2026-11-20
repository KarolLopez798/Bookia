// Edición de un libro del inventario (stock y precio de la tienda): estado del formulario,
// validación y guardado. Lo comparten la fila de la tabla y la tarjeta del móvil (H9)
import { useState } from 'react';
import { inventoryToForm, parseInventoryInput } from '../utils/storeForm.js';

export function useInventoryItem(item, onSave) {
  const [form, setForm] = useState(inventoryToForm(item));
  const [errors, setErrors] = useState({});
  const [saveError, setSaveError] = useState(null);
  const [saving, setSaving] = useState(false);

  async function save() {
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

  const setField = (field) => (event) => setForm({ ...form, [field]: event.target.value });
  const error = errors.stock ?? errors.store_price_cents ?? saveError?.message;
  return { form, errors, error, saving, save, setField };
}
