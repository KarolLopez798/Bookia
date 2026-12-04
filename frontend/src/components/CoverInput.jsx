// Portada de un libro en el formulario (V3, FR-019): subir una imagen o indicar una dirección. La
// imagen se sube al elegirla y se asocia al guardar el libro
import { ImageIcon } from '@phosphor-icons/react';
import { useId, useState } from 'react';
import { useCoverHosts } from '../hooks/useCoverHosts.js';
import { coverFileUrl, uploadCover } from '../services/coversService.js';
import { resizeImage } from '../utils/resizeImage.js';
import { BookCover } from './BookCover.jsx';
import { ErrorMessage } from './ErrorMessage.jsx';
import { FormField } from './FormField.jsx';

/**
 * `fileId` y `url` son excluyentes; `onChange({cover_file_id, cover_url})` recibe los dos.
 * `onBusy(true)` mientras sube, para no guardar el libro a medias.
 */
export function CoverInput({ title, fileId, url, error, onChange, onBusy }) {
  const id = useId();
  const coverHosts = useCoverHosts();
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState(null);
  const preview = fileId ? coverFileUrl(fileId) : url.trim();

  async function handleFile(event) {
    const [file] = event.target.files;
    // Permite volver a elegir el mismo archivo tras un error
    event.target.value = '';
    if (!file) return;
    setUploadError(null);
    setUploading(true);
    onBusy(true);
    try {
      onChange({ cover_file_id: await uploadCover(await resizeImage(file)), cover_url: '' });
    } catch (fileError) {
      setUploadError(fileError);
    } finally {
      setUploading(false);
      onBusy(false);
    }
  }

  return (
    <fieldset className="flex flex-wrap items-start gap-4">
      <legend className="mb-1.5 text-sm font-semibold">Portada</legend>
      <BookCover
        book={{ title: title || 'el libro', cover_url: preview }}
        key={preview}
        className="w-20 flex-none"
      />
      <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-3">
        {uploadError && <ErrorMessage>{uploadError.message}</ErrorMessage>}
        <div className="flex flex-wrap items-center gap-2.5">
          <label
            htmlFor={id}
            className={`btn btn-secondary has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-(--focus-ring) ${
              uploading ? 'cursor-progress opacity-60' : ''
            }`}
          >
            <ImageIcon weight="duotone" size={18} aria-hidden="true" />
            {fileId ? 'Cambiar imagen' : 'Subir imagen'}
            <input
              id={id}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={uploading}
              onChange={handleFile}
              aria-describedby={`${id}-hint`}
              className="sr-only"
            />
          </label>
          {fileId && (
            <button
              type="button"
              disabled={uploading}
              onClick={() => onChange({ cover_file_id: null, cover_url: '' })}
              className="btn btn-danger"
            >
              Quitar imagen
            </button>
          )}
          <span role="status" className="text-sm text-muted">
            {uploading ? 'Subiendo la imagen…' : ''}
          </span>
        </div>
        <p id={`${id}-hint`} className="text-sm text-muted">
          Opcional. JPG, PNG o WebP. Se reduce sola antes de subirla.
        </p>
        {!fileId && (
          <FormField
            label="O la dirección de una imagen (https)"
            hint={coverHosts.length ? `Dominios permitidos: ${coverHosts.join(', ')}.` : undefined}
            type="url"
            maxLength={500}
            value={url}
            onChange={(event) => onChange({ cover_file_id: null, cover_url: event.target.value })}
            error={error}
          />
        )}
      </div>
    </fieldset>
  );
}
