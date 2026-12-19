import { randomUUID } from 'node:crypto';
import { GridFSBucket } from 'mongodb';

// Une seule écriture à la fois : le test de révision et l'écriture doivent rester atomiques.
function createQueue() {
  let tail = Promise.resolve();
  return task => {
    const run = tail.then(task, task);
    tail = run.catch(() => {});
    return run;
  };
}

/**
 * Sauvegarde unique partagée par les deux comptes, stockée dans GridFS (pas de limite de 16 Mo par document).
 * Interface : readMeta(), read(), write(text, { expectedRevision, user }).
 */
export function createSnapshotStore(db) {
  const bucket = new GridFSBucket(db, { bucketName: 'snapshots' });
  const enqueue = createQueue();
  const latest = async () => (await bucket.find({}, { sort: { uploadDate: -1 }, limit: 1 }).toArray())[0] ?? null;
  const meta = file => file && { revision: file.metadata.revision, updatedAt: file.uploadDate, updatedBy: file.metadata.updatedBy };

  return {
    async readMeta() { return meta(await latest()); },
    async read() {
      const file = await latest();
      if (!file) return null;
      const chunks = [];
      for await (const chunk of bucket.openDownloadStream(file._id)) chunks.push(chunk);
      return { ...meta(file), text: Buffer.concat(chunks).toString('utf8') };
    },
    write(text, { expectedRevision, user }) {
      return enqueue(async () => {
        const current = await latest();
        const currentRevision = current?.metadata.revision ?? null;
        if (currentRevision !== expectedRevision) return { ok: false, current: meta(current) };
        const revision = randomUUID();
        const upload = bucket.openUploadStream('snapshot.json', { metadata: { revision, updatedBy: user } });
        await new Promise((resolve, reject) => {
          upload.once('finish', resolve);
          upload.once('error', reject);
          upload.end(Buffer.from(text, 'utf8'));
        });
        for (const file of await bucket.find({ _id: { $ne: upload.id } }).toArray()) await bucket.delete(file._id);
        return { ok: true, revision };
      });
    }
  };
}

export function createMemorySnapshotStore() {
  const enqueue = createQueue();
  let current = null;
  const meta = value => value && { revision: value.revision, updatedAt: value.updatedAt, updatedBy: value.updatedBy };
  return {
    async readMeta() { return meta(current); },
    async read() { return current && { ...current }; },
    write(text, { expectedRevision, user }) {
      return enqueue(async () => {
        if ((current?.revision ?? null) !== expectedRevision) return { ok: false, current: meta(current) };
        current = { revision: randomUUID(), updatedAt: new Date(), updatedBy: user, text };
        return { ok: true, revision: current.revision };
      });
    }
  };
}
