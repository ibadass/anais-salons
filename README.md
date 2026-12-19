# Anaïs, aux pays des salons

Application web installable issue du prototype. Elle présente un plan 3D schématique de Montreuil 2026, une recherche d'espaces, une préparation de Quais du Polar à Lyon en 2027, des itinéraires personnels et un aperçu expérimental de plans importés. Les informations sont indicatives et ne remplacent pas les documents officiels.

## Lancer l'application

Avec Node.js 22.13 ou une version ultérieure :

```sh
npm ci
npm run build
npm run preview
```

Ouvre l'adresse affichée dans le terminal. Cette version ne nécessite ni MongoDB ni compte pour enregistrer les données.

Pour développer avec rechargement automatique, lance `npm run dev` et ouvre <http://127.0.0.1:5173/>. Le serveur ne change pas de port si celui-ci est occupé : il affiche une erreur. Les changements de style s'affichent sans recharger la page ; d'autres modifications peuvent la recharger. Arrête le serveur avec `Ctrl+C` dans son terminal. Ce mode ne permet pas de tester le fonctionnement hors ligne.

Les données de cette adresse restent distinctes de celles de `http://127.0.0.1:4177/` ou d'un autre port : elles ne sont pas copiées automatiquement.

Pour exécuter les vérifications :

```sh
npm test
```

Le dossier `dist/` contient le site statique à déployer, y compris le service worker. Il faut publier **tout son contenu** sur une origine HTTPS (ou utiliser localhost en développement), à la racine d'un site ou dans un sous-dossier. Le dépôt GitHub seul n'héberge pas l'application.

## Installation et hors-ligne

Ouvre l'application en ligne et attends le message « Application prête hors ligne » avant de te déconnecter. Le navigateur peut alors proposer l'installation ; sur iOS, utilise le menu Partager puis « Sur l'écran d'accueil ». La prise en charge dépend du navigateur.

La carte, la recherche, l'itinéraire et l'aperçu des fichiers locaux sont disponibles hors connexion après cette préparation. Les liens externes vers le plan 2025 et le programme officiel nécessitent une connexion. Le navigateur peut supprimer les données ou le cache, notamment en cas de manque d'espace ; une connexion sera alors nécessaire pour les recharger. Les mises à jour s'activent lorsque tous les onglets utilisant l'ancienne version sont fermés.

Les itinéraires et la préparation, fichier compris, sont enregistrés dans IndexedDB sur cet appareil. Chaque navigateur possède sa propre copie : il n'y a pas de synchronisation entre personnes ou appareils. Les modifications d'un itinéraire sont reflétées entre onglets récents de la même origine.

La section « Sauvegarder mes données » télécharge les deux itinéraires et la préparation enregistrés, y compris son fichier, au format JSON (25 Mo maximum). Pour les retrouver sur un autre navigateur ou après une perte de données, choisis ce fichier puis restaure-le : cela remplace les données de ce navigateur, y compris la préparation si la sauvegarde n'en contient pas. Ferme les autres onglets de l'application avant la restauration. Les modifications non enregistrées ne sont pas incluses. Le fichier n'est pas chiffré : conserve-le en lieu sûr et supprime les copies dont tu n'as plus besoin.

La fiche Quais du Polar reprend des faits et liens officiels consultés le 10 décembre 2026. La liste d'auteurs y est partielle et provisoire ; le programme, les horaires de dédicaces et les exposants restent à vérifier auprès de l'organisateur. La maquette originale du Palais de la Bourse s'appuie sur les salles permanentes décrites par le Palais et sur le programme du festival 2026 : aucun plan des stands 2026 n'a été trouvé. Elle n'est ni un relevé du bâtiment, ni le plan du festival 2027 : positions, proportions, accès et distances sont simplifiés. Les usages 2026 indiqués ne confirment pas ceux de 2027. Choisis un étage puis une salle dans la liste ou la maquette pour l'ajouter à la journée sélectionnée ; les lieux peuvent aussi être ajoutés directement. L'itinéraire ne calcule aucun trajet ni horaire officiel. La liste reste utilisable sans WebGL.

Les thèmes suivent les saisons météorologiques de l'hémisphère Nord selon la date locale : printemps de mars à mai, été de juin à août, automne de septembre à novembre, hiver de décembre à février. Pour les prévisualiser, ajouter par exemple `?season=spring` à l'adresse ; les autres valeurs sont `summer`, `autumn` et `winter`.

Les données des différentes origines web sont distinctes : `localhost` et `127.0.0.1`, deux ports différents ou une future adresse publique ne partagent pas leurs données.

## Données de l'ancienne version

Sur chaque origine et profil de navigateur déjà utilisés, ferme tous les anciens onglets, puis ouvre la nouvelle version à la même adresse. Les itinéraires existants y sont copiés automatiquement de `localStorage` vers IndexedDB ; la préparation y était déjà enregistrée. Les anciennes copies des itinéraires restent dans `localStorage` par précaution jusqu'à leur effacement via les boutons de l'application. Si la migration échoue, les copies d'origine restent intactes et l'application affiche une erreur.

La nouvelle version ne se connecte plus à MongoDB et n'importe pas les données présentes uniquement dans cette base. Le volume Docker, le compte et `.env.local` restent inchangés. Pour récupérer une donnée uniquement présente dans MongoDB, utilise d'abord l'ancienne version sur l'origine souhaitée et synchronise-la avant la mise à jour. Conserve le volume et `.env.local` si tu souhaites pouvoir accéder de nouveau à ces données ; ne partage pas les identifiants.

## Confidentialité et limites

- Cette version ne comporte pas de connexion protégeant l'accès au site ou aux données du navigateur. Les données ne sont pas chiffrées par l'application : toute personne ayant accès au profil du navigateur peut les lire. N'utilise pas un appareil partagé pour des données sensibles.
- Les boutons d'effacement suppriment respectivement chaque itinéraire ou la préparation dans ce navigateur, pas les copies d'autres navigateurs ni l'ancienne base MongoDB. Il n'y a pas de sauvegarde automatique ; le navigateur peut effacer ses données.
- L'import d'images et de PDF est traité localement, limité à 10 Mo et reste expérimental. Ne charge que des fichiers de confiance ; le rendu dépend des capacités du navigateur et de WebGL.
- Les photos des plans et l'extrait du programme ne sont pas distribués. Le plan 2025 et le programme sont accessibles par leurs liens officiels ; le plan 3D 2026 est schématique, partiel et non affilié au Salon.

Les scripts et bibliothèques nécessaires sont servis depuis l'application, sans CDN à l'exécution. Une politique de sécurité du contenu limite les sources chargées ; ces mesures ne remplacent ni les mises à jour des dépendances ni un audit de sécurité. Pour limiter l'accès à un site hébergé, il faut une protection côté hébergeur : IndexedDB ne protège pas l'URL. En production, configure également HTTPS, `X-Content-Type-Options: nosniff`, une protection contre l'intégration dans des frames (CSP `frame-ancestors`) et des en-têtes de cache adaptés.
