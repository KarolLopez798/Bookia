// Formularios de librería (FR-019 a FR-023): solicitud, ajustes, fila de inventario y ficha local.
// Validan en el cliente con las mismas reglas que la API y construyen el cuerpo de la petición
import { centsToInput, parseCappedPrice } from './priceInput.js';

const PHONE_PATTERN = /^[0-9 +\-()]{1,30}$/; // mismo patrón que backend/src/models/Store.js
export const PHONE_ERROR = 'El teléfono solo admite dígitos, espacios, +, - y paréntesis';
// Tope de backend/src/models/limits.js (T109)
export const MAX_STOCK = 50;
const STOCK_ERROR = `Escribe un número entero de 0 a ${MAX_STOCK}`;
export const MIN_PICKUP_DAYS = 1;
export const MAX_PICKUP_DAYS = 14;

export const ITEM_CONDITION_LABELS = { new: 'Nuevo', used: 'Usado' };

// Solicitud de cuenta de librería: todos los campos son obligatorios salvo el mensaje
export const emptyApplicationForm = () => ({
  store_name: '',
  address: '',
  opening_hours: '',
  phone: '',
  message: '',
});

export function validateApplicationForm(values) {
  const errors = {};
  for (const field of ['store_name', 'address', 'opening_hours', 'phone']) {
    if (!values[field].trim()) errors[field] = 'Es obligatorio';
  }
  if (values.phone.trim() && !PHONE_PATTERN.test(values.phone.trim())) errors.phone = PHONE_ERROR;
  return errors;
}

export function applicationFormToInput(values) {
  const input = {
    store_name: values.store_name.trim(),
    address: values.address.trim(),
    opening_hours: values.opening_hours.trim(),
    phone: values.phone.trim(),
  };
  if (values.message.trim()) input.message = values.message.trim();
  return input;
}

// Ajustes de la librería: horario, teléfono y plazo de recogida (1 a 14 días)
export const settingsToForm = (store) => ({
  opening_hours: store.opening_hours,
  phone: store.phone ?? '',
  pickup_window_days: String(store.pickup_window_days),
});

export function parseSettingsForm(values) {
  const errors = {};
  if (!values.opening_hours.trim()) errors.opening_hours = 'Es obligatorio';
  const phone = values.phone.trim();
  if (!phone) errors.phone = 'Es obligatorio';
  else if (!PHONE_PATTERN.test(phone)) errors.phone = PHONE_ERROR;
  const daysText = String(values.pickup_window_days).trim();
  const days = Number(daysText);
  if (!/^\d+$/.test(daysText) || days < MIN_PICKUP_DAYS || days > MAX_PICKUP_DAYS) {
    errors.pickup_window_days = `Elige un número entero entre ${MIN_PICKUP_DAYS} y ${MAX_PICKUP_DAYS}`;
  }
  return {
    errors,
    input: { opening_hours: values.opening_hours.trim(), phone, pickup_window_days: days },
  };
}

/** Stock y precio de una fila de inventario. En V2 el precio de la tienda es obligatorio (FR-021). */
export function parseInventoryInput({ stock, price }) {
  const errors = {};
  const stockText = String(stock).trim();
  if (!/^\d+$/.test(stockText) || Number(stockText) > MAX_STOCK) errors.stock = STOCK_ERROR;
  const parsedPrice = parseCappedPrice(price);
  if (parsedPrice.empty) errors.store_price_cents = 'El precio es obligatorio';
  else if (parsedPrice.error) errors.store_price_cents = parsedPrice.error;
  return {
    errors,
    input: { stock: Number(stockText), store_price_cents: parsedPrice.cents ?? null },
  };
}

// Con un precio en revisión (T111), el campo muestra el que pidió la librería
export const inventoryToForm = (item) => ({
  stock: String(item.stock),
  price: centsToInput(item.pending_price_cents ?? item.store_price_cents),
});

// Ficha local de la oferta: no cambia la ficha global del libro (FR-021)
export const localDetailsToForm = (item) => ({
  local_description: item.local_description ?? '',
  edition_notes: item.edition_notes ?? '',
  item_condition: item.item_condition ?? 'new',
});

export function parseLocalDetails(values) {
  const errors = {};
  if (values.local_description.length > 2000) errors.local_description = 'Máximo 2000 caracteres';
  if (values.edition_notes.length > 300) errors.edition_notes = 'Máximo 300 caracteres';
  return {
    errors,
    // Un texto vacío quita el dato (null)
    input: {
      local_description: values.local_description.trim() || null,
      edition_notes: values.edition_notes.trim() || null,
      item_condition: values.item_condition,
    },
  };
}
