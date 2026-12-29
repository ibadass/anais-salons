# Pistes d'améliorations fonctionnelles

Ce document suit l'avancement des propositions. Les propositions 1 à 8 sont implémentées dans leur périmètre local et hors ligne ; ce qui reste volontairement hors périmètre est indiqué pour chacune. La section « Reste à discuter » liste les pistes non retenues pour l'instant.

## Ma compréhension de l'application

Anaïs aide une personne à préparer sa visite d'un salon, puis à retrouver ses repères sur place, notamment depuis son téléphone et sans connexion. Elle permet de consulter des plans ou maquettes indicatifs, de rechercher certains espaces, d'organiser des étapes par jour, de garder des favoris, de préparer plusieurs salons personnels (avec un plan annotable) et de sauvegarder le tout. Les données personnelles restent dans le navigateur ; une sauvegarde manuelle permet de les transférer ou de les conserver.

L'application sert d'aide personnelle à la visite : elle ne remplace ni les informations officielles, ni un plan fiable pour la circulation ou l'accessibilité.

## État actuel

- Montreuil 2026 dispose d'un plan 3D schématique, d'une recherche d'espaces, de favoris et d'un itinéraire par jour. Pour 2025, un lien mène au plan officiel en ligne.
- Quais du Polar 2027 propose des lieux, une maquette indicative du Palais de la Bourse, des favoris et un itinéraire personnel. Son programme et les emplacements restent à vérifier.
- Jusqu'à 30 salons personnels peuvent être créés (nom, lieu, dates, site officiel, plan facultatif). Chacun a son itinéraire, ses favoris et ses repères. L'ancienne préparation unique est reprise automatiquement comme premier salon personnel.
- Les étapes se modifient (heure, durée, note, lieu, source), s'affichent dans l'ordre choisi ou chronologique, et les chevauchements connus sont signalés sans rien bloquer.
- Une journée s'imprime ou se partage sous forme de texte relu et choisi par la personne.
- La sauvegarde et la restauration couvrent les itinéraires, favoris, salons personnels, repères et plans. Elles sont manuelles, un résumé précède toute restauration, un rappel apparaît après des modifications non sauvegardées, et le fichier n'est pas chiffré.
- Les sauvegardes de la version précédente restent restaurables.
- Les aperçus 3D de plans importés restent expérimentaux, séparés et non enregistrés.

## Propositions prioritaires

### 1. Un carnet pour chaque salon — ✅ implémenté

**Besoin :** préparer plusieurs événements sans écraser sa préparation précédente.

**Proposition :** créer, modifier et retrouver plusieurs salons personnels, avec nom, lieu, dates et lien officiel. Chaque salon possède son propre itinéraire. Le plan reste facultatif.

**Résultat attendu :** on peut passer d'un salon à l'autre, ajouter des étapes à chacun et les retrouver après fermeture de l'application. La préparation existante est conservée lors de l'évolution et les nouveaux salons sont inclus dans la sauvegarde.

**Réalisé :** section « Mes salons » et entrées dans le menu, page dédiée par salon, modification et suppression, migration automatique de la préparation (fichier compris), inclusion dans la sauvegarde. Les étapes dont la date sort des nouvelles dates d'un salon sont conservées et restent accessibles.

**Priorité :** haute. **Effort estimé :** moyen à important.

### 2. Favoris et notes personnelles — ✅ implémenté

**Besoin :** garder sous la main ce qui intéresse sans décider immédiatement d'un horaire.

**Proposition :** enregistrer des lieux, stands ou étapes personnelles en favoris, avec une courte note facultative. Les retrouver dans une liste par salon et les ajouter ensuite à une journée.

**Résultat attendu :** une personne peut marquer un lieu à voir, noter « demander le programme » et l'ajouter plus tard à son itinéraire. Les favoris et notes restent disponibles hors ligne et dans la sauvegarde.

**Réalisé :** favoris depuis la fiche d'un espace de Montreuil, les salles du Palais, les repères d'un plan personnel ou un formulaire libre ; note de 200 caractères ; liste par salon avec « Ajouter à ma journée », « Voir » et « Retirer » ; inclus dans la sauvegarde.

**Priorité :** haute. **Effort estimé :** moyen.

### 3. Une journée plus facile à organiser — ✅ implémenté

**Besoin :** transformer une liste de choses à voir en programme personnel lisible.

**Proposition :** permettre de modifier une étape existante, lui associer une heure et une durée facultatives, puis afficher la journée dans une vue chronologique ou une liste ordonnée. Signaler les chevauchements lorsque les heures et durées sont connues, sans bloquer l'enregistrement.

**Résultat attendu :** modifier l'heure ou la note d'une étape ne nécessite pas de la supprimer ; un chevauchement connu est visible, et une étape sans horaire reste utilisable.

**Réalisé :** bouton « Modifier » sur chaque étape (intitulé, lieu, heure, durée de 1 à 1440 minutes, note), affichage « Mon ordre » ou « Chronologique » (étapes sans heure à la suite), avertissement de chevauchement seulement si les deux étapes ont heure et durée.

**Priorité :** haute. **Effort estimé :** moyen.

### 4. Repères simples sur le plan — ✅ implémenté

**Besoin :** retrouver rapidement les lieux choisis en arrivant sur place.

**Proposition :** distinguer visuellement les favoris et les étapes du jour sur les plans interactifs existants. Depuis une étape liée à un espace, proposer d'afficher ce dernier et son niveau. Garder une liste utilisable lorsque la 3D n'est pas disponible.

**Résultat attendu :** depuis une étape associée à un espace connu, on accède à son niveau et à sa fiche ; les étapes libres, sans position connue, restent dans la liste sans emplacement inventé.

**Réalisé :** ★ (favori) et 📍 (étape de la journée affichée) dans les listes et sur les volumes 3D de Montreuil et du Palais, y compris sans WebGL puisque les listes les portent aussi, avec libellés accessibles (pas seulement des couleurs) ; « Voir » ouvre l'espace, son niveau et sa fiche (Montreuil, Palais) ou le repère sur la bonne page du plan personnel. Les étapes libres n'ont pas de bouton « Voir ».

**Priorité :** haute. **Effort estimé :** moyen.

## Propositions complémentaires

### 5. Programme personnel et sources — ✅ implémenté

**Besoin :** préparer rencontres, dédicaces ou conférences sans confondre ses notes avec un programme officiel.

**Proposition :** saisir manuellement un événement avec titre, lieu, date, horaires, note et lien source facultatif. Afficher clairement les informations saisies par la personne et la date de vérification des informations reprises d'une source officielle.

**Résultat attendu :** un événement personnel peut être ajouté à une journée ; une information non confirmée est présentée comme telle. L'import automatique d'un programme officiel n'est pas supposé disponible et demanderait une source autorisée et exploitable.

**Réalisé :** type « Événement de programme » avec lieu, heure, durée, note, lien source (http/https) et date de vérification. L'étape affiche « Saisi par toi » et soit « Vérifié le … » soit « Non confirmé : date de vérification non renseignée ». Aucun import automatique.

**Priorité :** moyenne. **Effort estimé :** moyen.

### 6. Plan personnel annotable — ✅ implémenté (consultation 2D)

**Besoin :** utiliser un plan fourni par l'organisateur sans attendre une modélisation 3D.

**Proposition :** conserver l'image ou le PDF d'un salon personnel et permettre d'y placer manuellement des repères nommés sur une page choisie. Proposer d'abord une consultation 2D ; garder l'aperçu 3D expérimental séparé.

**Résultat attendu :** un repère reste au bon endroit après réouverture et peut être associé à une étape. La personne reste responsable de vérifier le plan, son édition et ses droits d'utilisation.

**Réalisé :** plan image ou PDF (10 Mo maximum) conservé dans le navigateur, choix de la page, repères placés au toucher ou par pourcentages (alternative au clavier), enregistrés en proportion de la page, modifiables, retirables, associables à une étape ou à un favori, inclus dans la sauvegarde. L'aperçu 3D expérimental est dans une section séparée et n'enregistre rien.

**Priorité :** moyenne. **Effort estimé :** important.

### 7. Liste de visite et impression — ✅ implémenté

**Besoin :** emporter ses repères même si le téléphone n'est plus utilisable.

**Proposition :** générer une version imprimable d'une journée, avec étapes, horaires connus, notes et références utiles. Proposer aussi le partage d'un texte choisi explicitement, sans inclure automatiquement l'ensemble des données personnelles.

**Résultat attendu :** la liste imprimée reste lisible sans carte ni connexion ; les informations manquantes ne sont pas inventées.

**Réalisé :** « Imprimer la journée » (mise en page dédiée, seule la liste s'imprime) et « Préparer un texte à partager » (texte d'une seule journée, modifiable, notes exclues par défaut, copie ou partage natif si disponible). Les étapes sans heure indiquent « Heure non précisée ».

**Priorité :** moyenne. **Effort estimé :** faible à moyen.

### 8. Sauvegarde plus rassurante — ✅ implémenté (hors chiffrement)

**Besoin :** éviter de perdre sa préparation ou de remplacer des données par erreur.

**Proposition :** rappeler occasionnellement de faire une sauvegarde après des modifications, et afficher un résumé du contenu d'un fichier avant confirmation de la restauration. Envisager plus tard une sauvegarde chiffrée, sans la présenter comme acquise.

**Résultat attendu :** avant de remplacer ses données, la personne voit les salons et éléments concernés et peut annuler. Le fonctionnement reste manuel et local ; aucun compte ni synchronisation ne sont ajoutés par défaut.

**Réalisé :** bandeau de rappel après une dizaine de modifications ou deux semaines avec des modifications non sauvegardées (reportable d'une semaine, remis à zéro par une sauvegarde ou une restauration) ; avant restauration, résumé du fichier et des données actuelles qui seront remplacées, avec annulation sans rien modifier. La sauvegarde chiffrée n'est pas implémentée et n'est pas présentée comme acquise.

**Priorité :** moyenne. **Effort estimé :** moyen.

## Ordre suggéré

1. **Socle personnel :** plusieurs salons, migration des données existantes et sauvegarde compatible. ✅
2. **Préparation :** favoris, notes et édition des étapes. ✅
3. **Sur place :** repères sur les plans existants et liste imprimable. ✅
4. **Ensuite :** événements personnels, annotations de plans et amélioration de la restauration. ✅

Cet ordre privilégie un usage complet sans connexion. Une synchronisation par serveur local a ensuite été ajoutée pour deux comptes, avec résolution manuelle des conflits ; elle n'est pas disponible sur GitHub Pages. Les rappels système et le calcul de trajet demanderaient des choix supplémentaires sur les permissions et la fiabilité des données de circulation.

## Reste à discuter

- Sauvegarde chiffrée (choix du mécanisme et de la gestion du mot de passe).
- Synchronisation accessible à distance : non implémentée ; le serveur existant est limité à la machine locale.
- Rappels système, calcul de trajet : non commencés.
- Import d'un programme officiel : dépend d'une source autorisée et exploitable.
- Transformer un plan personnel en salon 3D consultable : l'aperçu reste expérimental.
