// Traduce los fallos de conexión más habituales con Atlas a mensajes accionables, sin credenciales
export function describeDbError(error) {
  const text = `${error?.name ?? ''} ${error?.message ?? ''} ${error?.cause?.message ?? ''}`;
  if (/bad auth|authentication failed/i.test(text)) {
    return 'usuario o contraseña incorrectos. Revisa el usuario de base de datos en Atlas (Database Access) y MONGODB_URI.';
  }
  if (/querySrv|ENOTFOUND|EREFUSED/i.test(text)) {
    return 'no se resolvió el nombre del clúster. Revisa el host de MONGODB_URI y tu conexión a internet o DNS.';
  }
  if (/Server selection timed out|ReplicaSetNoPrimary|ETIMEDOUT|whitelist/i.test(text)) {
    return 'tiempo de espera agotado. Comprueba que tu IP está en Atlas (Network Access) y que el clúster está activo.';
  }
  return error?.message ?? String(error);
}
