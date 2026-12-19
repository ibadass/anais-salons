/**
 * Usage des salles du Palais de la Bourse pendant Quais du Polar 2026 (22e édition, 3 au 5 avril).
 * Relevé le 19 décembre 2026 dans le programme officiel (pages 40-41 et 118), le programme des conférences
 * et la page des dédicaces de quaisdupolar.com. Repère indicatif pour 2027 : rien n'est reconduit d'office.
 */

export const palais2026Sources = {
  programme: 'https://quaisdupolar.com/wp-content/uploads/2026/05/QDP26_Programme.pdf',
  conferences: 'https://quaisdupolar.com/wp-content/uploads/2026/03/Programme-Conferences-QDP2026.pdf',
  dedicaces: 'https://quaisdupolar.com/la-programmation/les-dedicaces/',
  auteurs: 'https://quaisdupolar.com/wp-content/uploads/2026/02/QDP26_ANNONCE_AUTEURS_FR_1202026.pdf',
  checkedOn: '2026-12-19'
};

export const palais2026Days = {
  '2026-04-03': 'Vendredi 3 avril',
  '2026-04-04': 'Samedi 4 avril',
  '2026-04-05': 'Dimanche 5 avril'
};

export const palaisUsages = {
  librairie: { label: 'Librairie et dédicaces', color: '#b76551' },
  conferences: { label: 'Conférences et tables rondes', color: '#4b5a7a' },
  jeunesse: { label: 'Espace jeunesse', color: '#b9782a' },
  aucun: { label: 'Pas d’usage relevé en 2026', color: '#688d78' }
};

const ampere = [
  { day: '2026-04-03', start: '17:30', end: '18:30', kind: 'Table ronde', title: 'Géographies urbaines du roman noir',
    moderator: 'Yoann Labroux Satabin', guests: ['Norman Jangot (France)', 'Tarik Noui (France)', 'Gilda Piersanti (Italie)', 'Tristan Saule (France)'] },
  { day: '2026-04-04', start: '10:00', end: '11:00', kind: 'Table ronde', title: 'La mémoire comme terrain de suspense',
    moderator: 'Victoria Gairin', guests: ['Eva Björg Ægisdóttir (Islande)', 'Matthew Blake (Angleterre)', 'Pétronille Rostagnat (France)', 'Niko Tackian (France)'] },
  { day: '2026-04-04', start: '11:30', end: '12:30', kind: 'Table ronde', title: 'D’hier à aujourd’hui : la guerre, encore et toujours',
    moderator: 'Marianne Payot', guests: ['Gwenaël Bulteau (France)', 'Vincent Ejarque (France)', 'Nick Harkaway (Angleterre)'] },
  { day: '2026-04-04', start: '14:00', end: '15:00', kind: 'Table ronde', title: 'Le tueur en série : une figure centrale du polar',
    moderator: 'Julie Malaure', guests: ['Jake Adelstein (États-Unis)', 'R. J. Ellory (Angleterre)', 'Maxime Girardeau (France)'] },
  { day: '2026-04-04', start: '15:30', end: '16:30', kind: 'Table ronde', title: 'Ils reviennent toujours : la force des personnages récurrents',
    moderator: 'Alice Monéger', guests: ['M. J. Arlidge (Angleterre)', 'Olivier Barde-Cabuçon (France)', 'Joseph Macé-Scaron (France)', 'Karin Smirnoff (Suède)'] },
  { day: '2026-04-04', start: '17:00', kind: 'Concours', title: 'Concours de lecture à voix haute',
    guests: ['Sandrine Lucchini', 'Mathieu Buscatto'], note: 'Participation sur inscription, entrée libre pour le public.' },
  { day: '2026-04-04', start: '18:30', end: '19:30', kind: 'Table ronde', title: 'Le roman d’espionnage, une couverture pratique ?',
    moderator: 'Julie Malaure', guests: ['R. J. Ellory (Angleterre)', 'Nick Harkaway (Angleterre)', 'D. B. John (Angleterre)', 'Robert Pobi (Canada)'] },
  { day: '2026-04-05', start: '10:00', end: '11:00', kind: 'Table ronde', title: 'Composer en puzzle, écrire à l’unisson : les romans choraux',
    moderator: 'Christine Ferniot', guests: ['Mathilde Beaussault (France)', 'Hélène Couturier (France)', 'Simon François (France)', 'Jakub Szamałek (Pologne)'] },
  { day: '2026-04-05', start: '11:30', end: '12:30', kind: 'Table ronde', title: 'Enquêtes partagées : coopérations et frictions',
    moderator: 'Yoann Labroux Satabin', guests: ['Ingrid Astier (France)', 'Benjamin Dierstein (France)', 'Meï Lepage (France)'] },
  { day: '2026-04-05', start: '14:00', end: '15:00', kind: 'Table ronde', title: 'C’est ton genre ? (2) – Faire ses gammes en noir',
    moderator: 'Alexandra Schwartzbrod', guests: ['Arthur Frayer-Laleix (France)', 'Sandrine Goeyvaerts (Belgique)', 'Armelle Hérisson (France)', 'Meï Lepage (France)'] }
];

const garnier = [
  { day: '2026-04-03', start: '17:30', end: '18:30', kind: 'Table ronde', title: 'Lumières sur l’horreur : écrire la peur, l’étrange et l’indicible',
    moderator: 'Victoria Gairin', guests: ['Nicolas Druart (France)', 'John Langan (États-Unis)', 'Andrée A. Michaud (Canada)'] },
  { day: '2026-04-04', start: '10:00', end: '11:00', kind: 'Table ronde', title: 'Se faire justice, la rendre ou la balayer',
    moderator: 'Marianne Payot', guests: ['Marion Dubreuil (France)', 'Sandrine Goeyvaerts (Belgique)', 'Max Monnehay (France)'] },
  { day: '2026-04-04', start: '11:30', end: '12:30', kind: 'Table ronde', title: 'Mythes et violences américaines en BD',
    moderator: 'Gladys Marivat', guests: ['Hervé Bourhis et Lucas Varela (France)', 'Koe’ et Yello (France)'] },
  { day: '2026-04-04', start: '14:00', end: '15:00', kind: 'Table ronde', title: 'Agullo Éditions : dix ans de voix européennes',
    moderator: 'Christine Ferniot', guests: ['Nadège Agullo (éditrice)', 'Damien Igor Delhomme (France)', 'Petra Klabouchová (République tchèque)', 'Oto Oltvanji (Serbie)'] },
  { day: '2026-04-04', start: '15:00', kind: 'Joute de traduction', title: '« Obiekt », nouvelle de Jakub Szamałek',
    moderator: 'Renata Zajac-Krupa', guests: ['Agnieszka Gaca (traductrice)', 'Monika Prochniewicz (traductrice)', 'Jakub Szamałek (auteur)'] },
  { day: '2026-04-04', start: '17:00', end: '18:00', kind: 'Table ronde', title: 'Figures types et nouveaux visages : réactiver les codes du genre',
    moderator: 'Emmanuelle Andreani', guests: ['Víctor del Árbol (Espagne)', 'Leo Giorda (Italie)', 'Norman Jangot (France)', 'Kang Ji-young (Corée du Sud)'] },
  { day: '2026-04-04', start: '18:30', end: '19:30', kind: 'Table ronde', title: 'Après la guerre : écrire les traces et les blessures',
    moderator: 'Jean-Christophe Buisson', guests: ['Jean-Christophe Boccou (France)', 'Armelle Hérisson (France)', 'Oto Oltvanji (Serbie)'] },
  { day: '2026-04-05', start: '10:30', end: '11:30', kind: 'Table ronde', title: 'Mascus, incels, radicalités : la haine comme système',
    moderator: 'Marianne Payot', guests: ['Cécile Cabanac (France)', 'Julien Chavanes (France)', 'Sandrine Lucchini (France)'] },
  { day: '2026-04-05', start: '12:00', end: '13:00', kind: 'Table ronde', title: 'Des polars et toutes les couleurs de l’art',
    moderator: 'Bernard Poirette', guests: ['Arbon (France)', 'Nicolas Beuglet (France)', 'Hélène Couturier (France)', 'Gilda Piersanti (Italie)'] },
  { day: '2026-04-05', start: '14:00', end: '15:00', kind: 'Table ronde', title: 'Savants fous, fous dangereux : les scientifiques personnages de romans',
    moderator: 'Michel Dufranne', guests: ['David S. Khara (France)', 'Frasse Mikardsson (France)', 'Robert Pobi (Canada)', 'Mabrouck Rachedi (France)'] },
  { day: '2026-04-05', start: '15:30', end: '16:30', kind: 'Table ronde', title: 'Pop culture un jour, pop culture toujours',
    moderator: 'Hubert Artus', guests: ['John Langan (États-Unis)', 'Lee Heejoo (Corée du Sud)', 'Sarai Walker (États-Unis)'] }
];

// Auteurs et autrices invités par le festival en 2026 (liste officielle, annulations retirées).
// Toutes les dédicaces avaient lieu dans la Grande Librairie ; le stand de libraire de chacun n'a pas été publié.
export const authors2026 = [
  ['Angleterre', ['M. J. Arlidge', 'Matthew Blake', 'L. M. Chilton', 'Jonathan Coe', 'R. J. Ellory', 'Nick Harkaway', 'Peter James', 'Diane Jeffrey', 'D. B. John', 'Thomas R. Weaver']],
  ['Belgique', ['Sandrine Goeyvaerts', 'Anne-Sophie Kalbfleisch', 'Clarence Pitz']],
  ['Canada', ['Victoria Charlton', 'Shari Lapena', 'Andrée A. Michaud', 'Robert Pobi']],
  ['Corée du Sud', ['Kang Ji-Young', 'Lee Heejoo']],
  ['Danemark', ['Søren Sveistrup']],
  ['Écosse', ['Chris Brookmyre', 'Abir Mukherjee']],
  ['Espagne', ['Víctor del Árbol', 'Rosa Montero', 'Dolores Redondo']],
  ['États-Unis', ['Jake Adelstein', 'S. A. Cosby', 'John Langan', 'Sarai Walker', 'Henry Wise']],
  ['Finlande', ['Arttu Tuominen']],
  ['France', ['Frédéric Andréi', 'Nathacha Appanah', 'Arbon', 'Ingrid Astier', 'Jacques Attali', 'Olivier Bal', 'Olivier Barde-Cabuçon', 'Sarah Barthère', 'Mehdi Bayad', 'Mathilde Beaussault', 'Nicolas Beuglet', 'Guillaume Bianco', 'Dahlia Blake', 'Jean-Christophe Boccou', 'Olivier Bocquet', 'Pierre Boisserie', 'Hervé Bourhis', 'Thomas Bronnec', 'Gwenaël Bulteau', 'Michel Bussi', 'Cécile Cabanac', 'Nathalie A. Cabrol', 'Cyril Carrère', 'Alexis Chabert', 'Julien Chavanes', 'Olivier Ciechelski', 'Agnès Colomb', 'Nadia Coste', 'Hélène Couturier', 'Damien Igor Delhomme', 'Sonja Delzongle', 'Céline Denjean', 'Ingrid Desjours', 'Benjamin Dierstein', 'Laurent Dorner', 'Nicolas Druart', 'Marion Dubreuil', 'Vincent Ejarque', 'Natasha Farrant', 'Éric Fouassier', 'Simon François', 'Arthur Frayer-Laleix', 'Paul Gasnier', 'Cyril Gay', 'Catherine Girard', 'Maxime Girardeau', 'Victor Guilbert', 'Laurent Guillaume', 'Johana Gustawsson', 'Armelle Hérisson', 'Ivan Jablonka', 'Norman Jangot', 'David S. Khara', 'Koe’', 'Hugues Labiano', 'Meï Lepage', 'Henri Lœvenbruck', 'Jérôme Loubry', 'Sandrine Lucchini', 'Joseph Macé-Scaron', 'Mo Malø', 'McSkyz', 'Frasse Mikardsson', 'Bernard Minier', 'Max Monnehay', 'Guillaume Musso', 'Olivier Norek', 'Tarik Noui', 'Philippe Pelaez', 'Alice Pol', 'Mabrouck Rachedi', 'Pétronille Rostagnat', 'Delphine Saubaber', 'Tristan Saule', 'Elena Sender', 'Anouk Shutterberg', 'Christel Sire-Coupet', 'Jean-Marc Souvira', 'Niko Tackian', 'Colin Thibert', 'Franck Thilliez', 'Jean-Christophe Tixier', 'Bruce Toussaint', 'Olivier Truc', 'Lucas Varela', 'François Warzala', 'Yello', 'Daniel Zagury']],
  ['Irlande', ['Catherine Ryan Howard']],
  ['Islande', ['Eva Björg Ægisdóttir']],
  ['Italie', ['Leo Giorda', 'Gilda Piersanti']],
  ['Nigeria', ['Oyinkan Braithwaite']],
  ['Norvège', ['Thomas Enger']],
  ['Pologne', ['Jakub Szamałek']],
  ['Portugal', ['J. R. dos Santos']],
  ['République Tchèque', ['Petra Klabouchová']],
  ['Serbie', ['Oto Oltvanji']],
  ['Suède', ['Maria Grund', 'Karin Smirnoff']],
  ['Ukraine', ['Andreï Kourkov']]
];
export const cancelledAuthors2026 = ['David Peace', 'Don Winslow'];

const conferenceRoom = 'Salle de conférences : tables rondes d’une heure, en entrée libre dans la limite des places disponibles.';

export const palais2026Rooms = {
  corbeille: {
    usage: 'librairie',
    summary: 'Grande Librairie du polar : douze librairies indépendantes y recevaient les auteurs et autrices en dédicace, y compris pour la jeunesse. Toutes les dédicaces du festival avaient lieu au Palais.',
    groups: [
      { title: 'Librairies partenaires', items: [
        'À Titre d’Aile (Lyon 1er, stand jeunesse au 1er étage)', 'Adrienne (Lyon 2e)', 'Le Bal des Ardents (Lyon 1er)',
        'L’Esprit Livre (Lyon 3e)', 'Expérience, BD (Lyon 2e)', 'Librairie de Paris (Saint-Étienne)', 'Lucioles (Vienne)',
        'La Madeleine (Lyon 7e)', 'La Maison Jaune (Neuville-sur-Saône)', 'Passages (Lyon 2e)', 'La Virevolte (Lyon 5e)',
        'Les Volcans (Clermont-Ferrand)'
      ] },
      { title: 'Invités en dédicace par les libraires', items: [
        'Tiphaine Corbet, Yves Feltrin, Amos Frappa, Nicole Gonthier, Miles Hyman, Yann Le Bec, Éric Libiot, Michel Montheillet, Aslak Nore, Stanislas Petrosky, Jacky Schwartzmann, Lionel Tran, Teresa Valero'
      ] }
    ],
    authors: authors2026,
    events: [
      { day: '2026-04-03', start: '19:00', kind: 'Soirée', title: 'Annonce des prix du festival',
        note: 'Prix des Lecteurs, Prix Le Point du polar européen, Prix Polar et Justice, Prix Polar en séries, Prix BD, Prix jeunesse, prix des bibliothécaires, Court Polar et concours de nouvelles.' }
    ]
  },
  lumiere: {
    usage: 'jeunesse',
    summary: 'Le palier et la salle Lumière formaient l’espace jeunesse, avec la librairie À Titre d’Aile et le magasin de jeux Archi Chouette. Les dédicaces jeunesse se tenaient au rez-de-chaussée, dans la Grande Librairie.',
    groups: [
      { title: 'Animations en continu', items: [
        'Lectures « ambiance polar » avec Lire et faire lire (3 à 12 ans) : vendredi 14 h – 18 h, samedi et dimanche 10 h – 18 h',
        'Jeux de société polar avec Pro Meeples (dès 8 ans) : vendredi 14 h – 18 h, samedi et dimanche 10 h – 18 h',
        'Jeu d’enquête « Les Animaux de Baker Street » avec Archi Chouette (dès 10 ans) : samedi et dimanche 10 h – 18 h'
      ] }
    ],
    events: [
      { day: '2026-04-05', start: '10:00', end: '12:00', kind: 'Atelier', title: 'Atelier de dessin avec Guillaume Bianco',
        note: 'De 8 à 10 ans, gratuit sur inscription.' }
    ]
  },
  ampere: { usage: 'conferences', summary: conferenceRoom, events: ampere },
  garnier: { usage: 'conferences', summary: conferenceRoom, events: garnier },
  atrium: { usage: 'aucun', summary: 'Le programme 2026 ne mentionne pas d’activité dans cette salle.' },
  agents: { usage: 'aucun', summary: 'Le programme 2026 ne mentionne pas d’activité dans cette salle.' },
  jacquard: { usage: 'aucun', summary: 'Le programme 2026 ne mentionne pas d’activité dans cette salle.' }
};

const formatTime = value => value.replace(/^0/, '').replace(':00', ' h').replace(':', ' h ');

export const formatSlot = event => event.end ? `${formatTime(event.start)} – ${formatTime(event.end)}` : `${formatTime(event.start)}`;

// Rendez-vous d'une salle regroupés par jour, dans l'ordre chronologique.
export function eventsByDay(roomId) {
  const events = [...(palais2026Rooms[roomId]?.events ?? [])]
    .sort((a, b) => a.day.localeCompare(b.day) || a.start.localeCompare(b.start));
  const days = new Map();
  for (const event of events) {
    if (!days.has(event.day)) days.set(event.day, []);
    days.get(event.day).push(event);
  }
  return [...days].map(([day, list]) => ({ day, label: palais2026Days[day] ?? day, events: list }));
}
