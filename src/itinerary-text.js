import { formatLongDate, formatShortDate, formatTimeRange, formatDuration, parseTime } from './time.js';

// Lignes décrivant une étape ; rien n’est déduit ni inventé pour les informations absentes.
export function stepLines(step, { reference = null, includeNotes = true } = {}) {
  const lines = [];
  const range = formatTimeRange(step);
  lines.push(`${range ?? 'Heure non précisée'} · ${step.name}`);
  if (parseTime(step.time) === null && Number.isInteger(step.duration)) lines.push(`Durée : ${formatDuration(step.duration)}`);
  if (step.place) lines.push(`Lieu : ${step.place}`);
  if (reference) lines.push(reference);
  if (step.kind === 'event') lines.push('Événement saisi par toi, à vérifier auprès de l’organisateur');
  if (step.sourceUrl) lines.push(`Source : ${step.sourceUrl}${step.verifiedOn ? ` (vérifié le ${formatShortDate(step.verifiedOn)})` : ' (date de vérification non renseignée)'}`);
  else if (step.verifiedOn) lines.push(`Vérifié le ${formatShortDate(step.verifiedOn)}`);
  if (includeNotes && step.note) lines.push(`Note : ${step.note}`);
  return lines;
}

export function dayText({ salonName, date, steps, reference = () => null, includeNotes = false }) {
  const header = [`${salonName} — ${formatLongDate(date)}`];
  if (!steps.length) return [...header, '', 'Aucune étape pour cette journée.'].join('\n');
  const body = steps.map((step, index) => {
    const [first, ...rest] = stepLines(step, { reference: reference(step), includeNotes });
    return [`${index + 1}. ${first}`, ...rest.map(line => `   ${line}`)].join('\n');
  });
  return [...header, '', ...body].join('\n');
}
