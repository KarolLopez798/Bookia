// Subir y servir portadas (V3, FR-019 a FR-022)
import { pipeline } from 'node:stream/promises';
import { openCover, saveCover } from '../services/coverStorage.js';
import { HttpError, notFound } from '../utils/httpError.js';
import { cleanImage } from '../utils/imageSignature.js';

/** Guarda la imagen y devuelve su id, que se envía después como cover_file_id del libro. */
export async function uploadCover(req, res) {
  // express.raw solo lee los tipos admitidos: con cualquier otro no hay un Buffer
  if (!Buffer.isBuffer(req.body)) {
    throw new HttpError(415, 'UNSUPPORTED_IMAGE', 'La portada debe ser una imagen JPG, PNG o WebP');
  }
  const id = await saveCover(cleanImage(req.body), req.user._id);
  res.status(201).json({ cover_file_id: String(id) });
}

export async function getCover(req, res) {
  const cover = await openCover(req.validated.params.id);
  if (!cover) throw notFound('Portada no encontrada');
  res.set({
    'Content-Type': cover.contentType,
    'Content-Length': String(cover.length),
    // Una portada nueva tiene otro id: este contenido no cambia nunca
    'Cache-Control': 'public, max-age=31536000, immutable',
  });
  // Si quien la pide se va a mitad, no es un error del servidor
  await pipeline(cover.stream, res).catch(() => res.destroy());
}
