import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ReviewForm } from '../../src/components/ReviewForm.jsx';
import { ApiError } from '../../src/services/apiClient.js';

function renderForm(props = {}) {
  const onSubmit = props.onSubmit ?? vi.fn(async () => {});
  render(
    <ReviewForm
      title="Escribe una reseña"
      submitLabel="Publicar reseña"
      {...props}
      onSubmit={onSubmit}
    />,
  );
  return onSubmit;
}

describe('ReviewForm', () => {
  it('la calificación es un grupo de opciones accesible de 1 a 5 estrellas', () => {
    renderForm();
    const group = screen.getByRole('radiogroup', { name: 'Calificación' });
    expect(group).toBeInTheDocument();
    expect(screen.getAllByRole('radio')).toHaveLength(5);
    expect(screen.getByRole('radio', { name: '1 estrella' })).not.toBeChecked();
  });

  it('valida antes de enviar: calificación y comentario obligatorios', async () => {
    const onSubmit = renderForm();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Publicar reseña' }));
    expect(screen.getByText('Elige una calificación de 1 a 5 estrellas')).toBeInTheDocument();
    expect(screen.getByText('Escribe un comentario')).toBeInTheDocument();
    expect(screen.getByRole('radiogroup', { name: 'Calificación' })).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('envía la calificación y el comentario recortado, y se vacía si se pide', async () => {
    const onSubmit = renderForm({ resetOnSuccess: true });
    const user = userEvent.setup();
    await user.click(screen.getByRole('radio', { name: '4 estrellas' }));
    await user.type(screen.getByLabelText('Comentario'), '  Me encantó  ');
    expect(screen.getByText('14 de 2000 caracteres')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Publicar reseña' }));

    expect(onSubmit).toHaveBeenCalledWith({ rating: 4, comment: 'Me encantó' });
    expect(screen.getByLabelText('Comentario')).toHaveValue('');
    expect(screen.getByRole('radio', { name: '4 estrellas' })).not.toBeChecked();
  });

  it('parte de los valores iniciales al editar y permite cancelar', async () => {
    const onCancel = vi.fn();
    const onSubmit = renderForm({ initial: { rating: 2, comment: 'Antes' }, onCancel });
    const user = userEvent.setup();
    expect(screen.getByRole('radio', { name: '2 estrellas' })).toBeChecked();
    expect(screen.getByLabelText('Comentario')).toHaveValue('Antes');

    await user.click(screen.getByRole('radio', { name: '5 estrellas' }));
    await user.click(screen.getByRole('button', { name: 'Publicar reseña' }));
    expect(onSubmit).toHaveBeenCalledWith({ rating: 5, comment: 'Antes' });

    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onCancel).toHaveBeenCalled();
  });

  it('muestra los errores de la API por campo o en general', async () => {
    const onSubmit = vi
      .fn()
      .mockRejectedValueOnce(
        new ApiError({
          status: 400,
          code: 'VALIDATION_ERROR',
          message: 'Datos no válidos',
          details: [{ field: 'comment', message: 'El comentario es demasiado largo' }],
        }),
      )
      .mockRejectedValueOnce(
        new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'No se pudo conectar' }),
      );
    renderForm({ onSubmit });
    const user = userEvent.setup();
    await user.click(screen.getByRole('radio', { name: '3 estrellas' }));
    await user.type(screen.getByLabelText('Comentario'), 'Regular');

    await user.click(screen.getByRole('button', { name: 'Publicar reseña' }));
    expect(await screen.findByText('El comentario es demasiado largo')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Publicar reseña' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo conectar');
    expect(screen.getByLabelText('Comentario')).toHaveValue('Regular');
  });
});
