// Rango de precios en pesos (FR-010). La URL y la API usan centavos
import { useEffect, useState } from 'react';
import { centsToInput, parsePrice } from '../utils/priceInput.js';
import { FormField } from './FormField.jsx';

const toCents = (cents) => (cents === '' || cents === undefined ? undefined : Number(cents));
const formOf = (min, max) => ({ min: centsToInput(toCents(min)), max: centsToInput(toCents(max)) });

/** Valida el rango y devuelve {errors, range: {min_price, max_price}} en centavos. */
export function parsePriceRange({ min, max }) {
  const errors = {};
  const parsedMin = parsePrice(min);
  const parsedMax = parsePrice(max);
  if (parsedMin.error) errors.min = parsedMin.error;
  if (parsedMax.error) errors.max = parsedMax.error;
  const range = { min_price: parsedMin.cents, max_price: parsedMax.cents };
  if (!errors.min && !errors.max && range.min_price > range.max_price) {
    errors.max = 'El máximo no puede ser menor que el mínimo';
  }
  return { errors, range };
}

export function PriceRangeFilter({ min, max, onApply }) {
  const [form, setForm] = useState(formOf(min, max));
  const [errors, setErrors] = useState({});

  // Si la URL cambia desde fuera (Atrás o "Limpiar filtros"), los campos se actualizan
  useEffect(() => setForm(formOf(min, max)), [min, max]);

  function handleSubmit(event) {
    event.preventDefault();
    const { errors: rangeErrors, range } = parsePriceRange(form);
    setErrors(rangeErrors);
    if (Object.keys(rangeErrors).length === 0) onApply(range);
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-wrap items-start gap-2.5">
      <fieldset className="flex flex-wrap items-start gap-2.5">
        <legend className="mb-1.5 text-sm font-bold">Precio (MXN)</legend>
        <FormField
          label="Mínimo"
          prefix="$"
          inputMode="decimal"
          className="w-32"
          value={form.min}
          error={errors.min}
          onChange={(event) => setForm({ ...form, min: event.target.value })}
        />
        <FormField
          label="Máximo"
          prefix="$"
          inputMode="decimal"
          className="w-32"
          value={form.max}
          error={errors.max}
          onChange={(event) => setForm({ ...form, max: event.target.value })}
        />
      </fieldset>
      <button
        type="submit"
        className="mt-13 min-h-12 rounded-full border-2 border-navy bg-white px-4.5 font-bold text-navy hover:bg-navy/5"
      >
        Aplicar precio
      </button>
    </form>
  );
}
