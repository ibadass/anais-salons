# Anaïs, aux pays des salons du livre

Application web installable issue du prototype. Elle présente un plan 3D schématique de Montreuil 2026, une recherche d'espaces, un itinéraire local et un aperçu expérimental de plans importés. Les informations sont indicatives et ne remplacent pas les documents officiels.

## Démarrer

Avec Node.js 22.13 ou une version ultérieure :

```sh
npm ci
npm run dev
```

Le serveur de développement affiche l'application mais n'active pas le mode hors ligne. Pour construire et vérifier la version distribuable :

```sh
npm test
npm run preview
```

Le dossier `dist/` contient le site statique à déployer, y compris le service worker. Il faut publier **tout son contenu** sur une origine HTTPS (ou utiliser localhost en développement), à la racine d'un site ou dans un sous-dossier. Le dépôt GitHub seul n'héberge pas l'application.

## Installation et hors-ligne

Ouvre l'application en ligne et attends le message « Application prête hors ligne » avant de te déconnecter. Le navigateur peut alors proposer l'installation ; sur iOS, utilise le menu Partager puis « Sur l'écran d'accueil ». La prise en charge dépend du navigateur.

La carte, la recherche, l'itinéraire et l'aperçu des fichiers locaux sont disponibles hors connexion après cette préparation. Les liens externes vers le plan 2025 et le programme officiel nécessitent une connexion. Le navigateur peut supprimer les données ou le cache, notamment en cas de manque d'espace ; une connexion sera alors nécessaire pour les recharger. Les mises à jour s'activent lorsque tous les onglets utilisant l'ancienne version sont fermés.

## Confidentialité et limites

- Aucun compte ni serveur de données : l'itinéraire, une préparation et son fichier éventuel restent dans le stockage de ce navigateur, sans synchronisation ni sauvegarde. Ils ne sont pas chiffrés par l'application et sont accessibles à toute personne utilisant ce profil de navigateur. Évite les appareils partagés.
- Les boutons d'effacement suppriment respectivement l'itinéraire et la préparation enregistrés ; les réglages du navigateur permettent également d'effacer les données du site. La suppression des données ou du cache peut aussi désinstaller le mode hors ligne.
- L'import d'images et de PDF est traité localement, limité à 10 Mo et reste expérimental. Ne charge que des fichiers de confiance ; le rendu dépend des capacités du navigateur et de WebGL.
- Les photos des plans et l'extrait du programme ne sont pas distribués. Le plan 2025 et le programme sont accessibles par leurs liens officiels ; le plan 3D 2026 est schématique, partiel et non affilié au Salon.

Les scripts et bibliothèques nécessaires sont servis depuis l'application, sans CDN à l'exécution. Une politique de sécurité du contenu limite les sources chargées ; elle ne remplace ni les mises à jour des dépendances ni un audit de sécurité. En production, configure également sur l'hébergeur HTTPS, `X-Content-Type-Options: nosniff`, une protection contre l'intégration dans des frames (CSP `frame-ancestors`) et des en-têtes de cache adaptés : `sw.js` et `index.html` doivent être revalidés, contrairement aux fichiers versionnés de `assets/`.
