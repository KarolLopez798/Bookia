import { describe, expect, it } from 'vitest';
import {
  PHONE_ERROR,
  applicationFormToInput,
  emptyApplicationForm,
  inventoryToForm,
  localDetailsToForm,
  parseInventoryInput,
  parseLocalDetails,
  parseSettingsForm,
  settingsToForm,
  validateApplicationForm,
} from '../../src/utils/storeForm.js';

const validApplication = () => ({
  store_name: ' Librería La Esquina ',
  address: 'Dirección de ejemplo 1, Centro, 73160 Huauchinango, Pue.',
  opening_hours: 'L–V 9:00–19:00',
  phone: '776 000 0000',
  message: '',
});

describe('solicitud de librería', () => {
  it('exige nombre, dirección, horario y teléfono', () => {
    expect(validateApplicationForm(emptyApplicationForm())).toEqual({
      store_name: 'Es obligatorio',
      address: 'Es obligatorio',
      opening_hours: 'Es obligatorio',
      phone: 'Es obligatorio',
    });
    expect(validateApplicationForm(validApplication())).toEqual({});
  });

  it('valida el teléfono con el patrón de la API', () => {
    expect(validateApplicationForm({ ...validApplication(), phone: '776 abc' })).toEqual({
      phone: PHONE_ERROR,
    });
  });

  it('recorta los textos y omite el mensaje vacío', () => {
    expect(applicationFormToInput(validApplication())).toEqual({
      store_name: 'Librería La Esquina',
      address: 'Dirección de ejemplo 1, Centro, 73160 Huauchinango, Pue.',
      opening_hours: 'L–V 9:00–19:00',
      phone: '776 000 0000',
    });
    expect(applicationFormToInput({ ...validApplication(), message: ' Hola ' }).message).toBe(
      'Hola',
    );
  });
});

describe('ajustes de la librería', () => {
  const store = { opening_hours: 'L–V', phone: '776', pickup_window_days: 3 };

  it('convierte la tienda en formulario y de vuelta', () => {
    expect(parseSettingsForm(settingsToForm(store))).toEqual({
      errors: {},
      input: { opening_hours: 'L–V', phone: '776', pickup_window_days: 3 },
    });
  });

  it('el plazo de recogida es un entero de 1 a 14 (FR-023)', () => {
    for (const days of ['0', '15', '2.5', 'tres']) {
      const { errors } = parseSettingsForm({ ...settingsToForm(store), pickup_window_days: days });
      expect(errors.pickup_window_days).toBeDefined();
    }
    expect(
      parseSettingsForm({ ...settingsToForm(store), pickup_window_days: '14' }).errors,
    ).toEqual({});
  });

  it('exige horario y un teléfono válido', () => {
    const { errors } = parseSettingsForm({
      opening_hours: ' ',
      phone: 'x',
      pickup_window_days: '3',
    });
    expect(errors).toEqual({ opening_hours: 'Es obligatorio', phone: PHONE_ERROR });
  });
});

describe('parseInventoryInput', () => {
  it('convierte stock y precio; en V2 el precio vacío es un error (FR-021)', () => {
    expect(parseInventoryInput({ stock: '5', price: '18.50' })).toEqual({
      errors: {},
      input: { stock: 5, store_price_cents: 1850 },
    });
    expect(parseInventoryInput({ stock: ' 0 ', price: '' }).errors).toEqual({
      store_price_cents: 'El precio es obligatorio',
    });
  });

  it('rechaza stock no entero o negativo y precios inválidos', () => {
    const { errors } = parseInventoryInput({ stock: '-1', price: '1.234' });
    expect(Object.keys(errors).sort()).toEqual(['stock', 'store_price_cents']);
    expect(parseInventoryInput({ stock: '2.5', price: '' }).errors.stock).toBeDefined();
  });

  it('el stock admite como mucho 50 unidades y el precio como mucho $10,000 (T109 y T110)', () => {
    expect(parseInventoryInput({ stock: '50', price: '10000' }).errors).toEqual({});
    const { errors } = parseInventoryInput({ stock: '51', price: '10000.50' });
    expect(Object.keys(errors).sort()).toEqual(['stock', 'store_price_cents']);
  });

  it('inventoryToForm muestra el precio de la tienda en pesos', () => {
    expect(inventoryToForm({ stock: 3, store_price_cents: 19900 })).toEqual({
      stock: '3',
      price: '199.00',
    });
  });
});

describe('ficha local', () => {
  it('los textos vacíos se envían como null y se limita la longitud', () => {
    const form = localDetailsToForm({ local_description: null, item_condition: 'used' });
    expect(form).toEqual({ local_description: '', edition_notes: '', item_condition: 'used' });
    expect(parseLocalDetails({ ...form, edition_notes: ' Tapa dura ' }).input).toEqual({
      local_description: null,
      edition_notes: 'Tapa dura',
      item_condition: 'used',
    });
    expect(
      parseLocalDetails({ ...form, edition_notes: 'x'.repeat(301) }).errors.edition_notes,
    ).toBeDefined();
  });
});
