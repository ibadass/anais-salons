import { MongoClient } from 'mongodb';
import { createApp } from './app.js';
import { createAuth } from './auth.js';
import { createSnapshotStore } from './snapshot-store.js';

if (!process.env.MONGO_APP_PASSWORD) throw new Error('Identifiants MongoDB absents.');
const password = encodeURIComponent(process.env.MONGO_APP_PASSWORD);
const client = new MongoClient(`mongodb://anais_app:${password}@mongo:27017/anais_salons?authSource=anais_salons`);
await client.connect();
const db = client.db('anais_salons');
const app = createApp(createSnapshotStore(db), { ping: () => db.command({ ping: 1 }), auth: createAuth(db.collection('auth_users')) });
const server = app.listen(8080, '0.0.0.0', () => console.log('Application locale prête sur le port 8080.'));
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    server.close(async () => {
      await client.close();
      process.exit(0);
    });
  });
}
