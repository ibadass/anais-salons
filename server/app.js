import express from 'express';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';

const itemSchema = z.object({
  key: z.string().max(2048),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  floor: z.number().int().min(0).max(1),
  standId: z.string().max(100),
  name: z.string().max(500),
  time: z.string().max(20).nullable()
}).strict();
const photoSchema = z.object({
  name: z.string().min(1).max(255),
  type: z.string().max(128),
  lastModified: z.number().nonnegative(),
  data: z.base64().max(Math.ceil(10 * 1024 * 1024 / 3) * 4)
}).strict().refine(photo =>
  photo.type.startsWith('image/') || photo.type === 'application/pdf' ||
  (!photo.type && /\.pdf$/i.test(photo.name))
);
const draftSchema = z.object({
  place: z.string().trim().min(1).max(120),
  startDate: z.iso.date(),
  year: z.number().int().min(1900).max(2100),
  url: z.url({ protocol: /^https?$/ }).max(2048),
  photo: photoSchema.nullable()
}).strict().refine(draft => Number(draft.startDate.slice(0, 4)) === draft.year);
const payloadSchemas = {
  itinerary: z.object({ value: z.array(itemSchema).max(2000) }).strict(),
  draft: z.object({ value: draftSchema.nullable() }).strict(),
  'lyon-itinerary': z.object({ value: z.array(z.object({
    id: z.uuidv4(),
    date: z.enum(['2027-04-02', '2027-04-03', '2027-04-04']),
    name: z.string().trim().min(1).max(200),
    time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable()
  }).strict()).max(2000) }).strict()
};

function toStored(kind, value) {
  if (kind !== 'draft' || !value?.photo) return value;
  const data = Buffer.from(value.photo.data, 'base64');
  if (data.length > 10 * 1024 * 1024) throw new RangeError('Fichier trop volumineux.');
  return { ...value, photo: { ...value.photo, data } };
}

function toResponse(kind, value) {
  if (kind !== 'draft' || !value?.photo) return value;
  const binary = value.photo.data;
  const bytes = Buffer.isBuffer(binary) ? binary : binary.value(true);
  return { ...value, photo: { ...value.photo, data: bytes.toString('base64') } };
}

export function createApp(collection, { ping, auth, publicPort = 4177, internalPort = 8080 } = {}) {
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
  app.get('/api/auth/session', (req, res) => res.json({ authenticated: auth.valid(token(req)) }));
  app.post('/api/auth/login', express.json({ limit: '2kb', strict: true }), async (req, res, next) => {
    const body = z.object({ username: z.string().max(100), password: z.string().max(256) }).strict().safeParse(req.body);
    if (!body.success) return res.status(400).json({ error: 'Identifiants invalides.' });
    try {
      const result = await auth.login(body.data.username, body.data.password);
      if (result.busy) return res.status(429).json({ error: 'Une connexion est déjà en cours. Réessaie.' });
      if (result.locked) return res.status(429).json({ error: 'Trop de tentatives. Réessaie dans quinze minutes.' });
      if (!result.ok) return res.status(401).json({ error: 'Identifiants incorrects.' });
      res.set('Set-Cookie', `anais_session=${result.token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800`);
      res.json({ authenticated: true });
    } catch (error) { next(error); }
  });
  app.post('/api/auth/logout', (req, res) => {
    auth.logout(token(req));
    res.set('Set-Cookie', 'anais_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
    res.json({ authenticated: false });
  });
  app.use('/api/state', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (req.get('x-local-sync') !== '1') return res.status(403).json({ error: 'Requête non autorisée.' });
    if (!auth.valid(token(req))) return res.status(401).json({ error: 'Connecte-toi pour synchroniser avec MongoDB.' });
    next();
  });
  app.get('/api/state/:kind', async (req, res, next) => {
    const { kind } = req.params;
    if (!Object.hasOwn(payloadSchemas, kind)) return res.status(404).json({ error: 'Donnée inconnue.' });
    try {
      const state = await collection.findOne({ _id: kind });
      if (state && req.get('if-none-match') === `"${state.revision}"`) return res.status(304).end();
      res.json({
        version: state?.revision ?? null,
        value: state ? toResponse(kind, state.value) : kind === 'draft' ? null : []
      });
    } catch (error) { next(error); }
  });
  app.put('/api/state/:kind', express.json({ limit: '15mb', strict: true }), async (req, res, next) => {
    const { kind } = req.params;
    if (!Object.hasOwn(payloadSchemas, kind)) return res.status(404).json({ error: 'Donnée inconnue.' });
    const result = payloadSchemas[kind].safeParse(req.body);
    if (!result.success) return res.status(400).json({ error: 'Données invalides ou trop volumineuses.' });
    try {
      const value = toStored(kind, result.data.value);
      const revision = randomUUID();
      await collection.replaceOne({ _id: kind }, { _id: kind, revision, value, updatedAt: new Date() }, { upsert: true });
      res.json({ version: revision });
    } catch (error) {
      if (error instanceof RangeError) return res.status(400).json({ error: error.message });
      next(error);
    }
  });
  app.use('/api', (req, res) => res.status(404).json({ error: 'Route inconnue.' }));
  app.use(express.static('dist', {
    index: 'index.html',
    setHeaders(res, path) {
      res.setHeader('Cache-Control', path.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache');
    }
  }));
  app.use((error, req, res, next) => {
    if (error.type === 'entity.too.large') return res.status(413).json({ error: 'Fichier trop volumineux.' });
    if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'JSON invalide.' });
    console.error('Erreur API locale :', error);
    res.status(500).json({ error: 'Erreur de stockage locale.' });
  });
  return app;
}
