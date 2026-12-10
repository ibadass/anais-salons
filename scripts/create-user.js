import { randomBytes } from 'node:crypto';
import { MongoClient } from 'mongodb';
import { hashPassword } from '../server/auth.js';

if (!process.env.MONGO_APP_PASSWORD) throw new Error('MONGO_APP_PASSWORD absent.');
const mongoPassword = encodeURIComponent(process.env.MONGO_APP_PASSWORD);
const client = new MongoClient(`mongodb://anais_app:${mongoPassword}@127.0.0.1:27017/anais_salons?authSource=anais_salons`);
await client.connect();
try {
  const users = client.db('anais_salons').collection('auth_users');
  if (await users.findOne({ _id: 'anaïs' })) throw new Error('Le compte existe déjà : aucun changement effectué.');
  const password = randomBytes(24).toString('base64url');
  const { salt, hash } = await hashPassword(password);
  await users.insertOne({ _id: 'anaïs', salt, hash });
  console.log(`Utilisateur : anaïs\nMot de passe : ${password}\nConserve ce mot de passe : il ne pourra pas être récupéré depuis MongoDB.`);
} finally {
  await client.close();
}
