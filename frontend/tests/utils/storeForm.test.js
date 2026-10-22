import { describe, expect, it } from 'vitest';
import {
  PHONE_ERROR,
  emptyStoreForm,
  inventoryToForm,
  parseInventoryInput,
  storeFormToInput,
  storeToForm,
  validateStoreForm,
} from '../../src/utils/storeForm.js';

const validStore = () => ({
  name: ' Librería Demo Centro ',
  address: 'Dirección de ejemplo 1, Centro, 73160 Huauchinango, Pue.',
  opening_hours: 'L–V 9:00–19:00',
  phone: '',
});

describe('validateStoreForm', () => {
  it('exige nombre, dirección y horario', () => {
    expect(validateStoreForm(emptyStoreForm())).toEqual({
      name: 'Es obligatorio',
      address: 'Es obligatorio',
      opening_hours: 'Es obligatorio',
    });
    expect(validateStoreForm(validStore())).toEqual({});
  });

  it('valida el teléfono con el patrón de la API', () => {
    expect(validateStoreForm({ ...validStore(), phone: '776 00 abc' })).toEqual({
      phone: PHONE_ERROR,
    });
    expect(validateStoreForm({ ...validStore(), phone: '+52 (776) 000-0000' })).toEqual({});
  });
});

describe('storeFormToInput', () => {
  it('al crear omite el teléfono vacío y recorta los textos', () => {
    expect(storeFormToInput(validStore())).toEqual({
      name: 'Librería Demo Centro',
      address: 'Dirección de ejemplo 1, Centro, 73160 Huauchinango, Pue.',
      opening_hours: 'L–V 9:00–19:00',
    });
  });

  it('al editar el teléfono vacío lo quita y uno informado se envía', () => {
    expect(storeFormToInput(validStore(), { isEdit: true }).phone).toBeNull();
    expect(storeFormToInput({ ...validStore(), phone: ' 776 1 ' }).phone).toBe('776 1');
  });

  it('storeToForm convierte un teléfono nulo en texto vacío', () => {
    expect(storeToForm({ ...validStore(), phone: null }).phone).toBe('');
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

  it('inventoryToForm muestra el precio propio en pesos o vacío', () => {
    expect(inventoryToForm({ stock: 3, store_price_cents: 19900 })).toEqual({
      stock: '3',
      price: '199.00',
    });
    expect(inventoryToForm({ stock: 5, store_price_cents: null }).price).toBe('');
  });
});
