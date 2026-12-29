# Anaïs, aux pays des salons

Application web installable issue du prototype. Elle présente un plan 3D schématique de Montreuil 2026, une recherche d'espaces, une maquette indicative de Quais du Polar à Lyon en 2027, des salons personnels avec itinéraires, favoris et plans annotables, et un aperçu expérimental de plans importés. Les informations sont indicatives et ne remplacent pas les documents officiels.

## Lancer l'application

Avec Node.js 22.13 ou une version ultérieure :

```sh
npm ci
npm start
```

La première commande installe les dépendances ; ensuite, `npm start` suffit pour lancer l'application et ouvrir le navigateur sur <http://127.0.0.1:5173/>. Arrête le serveur avec `Ctrl+C` dans son terminal.

Pour tester la version construite et le mode hors ligne :

```sh
npm run build
npm run preview
```

Ouvre l'adresse affichée dans le terminal. L'application ne nécessite ni MongoDB ni compte pour enregistrer les données.

Pour développer avec rechargement automatique, lance `npm run dev` et ouvre <http://127.0.0.1:5173/>. Le serveur ne change pas de port si celui-ci est occupé : il affiche une erreur. Les changements de style s'affichent sans recharger la page ; d'autres modifications peuvent la recharger. Arrête le serveur avec `Ctrl+C` dans son terminal. Ce mode ne permet pas de tester le fonctionnement hors ligne.

Les données de cette adresse restent distinctes de celles de `http://127.0.0.1:4177/` ou d'un autre port : elles ne sont pas copiées automatiquement.

## Comptes et synchronisation (serveur local)

Seules deux personnes peuvent se connecter : `admin` et `anaïs` (« anais » est accepté). Elles ont les mêmes droits et **partagent les mêmes données** : ce que l'une enregistre apparaît chez l'autre. Il n'existe aucune inscription. Cette partie demande Docker et n'est active que sur <http://127.0.0.1:4177/>.

```sh
npm run local:setup   # crée .env.local (mots de passe MongoDB), une seule fois
npm run local:start   # construit et lance MongoDB + l'application sur 127.0.0.1:4177
npm run local:users   # crée les comptes manquants et affiche leurs mots de passe générés
```

Les mots de passe ne s'affichent qu'une fois et ne sont pas récupérables : conserve-les. Pour en générer un nouveau : `npm run local:users -- --reset admin` (ou `--reset anaïs`). Cinq échecs de connexion bloquent le compte concerné pendant quinze minutes, sans bloquer l'autre.

Fonctionnement : les données restent d'abord enregistrées sur l'appareil (l'application marche hors connexion), puis une sauvegarde unique est synchronisée avec le serveur après chaque modification, au retour sur l'onglet et chaque minute. Les plans y sont inclus (25 Mo au total, comme la sauvegarde). Si les deux côtés ont changé, ou si un appareil contenant déjà des données se connecte pour la première fois, l'application montre un résumé des deux versions et demande laquelle garder ; refuser ne modifie rien. « Se déconnecter » envoie les dernières modifications, puis efface les données de cet appareil. Hors connexion, une personne déjà connectée sur l'appareil garde l'accès à ses données locales ; la session serveur dure huit heures.

Limites : l'accès est limité à `127.0.0.1` et `localhost` (liste d'hôtes du serveur) et sans HTTPS ; pour l'héberger ailleurs, il faudra HTTPS, cookie `Secure` et un nom de domaine autorisé. Les données du serveur sont dans la base MongoDB (GridFS) du volume Docker et ne sont pas chiffrées.

Pour exécuter les vérifications :

```sh
npm test
```

Le dossier `dist/` contient le site statique à déployer, y compris le service worker. Il faut publier **tout son contenu** sur une origine HTTPS (ou utiliser localhost en développement), à la racine d'un site ou dans un sous-dossier.

## Version en ligne

L'application est publiée sur <https://ibadass.github.io/anais-salons/>, accessible depuis n'importe quel appareil. Chaque push sur `main` lance le workflow `.github/workflows/pages.yml` : il installe les dépendances, exécute `npm test` (qui construit `dist/`) et publie le résultat sur GitHub Pages. Le site est public, mais les données restent dans le navigateur de chaque appareil : les comptes et la synchronisation n'existent qu'avec le serveur local. Pour passer d'un appareil à l'autre, utilise la sauvegarde.

## Installation et hors-ligne

Ouvre l'application en ligne et attends le message « Application prête hors ligne » avant de te déconnecter. Le navigateur peut alors proposer l'installation ; sur iOS, utilise le menu Partager puis « Sur l'écran d'accueil ». La prise en charge dépend du navigateur.

La carte, la recherche, l'itinéraire et l'aperçu des fichiers locaux sont disponibles hors connexion après cette préparation. Les liens externes vers le plan 2025 et le programme officiel nécessitent une connexion. Le navigateur peut supprimer les données ou le cache, notamment en cas de manque d'espace ; une connexion sera alors nécessaire pour les recharger. Les mises à jour s'activent lorsque tous les onglets utilisant l'ancienne version sont fermés.

Les itinéraires, favoris, salons personnels, repères et plans (fichiers compris) sont enregistrés dans IndexedDB sur cet appareil. Chaque navigateur possède sa propre copie : il n'y a pas de synchronisation entre personnes ou appareils. Les modifications d'un itinéraire sont reflétées entre onglets récents de la même origine.

### Préparer ses salons

- **Mes salons** : en plus de Montreuil 2026 et de Quais du Polar 2027, tu peux créer jusqu'à 30 salons personnels (nom, lieu, dates de début et de fin de 31 jours au plus, site officiel, plan facultatif). Chacun a son propre itinéraire, ses favoris et ses repères, et apparaît dans le menu. Supprimer un salon efface aussi son itinéraire, ses favoris, son plan et ses repères.
- **Sélection de salons** : ajoute en une fois sept événements français dans « Mes salons ». Les dates et liens officiels ont été relevés le 29 décembre 2026 ; ils ne sont pas actualisés automatiquement et doivent être vérifiés. Les salons existants ne sont pas écrasés et les doublons reconnus ne sont pas ajoutés. Il faut assez de place pour tous les nouveaux salons, dans la limite de 30.
- **Favoris et notes** : depuis la fiche d'un espace de Montreuil, la liste des salles du Palais, un repère de plan personnel ou le formulaire « Mes favoris », garde un lieu à voir avec une courte note, puis ajoute-le à une journée. Les espaces favoris (★) et ceux de la journée affichée (📍) sont signalés dans les listes et, pour Montreuil et le Palais, sur la maquette 3D.
- **Journée** : chaque étape peut être modifiée (intitulé, lieu, heure, durée, note) et la journée peut s'afficher dans « Mon ordre » ou par ordre chronologique. Un chevauchement n'est signalé que si les deux étapes ont une heure et une durée ; il ne bloque rien. Les étapes sans heure restent utilisables.
- **Événements de programme** : saisis toi-même un événement avec titre, lieu, horaires, note, lien source et date de vérification. L'application ne reprend aucun programme officiel ; une information sans date de vérification est présentée comme non confirmée.
- **Plan personnel** : l'image ou le PDF d'un salon personnel s'affiche en 2D et tu y places à la main des repères nommés (au toucher ou en saisissant des pourcentages). Un repère peut être mis en favori et ajouté à une journée ; depuis l'étape, « Voir » l'affiche sur la bonne page. Tu restes responsable de vérifier le plan, son édition et tes droits d'utilisation. L'aperçu 3D reste expérimental, séparé et non enregistré.
- **Imprimer ou partager** : « Imprimer la journée » prépare une liste lisible sans carte ni connexion. « Préparer un texte à partager » affiche un texte modifiable de la seule journée choisie (notes exclues par défaut) à copier ou partager : rien n'est envoyé automatiquement. Les informations manquantes ne sont pas inventées.
- **Interface** : l'accueil « Mes salons » donne accès aux salons intégrés et personnels. Les plans 3D, informations complémentaires et actions moins fréquentes se déplient à la demande. Pour créer un salon ou restaurer une sauvegarde, ouvre le volet correspondant.
- **Plans officiels** : le plan 3D de Montreuil 2026 ne couvre qu'une partie des espaces ; les liens vers les deux plans officiels donnent accès à la liste complète des exposants. Pour Montreuil 2025, seul le plan officiel est proposé. Les salons de la sélection n'incluent pas de plan des stands.

La section « Sauvegarder mes données » télécharge au format JSON (25 Mo maximum) les deux itinéraires intégrés, leurs favoris, les salons personnels avec leurs étapes, favoris, repères et plan. Pour les retrouver sur un autre navigateur ou après une perte de données, choisis ce fichier puis restaure-le : un résumé du fichier et des données actuelles qui seront remplacées s'affiche, et tu peux annuler. La restauration remplace toutes les données de ce navigateur. Ferme les autres onglets de l'application avant la restauration. Les modifications non enregistrées ne sont pas incluses. Les sauvegardes de la version précédente restent lisibles : leur préparation devient un salon personnel. Le fichier n'est pas chiffré : conserve-le en lieu sûr et supprime les copies dont tu n'as plus besoin. Après une dizaine de modifications, ou deux semaines avec des modifications non sauvegardées, un rappel s'affiche ; il peut être reporté d'une semaine. Une sauvegarde chiffrée, la synchronisation entre appareils, les rappels système et le calcul de trajet ne sont pas disponibles.

La fiche Quais du Polar reprend des faits et liens officiels ; chaque salle du Palais affiche également des informations pratiques et leurs sources consultées le 29 décembre 2026. La liste d'auteurs y est partielle et provisoire ; le programme, les horaires de dédicaces et les exposants restent à vérifier auprès de l'organisateur. La maquette originale du Palais de la Bourse s'appuie sur les salles permanentes décrites par le Palais et sur le programme du festival 2026 : aucun plan des stands 2026 n'a été trouvé. Elle n'est ni un relevé du bâtiment, ni le plan du festival 2027 : positions, proportions, accès et distances sont simplifiés. Les usages 2026 indiqués ne confirment pas ceux de 2027. Choisis un étage puis une salle dans la liste ou la maquette pour l'ajouter à la journée sélectionnée ; les lieux peuvent aussi être ajoutés directement. L'itinéraire ne calcule aucun trajet ni horaire officiel. La liste reste utilisable sans WebGL.

Les thèmes suivent les saisons météorologiques de l'hémisphère Nord selon la date locale : printemps de mars à mai, été de juin à août, automne de septembre à novembre, hiver de décembre à février. Pour les prévisualiser, ajouter par exemple `?season=spring` à l'adresse ; les autres valeurs sont `summer`, `autumn` et `winter`.

Les données des différentes origines web sont distinctes : `localhost` et `127.0.0.1`, deux ports différents ou une future adresse publique ne partagent pas leurs données.

## Données de l'ancienne version

Sur chaque origine et profil de navigateur déjà utilisés, ferme tous les anciens onglets, puis ouvre la nouvelle version à la même adresse. Les itinéraires existants y sont copiés automatiquement de `localStorage` vers IndexedDB. L'ancienne « préparation » (un seul salon, avec son fichier) devient automatiquement un salon personnel au premier lancement de la nouvelle version, puis sa copie d'origine est supprimée ; si l'année seule avait été enregistrée, les dates sont à compléter avec « Modifier ce salon ». Les anciennes copies des itinéraires restent dans `localStorage` par précaution jusqu'à leur effacement via les boutons de l'application. Si la migration échoue, les copies d'origine restent intactes et l'application affiche une erreur.

Le serveur local (voir « Comptes et synchronisation ») se reconnecte à MongoDB, mais n'importe pas les anciennes données des collections `states` : elles restent dans la base, inutilisées. Pour les récupérer, utilise d'abord l'ancienne version sur l'origine souhaitée et synchronise-la avant la mise à jour, puis restaure ou saisis-les dans la nouvelle. Conserve le volume Docker et `.env.local` ; ne partage pas les identifiants.

## Confidentialité et limites

- Sans le serveur local (`npm start`, `npm run preview`), l'application ne comporte aucune connexion protégeant l'accès au site ou aux données du navigateur. Avec le serveur local, la connexion protège l'accès aux données du serveur, mais pas celles déjà enregistrées dans le navigateur d'un appareil tant que la personne n'est pas déconnectée. Les données ne sont pas chiffrées par l'application : toute personne ayant accès au profil du navigateur peut les lire. N'utilise pas un appareil partagé pour des données sensibles.
- Les boutons d'effacement suppriment l'itinéraire concerné ou un salon personnel (avec son plan et ses repères) dans ce navigateur, pas les copies d'autres navigateurs ni l'ancienne base MongoDB. Il n'y a pas de sauvegarde automatique ; le navigateur peut effacer ses données.
- Les plans personnels et les imports d'images et de PDF sont traités localement, limités à 10 Mo, et l'aperçu 3D reste expérimental. Ne charge que des fichiers de confiance ; le rendu dépend des capacités du navigateur et de WebGL.
- Les photos des plans et l'extrait du programme ne sont pas distribués. Le plan 2025 et le programme sont accessibles par leurs liens officiels ; le plan 3D 2026 est schématique, partiel et non affilié au Salon.

Les scripts et bibliothèques nécessaires sont servis depuis l'application, sans CDN à l'exécution. Une politique de sécurité du contenu limite les sources chargées ; ces mesures ne remplacent ni les mises à jour des dépendances ni un audit de sécurité. Pour limiter l'accès à un site hébergé, il faut une protection côté hébergeur : IndexedDB ne protège pas l'URL. En production, configure également HTTPS, `X-Content-Type-Options: nosniff`, une protection contre l'intégration dans des frames (CSP `frame-ancestors`) et des en-têtes de cache adaptés.
