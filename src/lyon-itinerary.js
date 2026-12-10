import { createItineraryStorage } from './itinerary-storage.js';

const storageKey = 'anais-lyon-2027-itinerary-v1';
const days = new Set(['2027-04-02', '2027-04-03', '2027-04-04']);
const validItems = value => Array.isArray(value) && value.length <= 2000 && value.every(item =>
  item && typeof item.id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(item.id) &&
  days.has(item.date) && typeof item.name === 'string' && item.name.length <= 200 &&
  item.name.trim() === item.name && item.name.length > 0 &&
  (item.time === null || (typeof item.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(item.time))) &&
  Object.keys(item).length === 4);

export function createLyonItinerary() {
  const $ = id => document.getElementById(id);
  const day = $('lyon-day'), status = $('lyon-status'), list = $('lyon-list');
  const storage = createItineraryStorage(storageKey, validItems);
  let items = [], ready = false, refreshVersion = 0;

  async function refresh() {
    const version = ++refreshVersion;
    try {
      const saved = await storage.read();
      if (version !== refreshVersion) return;
      items = saved;
      ready = true;
      render();
      if (status.textContent.startsWith('Chargement') || status.textContent.startsWith('Impossible de lire') || status.textContent.startsWith('L’itinéraire n’est pas encore disponible')) status.textContent = '';
      return true;
    } catch (error) {
      if (version !== refreshVersion) return;
      ready = false;
      console.error('Lecture de l’itinéraire lyonnais impossible :', error);
      status.textContent = 'Impossible de lire l’itinéraire lyonnais enregistré. Recharge la page après avoir vérifié le stockage.';
      return false;
    }
  }

  function render() {
    list.replaceChildren();
    const selected = items.filter(item => item.date === day.value);
    if (!selected.length) {
      const empty = document.createElement('li');
      empty.textContent = 'Aucune étape pour cette journée.';
      list.append(empty);
      return;
    }
    selected.forEach((item, index) => {
      const row = document.createElement('li'), title = document.createElement('strong');
      const actions = document.createElement('div');
      title.textContent = `${index + 1}. ${item.time ? item.time + ' · ' : ''}${item.name}`;
      actions.className = 'itinerary-actions';
      function action(label, handler, disabled = false) {
        const button = document.createElement('button');
        button.type = 'button'; button.textContent = label; button.disabled = disabled;
        button.setAttribute('aria-label', `${label} : ${item.name}`);
        button.addEventListener('click', handler);
        actions.append(button);
      }
      action('↑', () => move(item, -1), index === 0);
      action('↓', () => move(item, 1), index === selected.length - 1);
      action('Retirer', () => save(current => ({ value: current.filter(entry => entry.id !== item.id) })));
      row.append(title, actions); list.append(row);
    });
  }

  async function save(change) {
    try {
      if (!ready) {
        status.textContent = 'L’itinéraire n’est pas encore disponible. Vérifie le stockage du navigateur.';
        return false;
      }
      const result = await storage.update(change);
      if (await refresh()) status.textContent = result === false ? 'Cette étape figure déjà dans cette journée.' : 'Itinéraire enregistré sur cet appareil.';
      return result !== false;
    } catch (error) {
      console.error('Enregistrement de l’itinéraire lyonnais impossible :', error);
      status.textContent = 'Enregistrement impossible : vérifie les données et le stockage du navigateur.';
      return false;
    }
  }

  function move(item, direction) {
    return save(current => {
      const selected = current.filter(entry => entry.date === item.date);
      const index = selected.findIndex(entry => entry.id === item.id);
      const other = index < 0 ? null : selected[index + direction];
      if (other) {
        const a = current.findIndex(entry => entry.id === item.id), b = current.indexOf(other);
        [current[a], current[b]] = [current[b], current[a]];
      }
      return { value: current };
    });
  }

  async function add(name, time = null) {
    name = name.trim();
    if (!name) { status.textContent = 'Indique une étape.'; return false; }
    const date = day.value;
    return save(current => current.some(item => item.date === date && item.name === name && item.time === time)
      ? { value: current, result: false }
      : { value: [...current, { id: crypto.randomUUID(), date, name, time }] });
  }

  status.textContent = 'Chargement de l’itinéraire…';
  storage.subscribe(refresh);
  window.addEventListener('focus', refresh);
  refresh();
  render();
  day.addEventListener('change', render);
  document.querySelectorAll('[data-lyon-place]').forEach(button =>
    button.addEventListener('click', () => add(button.dataset.lyonPlace)));
  $('lyon-form').addEventListener('submit', async event => {
    event.preventDefault();
    const name = $('lyon-name').value, time = $('lyon-time').value;
    if (await add(name, time || null) && $('lyon-name').value === name && $('lyon-time').value === time) $('lyon-form').reset();
  });
  $('lyon-clear').addEventListener('click', async () => {
    if (!confirm('Effacer l’itinéraire lyonnais de ce navigateur ?')) return;
    if (await save(() => ({ value: [] }))) {
      try {
        storage.removeLegacyCopy();
        status.textContent = 'Itinéraire effacé de ce navigateur.';
      } catch (error) {
        console.error('Suppression de l’ancienne copie impossible :', error);
        status.textContent = 'Itinéraire effacé, mais son ancienne copie n’a pas pu être supprimée du navigateur.';
      }
    }
  });
  return { add };
}
