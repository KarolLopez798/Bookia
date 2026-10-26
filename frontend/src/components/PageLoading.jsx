// Aviso mientras se descarga el código de una página que se carga al visitarla (rutas `lazy`).
// Sin estilo propio más allá del texto: el rediseño visual decidirá su aspecto
export function PageLoading() {
  return (
    <p role="status" className="mx-auto max-w-290 px-6 py-10 text-muted">
      Cargando la página…
    </p>
  );
}
