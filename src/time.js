const timePattern = /^([01]?\d|2[0-3])[:Hh]([0-5]\d)$/;

// Accepte HH:MM et l’ancien format 14H30 ; renvoie des minutes depuis minuit ou null.
export function parseTime(value) {
  if (typeof value !== 'string') return null;
  const match = timePattern.exec(value);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

export function toInputTime(value) {
  const minutes = parseTime(value);
  if (minutes === null) return '';
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

export function formatTime(value) {
  const minutes = parseTime(value);
  return minutes === null ? null : `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`;
}

export function formatDuration(minutes) {
  if (!Number.isInteger(minutes) || minutes < 1) return null;
  const hours = Math.floor(minutes / 60), rest = minutes % 60;
  if (!hours) return `${rest} min`;
  return rest ? `${hours} h ${String(rest).padStart(2, '0')}` : `${hours} h`;
}

export function formatTimeRange(step) {
  const start = formatTime(step.time);
  if (!start) return null;
  const startMinutes = parseTime(step.time), duration = Number.isInteger(step.duration) ? step.duration : null;
  if (!duration) return start;
  const end = startMinutes + duration;
  if (end >= 24 * 60) return `${start} (${formatDuration(duration)})`;
  return `${start} – ${formatTime(`${Math.floor(end / 60)}:${String(end % 60).padStart(2, '0')}`)}`;
}

// Heure connue d’abord, par ordre croissant ; les étapes sans heure gardent leur ordre à la suite.
export function sortChronologically(steps) {
  const timed = [], untimed = [];
  steps.forEach((step, index) => {
    const minutes = parseTime(step.time);
    if (minutes === null) untimed.push(step);
    else timed.push({ step, minutes, index });
  });
  timed.sort((a, b) => a.minutes - b.minutes || a.index - b.index);
  return [...timed.map(entry => entry.step), ...untimed];
}

// Chevauchements seulement si l’heure et la durée sont connues des deux étapes.
export function findOverlaps(steps, idOf) {
  const known = steps.flatMap(step => {
    const start = parseTime(step.time);
    return start !== null && Number.isInteger(step.duration) && step.duration > 0
      ? [{ step, start, end: start + step.duration }] : [];
  });
  const overlaps = new Map();
  for (let i = 0; i < known.length; i++) {
    for (let j = i + 1; j < known.length; j++) {
      const a = known[i], b = known[j];
      if (a.start < b.end && b.start < a.end) {
        for (const [one, other] of [[a, b], [b, a]]) {
          const id = idOf(one.step);
          overlaps.set(id, [...(overlaps.get(id) ?? []), other.step]);
        }
      }
    }
  }
  return overlaps;
}

export function isIsoDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function formatLongDate(value) {
  if (!isIsoDate(value)) return value;
  return new Date(`${value}T12:00:00Z`).toLocaleDateString('fr-FR', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'
  });
}

export function formatShortDate(value) {
  if (!isIsoDate(value)) return value;
  return new Date(`${value}T12:00:00Z`).toLocaleDateString('fr-FR', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'
  });
}

export function daysBetween(start, end, limit = 31) {
  if (!isIsoDate(start)) return [];
  const last = isIsoDate(end) && end >= start ? end : start, days = [];
  const date = new Date(`${start}T00:00:00Z`);
  while (days.length < limit) {
    const value = date.toISOString().slice(0, 10);
    if (value > last) break;
    days.push(value);
    date.setUTCDate(date.getUTCDate() + 1);
  }
  return days;
}
