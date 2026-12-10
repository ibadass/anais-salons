class SyncError extends Error {}

async function encodeDraft(draft) {
  if (!draft?.photo) return draft;
  const photo = draft.photo;
  const data = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.slice(reader.result.indexOf(',') + 1));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(photo);
  });
  return { ...draft, photo: { name: photo.name, type: photo.type, lastModified: photo.lastModified, data } };
}

function decodeDraft(draft) {
  if (!draft?.photo) return draft;
  const { name, type, lastModified, data } = draft.photo;
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return { ...draft, photo: new File([bytes], name, { type, lastModified }) };
}

export async function syncOne(kind, adapter) {
  const snapshot = await adapter.read();
  const headers = { 'X-Local-Sync': '1' };
  let response;
  if (snapshot.dirty) {
    const value = kind === 'draft' ? await encodeDraft(snapshot.value) : snapshot.value;
    headers['Content-Type'] = 'application/json';
    response = await fetch(`./api/state/${kind}`, {
      method: 'PUT', headers, body: JSON.stringify({ value }), cache: 'no-store',
      signal: AbortSignal.timeout(30000)
    });
  } else {
    if (snapshot.serverVersion) headers['If-None-Match'] = `"${snapshot.serverVersion}"`;
    response = await fetch(`./api/state/${kind}`, {
      headers, cache: 'no-store', signal: AbortSignal.timeout(30000)
    });
    if (response.status === 304) return true;
  }
  if (!response.ok) {
    if (response.status === 401) window.dispatchEvent(new Event('anais-auth-required'));
    let message = `erreur HTTP ${response.status}`;
    if (response.headers.get('content-type')?.includes('application/json')) {
      const body = await response.json();
      if (typeof body.error === 'string') message = body.error;
    }
    throw new SyncError(message);
  }
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('API locale indisponible.');
  }
  const result = await response.json();
  if (result.version !== null && typeof result.version !== 'string') throw new Error('Réponse de synchronisation invalide.');
  if (snapshot.dirty) return adapter.ack(snapshot.revision, result.version);
  if (!Object.hasOwn(result, 'value')) throw new Error('Données de synchronisation absentes.');
  if (result.version === snapshot.serverVersion) return true;
  const value = kind === 'draft' ? decodeDraft(result.value) : result.value;
  return adapter.apply(snapshot.revision, value, result.version);
}

export function createSynchronizer(adapters, onStatus) {
  let running = false;
  let scheduled = false;
  const enabled = location.protocol === 'http:' &&
    ['localhost', '127.0.0.1'].includes(location.hostname) && location.port === '4177';

  async function run() {
    if (!enabled) return;
    if (running) { scheduled = true; return; }
    if (!navigator.locks) {
      onStatus('Synchronisation indisponible : ce navigateur ne prend pas en charge les verrous entre onglets.');
      return;
    }
    running = true;
    try {
      const acquired = await navigator.locks.request('anais-salons-local-sync', { ifAvailable: true }, async lock => {
        if (!lock) return false;
        const results = [];
        for (const [kind, adapter] of Object.entries(adapters)) results.push(await syncOne(kind, adapter));
        if (results.every(Boolean)) onStatus('Données synchronisées avec MongoDB local.');
        else onStatus('Synchronisation en attente : modifications locales en cours.');
        return true;
      });
      if (!acquired) onStatus('Synchronisation en cours dans un autre onglet.');
    } catch (error) {
      console.error('Synchronisation locale impossible :', error);
      const detail=error instanceof SyncError ? error.message : 'API locale indisponible.';
      onStatus(`Synchronisation impossible : ${detail} Les données restent sur cet appareil et seront réessayées.`);
    } finally {
      running = false;
      if (scheduled) { scheduled = false; setTimeout(run, 0); }
    }
  }

  function start() {
    if (!enabled) {
      onStatus('Synchronisation désactivée : ouvre l’application locale sur le port 4177.');
      return;
    }
    run();
    window.addEventListener('online', run);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) run(); });
    setInterval(() => { if (!document.hidden) run(); }, 15000);
  }
  return { start, schedule: run };
}
