const storageKey = 'anais-backup-reminder-v1';
const changesThreshold = 10;
const dayMs = 24 * 60 * 60 * 1000;
const listeners = new Set();
const changeListeners = new Set();

function defaultStore() {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

function load(store) {
  try {
    const parsed = JSON.parse(store?.getItem(storageKey) ?? 'null');
    if (parsed && typeof parsed === 'object') {
      const number = value => Number.isFinite(value) ? value : null;
      return {
        changes: Number.isInteger(parsed.changes) && parsed.changes > 0 ? parsed.changes : 0,
        firstChange: number(parsed.firstChange), lastBackup: number(parsed.lastBackup), snoozedUntil: number(parsed.snoozedUntil)
      };
    }
  } catch { /* données illisibles : on repart de zéro */ }
  return { changes: 0, firstChange: null, lastBackup: null, snoozedUntil: null };
}

function save(store, state) {
  try { store?.setItem(storageKey, JSON.stringify(state)); } catch { /* le rappel est facultatif */ }
  listeners.forEach(listener => listener());
}

export function recordChange(store = defaultStore(), now = Date.now()) {
  const state = load(store);
  state.changes += 1;
  state.firstChange ??= now;
  save(store, state);
  changeListeners.forEach(listener => listener());
}

// Notifie chaque modification des données (pas les restaurations), par exemple pour synchroniser.
export function onDataChange(listener) {
  changeListeners.add(listener);
  return () => changeListeners.delete(listener);
}

export function recordBackup(store = defaultStore(), now = Date.now()) {
  save(store, { changes: 0, firstChange: null, lastBackup: now, snoozedUntil: null });
}

export function snoozeReminder(store = defaultStore(), now = Date.now(), days = 7) {
  const state = load(store);
  state.snoozedUntil = now + days * dayMs;
  save(store, state);
}

export function reminderDue(store = defaultStore(), now = Date.now()) {
  const state = load(store);
  if (!state.changes || (state.snoozedUntil !== null && now < state.snoozedUntil)) return false;
  return state.changes >= changesThreshold || now - (state.lastBackup ?? state.firstChange ?? now) >= 14 * dayMs;
}

export function onReminderChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
