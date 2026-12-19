// Petites attentions pour Anaïs : accueil, compte à rebours, mot doux et pluie d'étoiles.

export const builtInSalons = [{ name: 'Quais du Polar', startDate: '2027-04-02', endDate: '2027-04-04' }];
const noteSeenKey = 'anais-mot-doux-v1';

export function greeting(date = new Date()) {
  const hour = date.getHours();
  return hour >= 5 && hour < 18 ? 'Bonjour Anaïs' : 'Bonsoir Anaïs';
}

const localIsoDay = date => [date.getFullYear(), date.getMonth() + 1, date.getDate()]
  .map((part, index) => String(part).padStart(index ? 2 : 4, '0')).join('-');
const dayNumber = iso => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / 86400000;

// Salon en cours ou le plus proche à venir ; les salons sans date ou terminés sont ignorés.
export function nextSalon(salons, date = new Date()) {
  const today = dayNumber(localIsoDay(date));
  let best = null;
  for (const salon of salons) {
    if (!salon?.startDate) continue;
    const start = dayNumber(salon.startDate), end = dayNumber(salon.endDate ?? salon.startDate);
    if (end < today) continue;
    const days = Math.max(0, start - today);
    if (!best || days < best.days) best = { name: salon.name, days, ongoing: start <= today };
  }
  return best;
}

export function countdownText(next) {
  if (!next) return 'Quel sera ton prochain salon ?';
  if (next.ongoing) return `C’est le moment : ${next.name} t’attend !`;
  if (next.days === 1) return `Plus qu’une nuit avant ${next.name}.`;
  return `Plus que ${next.days} jours avant ${next.name}.`;
}

const reducedMotion = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? true;
const sparkleColors = ['var(--season-accent)', 'var(--season-ink)', '#e2b44a', '#d65d81'];

export function sparkle(x, y, count = 14) {
  if (reducedMotion()) return;
  const layer = document.createElement('div');
  layer.className = 'dream-sparkles';
  layer.setAttribute('aria-hidden', 'true');
  layer.style.left = `${x}px`;
  layer.style.top = `${y}px`;
  for (let index = 0; index < count; index++) {
    const star = document.createElement('span');
    star.textContent = index % 3 ? '✦' : '★';
    star.style.color = sparkleColors[index % sparkleColors.length];
    star.style.fontSize = `${10 + Math.random() * 10}px`;
    const angle = (index / count) * Math.PI * 2 + Math.random() * .5, distance = 40 + Math.random() * 70;
    star.animate([
      { transform: 'translate(-50%, -50%) scale(.3)', opacity: 1 },
      { transform: `translate(calc(-50% + ${Math.cos(angle) * distance}px), calc(-50% + ${Math.sin(angle) * distance - 20}px)) scale(1) rotate(${Math.random() * 180}deg)`, opacity: 0 }
    ], { duration: 900 + Math.random() * 500, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' });
    layer.append(star);
  }
  document.body.append(layer);
  setTimeout(() => layer.remove(), 1600);
}

export function initDream() {
  const $ = id => document.getElementById(id);
  const hello = $('dream-hello'), countdown = $('dream-countdown'), note = $('love-note');
  let personalSalons = [];
  let lastPointer = null;

  function update() {
    hello.textContent = greeting();
    countdown.textContent = countdownText(nextSalon([...builtInSalons, ...personalSalons]));
  }

  function centerOf(element) {
    const rect = element?.getBoundingClientRect?.();
    return rect ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : { x: innerWidth / 2, y: innerHeight / 3 };
  }

  // Le pointeur d'un clic récent sert de point de départ ; au clavier, l'élément actif.
  document.addEventListener('pointerdown', event => { lastPointer = { x: event.clientX, y: event.clientY, at: Date.now() }; }, true);
  document.addEventListener('anais:favorite-added', () => {
    const point = lastPointer && Date.now() - lastPointer.at < 3000 ? lastPointer : centerOf(document.activeElement);
    sparkle(point.x, point.y);
  });

  function openNote() {
    if (note.open) return;
    note.showModal();
    try { localStorage.setItem(noteSeenKey, '1'); } catch { /* le mot reviendra à la prochaine visite */ }
    requestAnimationFrame(() => { const { x, y } = centerOf(note); sparkle(x, y - 40, 18); });
  }
  const noteSeen = () => { try { return localStorage.getItem(noteSeenKey) === '1'; } catch { return false; } };
  const locked = () => document.body.classList.contains('auth-locked');

  $('love-note-close').addEventListener('click', () => note.close());
  $('love-note-open').addEventListener('click', () => {
    const menu = $('salon-menu');
    if (menu) menu.open = false;
    openNote();
  });

  // Le mot s'ouvre seul la première fois, après l'éventuelle connexion.
  const observer = new MutationObserver(() => {
    if (!locked()) { observer.disconnect(); setTimeout(autoOpen, 400); }
  });
  function autoOpen() {
    if (noteSeen()) return;
    if (locked()) observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    else openNote();
  }
  setTimeout(autoOpen, 700);

  update();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) update(); });
  setInterval(update, 10 * 60 * 1000);

  return {
    setPersonalSalons(salons) {
      personalSalons = Array.isArray(salons) ? salons : [];
      update();
    }
  };
}
