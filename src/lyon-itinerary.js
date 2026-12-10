const storageKey = 'anais-lyon-2027-itinerary-v1';
const days = new Set(['2027-04-02', '2027-04-03', '2027-04-04']);
const validItems = value => Array.isArray(value) && value.length <= 2000 && value.every(item =>
  item && typeof item.id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(item.id) &&
  days.has(item.date) && typeof item.name === 'string' && item.name.length <= 200 &&
  item.name.trim() === item.name && item.name.length > 0 &&
  (item.time === null || (typeof item.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(item.time))) &&
  Object.keys(item).length === 4);

export function createLyonItinerary(schedule) {
  const $ = id => document.getElementById(id);
  const day = $('lyon-day'), status = $('lyon-status'), list = $('lyon-list');
  let items = [], healthy = true;

  function read() {
    const saved = localStorage.getItem(storageKey);
    if (saved === null) return { value: [], revision: null, serverVersion: null, dirty: false };
    const record = JSON.parse(saved);
    if (!record || !validItems(record.value) || typeof record.dirty !== 'boolean' ||
        (record.revision !== null && typeof record.revision !== 'string') ||
        (record.serverVersion !== null && typeof record.serverVersion !== 'string')) {
      throw new Error('Itinéraire lyonnais invalide.');
    }
    return record;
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
      action('Retirer', () => save(items.filter(entry => entry.id !== item.id)));
      row.append(title, actions); list.append(row);
    });
  }

  function save(next) {
    try {
      if (!healthy) throw new Error('Itinéraire enregistré illisible.');
      if (!validItems(next)) throw new Error('Étape invalide ou limite de 2 000 étapes atteinte.');
      const current = read();
      localStorage.setItem(storageKey, JSON.stringify({
        value: next, revision: crypto.randomUUID(), serverVersion: current.serverVersion, dirty: true
      }));
      items = next;
      render();
      status.textContent = 'Itinéraire enregistré sur cet appareil.';
      schedule();
      return true;
    } catch (error) {
      console.error('Enregistrement de l’itinéraire lyonnais impossible :', error);
      status.textContent = 'Enregistrement impossible : vérifie les données et le stockage du navigateur.';
      return false;
    }
  }

  function move(item, direction) {
    const selected = items.filter(entry => entry.date === item.date);
    const other = selected[selected.findIndex(entry => entry.id === item.id) + direction];
    if (!other) return;
    const next = [...items], a = next.indexOf(item), b = next.indexOf(other);
    [next[a], next[b]] = [next[b], next[a]];
    save(next);
  }

  function add(name, time = null) {
    name = name.trim();
    if (!name) { status.textContent = 'Indique une étape.'; return false; }
    if (items.some(item => item.date === day.value && item.name === name && item.time === time)) {
      status.textContent = 'Cette étape figure déjà dans cette journée.';
      return false;
    }
    return save([...items, { id: crypto.randomUUID(), date: day.value, name, time }]);
  }

  try { items = read().value; }
  catch (error) {
    console.error('Lecture de l’itinéraire lyonnais impossible :', error);
    healthy = false;
    status.textContent = 'Impossible de lire l’itinéraire lyonnais enregistré.';
  }
  render();
  day.addEventListener('change', render);
  document.querySelectorAll('[data-lyon-place]').forEach(button =>
    button.addEventListener('click', () => add(button.dataset.lyonPlace)));
  $('lyon-form').addEventListener('submit', event => {
    event.preventDefault();
    if (add($('lyon-name').value, $('lyon-time').value || null)) $('lyon-form').reset();
  });
  $('lyon-clear').addEventListener('click', () => {
    if (confirm('Effacer l’itinéraire lyonnais de ce navigateur et de MongoDB local lors de la synchronisation ?')) save([]);
  });
  window.addEventListener('storage', event => {
    if (event.key !== storageKey) return;
    try { items = read().value; healthy = true; render(); schedule(); }
    catch (error) {
      console.error('Lecture de l’itinéraire lyonnais synchronisé impossible :', error);
      healthy = false;
      status.textContent = 'Impossible de lire l’itinéraire lyonnais enregistré.';
    }
  });

  return {
    add,
    async read() {
      if (!healthy) throw new Error('Itinéraire lyonnais local illisible.');
      return read();
    },
    async ack(revision, serverVersion) {
      const current = read();
      if (!current.dirty || current.revision !== revision) return false;
      localStorage.setItem(storageKey, JSON.stringify({ ...current, dirty: false, serverVersion }));
      return true;
    },
    async apply(revision, value, serverVersion) {
      if (!validItems(value)) throw new Error('Itinéraire lyonnais reçu invalide.');
      const current = read();
      if (current.dirty || current.revision !== revision) return false;
      localStorage.setItem(storageKey, JSON.stringify({
        value, revision: crypto.randomUUID(), serverVersion, dirty: false
      }));
      items = value;
      render();
      return true;
    }
  };
}
