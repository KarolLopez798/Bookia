// Ejecuta una función dentro de una transacción de MongoDB (requiere replica set; research R8)
import mongoose from 'mongoose';

export async function runInTransaction(fn) {
  const session = await mongoose.startSession();
  try {
    let result;
    // withTransaction reintenta automáticamente ante errores transitorios
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}
