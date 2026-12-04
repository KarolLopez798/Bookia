// Migración de V2 a V3 (V3 T026): confirma solo las cuentas anteriores
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { User } from '../../src/models/index.js';
import { applyMigration, planMigration } from '../../src/scripts/migrateV3.js';
import { clearDb, startDb, stopDb } from '../helpers/db.js';
import { createReader } from '../helpers/factories.js';

beforeAll(startDb);
beforeEach(clearDb);
afterAll(stopDb);

it('simula sin escribir, confirma las cuentas antiguas y repetirla no cambia nada', async () => {
  const legacy = await createReader();
  await User.collection.updateOne({ _id: legacy._id }, { $unset: { email_verified_at: '' } });
  const fresh = await createReader({ email_verified_at: null });

  expect((await planMigration()).users).toBe(1);
  expect((await User.findById(legacy._id).lean()).email_verified_at).toBeUndefined();

  expect(await applyMigration()).toEqual({ users: 1 });
  expect((await User.findById(legacy._id)).email_verified_at).toEqual(legacy.created_at);
  expect((await User.findById(fresh._id)).email_verified_at).toBeNull();
  expect(await applyMigration()).toEqual({ users: 0 });
  expect(await planMigration()).toEqual({ indexes: {}, users: 0 });
});
