# Portail Cayenne de Paris — suivi d’intégration du 9 décembre 2026

Ce document distingue **la fonctionnalité installée**, **la vérification effectuée**, et **les raccordements encore nécessaires**. Un raccourci vers une application ne constitue jamais une autorisation d’accès à ses données.

## 1. Autorisations

**En place :**
- authentification personnelle des membres pour les présences ;
- code du Bureau principal et droits distincts du Bureau des jeunes ;
- contrôle nominatif de l’application autonome Caisse / Jour J (projet séparé).

**Reste à faire :** créer et déployer une autorité de droits commune, puis installer un contrôle **côté serveur** dans chacune des applications : trésorerie, quittances, contrats, séjours, caisses, suivi des jeunes. Un formulaire unique n’est pas une garantie tant que les autres serveurs ne l’appliquent pas. Ne pas supprimer ni élargir les partages existants par automatisme.

## 2. Regroupement des applications

**En place :**
- accueil GitHub Pages commun, page membre et page Bureau ;
- raccourcis membres vers présences, agapes, dashboard et réservation ;
- raccourcis Bureau vers présences, agapes, Bureau des jeunes, 1er en ville, finances et locatif ;
- **registre privé INTEGRATIONS_CAYENNE** recensant 11 références ; le classeur Présences conserve uniquement son pointeur technique ;
- onglet **Pilotage des applications** dans l’espace Bureau : contrôle en lecture des classeurs configurés, de leurs onglets et de quelques indicateurs non nominatifs.

**Reste à faire :** raccorder l’URL privée du déploiement autonome Caisse / Jour J et le raccourci Comptabilité à chaque coffre d’appareil ; centraliser le stockage des raccourcis sans affaiblir les contrôles d’accès.

## 3. Listing, Contacts, Présences et 1er en ville

**En place :**
- liaison Listing ↔ Contacts et Jeunes ↔ Publipostage déjà présentes dans leurs classeurs ;
- contrôle des fiches de suivi Jeunes dans la source ;
- rapprochement consultatif **Listing 2026 → Présences** depuis « Pilotage des applications ».

**Constat du 9 décembre 2026, lecture sans écriture :** 34 fiches actives de Paris (Sociétaire/Aspirant/Compagnon) dans le périmètre du listing 2026, 24 correspondances exactes avec Présences, 10 absences de correspondance, un écart e-mail, deux écarts de statut. Présences contient aussi des fiches hors de ce périmètre : ne pas les supprimer.

**Reste à faire :** établir la source faisant foi pour l’exercice 2027, tenir compte des mutations/démissions/décès, résoudre les écarts historiques conservés volontairement, puis bâtir une synchronisation prudente avec journal d’audit, identifiants stables et validation préalable des suppressions/révocations. Le rapprochement ne modifie aucun membre, code ou pointage.

## 4. 1er en ville

**En place :** onglets Jeunes, Progressions, Entretiens, Synchronisation et Accès. Le journal de synchronisation indiquait 44 jeunes liés lors des derniers contrôles du 4 décembre 2026.

**Reste à faire :** vérifier et corriger les boutons « Progression » et « Entretiens » **dans le HTML effectivement déployé** ; contrôler la sauvegarde et la relecture avec un compte habilité et un compte refusé. Ne pas remplacer le HTML existant sans en avoir audité la source.

## 5. Agapes

**En place :** menu, horaires du lundi à partir de 18 h, inscriptions indépendantes des réponses à la réunion, équipe, tâches et impression. Nouvelle action « Installer les 6 tâches types du lundi » dans le Bureau : elle est volontaire, idempotente et ne modifie pas les tâches existantes.

**Constat :** le Sheet contient une configuration Agapes et une inscription historique au 9 décembre ; aucune tâche encore saisie au moment de la lecture.

**Reste à faire :** tester l’ouverture des inscriptions avec un membre réel, la validation de l’équipe, l’attribution des tâches, l’impression et les achats/budgets (pas encore intégrés).

## 6. Comptabilité, SumUp et quittances

**En place :** onglets de relevés, import SumUp, rapprochements, bilans et contrôles ; onglets de génération et de suivi de quittances.

**Constat :** le tableau **CONTROLES** comporte plusieurs lignes « À VÉRIFIER » (soldes d’ouverture, continuité, doublons, virements, justificatifs) et un compte de résultat d’engagement « NON PRODUIT ». Le journal des quittances consulté comportait 21 lignes « ENVOYÉ » ; cela ne prouve pas la réception des messages.

**Reste à faire :** rapprochement réel avec les relevés officiels, traitement des écarts sans écriture de compensation fictive, contrôles des justificatifs SumUp, vérification des doublons de quittances et test d’un e-mail + PDF sur destinataire autorisé.

## 7. Recette sur appareils

**En place :** guide d’installation et raccourcis. Nouvelle feuille **RECETTE_APPAREILS** dans le classeur Présences : 13 scénarios × 4 appareils (iPhone, Android, Mac, PC), cases « À tester / OK / KO / Non applicable », date, testeur, anomalie.

**Reste à faire :** faire les parcours réels sur chacun de ces appareils, avec comptes autorisés et refusés. Les tests GitHub Actions sont des tests automatisés avec services simulés et ne remplacent pas cette validation humaine.

## Règles à préserver

- Aucun inventaire de liens ne remplace un contrôle serveur.
- Les mots de passe et les e-mails privés ne sont pas publiés dans GitHub.
- Les écarts, l’historique, les numéros de membre, les factures et les pointages sont conservés.
- Aucune opération financière, révocation, envoi d’e-mail ou réservation fictive ne doit être réalisée sur les données de production.
- Un déploiement n’est marqué validé qu’après réussite du workflow et contrôle du service existant.
