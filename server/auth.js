import { randomBytes, scrypt as callbackScrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(callbackScrypt);
const options = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const sessionLifetime = 8 * 60 * 60 * 1000;

export async function hashPassword(password, salt = randomBytes(16).toString('base64url')) {
  const hash = await scrypt(password, salt, 32, options);
  return { salt, hash: hash.toString('base64url') };
}

export function createAuth(users) {
  const sessions = new Map();
  let failures = 0, lockedUntil = 0, busy = false;

  async function login(username, password) {
    const now = Date.now();
    if (now < lockedUntil) return { locked: true };
    if (busy) return { busy: true };
    busy = true;
    try {
      const user = await users.findOne({ _id: 'anaïs' });
      if (!user || typeof user.salt !== 'string' || typeof user.hash !== 'string') {
        throw new Error('Compte local non configuré ou invalide.');
      }
      const calculated = await hashPassword(password, user.salt);
      const expected = Buffer.from(user.hash, 'base64url');
      const actual = Buffer.from(calculated.hash, 'base64url');
      if (expected.length !== actual.length || !timingSafeEqual(expected, actual) || username !== 'anaïs') {
        failures++;
        if (failures >= 5) { lockedUntil = Date.now() + 15 * 60 * 1000; failures = 0; }
        return { ok: false };
      }
      failures = 0;
      for (const [token, expiry] of sessions) if (expiry <= now) sessions.delete(token);
      if (sessions.size >= 100) sessions.delete(sessions.keys().next().value);
      const token = randomBytes(32).toString('base64url');
      sessions.set(token, Date.now() + sessionLifetime);
      return { ok: true, token };
    } finally {
      busy = false;
    }
  }

  function valid(token) {
    const expiry = sessions.get(token);
    if (!expiry) return false;
    if (expiry <= Date.now()) { sessions.delete(token); return false; }
    return true;
  }

  return { login, valid, logout: token => sessions.delete(token) };
}
