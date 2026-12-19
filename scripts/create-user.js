import { randomBytes } from 'node:crypto';
import { MongoClient } from 'mongodb';
import { canonicalUsername, hashPassword, usernames } from '../server/auth.js';

// Usage : node scripts/create-user.js                 crée les comptes manquants (admin, anaïs)
//         node scripts/create-user.js --reset admin   génère un nouveau mot de passe pour ce compte
const args = process.argv.slice(2);
const reset = args.includes('--reset');
const requested = args.filter(arg => arg !== '--reset').map(arg => {
  const name = canonicalUsername(arg);
  if (!name) throw new Error(`Compte inconnu : ${arg}. Comptes possibles : ${usernames.join(', ')}.`);
  return name;
});
if (reset && !requested.length) throw new Error('Indique le compte à réinitialiser : --reset admin ou --reset anaïs.');
const targets = requested.length ? requested : usernames;

if (!process.env.MONGO_APP_PASSWORD) throw new Error('MONGO_APP_PASSWORD absent.');
const mongoPassword = encodeURIComponent(process.env.MONGO_APP_PASSWORD);
const client = new MongoClient(`mongodb://anais_app:${mongoPassword}@127.0.0.1:27017/anais_salons?authSource=anais_salons`);
await client.connect();
try {
  const users = client.db('anais_salons').collection('auth_users');
  for (const name of targets) {
    if (!reset && await users.findOne({ _id: name })) {
      console.log(`Le compte « ${name} » existe déjà : aucun changement.`);
      continue;
    }
    const password = randomBytes(24).toString('base64url');
    const { salt, hash } = await hashPassword(password);
    await users.replaceOne({ _id: name }, { _id: name, salt, hash }, { upsert: true });
    console.log(`Utilisateur : ${name}\nMot de passe : ${password}\nConserve ce mot de passe : il ne pourra pas être récupéré depuis MongoDB.\n`);
  }
} finally {
  await client.close();
}
