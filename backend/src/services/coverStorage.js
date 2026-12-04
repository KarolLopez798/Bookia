// Portadas subidas, en GridFS de la misma base (V3, FR-019 a FR-022; research V3-R7). Un archivo se
// sube antes de guardar el libro y solo cuenta cuando algún libro lo usa: los demás los borra
// jobs/purgeOrphanCovers.js
import { once } from 'node:events';
import mongoose from 'mongoose';
import { Book } from '../models/Book.js';
import { fieldError } from '../utils/httpError.js';

const ORPHAN_AGE_MS = 24 * 60 * 60 * 1000;

const bucket = () =>
  new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'covers' });
const files = () => mongoose.connection.db.collection('covers.files');

export async function saveCover({ buffer, contentType, width, height }, userId) {
  const upload = bucket().openUploadStream('cover', {
    metadata: { content_type: contentType, width, height, uploaded_by: userId },
  });
  upload.end(buffer);
  await once(upload, 'finish');
  return upload.id;
}

/** {contentType, length, stream} de una portada, o null si no existe. */
export async function openCover(id) {
  const _id = new mongoose.Types.ObjectId(id);
  const file = await files().findOne({ _id });
  if (!file) return null;
  return {
    contentType: file.metadata.content_type,
    length: file.length,
    stream: bucket().openDownloadStream(_id),
  };
}

/** Borra un archivo. Que ya no exista, o un fallo, no afecta a lo que se guardó: queda huérfano. */
export async function deleteCover(id) {
  if (!id) return;
  try {
    await bucket().delete(new mongoose.Types.ObjectId(id));
  } catch (error) {
    console.warn(`No se pudo borrar la portada ${id}: ${error.message}`);
  }
}

/**
 * Deja los campos de portada de un alta o edición coherentes: archivo y dirección se excluyen. El
 * archivo tiene que existir, ser de quien lo usa y no estar en otro libro.
 */
export async function resolveCover(input, { userId, bookId = null }, session) {
  if (input.cover_file_id) {
    const _id = new mongoose.Types.ObjectId(input.cover_file_id);
    const current = bookId && (await Book.exists({ _id: bookId, cover_file_id: _id }));
    if (!current) {
      const file = await files().findOne({ _id, 'metadata.uploaded_by': userId });
      const taken = await Book.exists({ cover_file_id: _id }).session(session);
      if (!file || taken) {
        throw fieldError('cover_file_id', 'La imagen ya no está disponible: súbela otra vez');
      }
    }
    return { ...input, cover_url: null };
  }
  return input.cover_url ? { ...input, cover_file_id: null } : input;
}

/** Borra las portadas de más de 24 horas que ningún libro usa. Devuelve cuántas. */
export async function purgeOrphanCovers(now = new Date()) {
  const old = files().find(
    { uploadDate: { $lt: new Date(now.getTime() - ORPHAN_AGE_MS) } },
    { projection: { _id: 1 } },
  );
  let purged = 0;
  for await (const { _id } of old) {
    if (await Book.exists({ cover_file_id: _id })) continue;
    await deleteCover(_id);
    purged += 1;
  }
  return purged;
}
