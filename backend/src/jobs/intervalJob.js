// Trabajo periódico dentro del proceso de la API: si una pasada tarda más que el intervalo, la
// siguiente espera a que termine, y un error no detiene las demás
export function startIntervalJob({ intervalMs, run, errorMessage }) {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await run();
    } catch (error) {
      console.error(errorMessage, error);
    } finally {
      running = false;
    }
  };
  const timer = setInterval(tick, intervalMs);
  // El temporizador no mantiene vivo el proceso por sí solo
  timer.unref?.();
  return { stop: () => clearInterval(timer) };
}
