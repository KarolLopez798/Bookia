// Subir la portada de un libro (V3 T036; FR-019 y FR-020)
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CoverInput } from '../../src/components/CoverInput.jsx';
import { bookFormToInput, bookToForm, emptyBookForm } from '../../src/utils/bookForm.js';
import { fitSize } from '../../src/utils/resizeImage.js';
import { bookDetail } from '../fixtures.js';

const resize = vi.hoisted(() => ({ resizeImage: vi.fn() }));
vi.mock('../../src/utils/resizeImage.js', async (original) => ({
  ...(await original()),
  ...resize,
}));
const config = vi.hoisted(() => ({ getConfig: vi.fn() }));
vi.mock('../../src/services/configService.js', () => config);

const PHOTO = new File(['foto'], 'portada.jpg', { type: 'image/jpeg' });
const SMALL = new Blob(['reducida'], { type: 'image/webp' });
const onBusy = vi.fn();
let cover;

function Harness({ initial }) {
  const [value, setValue] = useState(initial);
  cover = value;
  return (
    <CoverInput
      title="Aura"
      fileId={value.cover_file_id}
      url={value.cover_url}
      onChange={setValue}
      onBusy={onBusy}
    />
  );
}
const renderInput = (initial = { cover_file_id: null, cover_url: '' }) => {
  render(<Harness initial={initial} />);
  return userEvent.setup();
};

beforeEach(() => {
  vi.clearAllMocks();
  config.getConfig.mockResolvedValue({ cover_hosts: ['covers.openlibrary.org'] });
  resize.resizeImage.mockResolvedValue(SMALL);
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValue({ ok: true, status: 201, json: async () => ({ cover_file_id: 'c1' }) }),
  );
});

describe('CoverInput', () => {
  it('reduce la imagen, la sube con su tipo y la muestra en lugar de la dirección', async () => {
    const user = renderInput({ cover_file_id: null, cover_url: 'https://x.dev/p.jpg' });
    await user.upload(screen.getByLabelText('Subir imagen'), PHOTO);
    expect(resize.resizeImage).toHaveBeenCalledWith(PHOTO);
    const [url, options] = fetch.mock.calls[0];
    expect(url).toBe('/api/covers');
    expect(options).toMatchObject({
      method: 'POST',
      body: SMALL,
      headers: { 'Content-Type': 'image/webp' },
    });
    expect(cover).toEqual({ cover_file_id: 'c1', cover_url: '' });
    expect(screen.getByRole('img', { name: 'Portada de Aura' })).toHaveAttribute(
      'src',
      '/api/covers/c1',
    );
    expect(screen.queryByLabelText(/dirección de una imagen/)).not.toBeInTheDocument();
    expect(onBusy.mock.calls).toEqual([[true], [false]]);
  });

  it('muestra por qué falló y conserva la portada que había', async () => {
    const user = renderInput({ cover_file_id: 'c0', cover_url: '' });
    resize.resizeImage.mockRejectedValue(new Error('No se pudo abrir la imagen'));
    await user.upload(screen.getByLabelText('Cambiar imagen'), PHOTO);
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo abrir la imagen');
    expect(cover.cover_file_id).toBe('c0');
    expect(onBusy).toHaveBeenLastCalledWith(false);
  });

  it('al quitar la imagen vuelve la dirección, con los dominios permitidos', async () => {
    const user = renderInput({ cover_file_id: 'c0', cover_url: '' });
    await user.click(screen.getByRole('button', { name: 'Quitar imagen' }));
    expect(cover).toEqual({ cover_file_id: null, cover_url: '' });
    expect(await screen.findByText(/covers\.openlibrary\.org/)).toBeInTheDocument();
    await user.type(screen.getByLabelText(/dirección de una imagen/), 'https://a');
    expect(cover.cover_url).toBe('https://a');
  });
});

it('el formulario distingue la portada subida de la externa', () => {
  const uploaded = bookToForm(bookDetail({ cover_url: '/api/covers/c1' }));
  expect(uploaded).toMatchObject({ cover_file_id: 'c1', cover_url: '' });
  expect(bookFormToInput(uploaded, { isEdit: true })).toMatchObject({
    cover_file_id: 'c1',
    cover_url: null,
  });
  const external = bookToForm(bookDetail({ cover_url: 'https://x.dev/p.jpg' }));
  expect(external).toMatchObject({ cover_file_id: null, cover_url: 'https://x.dev/p.jpg' });
  expect(bookFormToInput({ ...emptyBookForm(), title: 'x' })).not.toHaveProperty('cover_file_id');
});

it('fitSize reduce sin deformar ni ampliar', () => {
  expect(fitSize(3000, 4000)).toEqual({ width: 600, height: 800 });
  expect(fitSize(1000, 3000)).toEqual({ width: 300, height: 900 });
  expect(fitSize(200, 300)).toEqual({ width: 200, height: 300 });
});
