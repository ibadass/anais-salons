const stateKey = 'anais-cloud-v1';

class AuthRequired extends Error {}

/**
 * Synchronisation d'une sauvegarde unique avec le serveur, pour les comptes connectés.
 * Les données restent d'abord enregistrées sur l'appareil ; le serveur sert de référence partagée.
 *
 * data : { exportText(), restoreText(text), readData(), isEmpty(data) }
 * chooseWinner({ localData, remoteText, remoteMeta, hadLocalChanges }) → 'local' | 'remote' | null
 */
export function createCloudSync({
  baseUrl = './api', fetchImpl = (...args) => globalThis.fetch(...args), storage = globalThis.localStorage,
  data, chooseWinner, onApplied = async () => {}, onStatus = () => {}, onAuthRequired = () => {},
  locks = globalThis.navigator?.locks, timeout = 30000, delay = 2000, interval = 60000
}) {
  let running = false, inFlight = null, again = false, changeCounter = 0, timer = null, poll = null, lastSync = null, declined = null;
  const remoteHandlers = [];

  function load() {
    try {
      const parsed = JSON.parse(storage.getItem(stateKey));
      return { revision: typeof parsed?.revision === 'string' ? parsed.revision : null, dirty: parsed?.dirty === true };
    } catch { return { revision: null, dirty: false }; }
  }
  function save(state) {
    try { storage.setItem(stateKey, JSON.stringify(state)); } catch { /* l'état sera reconstruit à la prochaine synchronisation */ }
  }
  const time = () => new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const status = (state, message) => onStatus({ state, message });

  async function api(path, options = {}) {
    const response = await fetchImpl(`${baseUrl}${path}`, {
      cache: 'no-store', ...options, headers: { 'X-Local-Sync': '1', ...options.headers }, signal: AbortSignal.timeout(timeout)
    });
    if (response.status === 401) { onAuthRequired(); throw new AuthRequired(); }
    return response;
  }
  async function failure(response) {
    let message = `erreur HTTP ${response.status}`;
    try { const body = await response.json(); if (typeof body.error === 'string') message = body.error; } catch { /* corps absent */ }
    return new Error(message);
  }
  function synced() {
    lastSync = time();
    status('synced', `Synchronisé à ${lastSync}.`);
  }

  async function push(baseRevision, depth) {
    const before = changeCounter;
    const text = await data.exportText();
    const response = await api('/snapshot', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, baseRevision })
    });
    if (response.status === 409) {
      if (depth >= 2) throw new Error('Le serveur change trop vite : réessaie dans un instant.');
      return cycle(depth + 1);
    }
    if (!response.ok) throw await failure(response);
    const { revision } = await response.json();
    const changed = changeCounter !== before;
    save({ revision, dirty: changed });
    if (changed) schedule(); else synced();
  }

  async function pull(remote) {
    await data.restoreText(remote.text);
    save({ revision: remote.revision, dirty: false });
    await onApplied(remote);
    lastSync = time();
    status('synced', `Données mises à jour depuis le serveur${remote.updatedBy ? ` (dernière modification : ${remote.updatedBy})` : ''}.`);
  }

  async function cycle(depth = 0) {
    const state = load();
    const headers = {};
    if (!state.dirty && state.revision) headers['If-None-Match'] = `"${state.revision}"`;
    const response = await api('/snapshot', { headers });
    if (response.status === 304) return synced();
    if (!response.ok) throw await failure(response);
    const remote = await response.json();
    if (remote.revision === null) {
      return state.dirty || !data.isEmpty(await data.readData()) ? push(null, depth) : synced();
    }
    if (remote.revision === state.revision) return state.dirty ? push(remote.revision, depth) : synced();
    if (!state.dirty && state.revision !== null) return pull(remote);
    const localData = await data.readData();
    if (!state.dirty && data.isEmpty(localData)) return pull(remote);
    if (declined === remote.revision) { status('conflict', 'Synchronisation en attente de ton choix. Rien n’a été modifié.'); return; }
    status('conflict', 'Les données de cet appareil et celles du serveur diffèrent : choisis lesquelles garder.');
    const choice = await chooseWinner({ localData, remoteText: remote.text, remoteMeta: remote, hadLocalChanges: state.dirty });
    if (choice === 'local') return push(remote.revision, depth);
    if (choice === 'remote') return pull(remote);
    declined = remote.revision;
    status('conflict', 'Synchronisation en attente de ton choix. Rien n’a été modifié.');
  }

  async function runCycle() {
    status('syncing', 'Synchronisation…');
    try {
      await (locks ? locks.request(stateKey, () => cycle()) : cycle());
    } catch (error) {
      if (error instanceof AuthRequired) { status('error', 'Connexion expirée : reconnecte-toi.'); return; }
      const offline = error instanceof TypeError || error?.name === 'AbortError' || error?.name === 'TimeoutError';
      if (!offline) console.error('Synchronisation impossible :', error);
      const pending = load().dirty ? ' Tes modifications sont conservées sur cet appareil et seront envoyées dès que possible.' : '';
      status(offline ? 'offline' : 'error', offline ? `Serveur injoignable.${pending}` : `Synchronisation impossible : ${error.message}.${pending}`);
    }
  }

  function sync() {
    if (!running) return Promise.resolve();
    if (inFlight) { again = true; return inFlight; }
    inFlight = (async () => {
      try { do { again = false; await runCycle(); } while (again && running); }
      finally { inFlight = null; }
    })();
    return inFlight;
  }

  function schedule(wait = delay) {
    if (!running) return;
    clearTimeout(timer);
    timer = setTimeout(sync, wait);
  }

  function markChanged() {
    changeCounter++;
    const state = load();
    if (!state.dirty) save({ ...state, dirty: true });
    status('pending', 'Modifications en attente de synchronisation…');
    schedule();
  }

  const onVisible = () => { if (globalThis.document?.visibilityState !== 'hidden') sync(); };

  function listen(target, name, handler) {
    target?.addEventListener?.(name, handler);
    remoteHandlers.push(() => target?.removeEventListener?.(name, handler));
  }

  return {
    start() {
      if (running) return sync();
      running = true;
      listen(globalThis.window, 'focus', sync);
      listen(globalThis.window, 'online', sync);
      listen(globalThis.document, 'visibilitychange', onVisible);
      poll = setInterval(onVisible, interval);
      return sync();
    },
    stop() {
      running = false;
      clearTimeout(timer);
      clearInterval(poll);
      remoteHandlers.splice(0).forEach(remove => remove());
    },
    sync,
    // Action explicite de la personne : on repose la question d'un conflit refusé.
    retry() { declined = null; return sync(); },
    markChanged() { declined = null; markChanged(); },
    isDirty: () => load().dirty,
    lastSync: () => lastSync,
    reset() { save({ revision: null, dirty: false }); }
  };
}
