// Reduce una portada en el navegador antes de subirla (V3, research V3-R7): pesa unos 100 kB y, al
// volver a codificarla, pierde los metadatos de la foto, como la ubicación
export const MAX_WIDTH = 600;
export const MAX_HEIGHT = 900;
const QUALITY = 0.85;

/** Tamaño que cabe en 600 × 900 px sin ampliar ni deformar. */
export function fitSize(width, height) {
  const scale = Math.min(1, MAX_WIDTH / width, MAX_HEIGHT / height);
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

const toBlob = (canvas, type) => new Promise((resolve) => canvas.toBlob(resolve, type, QUALITY));

export async function resizeImage(file) {
  let bitmap;
  try {
    // Respeta el giro que indica la cámara
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('No se pudo abrir la imagen. Usa un archivo JPG, PNG o WebP');
  }
  const { width, height } = fitSize(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  // Las portadas son opacas: lo transparente se ve blanco, también en JPEG
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close?.();
  const webp = await toBlob(canvas, 'image/webp');
  // Safari antiguo no codifica WebP y devuelve un PNG, mucho más pesado
  return webp?.type === 'image/webp' ? webp : toBlob(canvas, 'image/jpeg');
}
