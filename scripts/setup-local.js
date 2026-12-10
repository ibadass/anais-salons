import { randomBytes } from 'node:crypto';
import { writeFile } from 'node:fs/promises';

const credentials = `MONGO_ROOT_PASSWORD=${randomBytes(32).toString('base64url')}
MONGO_APP_PASSWORD=${randomBytes(32).toString('base64url')}
`;
try {
  await writeFile('.env.local', credentials, { flag: 'wx', mode: 0o600 });
  console.log('Identifiants locaux créés dans .env.local.');
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
  console.log('Identifiants locaux existants conservés.');
}
