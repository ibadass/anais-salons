import { maxSalons } from './carnet.js';

export const selectionCheckedOn = '29 décembre 2026';

export const salonSelection = [
  {
    id: '1edbd8bf-902f-4c3e-ab2d-0908d64da771',
    name: 'Salon du livre de Loison-sous-Lens', place: 'Loison-sous-Lens',
    startDate: '2027-03-13', endDate: '2027-03-13',
    url: 'https://www.ville-loison-sous-lens.fr/agenda/evenement/247'
  },
  {
    id: '52510b35-f20d-42e6-be82-b6b1120eb08b',
    name: 'Salon du livre d’Étampes', place: 'Étampes',
    startDate: '2027-03-13', endDate: '2027-03-14',
    url: 'https://www.mairie-etampes.fr/5e-edition-du-salon-du-livre-rendez-vous-les-13-et-14-mars-2027/'
  },
  {
    id: '7637d0a0-2259-4ae5-b5d2-87e3302c1d20',
    name: 'Festival du Premier Roman de Laval', place: 'Laval',
    startDate: '2027-04-01', endDate: '2027-04-04',
    url: 'https://festivalpremierroman.fr/'
  },
  {
    id: 'a5fe26b7-7b31-49e3-b03f-59ae5640cd32',
    name: 'Festival du Livre de Paris', place: 'Grand Palais, Paris',
    startDate: '2027-04-16', endDate: '2027-04-18',
    url: 'https://www.festivaldulivredeparis.fr/'
  },
  {
    id: '3e0c9ee2-9cf7-43de-91f0-432e31373680',
    name: 'Étonnants Voyageurs', place: 'Saint-Malo',
    startDate: '2027-05-15', endDate: '2027-05-17',
    url: 'https://www.saint-malo-tourisme.com/vivre-comme-chez-nous/grands-evenements/etonnants-voyageurs/'
  },
  {
    id: 'c514ae66-0cf6-4524-9724-c077614a1d34',
    name: 'Festival du premier roman de Chambéry', place: 'Chambéry',
    startDate: '2027-05-19', endDate: '2027-05-23',
    url: 'https://www.lecturesplurielles.com/40-ans/'
  },
  {
    id: 'bbd29020-ab59-463a-a250-b55f56aa5d2f',
    name: 'Marché de la Poésie', place: 'Place Saint-Sulpice, Paris',
    startDate: '2027-06-02', endDate: '2027-06-06',
    url: 'https://www.marche-poesie.com/'
  }
];

export class SelectionLimitError extends Error {
  constructor(missing) {
    super(`Il manque ${missing} place(s) pour ajouter la sélection. La limite est de ${maxSalons} salons.`);
  }
}

const comparable = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('fr').trim();

export function mergeSalonSelection(current) {
  const additions = salonSelection.filter(candidate => !current.some(salon =>
    salon.id === candidate.id || (salon.startDate === candidate.startDate &&
      ((comparable(salon.name) === comparable(candidate.name) && comparable(salon.place) === comparable(candidate.place)) ||
        (salon.url && salon.url === candidate.url)))));
  if (current.length + additions.length > maxSalons) {
    throw new SelectionLimitError(current.length + additions.length - maxSalons);
  }
  return { value: [...current, ...additions.map(salon => ({ ...salon }))], result: additions.length };
}
