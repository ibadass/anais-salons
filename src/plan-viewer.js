import { renderPlanPage } from './plan-render.js';

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (name === 'text') node.textContent = value;
    else if (name in node) node[name] = value;
    else node.setAttribute(name, value);
  }
  node.append(...children);
  return node;
}

const percent = value => Math.round(value * 1000) / 10;

/**
 * Plan 2D d’un salon personnel : le fichier fourni par la personne, avec des repères nommés placés à la main.
 * Les positions sont enregistrées en proportion de la page (0 à 1), indépendamment de la taille d’affichage.
 */
export function createPlanViewer({ container, pinsStorage, marks, onAddToDay, onToggleFavorite, onPinsChange = () => {} }) {
  let file = null, page = 1, pages = 1, pins = [], selectedId = null, draft = null, ready = false, renderVersion = 0;
  const unsubscribe = pinsStorage.subscribe(() => refreshPins());

  const status = el('p', { className: 'state-message', role: 'status' });
  const pageInput = el('input', { type: 'number', min: 1, value: 1 });
  const pageLabel = el('label', {}, 'Page du PDF ', pageInput);
  const stage = el('div', { className: 'plan-stage' });
  const surface = el('div', { className: 'plan-surface' });
  const pinLayer = el('div', { className: 'plan-pins' });
  stage.append(surface, pinLayer);
  const labelInput = el('input', { maxLength: 100, placeholder: 'Ex. Librairie, scène, sortie' });
  const xInput = el('input', { type: 'number', min: 0, max: 100, step: 0.1 });
  const yInput = el('input', { type: 'number', min: 0, max: 100, step: 0.1 });
  const save = el('button', { type: 'submit', text: 'Placer le repère' });
  const removeButton = el('button', { type: 'button', hidden: true, text: 'Retirer ce repère' });
  const newButton = el('button', { type: 'button', hidden: true, text: 'Nouveau repère' });
  const form = el('form', { className: 'step-form' },
    labelled('Nom du repère', labelInput),
    el('div', { className: 'form-row' }, labelled('Position horizontale (%)', xInput), labelled('Position verticale (%)', yInput)),
    el('div', { className: 'itinerary-actions' }, save, removeButton, newButton));
  const list = el('ul', { className: 'itinerary-list pin-list' });
  container.replaceChildren(
    el('h2', { text: 'Plan personnel' }),
    el('p', { text: 'Plan fourni par toi, enregistré dans ce navigateur. Les repères sont placés à la main : vérifie le plan, son édition et tes droits d’utilisation. Il ne sert ni à te guider, ni à vérifier l’accessibilité.' }),
    pageLabel, status, stage,
    el('p', { className: 'form-hint', text: 'Touche le plan pour choisir un emplacement, ou saisis ses coordonnées en pourcentage, puis donne un nom au repère.' }),
    form, list);

  function labelled(text, control) { return el('label', {}, text, control); }

  function pagePins() { return pins.filter(pin => pin.page === page); }

  function renderPins() {
    const current = marks();
    pinLayer.replaceChildren();
    const shown = pagePins();
    for (const pin of shown) {
      const ref = `pin:${pin.id}`;
      const favorite = current.favorites.has(ref), planned = current.planned.has(ref);
      const button = el('button', {
        type: 'button', className: `plan-pin${pin.id === selectedId ? ' selected' : ''}${favorite ? ' is-favorite' : ''}${planned ? ' is-planned' : ''}`,
        text: pin.label,
        'aria-label': `${pin.label}${favorite ? ', favori' : ''}${planned ? ', dans ta journée' : ''}`,
        onclick: () => select(pin.id)
      });
      button.style.left = `${percent(pin.x)}%`;
      button.style.top = `${percent(pin.y)}%`;
      pinLayer.append(button);
    }
    if (draft) {
      const preview = el('span', { className: 'plan-pin draft', 'aria-hidden': 'true', text: '＋' });
      preview.style.left = `${percent(draft.x)}%`;
      preview.style.top = `${percent(draft.y)}%`;
      pinLayer.append(preview);
    }
    list.replaceChildren();
    if (!pins.length) list.append(el('li', { text: 'Aucun repère pour ce plan.' }));
    for (const pin of [...pins].sort((a, b) => a.page - b.page || a.label.localeCompare(b.label, 'fr'))) {
      const ref = `pin:${pin.id}`, favorite = current.favorites.has(ref), planned = current.planned.has(ref);
      const row = el('li', {}, el('strong', { text: `${favorite ? '★ ' : ''}${pin.label}` }),
        el('small', { text: `${pages > 1 || pin.page > 1 ? `Page ${pin.page} · ` : ''}${planned ? 'Dans ta journée' : 'Repère placé à la main'}` }));
      const actions = el('div', { className: 'itinerary-actions' });
      const action = (label, handler) => actions.append(el('button', {
        type: 'button', text: label, 'aria-label': `${label} : ${pin.label}`, onclick: handler
      }));
      action('Voir', () => select(pin.id));
      action(favorite ? 'Retirer des favoris' : 'Favori', () => onToggleFavorite(pin));
      action('Ajouter à ma journée', () => onAddToDay(pin));
      row.append(actions);
      list.append(row);
    }
  }

  function fillForm() {
    const pin = pins.find(item => item.id === selectedId);
    labelInput.value = pin?.label ?? labelInput.value;
    if (pin) { xInput.value = percent(pin.x); yInput.value = percent(pin.y); }
    save.textContent = pin ? 'Enregistrer le repère' : 'Placer le repère';
    removeButton.hidden = !pin;
    newButton.hidden = !pin;
  }

  function select(id) {
    const pin = pins.find(item => item.id === id);
    if (!pin) return;
    selectedId = id;
    draft = null;
    const changed = pin.page !== page;
    page = pin.page;
    pageInput.value = page;
    fillForm();
    if (changed) loadPage(); else renderPins();
    stage.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  }

  function clearSelection() {
    selectedId = null;
    draft = null;
    form.reset();
    save.textContent = 'Placer le repère';
    removeButton.hidden = true;
    newButton.hidden = true;
    renderPins();
  }

  async function loadPage() {
    const version = ++renderVersion;
    if (!file) { surface.replaceChildren(); renderPins(); return; }
    status.textContent = 'Chargement du plan…';
    try {
      const result = await renderPlanPage(file, page);
      if (version !== renderVersion) return;
      pages = result.pages;
      pageInput.max = pages;
      pageLabel.hidden = pages <= 1;
      result.canvas.className = 'plan-canvas';
      result.canvas.setAttribute('role', 'img');
      result.canvas.setAttribute('aria-label', 'Plan du salon fourni par toi');
      surface.replaceChildren(result.canvas);
      status.textContent = '';
      renderPins();
    } catch (error) {
      if (version !== renderVersion) return;
      console.error('Affichage du plan impossible :', error);
      surface.replaceChildren();
      status.textContent = error.message || 'Impossible d’afficher ce plan. Les repères restent disponibles dans la liste.';
      renderPins();
    }
  }

  async function refreshPins() {
    try {
      pins = await pinsStorage.read();
      ready = true;
      if (selectedId && !pins.some(pin => pin.id === selectedId)) clearSelection(); else renderPins();
      onPinsChange(pins);
    } catch (error) {
      ready = false;
      console.error('Lecture des repères impossible :', error);
      status.textContent = 'Impossible de lire les repères enregistrés.';
    }
  }

  pageInput.addEventListener('change', () => {
    const value = Number(pageInput.value);
    if (!Number.isInteger(value) || value < 1 || value > pages) { pageInput.value = page; return; }
    page = value;
    selectedId = null;
    draft = null;
    loadPage();
  });
  surface.addEventListener('click', event => {
    const rect = surface.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    const y = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));
    xInput.value = percent(x);
    yInput.value = percent(y);
    draft = { x, y };
    renderPins();
    labelInput.focus();
  });
  for (const input of [xInput, yInput]) {
    input.addEventListener('input', () => {
      const x = Number(xInput.value), y = Number(yInput.value);
      draft = xInput.value !== '' && yInput.value !== '' && x >= 0 && x <= 100 && y >= 0 && y <= 100 ? { x: x / 100, y: y / 100 } : null;
      renderPins();
    });
  }
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const label = labelInput.value.trim(), x = Number(xInput.value) / 100, y = Number(yInput.value) / 100;
    if (!ready) { status.textContent = 'Les repères ne sont pas disponibles. Vérifie le stockage du navigateur.'; return; }
    if (!label) { status.textContent = 'Indique un nom pour le repère.'; return; }
    if (xInput.value === '' || yInput.value === '' || !(x >= 0 && x <= 1) || !(y >= 0 && y <= 1)) {
      status.textContent = 'Choisis un emplacement sur le plan ou indique des positions entre 0 et 100 %.';
      return;
    }
    const target = selectedId, id = target ?? crypto.randomUUID();
    try {
      await pinsStorage.update(current => ({
        value: target
          ? current.map(pin => pin.id === target ? { ...pin, label, x, y } : pin)
          : [...current, { id, label, page, x, y }]
      }));
      await refreshPins();
      status.textContent = target ? 'Repère enregistré.' : 'Repère placé.';
      clearSelection();
    } catch (error) {
      console.error('Enregistrement du repère impossible :', error);
      status.textContent = 'Enregistrement impossible : vérifie le stockage du navigateur ou la limite de 200 repères.';
    }
  });
  removeButton.addEventListener('click', async () => {
    const target = selectedId;
    if (!target || !confirm('Retirer ce repère ? Les étapes qui y sont associées sont conservées.')) return;
    try {
      await pinsStorage.update(current => ({ value: current.filter(pin => pin.id !== target) }));
      await refreshPins();
      status.textContent = 'Repère retiré.';
    } catch (error) {
      console.error('Suppression du repère impossible :', error);
      status.textContent = 'Suppression impossible : vérifie le stockage du navigateur.';
    }
  });
  newButton.addEventListener('click', clearSelection);

  refreshPins();

  return {
    setFile(next) {
      file = next;
      page = 1;
      pages = 1;
      pageInput.value = 1;
      pageLabel.hidden = true;
      selectedId = null;
      draft = null;
      loadPage();
    },
    select,
    hasPin: id => pins.some(pin => pin.id === id),
    pinLabel: id => pins.find(pin => pin.id === id)?.label,
    refreshMarks: renderPins,
    destroy() {
      renderVersion++;
      unsubscribe();
      pinsStorage.close();
    }
  };
}
