import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { EntityPicker } from '../../src/components/EntityPicker.jsx';
import { ApiError } from '../../src/services/apiClient.js';

const page = (items) => ({ items, page: 1, limit: 20, total: items.length, total_pages: 1 });

function Harness({ multiple = true, initial = [], search, create }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <EntityPicker
        label="Autores"
        multiple={multiple}
        value={value}
        onChange={setValue}
        search={search}
        create={create}
        createLabel="Crear autor"
      />
      <output data-testid="value">{JSON.stringify(value)}</output>
    </>
  );
}

const currentValue = () => JSON.parse(screen.getByTestId('value').textContent);

describe('EntityPicker', () => {
  it('busca y añade un autor existente sin repetir los ya elegidos', async () => {
    const search = vi.fn().mockResolvedValue(
      page([
        { id: 'a1', name: 'Juan Rulfo' },
        { id: 'a2', name: 'Julio Cortázar' },
      ]),
    );
    render(<Harness initial={[{ id: 'a2', name: 'Julio Cortázar' }]} search={search} />);

    await userEvent.type(screen.getByLabelText('Autores'), 'ju');
    await userEvent.click(await screen.findByRole('button', { name: 'Juan Rulfo' }));

    expect(search).toHaveBeenCalledWith({ q: 'ju' });
    expect(currentValue().map((author) => author.id)).toEqual(['a2', 'a1']);
    expect(screen.getByLabelText('Autores')).toHaveValue('');
  });

  it('crea un autor nuevo y lo deja seleccionado', async () => {
    const search = vi.fn().mockResolvedValue(page([]));
    const create = vi.fn().mockResolvedValue({ id: 'a9', name: 'Elena Garro' });
    render(<Harness search={search} create={create} />);

    await userEvent.type(screen.getByLabelText('Autores'), 'Elena Garro');
    await userEvent.click(await screen.findByRole('button', { name: 'Crear autor «Elena Garro»' }));

    expect(create).toHaveBeenCalledWith('Elena Garro');
    expect(currentValue()).toEqual([{ id: 'a9', name: 'Elena Garro' }]);
  });

  it('no ofrece crear si el nombre ya existe (sin tildes ni mayúsculas)', async () => {
    const search = vi.fn().mockResolvedValue(page([{ id: 'a2', name: 'Julio Cortázar' }]));
    render(<Harness search={search} />);

    await userEvent.type(screen.getByLabelText('Autores'), 'julio cortazar');

    expect(await screen.findByRole('button', { name: 'Julio Cortázar' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Crear autor/ })).not.toBeInTheDocument();
  });

  it('muestra el error de la API al crear', async () => {
    const search = vi.fn().mockResolvedValue(page([]));
    const create = vi.fn().mockRejectedValue(
      new ApiError({
        status: 409,
        code: 'NAME_TAKEN',
        message: 'Ya existe un registro con ese nombre',
      }),
    );
    render(<Harness search={search} create={create} />);

    await userEvent.type(screen.getByLabelText('Autores'), 'Repetido');
    await userEvent.click(await screen.findByRole('button', { name: 'Crear autor «Repetido»' }));

    expect(await screen.findByText('Ya existe un registro con ese nombre')).toBeInTheDocument();
    expect(currentValue()).toEqual([]);
  });

  it('en modo de un solo valor oculta la búsqueda hasta quitar el elegido', async () => {
    const search = vi.fn().mockResolvedValue(page([]));
    render(<Harness multiple={false} initial={{ id: 'p1', name: 'Cátedra' }} search={search} />);

    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Quitar Cátedra' }));

    expect(currentValue()).toBeNull();
    expect(screen.getByLabelText('Autores')).toBeInTheDocument();
  });

  it('anuncia en una región role=status cuántos resultados hay, o que no hay ninguno (H4)', async () => {
    const search = vi
      .fn()
      .mockResolvedValueOnce(
        page([
          { id: 'a1', name: 'Juan Rulfo' },
          { id: 'a3', name: 'Juana de Ibarbourou' },
        ]),
      )
      .mockResolvedValue(page([]));
    render(<Harness search={search} />);
    const input = screen.getByLabelText('Autores');

    await userEvent.type(input, 'ju');
    const announcement = await screen.findByText('2 resultados para «ju». Pulsa Tab para elegir.');
    expect(announcement).toHaveAttribute('role', 'status');
    expect(announcement).toHaveClass('sr-only');

    await userEvent.type(input, 'zz');
    expect(await screen.findByText('No hay coincidencias para «juzz».')).toHaveAttribute(
      'role',
      'status',
    );
  });
});
