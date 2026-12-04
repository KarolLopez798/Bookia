// Conectarse para simular no escribe nada: ni colecciones ni índices (V3, FR-033)
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { connectDb, disconnectDb } from '../../src/config/db.js';
import * as models from '../../src/models/index.js';
import { planMigration } from '../../src/scripts/migrateV3.js';
import { planPurge } from '../../src/scripts/demoPurge.js';
import { renameDemoStores } from '../../src/scripts/renameDemoStores.js';

let replSet;
beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
  await connectDb(replSet.getUri('bookia_vacia'), { autoSync: false });
});
afterAll(async () => {
  await disconnectDb();
  await replSet?.stop();
});

it('las simulaciones dejan vacía una base vacía', async () => {
  await Promise.all(Object.values(models).map((model) => model.init()));
  await planMigration();
  await planPurge({ withStores: true });
  await renameDemoStores();
  expect(await mongoose.connection.db.listCollections().toArray()).toEqual([]);
});
