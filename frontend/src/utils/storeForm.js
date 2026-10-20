// Formulario de establecimiento (FR-018) y fila de inventario (FR-020): validación en el
// cliente con las mismas reglas que la API y construcción del cuerpo de la petición
import { centsToInput, parsePrice } from './priceInput.js';

const PHONE_PATTERN = /^[0-9 +\-()]{1,30}$/; // mismo patrón que backend/src/models/Store.js
export const PHONE_ERROR = 'El teléfono solo admite dígitos, espacios, +, - y paréntesis';
const STOCK_ERROR = 'Escribe un número entero mayor o igual que 0';

export const emptyStoreForm = () => ({ name: '', address: '', opening_hours: '', phone: '' });

export const storeToForm = (store) => ({
  name: store.name,
  address: store.address,
  opening_hours: store.opening_hours,
  phone: store.phone ?? '',
});

export function validateStoreForm(values) {
  const errors = {};
  for (const field of ['name', 'address', 'opening_hours']) {
    if (!values[field].trim()) errors[field] = 'Es obligatorio';
  }
  const phone = values.phone.trim();
  if (phone && !PHONE_PATTERN.test(phone)) errors.phone = PHONE_ERROR;
  return errors;
}

/** Al crear se omite el teléfono vacío; al editar, el vacío lo quita (phone: null). */
export function storeFormToInput(values, { isEdit = false } = {}) {
  const input = {
    name: values.name.trim(),
    address: values.address.trim(),
    opening_hours: values.opening_hours.trim(),
  };
  const phone = values.phone.trim();
  if (phone) input.phone = phone;
  else if (isEdit) input.phone = null;
  return input;
}

/** Stock y precio propio de una fila de inventario. El precio vacío usa el de referencia. */
export function parseInventoryInput({ stock, price }) {
  const errors = {};
  const stockText = String(stock).trim();
  if (!/^\d+$/.test(stockText)) errors.stock = STOCK_ERROR;
  const parsedPrice = parsePrice(price);
  if (parsedPrice.error) errors.store_price_cents = parsedPrice.error;
  return {
    errors,
    input: {
      stock: Number(stockText),
      store_price_cents: parsedPrice.empty ? null : parsedPrice.cents,
    },
  };
}

export const inventoryToForm = (item) => ({
  stock: String(item.stock),
  price: centsToInput(item.store_price_cents),
});
