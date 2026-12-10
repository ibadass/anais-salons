# Anaïs, aux pays des salons du livre

Application web installable issue du prototype. Elle présente un plan 3D schématique de Montreuil 2026, une recherche d'espaces, une préparation de Quais du Polar à Lyon en 2027, des itinéraires personnels et un aperçu expérimental de plans importés. Les informations sont indicatives et ne remplacent pas les documents officiels.

## Test local avec MongoDB

Avec Docker Desktop démarré, Docker Compose et Node.js 22.13 ou une version ultérieure :

```sh
npm run local:start
```

Ouvre ensuite <http://127.0.0.1:4177/> et attends les messages indiquant que le mode hors ligne et la synchronisation sont prêts. Cette commande construit l'application et démarre MongoDB et son API locale. Le premier lancement télécharge les images Docker et peut prendre plusieurs minutes.

Pour arrêter les conteneurs sans supprimer la base :

```sh
npm run local:stop
```

Les données MongoDB restent dans un volume Docker. Les identifiants sont générés dans `.env.local`, ignoré par Git : conserve ce fichier, car il est nécessaire pour réutiliser le volume existant. Ne le partage pas et ne l'utilise pas en production.

Si le volume a été créé avant l'ajout de Lyon, le script d'initialisation ne se relance pas automatiquement. Avec la configuration MongoDB d'origine de ce projet, étends une fois le validateur sans modifier les documents existants :

```sh
docker compose --env-file .env.local exec -T mongo sh -c 'mongosh --quiet --username "$MONGO_INITDB_ROOT_USERNAME" --password "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin anais_salons --eval '\''printjson(db.runCommand({collMod:"states",validator:{$jsonSchema:{bsonType:"object",required:["_id","revision","value","updatedAt"],properties:{_id:{enum:["itinerary","draft","lyon-itinerary"]},revision:{bsonType:"string",maxLength:64},value:{bsonType:["array","object","null"]},updatedAt:{bsonType:"date"}}}},validationLevel:"strict",validationAction:"error"}))'\'''
```

Cette commande remplace le validateur ; ne l'utilise pas si tu l'as personnalisé sans avoir d'abord adapté la migration.

L'API est accessible uniquement sur `127.0.0.1:4177` ; MongoDB écoute uniquement sur `127.0.0.1:27017` et n'est pas accessible depuis le réseau. Les autres programmes locaux peuvent tenter de s'y connecter : conserve les identifiants confidentiels. Pour utiliser le MCP de l'extension MongoDB pour VS Code, connecte l'extension à `mongodb://anais_app@127.0.0.1:27017/anais_salons?authSource=anais_salons` et saisis le mot de passe `MONGO_APP_PASSWORD` du fichier `.env.local` dans l'invite de l'extension, sans le copier dans le dépôt. Le serveur MCP utilise la connexion active de l'extension. L'application utilise une connexion MongoDB réutilisée et les paramètres de pool par défaut. Pour suivre l'état et les connexions pendant les tests :

```sh
docker compose --env-file .env.local ps
docker compose --env-file .env.local logs app
docker compose --env-file .env.local exec mongo sh -c 'mongosh --quiet --username "$MONGO_INITDB_ROOT_USERNAME" --password "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin --eval "printjson(db.serverStatus().connections)"'
```

## Développement sans MongoDB

Avec Node.js 22.13 ou une version ultérieure :

```sh
npm ci
npm run dev
```

Le serveur de développement affiche l'application mais n'active ni le mode hors ligne ni la synchronisation MongoDB. Pour construire et vérifier la version distribuable :

```sh
npm test
npm run preview
```

Le dossier `dist/` contient le site statique à déployer, y compris le service worker. Il faut publier **tout son contenu** sur une origine HTTPS (ou utiliser localhost en développement), à la racine d'un site ou dans un sous-dossier. Le dépôt GitHub seul n'héberge pas l'application.

## Installation et hors-ligne

Ouvre l'application en ligne et attends le message « Application prête hors ligne » avant de te déconnecter. Le navigateur peut alors proposer l'installation ; sur iOS, utilise le menu Partager puis « Sur l'écran d'accueil ». La prise en charge dépend du navigateur.

La carte, la recherche, l'itinéraire et l'aperçu des fichiers locaux sont disponibles hors connexion après cette préparation. Les liens externes vers le plan 2025 et le programme officiel nécessitent une connexion. Le navigateur peut supprimer les données ou le cache, notamment en cas de manque d'espace ; une connexion sera alors nécessaire pour les recharger. Les mises à jour s'activent lorsque tous les onglets utilisant l'ancienne version sont fermés.

Sur l'adresse locale indiquée ci-dessus, la synchronisation MongoDB demande le compte unique `anaïs`. Pour créer ce compte une seule fois après le démarrage de MongoDB, lance `node --env-file=.env.local scripts/create-user.js` dans un terminal privé ; le mot de passe généré y est affiché une seule fois et seul son hachage scrypt salé est stocké dans MongoDB. La commande refuse de remplacer un compte existant. Ne partage pas la sortie du terminal ni `.env.local`. Une session expire après huit heures ou au redémarrage du serveur ; cinq échecs de connexion bloquent temporairement les tentatives.

Les itinéraires de Montreuil et Lyon et la préparation, fichier compris, sont synchronisés séparément avec MongoDB après connexion. Si l'API est indisponible ou si tu es déconnecté, les modifications restent enregistrées dans le navigateur et la synchronisation est réessayée automatiquement. En cas de modifications concurrentes d'un même itinéraire ou de la préparation, la dernière synchronisation remplace la précédente. Une préparation en cours de saisie n'est pas écrasée par une mise à jour distante. Les navigateurs sans prise en charge des verrous entre onglets conservent les données localement mais ne synchronisent pas.

La fiche Quais du Polar reprend des faits et liens officiels consultés le 10 décembre 2026. La liste d'auteurs y est partielle et provisoire ; le programme, les horaires de dédicaces et les exposants restent à vérifier auprès de l'organisateur. La maquette originale du Palais de la Bourse s'appuie sur les salles permanentes décrites par le Palais et sur le programme du festival 2026 : aucun plan des stands 2026 n'a été trouvé. Elle n'est ni un relevé du bâtiment, ni le plan du festival 2027 : positions, proportions, accès et distances sont simplifiés. Les usages 2026 indiqués ne confirment pas ceux de 2027. Choisis un étage puis une salle dans la liste ou la maquette pour l'ajouter à la journée sélectionnée ; les lieux peuvent aussi être ajoutés directement. L'itinéraire ne calcule aucun trajet ni horaire officiel. La liste reste utilisable sans WebGL.

Les thèmes suivent les saisons météorologiques de l'hémisphère Nord selon la date locale : printemps de mars à mai, été de juin à août, automne de septembre à novembre, hiver de décembre à février. Pour les prévisualiser, ajouter par exemple `?season=spring` à l'adresse ; les autres valeurs sont `summer`, `autumn` et `winter`.

Les données des différentes origines web sont distinctes : celles du prototype ouvert depuis un fichier ou d'un autre port ne sont pas automatiquement transférées. Sur une autre adresse que `http://127.0.0.1:4177` ou `http://localhost:4177`, la synchronisation est désactivée.

## Confidentialité et limites

- La connexion protège uniquement l'API locale : les données et fichiers déjà conservés dans le navigateur restent lisibles sur l'appareil après déconnexion. Les autres programmes locaux ayant les identifiants MongoDB ont accès à la base. Le navigateur et le volume Docker ne sont pas chiffrés par l'application. Cette configuration est réservée aux tests sur un ordinateur de confiance ; elle ne convient ni à une exposition publique ni à la production.
- Les boutons d'effacement suppriment respectivement chaque itinéraire ou la préparation dans le navigateur et transmettent l'effacement à MongoDB lors de la prochaine synchronisation. Effacer uniquement les données du site dans le navigateur ne supprime pas la copie MongoDB. Il n'y a pas de sauvegarde automatique.
- L'import d'images et de PDF est traité localement, limité à 10 Mo et reste expérimental. Ne charge que des fichiers de confiance ; le rendu dépend des capacités du navigateur et de WebGL.
- Les photos des plans et l'extrait du programme ne sont pas distribués. Le plan 2025 et le programme sont accessibles par leurs liens officiels ; le plan 3D 2026 est schématique, partiel et non affilié au Salon.

Les scripts et bibliothèques nécessaires sont servis depuis l'application, sans CDN à l'exécution. L'API locale vérifie l'origine et l'hôte des requêtes, et MongoDB utilise un compte applicatif limité à sa base. Une politique de sécurité du contenu limite les sources chargées ; ces mesures ne remplacent ni les mises à jour des dépendances ni un audit de sécurité. En production, il faudrait notamment une authentification, une isolation par utilisateur et une conception adaptée des sauvegardes et du stockage des fichiers, puis configurer HTTPS, `X-Content-Type-Options: nosniff`, une protection contre l'intégration dans des frames (CSP `frame-ancestors`) et des en-têtes de cache adaptés.
