import { randomBytes, scrypt as callbackScrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(callbackScrypt);
const options = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const sessionLifetime = 8 * 60 * 60 * 1000;
const maxFailures = 5;
const lockDuration = 15 * 60 * 1000;

// Les deux seuls comptes autorisés : aucune inscription n'existe.
export const usernames = ['admin', 'anaïs'];

const fold = value => String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

// « anais » et « Anaïs » désignent le même compte.
export function canonicalUsername(input) {
  const key = fold(input);
  return usernames.find(name => fold(name) === key) ?? null;
}

export async function hashPassword(password, salt = randomBytes(16).toString('base64url')) {
  const hash = await scrypt(password, salt, 32, options);
  return { salt, hash: hash.toString('base64url') };
}

export function createAuth(users) {
  const sessions = new Map();
  const failures = new Map();
  let busy = false;
  const dummySalt = randomBytes(16).toString('base64url');

  async function login(username, password) {
    const name = canonicalUsername(username);
    const bucket = name ?? '?';
    const now = Date.now();
    if (now < (failures.get(bucket)?.lockedUntil ?? 0)) return { locked: true };
    if (busy) return { busy: true };
    busy = true;
    try {
      const user = name ? await users.findOne({ _id: name }) : null;
      if (name && (!user || typeof user.salt !== 'string' || typeof user.hash !== 'string')) {
        throw new Error(`Compte « ${name} » non configuré ou invalide.`);
      }
      const calculated = await hashPassword(password, user?.salt ?? dummySalt);
      const actual = Buffer.from(calculated.hash, 'base64url');
      const expected = user ? Buffer.from(user.hash, 'base64url') : actual;
      const matches = expected.length === actual.length && timingSafeEqual(expected, actual);
      if (!user || !matches) {
        const state = failures.get(bucket) ?? { count: 0, lockedUntil: 0 };
        state.count++;
        if (state.count >= maxFailures) { state.lockedUntil = Date.now() + lockDuration; state.count = 0; }
        failures.set(bucket, state);
        return { ok: false };
      }
      failures.delete(bucket);
      for (const [token, session] of sessions) if (session.expiry <= now) sessions.delete(token);
      if (sessions.size >= 100) sessions.delete(sessions.keys().next().value);
      const token = randomBytes(32).toString('base64url');
      sessions.set(token, { user: name, expiry: Date.now() + sessionLifetime });
      return { ok: true, token, user: name };
    } finally {
      busy = false;
    }
  }

  // Renvoie le nom du compte connecté, ou null.
  function valid(token) {
    const session = sessions.get(token);
    if (!session) return null;
    if (session.expiry <= Date.now()) { sessions.delete(token); return null; }
    return session.user;
  }

  return { login, valid, logout: token => sessions.delete(token) };
}
