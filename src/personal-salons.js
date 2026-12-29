import {
  createSalonsStorage, createStepsStorage, createFavoritesStorage, createPinsStorage, deleteSalonData, ensureMigrated,
  isPlanFile, maxSalons, normalizeSalonFields, readPlan, salonDays, writePlan
} from './carnet.js';
import { createItineraryPanel } from './itinerary-panel.js';
import { createPlanViewer } from './plan-viewer.js';
import { formatShortDate } from './time.js';
import { mergeSalonSelection, salonSelection, selectionCheckedOn, SelectionLimitError } from './salon-selection.js';

const noMarks = { favorites: new Set(), planned: new Set() };

function datesText(salon) {
  if (!salon.startDate) return 'Dates à indiquer';
  return salon.endDate && salon.endDate !== salon.startDate
    ? `Du ${formatShortDate(salon.startDate)} au ${formatShortDate(salon.endDate)}`
    : formatShortDate(salon.startDate);
}

const summaryText = salon => [salon.place, datesText(salon)].filter(Boolean).join(' · ');

/**
 * Salons personnels : création, modification, suppression, et page du salon sélectionné
 * (itinéraire, favoris, plan annoté). Les salons intégrés restent gérés par l’application.
 */
export async function initPersonalSalons({ menu, onOpen, onClose, onChange, onManage }) {
  const $ = id => document.getElementById(id);
  const form = $('salon-form'), status = $('salon-status'), fields = $('salon-fields');
  const input = { name: $('salon-name'), place: $('salon-place'), start: $('salon-start-date'), end: $('salon-end-date'),
    url: $('salon-url'), plan: $('salon-photo'), removePlan: $('salon-remove-plan') };
  let storage = null, salons = [], currentId = null, editingId = null, panel = null, viewer = null, currentPlan = null;
  let openVersion = 0;

  const say = message => { status.textContent = message; };

  async function refresh() {
    try {
      salons = await storage.read();
      renderLists();
      return true;
    } catch (error) {
      console.error('Lecture des salons impossible :', error);
      say('Impossible de lire les salons enregistrés. Vérifie le stockage du navigateur et recharge la page.');
      return false;
    }
  }

  function renderLists() {
    onChange?.(salons);
    const list = $('salons-list');
    list.replaceChildren();
    if (!salons.length) {
      const empty = document.createElement('li');
      empty.textContent = 'Aucun salon personnel pour le moment.';
      list.append(empty);
    }
    for (const salon of salons) {
      const row = document.createElement('li'), name = document.createElement('strong'), sub = document.createElement('small');
      const open = document.createElement('button');
      name.textContent = salon.name;
      sub.textContent = summaryText(salon);
      open.type = 'button';
      open.textContent = 'Ouvrir';
      open.setAttribute('aria-label', `Ouvrir : ${salon.name}`);
      open.addEventListener('click', () => openSalon(salon.id, { scroll: true }));
      const actions = document.createElement('div');
      actions.className = 'itinerary-actions';
      actions.append(open);
      row.append(name, sub, actions);
      list.append(row);
    }
    const links = $('personal-links');
    links.replaceChildren();
    for (const salon of salons) {
      const group = document.createElement('div'), link = document.createElement('a'), itinerary = document.createElement('a');
      group.setAttribute('role', 'group');
      group.setAttribute('aria-label', salon.name);
      link.href = `#personal-${salon.id}`;
      link.textContent = salon.name;
      link.dataset.salonId = salon.id;
      if (salon.id === currentId && !$('salon-personal').hidden) link.setAttribute('aria-current', 'page');
      itinerary.href = '#personal-itinerary-title';
      itinerary.className = 'mobile-menu-item';
      itinerary.textContent = 'Mon itinéraire';
      itinerary.setAttribute('aria-label', `Mon itinéraire pour ${salon.name}`);
      itinerary.dataset.salonId = salon.id;
      for (const anchor of [link, itinerary]) {
        anchor.addEventListener('click', () => { menu.open = false; openSalon(salon.id); });
      }
      group.append(link, itinerary);
      links.append(group);
    }
  }

  function destroyCurrent() {
    openVersion++;
    viewer?.destroy();
    panel?.destroy();
    viewer = panel = currentPlan = null;
  }

  function openSalon(id, { scroll = false } = {}) {
    const salon = salons.find(item => item.id === id);
    if (!salon) return false;
    destroyCurrent();
    const version = openVersion;
    currentId = id;
    $('personal-title').textContent = salon.name;
    $('personal-summary').textContent = summaryText(salon);
    const link = $('personal-link');
    link.replaceChildren();
    if (salon.url) {
      const anchor = document.createElement('a');
      anchor.href = salon.url;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      anchor.textContent = 'Site officiel ↗';
      link.append(anchor);
    }
    const plan = $('personal-plan');
    plan.replaceChildren();
    plan.hidden = true;
    panel = createItineraryPanel({
      container: $('itinerary-personal'), storage: createStepsStorage(id), favoritesStorage: createFavoritesStorage(id),
      idField: 'id', titleId: 'personal-itinerary-title', salonName: salon.name,
      intro: 'Organise ta journée. Trajets non calculés · Horaires à vérifier.',
      days: steps => salonDays(salon, steps).map(day => ({
        value: day.value, label: `${formatShortDate(day.value)}${day.outside ? ' (hors dates du salon)' : ''}`
      })),
      emptyMessage: 'Indique les dates du salon avec « Modifier ce salon » pour organiser tes journées.',
      reference: step => step.ref?.startsWith('pin:') ? `Repère « ${viewer?.pinLabel(step.ref.slice(4)) ?? 'retiré du plan'} »` : null,
      canLocate: ref => ref.startsWith('pin:') && !!viewer?.hasPin(ref.slice(4)),
      showRef: ref => viewer?.select(ref.slice(4)),
      onMarksChange: () => viewer?.refreshMarks(),
      printTarget: $('print-sheet')
    });
    onOpen(salon);
    renderLists();
    if (scroll) $('personal-title').scrollIntoView?.({ block: 'start' });
    loadPlan(salon, version);
    return true;
  }

  async function loadPlan(salon, version) {
    const plan = $('personal-plan');
    try {
      const file = await readPlan(salon.id);
      if (version !== openVersion) return;
      plan.hidden = false;
      if (!file) {
        const message = document.createElement('p');
        message.textContent = 'Aucun plan enregistré pour ce salon. Ajoute une image ou un PDF avec « Modifier ce salon » pour placer des repères.';
        plan.replaceChildren(message);
        return;
      }
      currentPlan = file;
      viewer = createPlanViewer({
        container: plan, pinsStorage: createPinsStorage(salon.id), marks: () => panel?.marks() ?? noMarks,
        onAddToDay: pin => panel?.add({ name: pin.label, ref: `pin:${pin.id}` }),
        onToggleFavorite: pin => panel?.toggleFavorite({ ref: `pin:${pin.id}`, name: pin.label }),
        onPinsChange: () => panel?.refresh()
      });
      viewer.setFile(file);
    } catch (error) {
      if (version !== openVersion) return;
      console.error('Lecture du plan impossible :', error);
      plan.hidden = false;
      plan.textContent = 'Impossible de lire le plan enregistré dans ce navigateur.';
    }
  }

  function resetForm() {
    editingId = null;
    form.reset();
    $('salon-submit').textContent = 'Créer le salon';
    $('salon-cancel-edit').hidden = true;
    $('salon-remove-plan-label').hidden = true;
    $('salon-form-title').textContent = 'Ajouter un salon';
  }

  function startEdit(id) {
    const salon = salons.find(item => item.id === id);
    if (!salon) return;
    onManage?.();
    editingId = id;
    input.name.value = salon.name;
    input.place.value = salon.place;
    input.start.value = salon.startDate ?? '';
    input.end.value = salon.endDate ?? '';
    input.url.value = salon.url;
    input.plan.value = '';
    input.removePlan.checked = false;
    $('salon-submit').textContent = 'Enregistrer les modifications';
    $('salon-cancel-edit').hidden = false;
    $('salon-remove-plan-label').hidden = false;
    $('salon-form-title').textContent = `Modifier : ${salon.name}`;
    $('salon-form-details').open = true;
    say('');
    $('salon-form-title').scrollIntoView?.({ block: 'start' });
    input.name.focus();
  }

  input.plan.addEventListener('change', () => {
    const file = input.plan.files[0];
    if (file && !isPlanFile(file)) {
      say('Choisis une image ou un PDF de 10 Mo maximum.');
      input.plan.value = '';
    } else if (file) say('Plan prêt à être enregistré dans ce navigateur.');
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    let values;
    try {
      values = normalizeSalonFields({
        name: input.name.value, place: input.place.value, startDate: input.start.value, endDate: input.end.value, url: input.url.value
      });
    } catch (error) { say(error.message); return; }
    const file = input.plan.files[0] ?? null, removePlan = input.removePlan.checked;
    const creating = editingId === null;
    if (creating && salons.length >= maxSalons) { say(`Tu peux enregistrer ${maxSalons} salons au plus.`); return; }
    fields.disabled = true;
    const id = editingId ?? crypto.randomUUID();
    try {
      await storage.update(current => ({
        value: creating ? [...current, { id, ...values }] : current.map(salon => salon.id === id ? { id, ...values } : salon)
      }));
      if (file) await writePlan(id, file);
      else if (removePlan && !creating) await writePlan(id, null);
      await refresh();
      say(creating ? 'Salon créé sur cet appareil.' : 'Salon modifié.');
      resetForm();
      $('salon-form-details').open = false;
      openSalon(id, { scroll: true });
    } catch (error) {
      console.error('Enregistrement du salon impossible :', error);
      say('Enregistrement impossible : vérifie les autorisations et l’espace de stockage du navigateur.');
      await refresh();
    } finally { fields.disabled = false; }
  });
  $('salon-cancel-edit').addEventListener('click', () => { resetForm(); $('salon-form-details').open = false; say(''); });
  const selectionButton = $('salon-selection-add'), selectionStatus = $('salon-selection-status');
  $('salon-selection-intro').textContent = `${salonSelection.length} salons à découvrir · Sources officielles relevées le ${selectionCheckedOn}. Dates à vérifier.`;
  selectionButton.addEventListener('click', async () => {
    selectionButton.disabled = true;
    selectionStatus.textContent = '';
    try {
      const current = await storage.read();
      const pending = mergeSalonSelection(current);
      if (!pending.result) {
        selectionStatus.textContent = 'La sélection est déjà dans tes salons.';
        return;
      }
      const added = await storage.update(mergeSalonSelection);
      if (!await refresh()) {
        selectionStatus.textContent = 'Sélection enregistrée, mais affichage impossible. Recharge la page.';
        return;
      }
      selectionStatus.textContent = added ? `${added} salon(s) ajouté(s) à tes salons.` : 'La sélection est déjà dans tes salons.';
    } catch (error) {
      console.error('Ajout de la sélection impossible :', error);
      selectionStatus.textContent = error instanceof SelectionLimitError
        ? error.message : 'Impossible d’ajouter la sélection. Vérifie le stockage du navigateur.';
    } finally { selectionButton.disabled = false; }
  });
  menu.querySelector('a[href="#new-salon-title"]').addEventListener('click', event => {
    if (editingId !== null) {
      if (!confirm('Abandonner la modification en cours pour ajouter un salon ?')) { event.preventDefault(); return; }
      resetForm();
      say('');
    }
    onManage?.();
    $('salon-form-details').open = true;
  });

  $('personal-edit').addEventListener('click', () => { if (currentId) startEdit(currentId); });
  $('personal-delete').addEventListener('click', async () => {
    const salon = salons.find(item => item.id === currentId);
    if (!salon) return;
    if (!confirm(`Supprimer « ${salon.name} » ? Son itinéraire, ses favoris, son plan et ses repères seront effacés de ce navigateur.`)) return;
    const id = salon.id;
    try {
      await deleteSalonData(id);
      await storage.update(current => ({ value: current.filter(item => item.id !== id) }));
      destroyCurrent();
      currentId = null;
      if (editingId === id) resetForm();
      await refresh();
      say(`« ${salon.name} » a été supprimé de ce navigateur.`);
      onClose();
    } catch (error) {
      console.error('Suppression du salon impossible :', error);
      $('personal-status').textContent = 'Suppression impossible : vérifie le stockage du navigateur.';
    }
  });

  await ensureMigrated();
  storage = createSalonsStorage();
  storage.subscribe(async () => {
    await refresh();
    if (currentId && !salons.some(salon => salon.id === currentId)) { destroyCurrent(); currentId = null; onClose(); }
  });
  window.addEventListener('focus', refresh);
  say('Chargement des salons…');
  const ok = await refresh();
  if (ok) say('');
  fields.disabled = !ok;
  selectionButton.disabled = !ok;

  return {
    open: id => openSalon(id),
    has: id => salons.some(salon => salon.id === id),
    currentPlan: () => currentPlan,
    refresh,
    async reload() {
      const ok = await refresh();
      say('');
      if (currentId && salons.some(salon => salon.id === currentId)) openSalon(currentId);
      else if (currentId) { destroyCurrent(); currentId = null; onClose(); }
      return ok;
    },
    setActive(active) {
      $('personal-links').querySelectorAll('a[data-salon-id]:not(.mobile-menu-item)').forEach(link => {
        if (active && link.dataset.salonId === currentId) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
      });
    }
  };
}
