import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PriceRangeFilter, parsePriceRange } from '../../src/components/PriceRangeFilter.jsx';

describe('parsePriceRange', () => {
  it('convierte pesos a centavos y admite un solo extremo', () => {
    expect(parsePriceRange({ min: '150', max: '350,50' })).toEqual({
      errors: {},
      range: { min_price: 15000, max_price: 35050 },
    });
    expect(parsePriceRange({ min: '', max: '99' }).range).toEqual({
      min_price: undefined,
      max_price: 9900,
    });
  });

  it('rechaza importes no válidos y un máximo menor que el mínimo', () => {
    expect(Object.keys(parsePriceRange({ min: '-1', max: 'x' }).errors).sort()).toEqual([
      'max',
      'min',
    ]);
    expect(parsePriceRange({ min: '300', max: '100' }).errors).toEqual({
      max: 'El máximo no puede ser menor que el mínimo',
    });
  });
});

describe('PriceRangeFilter', () => {
  it('muestra los valores de la URL en pesos y aplica el rango', async () => {
    const onApply = vi.fn();
    render(<PriceRangeFilter min="15000" max="" onApply={onApply} />);
    const user = userEvent.setup();

    expect(screen.getByLabelText('Mínimo')).toHaveValue('150.00');
    await user.type(screen.getByLabelText('Máximo'), '200');
    await user.click(screen.getByRole('button', { name: 'Aplicar precio' }));

    expect(onApply).toHaveBeenCalledWith({ min_price: 15000, max_price: 20000 });
  });

  it('no aplica un rango inválido y muestra el error en su campo', async () => {
    const onApply = vi.fn();
    render(<PriceRangeFilter min="" max="" onApply={onApply} />);
    const user = userEvent.setup();

    await user.type(screen.getByLabelText('Mínimo'), '300');
    await user.type(screen.getByLabelText('Máximo'), '100');
    await user.click(screen.getByRole('button', { name: 'Aplicar precio' }));

    expect(onApply).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Máximo')).toHaveAttribute('aria-invalid', 'true');
  });
});
