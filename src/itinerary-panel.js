import { findOverlaps, formatLongDate, formatShortDate, formatTimeRange, sortChronologically, toInputTime } from './time.js';
import { dayText, stepLines } from './itinerary-text.js';
import { isHttpUrl } from './itinerary-storage.js';

const optionalFields = ['duration', 'note', 'place', 'kind', 'sourceUrl', 'verifiedOn'];

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (name === 'text') node.textContent = value;
    else if (name in node && name !== 'list') node[name] = value;
    else node.setAttribute(name, value);
  }
  node.append(...children);
  return node;
}

function labelled(text, control) {
  return el('label', {}, text, control);
}

/**
 * Panneau d’itinéraire d’un salon : étapes d’une journée, favoris, partage et impression.
 * Le même composant sert les salons intégrés et les salons personnels.
 */
export function createItineraryPanel(config) {
  const {
    container, storage, favoritesStorage, idField, titleId, salonName, intro, days, reference = () => null,
    refOf = step => step.ref ?? null, canLocate = () => false, showRef = () => {}, stepFromRef = () => ({}),
    quickAdds = [], onMarksChange = () => {}, printTarget = null, legacyCleanup = false, emptyMessage = null, initialDay = null
  } = config;
  const idOf = step => step[idField];
  let steps = [], favorites = [], ready = false, favoritesReady = false, day = initialDay, view = 'order', editing = null;
  let refreshVersion = 0, favoritesVersion = 0, availableDays = [];
  const unsubscribers = [];

  const title = el('h2', { id: titleId, text: `Mon itinéraire · ${salonName}` });
  const daySelect = el('select', { 'aria-label': 'Jour de visite' });
  const viewSelect = el('select', { 'aria-label': 'Affichage de la journée' },
    el('option', { value: 'order', text: 'Mon ordre' }), el('option', { value: 'time', text: 'Chronologique' }));
  const status = el('p', { className: 'state-message', role: 'status', text: 'Chargement de l’itinéraire…' });
  const warning = el('p', { className: 'itinerary-warning', hidden: true });
  const list = el('ol', { className: 'itinerary-list' });
  const noDays = el('p', { className: 'state-message', hidden: true, text: emptyMessage ?? '' });

  const nameInput = el('input', { maxLength: 200, required: true, placeholder: 'Lieu, rencontre, dédicace ou conférence' });
  const kindSelect = el('select', {},
    el('option', { value: '', text: 'Étape personnelle' }), el('option', { value: 'event', text: 'Événement de programme' }));
  const placeInput = el('input', { maxLength: 200, placeholder: 'Salle, stand ou adresse' });
  const timeInput = el('input', { type: 'time' });
  const durationInput = el('input', { type: 'number', min: 1, max: 1440, step: 1, placeholder: 'Minutes' });
  const noteInput = el('textarea', { maxLength: 500, rows: 2 });
  const sourceInput = el('input', { type: 'url', placeholder: 'https://…' });
  const verifiedInput = el('input', { type: 'date', min: '2000-01-01', max: '2100-12-31' });
  const submit = el('button', { type: 'submit', text: 'Ajouter à ma journée' });
  const cancel = el('button', { type: 'button', hidden: true, text: 'Annuler la modification' });
  const form = el('form', { className: 'step-form' },
    labelled('Intitulé', nameInput), labelled('Type', kindSelect), labelled('Lieu (facultatif)', placeInput),
    el('div', { className: 'form-row' }, labelled('Heure (facultative)', timeInput), labelled('Durée en minutes (facultative)', durationInput)),
    labelled('Note personnelle (facultative)', noteInput),
    el('details', {}, el('summary', { text: 'Source et vérification (facultatif)' }),
      el('p', { className: 'form-hint', text: 'Ce que tu saisis ici vient de toi. Indique la source et la date à laquelle tu l’as vérifiée si tu reprends une information officielle.' }),
      labelled('Lien de la source', sourceInput), labelled('Vérifié le', verifiedInput)),
    el('div', { className: 'itinerary-actions' }, submit, cancel));
  const formSummary = el('summary', { text: '＋ Ajouter une étape' });
  const formDetails = el('details', { className: 'add-step' }, formSummary, form);

  const quick = el('div', { className: 'itinerary-actions' });
  for (const item of quickAdds) {
    quick.append(el('button', { type: 'button', text: `＋ ${item.label}`, onclick: () => add({ name: item.name, ...item.fields }) }));
  }

  const printButton = el('button', { type: 'button', text: 'Imprimer la journée' });
  const shareButton = el('button', { type: 'button', text: 'Préparer un texte à partager' });
  const clearButton = el('button', { type: 'button', text: 'Effacer cet itinéraire' });
  const notesToggle = el('input', { type: 'checkbox' });
  const shareText = el('textarea', { rows: 8, 'aria-label': 'Texte à partager' });
  const copyButton = el('button', { type: 'button', text: 'Copier le texte' });
  const nativeShare = el('button', { type: 'button', text: 'Partager…', hidden: typeof navigator.share !== 'function' });
  const shareBox = el('div', { className: 'share-box', hidden: true },
    el('p', { className: 'form-hint', text: 'Ce texte ne contient que la journée choisie. Relis-le et modifie-le avant de le copier ou de le partager : rien n’est envoyé automatiquement.' }),
    el('label', { className: 'checkbox' }, notesToggle, ' Inclure mes notes personnelles'),
    shareText, el('div', { className: 'itinerary-actions' }, copyButton, nativeShare));

  const favoritesTitle = el('h3', { text: 'Mes favoris' });
  const favoritesStatus = el('p', { className: 'state-message', role: 'status' });
  const favoritesList = el('ul', { className: 'itinerary-list favorites-list' });
  const favoriteName = el('input', { maxLength: 200, required: true, placeholder: 'Lieu, stand ou rencontre à voir' });
  const favoriteNote = el('input', { maxLength: 200, placeholder: 'Ex. demander le programme' });
  const favoriteForm = el('form', { className: 'step-form' },
    labelled('Ajouter un favori', favoriteName), labelled('Note (facultative)', favoriteNote),
    el('button', { type: 'submit', text: 'Ajouter aux favoris' }));

  container.replaceChildren(title, el('p', { text: intro }),
    labelled('Jour de visite', daySelect), labelled('Affichage', viewSelect), noDays, status, warning, list,
    ...(quickAdds.length ? [el('p', { text: 'Lieux annoncés :' }), quick] : []), formDetails,
    favoritesTitle, favoritesStatus, favoritesList,
    el('details', { className: 'workspace-disclosure' }, el('summary', { text: '＋ Ajouter un favori' }), favoriteForm),
    el('details', { className: 'workspace-disclosure' }, el('summary', { text: 'Imprimer, partager ou effacer' }),
      el('div', { className: 'itinerary-actions' }, printButton, shareButton, clearButton), shareBox));

  const dayItems = () => steps.filter(step => step.date === day);
  const displayed = () => view === 'time' ? sortChronologically(dayItems()) : dayItems();
  const sameDay = value => value === day;

  function say(message) { status.textContent = message; }

  function updateDays() {
    availableDays = days(steps);
    daySelect.replaceChildren(...availableDays.map(item => el('option', { value: item.value, text: item.label })));
    if (!availableDays.some(item => item.value === day)) day = availableDays[0]?.value ?? null;
    if (day !== null) daySelect.value = day;
    const hasDays = availableDays.length > 0;
    noDays.hidden = hasDays;
    daySelect.disabled = !hasDays;
    for (const control of form.elements) control.disabled = !hasDays;
    quick.querySelectorAll('button').forEach(button => { button.disabled = !hasDays; });
  }

  function reset() {
    editing = null;
    form.reset();
    formSummary.textContent = '＋ Ajouter une étape';
    submit.textContent = 'Ajouter à ma journée';
    cancel.hidden = true;
  }

  function startEdit(step) {
    editing = idOf(step);
    nameInput.value = step.name;
    kindSelect.value = step.kind ?? '';
    placeInput.value = step.place ?? '';
    timeInput.value = toInputTime(step.time);
    durationInput.value = step.duration ?? '';
    noteInput.value = step.note ?? '';
    sourceInput.value = step.sourceUrl ?? '';
    verifiedInput.value = step.verifiedOn ?? '';
    formSummary.textContent = 'Modifier une étape';
    submit.textContent = 'Enregistrer les modifications';
    cancel.hidden = false;
    formDetails.open = true;
    formDetails.scrollIntoView?.({ block: 'center' });
    nameInput.focus();
  }

  function stepNode(step, index, all) {
    const row = el('li'), range = formatTimeRange(step);
    const meta = [range, step.place, reference(step)].filter(Boolean).join(' · ');
    row.append(el('strong', { text: `${index + 1}. ${step.name}` }));
    if (step.kind === 'event') row.append(' ', el('span', { className: 'badge', text: 'Événement' }));
    if (meta) row.append(el('small', { text: meta }));
    if (step.note) row.append(el('p', { className: 'step-note', text: `Note : ${step.note}` }));
    if (step.kind === 'event' || step.sourceUrl || step.verifiedOn) {
      const source = el('p', { className: 'step-source' });
      source.append(step.kind === 'event' ? 'Saisi par toi. ' : '');
      if (step.sourceUrl) source.append(el('a', { href: step.sourceUrl, target: '_blank', rel: 'noopener noreferrer', text: 'Source ↗' }), ' · ');
      source.append(step.verifiedOn ? `Vérifié le ${formatShortDate(step.verifiedOn)}.` : 'Non confirmé : date de vérification non renseignée.');
      row.append(source);
    }
    const conflicts = overlaps.get(idOf(step));
    if (conflicts) row.append(el('p', { className: 'overlap', text: `⚠ Chevauche : ${conflicts.map(other => other.name).join(', ')}` }));
    const actions = el('div', { className: 'itinerary-actions' });
    const action = (label, handler, disabled = false) => actions.append(el('button', {
      type: 'button', text: label, disabled, 'aria-label': `${label} : ${step.name}`, onclick: handler
    }));
    if (view === 'order') {
      action('↑', () => move(step, -1), index === 0);
      action('↓', () => move(step, 1), index === all.length - 1);
    }
    const ref = refOf(step);
    if (ref && canLocate(ref)) action('Voir', () => showRef(ref));
    action('Modifier', () => startEdit(step));
    action('Retirer', () => remove(step));
    row.append(actions);
    return row;
  }

  let overlaps = new Map();
  function render() {
    const items = displayed();
    overlaps = findOverlaps(items, idOf);
    list.replaceChildren();
    if (!items.length) list.append(el('li', { text: day === null ? 'Aucune journée disponible.' : 'Aucune étape pour cette journée.' }));
    else list.append(...items.map((step, index) => stepNode(step, index, items)));
    warning.hidden = overlaps.size === 0;
    if (overlaps.size) warning.textContent = `${overlaps.size} étape(s) se chevauchent d’après les heures et durées saisies. Les trajets ne sont pas pris en compte et rien ne t’empêche de garder ce programme.`;
    renderFavorites();
    if (!shareBox.hidden) refreshShare();
    onMarksChange();
  }

  function renderFavorites() {
    favoritesList.replaceChildren();
    if (!favorites.length) favoritesList.append(el('li', { text: 'Aucun favori pour ce salon.' }));
    for (const favorite of favorites) {
      const row = el('li', {}, el('strong', { text: `★ ${favorite.name}` }));
      if (favorite.note) row.append(el('p', { className: 'step-note', text: `Note : ${favorite.note}` }));
      const actions = el('div', { className: 'itinerary-actions' });
      const action = (label, handler, disabled = false) => actions.append(el('button', {
        type: 'button', text: label, disabled, 'aria-label': `${label} : ${favorite.name}`, onclick: handler
      }));
      action('Ajouter à ma journée', () => addFavoriteToDay(favorite), day === null);
      if (favorite.ref && canLocate(favorite.ref)) action('Voir', () => showRef(favorite.ref));
      action(favorite.note ? 'Modifier la note' : 'Ajouter une note', () => editNote(row, favorite));
      action('Retirer', () => saveFavorites(current => ({ value: current.filter(item => item.id !== favorite.id) }), 'Favori retiré.'));
      row.append(actions);
      favoritesList.append(row);
    }
  }

  function editNote(row, favorite) {
    const input = el('input', { maxLength: 200, value: favorite.note ?? '', 'aria-label': `Note pour ${favorite.name}` });
    const noteForm = el('form', { className: 'inline-edit' }, input,
      el('button', { type: 'submit', text: 'Enregistrer' }),
      el('button', { type: 'button', text: 'Annuler', onclick: renderFavorites }));
    noteForm.addEventListener('submit', event => {
      event.preventDefault();
      const note = input.value.trim();
      saveFavorites(current => ({
        value: current.map(item => {
          if (item.id !== favorite.id) return item;
          const { note: ignored, ...rest } = item;
          return note ? { ...rest, note } : rest;
        })
      }), 'Note enregistrée.');
    });
    row.replaceChildren(el('strong', { text: `★ ${favorite.name}` }), noteForm);
    input.focus();
  }

  async function refresh() {
    const version = ++refreshVersion;
    try {
      const saved = await storage.read();
      if (version !== refreshVersion) return false;
      steps = saved;
      ready = true;
      updateDays();
      render();
      if (/^(Chargement|Impossible de lire|L’itinéraire n’est pas)/.test(status.textContent)) say('');
      return true;
    } catch (error) {
      if (version !== refreshVersion) return false;
      ready = false;
      console.error('Lecture de l’itinéraire impossible :', error);
      say('Impossible de lire l’itinéraire enregistré. Vérifie le stockage du navigateur et recharge la page.');
      return false;
    }
  }

  async function refreshFavorites() {
    const version = ++favoritesVersion;
    try {
      const saved = await favoritesStorage.read();
      if (version !== favoritesVersion) return false;
      favorites = saved;
      favoritesReady = true;
      renderFavorites();
      onMarksChange();
      return true;
    } catch (error) {
      if (version !== favoritesVersion) return false;
      favoritesReady = false;
      console.error('Lecture des favoris impossible :', error);
      favoritesStatus.textContent = 'Impossible de lire les favoris enregistrés.';
      return false;
    }
  }

  async function save(change, success = 'Itinéraire enregistré dans ce navigateur.') {
    if (!ready) {
      say('L’itinéraire n’est pas encore disponible. Vérifie le stockage du navigateur.');
      return 'error';
    }
    try {
      const result = await storage.update(change);
      if (await refresh()) say(result === false ? 'Cette étape figure déjà dans cette journée.' : success);
      return result === false ? 'duplicate' : 'saved';
    } catch (error) {
      console.error('Enregistrement de l’itinéraire impossible :', error);
      say('Enregistrement impossible : vérifie les données et le stockage du navigateur.');
      return 'error';
    }
  }

  const celebrate = () => document.dispatchEvent(new CustomEvent('anais:favorite-added'));

  async function saveFavorites(change, success) {
    if (!favoritesReady) {
      favoritesStatus.textContent = 'Les favoris ne sont pas disponibles. Vérifie le stockage du navigateur.';
      return 'error';
    }
    try {
      const result = await favoritesStorage.update(change);
      if (await refreshFavorites()) favoritesStatus.textContent = result === false ? 'Ce favori existe déjà.' : success;
      return result === false ? 'duplicate' : 'saved';
    } catch (error) {
      console.error('Enregistrement des favoris impossible :', error);
      favoritesStatus.textContent = 'Enregistrement impossible : vérifie les données et le stockage du navigateur.';
      return 'error';
    }
  }

  function move(step, direction) {
    return save(current => {
      const dayList = current.filter(entry => entry.date === step.date);
      const index = dayList.findIndex(entry => idOf(entry) === idOf(step));
      const other = index < 0 ? null : dayList[index + direction];
      if (other) {
        const a = current.findIndex(entry => idOf(entry) === idOf(step)), b = current.indexOf(other);
        [current[a], current[b]] = [current[b], current[a]];
      }
      return { value: current };
    });
  }

  function remove(step) {
    if (editing === idOf(step)) reset();
    return save(current => ({ value: current.filter(entry => idOf(entry) !== idOf(step)) }), 'Étape retirée.');
  }

  async function add({ date = day, name, time = null, stepId = null, ...rest }) {
    name = String(name ?? '').trim();
    if (!name) { say('Indique une étape.'); return 'error'; }
    if (date === null) { say('Indique les dates du salon pour ajouter une étape.'); return 'error'; }
    const extras = Object.fromEntries(Object.entries(rest).filter(([, value]) => value !== undefined && value !== null && value !== ''));
    const step = { [idField]: stepId ?? crypto.randomUUID(), date, name, time, ...extras };
    const result = await save(current => {
      const duplicate = stepId === null
        ? current.some(item => item.date === date && item.name === name && item.time === time)
        : current.some(item => idOf(item) === stepId);
      return duplicate ? { value: current, result: false } : { value: [...current, step] };
    }, 'Étape ajoutée.');
    if (result !== 'error' && date !== day) { day = date; daySelect.value = date; render(); }
    return result;
  }

  async function addFavoriteToDay(favorite) {
    const fields = favorite.ref ? stepFromRef(favorite.ref, day) : {};
    const result = await add({ name: favorite.name, ref: favorite.ref, ...(favorite.note ? { note: favorite.note } : {}), ...fields });
    if (result === 'saved') favoritesStatus.textContent = `« ${favorite.name} » ajouté à ta journée.`;
  }

  async function toggleFavorite({ ref, name }) {
    const existing = favorites.find(item => item.ref === ref);
    if (existing) {
      const result = await saveFavorites(current => ({ value: current.filter(item => item.ref !== ref) }), 'Favori retiré.');
      return { result, favorite: false };
    }
    const result = await saveFavorites(current => current.some(item => item.ref === ref)
      ? { value: current, result: false }
      : { value: [...current, { id: crypto.randomUUID(), name, ref }] }, 'Favori ajouté.');
    if (result === 'saved') celebrate();
    return { result, favorite: result !== 'error' };
  }

  function readForm() {
    const name = nameInput.value.trim();
    if (!name) throw new Error('Indique l’intitulé de l’étape.');
    const durationText = durationInput.value.trim(), duration = durationText ? Number(durationText) : null;
    if (duration !== null && (!Number.isInteger(duration) || duration < 1 || duration > 1440)) {
      throw new Error('La durée doit être un nombre entier de minutes, de 1 à 1440.');
    }
    const source = sourceInput.value.trim();
    if (source && !isHttpUrl(source)) throw new Error('Le lien de la source doit commencer par http ou https.');
    const verified = verifiedInput.value;
    return {
      name, time: timeInput.value || null,
      ...(duration !== null ? { duration } : {}), ...(noteInput.value.trim() ? { note: noteInput.value.trim() } : {}),
      ...(placeInput.value.trim() ? { place: placeInput.value.trim() } : {}), ...(kindSelect.value ? { kind: 'event' } : {}),
      ...(source ? { sourceUrl: new URL(source).href } : {}), ...(verified ? { verifiedOn: verified } : {})
    };
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    let fields;
    try { fields = readForm(); } catch (error) { say(error.message); return; }
    if (editing === null) {
      const result = await add(fields);
      if (result === 'saved') reset();
      return;
    }
    const target = editing;
    const result = await save(current => ({
      value: current.map(step => {
        if (idOf(step) !== target) return step;
        const kept = { ...step };
        optionalFields.forEach(field => delete kept[field]);
        return { ...kept, ...fields };
      })
    }), 'Étape modifiée.');
    if (result === 'saved') reset();
  });
  cancel.addEventListener('click', () => { reset(); say(''); });

  favoriteForm.addEventListener('submit', async event => {
    event.preventDefault();
    const name = favoriteName.value.trim(), note = favoriteNote.value.trim();
    if (!name) { favoritesStatus.textContent = 'Indique un favori.'; return; }
    const result = await saveFavorites(current => current.some(item => !item.ref && item.name === name)
      ? { value: current, result: false }
      : { value: [...current, { id: crypto.randomUUID(), name, ...(note ? { note } : {}) }] }, 'Favori ajouté.');
    if (result === 'saved') { favoriteForm.reset(); celebrate(); }
  });

  daySelect.addEventListener('change', () => { day = daySelect.value; render(); });
  viewSelect.addEventListener('change', () => { view = viewSelect.value; render(); });

  clearButton.addEventListener('click', async () => {
    if (!confirm('Effacer cet itinéraire de ce navigateur ? Tes favoris sont conservés.')) return;
    if (await save(() => ({ value: [] }), 'Itinéraire effacé de ce navigateur.') === 'saved' && legacyCleanup) {
      try { storage.removeLegacyCopy(); } catch (error) {
        console.error('Suppression de l’ancienne copie impossible :', error);
        say('Itinéraire effacé, mais son ancienne copie n’a pas pu être supprimée du navigateur.');
      }
    }
  });

  function textOptions() {
    return { salonName, date: day, steps: displayed(), reference, includeNotes: notesToggle.checked };
  }
  function refreshShare() { shareText.value = dayText(textOptions()); }
  shareButton.addEventListener('click', () => {
    shareBox.hidden = !shareBox.hidden;
    if (!shareBox.hidden) { refreshShare(); shareText.focus(); }
  });
  notesToggle.addEventListener('change', refreshShare);
  copyButton.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(shareText.value);
      say('Texte copié.');
    } catch (error) {
      console.error('Copie impossible :', error);
      shareText.select();
      say('Copie automatique impossible : le texte est sélectionné, copie-le manuellement.');
    }
  });
  nativeShare.addEventListener('click', async () => {
    try { await navigator.share({ title: `${salonName} — ma journée`, text: shareText.value }); }
    catch (error) { if (error?.name !== 'AbortError') say('Partage impossible : utilise « Copier le texte ».'); }
  });

  printButton.addEventListener('click', () => {
    if (!printTarget || day === null) { say('Rien à imprimer pour le moment.'); return; }
    const items = displayed();
    printTarget.replaceChildren(el('h1', { text: salonName }), el('h2', { text: formatLongDate(day) }));
    const ordered = el('ol');
    if (!items.length) printTarget.append(el('p', { text: 'Aucune étape pour cette journée.' }));
    for (const step of items) {
      const [first, ...rest] = stepLines(step, { reference: reference(step), includeNotes: true });
      ordered.append(el('li', {}, el('strong', { text: first }), ...rest.map(line => el('div', { text: line }))));
    }
    printTarget.append(ordered, el('p', { className: 'print-footer', text: 'Repères personnels saisis dans Anaïs. À vérifier auprès de l’organisateur : aucun trajet ni horaire officiel n’est calculé.' }));
    const cleanup = () => { printTarget.replaceChildren(); window.removeEventListener('afterprint', cleanup); };
    window.addEventListener('afterprint', cleanup);
    window.print();
  });

  unsubscribers.push(storage.subscribe(refresh), favoritesStorage.subscribe(refreshFavorites));
  const onFocus = () => { refresh(); refreshFavorites(); };
  window.addEventListener('focus', onFocus);
  refresh();
  refreshFavorites();

  return {
    add, toggleFavorite, refresh, refreshAll: () => Promise.all([refresh(), refreshFavorites()]),
    getDay: () => day,
    setDay(value) {
      if (availableDays.some(item => item.value === value)) { day = value; daySelect.value = value; render(); }
    },
    isFavorite: ref => favorites.some(item => item.ref === ref),
    marks: () => ({
      favorites: new Set(favorites.filter(item => item.ref).map(item => item.ref)),
      planned: new Set(steps.filter(step => sameDay(step.date)).map(refOf).filter(Boolean))
    }),
    titleElement: title,
    destroy() {
      unsubscribers.forEach(unsubscribe => unsubscribe());
      window.removeEventListener('focus', onFocus);
      storage.close();
      favoritesStorage.close();
    }
  };
}
