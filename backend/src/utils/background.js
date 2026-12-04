// Trabajo que continúa después de responder. En un servidor normal basta con lanzarlo; en una función
// hay que esperarlo antes de dejar que la plataforma la pare (middlewares/deliverAfterResponse.js)
const pending = new Set();

/** Ejecuta `fn` sin hacer esperar a la respuesta. Nunca lanza: registra el fallo. */
export function runInBackground(errorMessage, fn) {
  const task = Promise.resolve()
    .then(fn)
    .catch((error) => console.error(errorMessage, error))
    .finally(() => pending.delete(task));
  pending.add(task);
  return task;
}

/** Espera a lo que esté en marcha. */
export const backgroundSettled = () => Promise.all(pending);
