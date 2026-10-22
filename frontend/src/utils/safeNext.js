// Destino tras iniciar sesión o registrarse: solo rutas internas, para evitar redirecciones abiertas

export function safeNext(next) {
  return next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\')
    ? next
    : '/';
}
