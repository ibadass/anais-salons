import express from 'express';
import { z } from 'zod';

const maxSnapshotBytes = 30 * 1024 * 1024;
const putSchema = z.object({
  text: z.string().min(2).max(maxSnapshotBytes),
  baseRevision: z.string().max(64).nullable()
}).strict();

// Contrôle minimal : le contenu complet est validé par l'application avant toute restauration.
function looksLikeBackup(text) {
  try {
    const backup = JSON.parse(text);
    return backup?.format === 'anais-salons' && backup.version === 2 && Array.isArray(backup.salons);
  } catch { return false; }
}

const describe = meta => meta && { revision: meta.revision, updatedAt: meta.updatedAt, updatedBy: meta.updatedBy };

export function createApp(store, { ping, auth, publicPort = 4177, internalPort = 8080 } = {}) {
  if (!auth) throw new Error('Authentification requise.');
  const app = express();
  app.disable('x-powered-by');
  app.set('etag', false);
  const allowedHosts = new Set([
    `127.0.0.1:${publicPort}`, `localhost:${publicPort}`,
    `127.0.0.1:${internalPort}`, `localhost:${internalPort}`
  ]);
  app.use((req, res, next) => {
    const host = req.get('host');
    const origin = req.get('origin');
    if (!allowedHosts.has(host) || (origin && origin !== `http://${host}`) ||
        (req.get('sec-fetch-site') && !['same-origin', 'none'].includes(req.get('sec-fetch-site')))) {
      return res.status(403).json({ error: 'Origine non autorisée.' });
    }
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer'
    });
    next();
  });
  app.get('/api/health', async (req, res, next) => {
    try {
      await ping();
      res.set('Cache-Control', 'no-store').json({ ok: true });
    } catch (error) { next(error); }
  });
  const token = req => {
    const cookie = req.get('cookie') || '';
    return cookie.split(';').map(part => part.trim()).find(part => part.startsWith('anais_session='))?.slice('anais_session='.length);
  };
  app.use('/api/auth', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (req.get('x-local-sync') !== '1') return res.status(403).json({ error: 'Requête non autorisée.' });
    next();
  });
  app.get('/api/auth/session', (req, res) => {
    const user = auth.valid(token(req));
    res.json({ authenticated: !!user, user });
  });
  app.post('/api/auth/login', express.json({ limit: '2kb', strict: true }), async (req, res, next) => {
    const body = z.object({ username: z.string().max(100), password: z.string().max(256) }).strict().safeParse(req.body);
    if (!body.success) return res.status(400).json({ error: 'Identifiants invalides.' });
    try {
      const result = await auth.login(body.data.username, body.data.password);
      if (result.busy) return res.status(429).json({ error: 'Une connexion est déjà en cours. Réessaie.' });
      if (result.locked) return res.status(429).json({ error: 'Trop de tentatives. Réessaie dans quinze minutes.' });
      if (!result.ok) return res.status(401).json({ error: 'Identifiants incorrects.' });
      res.set('Set-Cookie', `anais_session=${result.token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800`);
      res.json({ authenticated: true, user: result.user });
    } catch (error) { next(error); }
  });
  app.post('/api/auth/logout', (req, res) => {
    auth.logout(token(req));
    res.set('Set-Cookie', 'anais_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
    res.json({ authenticated: false, user: null });
  });
  app.use('/api/snapshot', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (req.get('x-local-sync') !== '1') return res.status(403).json({ error: 'Requête non autorisée.' });
    const user = auth.valid(token(req));
    if (!user) return res.status(401).json({ error: 'Connecte-toi pour synchroniser.' });
    req.user = user;
    next();
  });
  app.get('/api/snapshot', async (req, res, next) => {
    try {
      const meta = await store.readMeta();
      if (!meta) return res.json({ revision: null, text: null });
      if (req.get('if-none-match') === `"${meta.revision}"`) return res.status(304).end();
      const snapshot = await store.read();
      res.json({ ...describe(snapshot), text: snapshot.text });
    } catch (error) { next(error); }
  });
  app.put('/api/snapshot', express.json({ limit: '31mb', strict: true }), async (req, res, next) => {
    const body = putSchema.safeParse(req.body);
    if (!body.success || !looksLikeBackup(body.data.text)) {
      return res.status(400).json({ error: 'Sauvegarde invalide ou trop volumineuse.' });
    }
    try {
      const result = await store.write(body.data.text, { expectedRevision: body.data.baseRevision, user: req.user });
      if (!result.ok) {
        return res.status(409).json({ error: 'Les données du serveur ont changé depuis ta dernière synchronisation.', current: describe(result.current) });
      }
      res.json({ revision: result.revision });
    } catch (error) { next(error); }
  });
  app.use('/api', (req, res) => res.status(404).json({ error: 'Route inconnue.' }));
  app.use(express.static('dist', {
    index: 'index.html',
    setHeaders(res, path) {
      res.setHeader('Cache-Control', path.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache');
    }
  }));
  app.use((error, req, res, next) => {
    if (error.type === 'entity.too.large') return res.status(413).json({ error: 'Sauvegarde trop volumineuse pour la synchronisation.' });
    if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'JSON invalide.' });
    console.error('Erreur API locale :', error);
    res.status(500).json({ error: 'Erreur de stockage locale.' });
  });
  return app;
}
