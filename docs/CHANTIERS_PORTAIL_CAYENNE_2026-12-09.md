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

**En place :** guide d’installation et raccourcis. Nouvelle feuille **RECETTE_APPAREILS** dans le classeur Présences : 15 scénarios × 4 appareils (iPhone, Android, Mac, PC), cases « À tester / OK / KO / Non applicable », date, testeur, anomalie.

**Reste à faire :** faire les parcours réels sur chacun de ces appareils, avec comptes autorisés et refusés. Les tests GitHub Actions sont des tests automatisés avec services simulés et ne remplacent pas cette validation humaine.

## Règles à préserver

- Aucun inventaire de liens ne remplace un contrôle serveur.
- Les mots de passe et les e-mails privés ne sont pas publiés dans GitHub.
- Les écarts, l’historique, les numéros de membre, les factures et les pointages sont conservés.
- Aucune opération financière, révocation, envoi d’e-mail ou réservation fictive ne doit être réalisée sur les données de production.
- Un déploiement n’est marqué validé qu’après réussite du workflow et contrôle du service existant.

## Avancement complémentaire du 9 décembre 2026

**Rapprochement DG 2027 :** deux nouveaux onglets dans le registre privé, `AUDIT_MEMBRES_2027` et `MOUVEMENTS_2027_AUDIT`. Au moment de la lecture, 103 fiches nominatives figurent dans DG 2027 (98 actives, cinq à confirmer), contre 106 annoncées par la bannière du classeur, à réconcilier avant correction. Pour Paris et les rangs Sociétaire/Aspirant/Compagnon : 94 actifs, 85 correspondances avec Présences, neuf identités sans correspondance exacte, quatre divergences d'email, zéro divergence de rang. Les 14 mouvements sont tracés séparément. Aucune mise à jour automatique de membre, aucun changement de rang ou révocation n'a été exécuté.

**Suivi 1er en ville :** les onglets `Progressions` et `Entretiens` du registre disposent désormais de raccourcis directs depuis le portail Bureau, avec vérification Google des autorisations. Il s'agit d'une solution de secours : le code de l'application HTML déployée n'a pas été modifié, faute de source Apps Script récupérable pour ce projet.

**Comptabilité et quittances :** le diagnostic du Bureau a été enrichi pour contrôler sans écriture le nombre de points comptables à traiter, les rapprochements non comptabilisés, les lignes BRED contradictoires, les imports SumUp et les états des quittances. Les décomptes de journaux ne prouvent ni un solde bancaire corrigé ni la réception d'un courriel.

**Partages Google :** un onglet privé `AUDIT_PARTAGES` documente les accès généraux constatés. Deux classeurs (DG 2027 et Réservations 2026) sont modifiables par les détenteurs du lien. Aucune permission n'a été changée : la conversion vers des éditeurs nommés doit être coordonnée avec les responsables afin d'éviter une interruption de service. Le registre privé n'a aucun accès public lors de la dernière vérification.

**Validation :** les nouvelles fonctionnalités de pilotage doivent conserver un statut « code installé / tests automatiques réussis / essai réel à faire » distinct. Les comptes habilités et refusés des autres applications n'ont pas encore été testés sur appareils physiques. La centralisation complète des droits reste un chantier côté serveurs de chaque application, pas une simple liste de liens.

## Découpage des Bureaux — 9 décembre 2026

L'accueil général présente deux entrées distinctes. Le Bureau principal conserve `bureau.html` et le nouveau Bureau des jeunes utilise `bureau-jeunes.html`, qui inclut la caisse des jeunes. Le suivi 1er en ville, les progressions et les entretiens sont maintenant dans `bureau.html` (Bureau des compagnons). Les anciens liens directs et les configurations de coffres ne sont pas supprimés. Les sessions `bureau` et `youth` étaient déjà distinctes côté Apps Script ; les tests de non-régression couvrent explicitement leur non-interchangeabilité. La feuille RECETTE_APPAREILS comporte désormais 60 vérifications (dont huit supplémentaires pour les deux Bureaux, réparties sur les quatre types d'appareil).

Le guide d'installation et les raccourcis PWA sont mis à jour. Le registre privé répertorie les deux accès comme modules de pilotage séparés.

**Limites :** la séparation des accueils ne garantit pas les droits des autres applications. La caisse des jeunes et le suivi premier en ville conservent leurs contrôles d'accès propres. Les tests de personnes habilitées/refusées sur appareils réels restent nécessaires ; aucun compte ni droit Google n'a été changé.

## Suivi du 9 décembre — navigation native et matrice des droits

- Le registre original **1ers en ville 2026** comporte déjà les onglets Jeunes, Progressions, Entretiens et Accès. Le nouveau `SUIVI_RAPIDE` (`gid=6400300`) fournit un index dynamique des jeunes depuis l'onglet Jeunes et des liens calculés vers les lignes Progressions et le journal des Entretiens. Une entrée correspondante a été ajoutée à `Accueil!A30:B30`. Aucune progression, fiche individuelle ou compte n'a été remplacé.
- Le portail du Bureau des compagnons pointe vers cet accès rapide, les progressions et les entretiens, en complément de l'application d'origine. Les formules ont été vérifiées sur les premières lignes ; aucun test sur compte tiers ou appareil réel n'a été effectué.
- L'interface Apps Script **d'origine** du suivi 1er en ville reste à réparer dans son propre projet : ses fichiers source ne sont pas disponibles via le dépôt GitHub du portail ni via l'accès Drive de ce chat. Il faut préserver ses fonctions d'autorisation, d'écriture et son historique. **Ne pas créer de seconde écriture directe vers le suivi sans contrôle d'identité nominatif de bout en bout.**
- Le registre privé contient maintenant `MATRICE_DROITS_CAYENNE` (`gid=872612094`), un inventaire de 14 modules et de leurs rôles, contrôles et risques. Elle n'attribue **aucun** droit, ne modifie aucun partage et n'autorise aucun accès à la place du serveur métier.
- Le centre de pilotage du Bureau principal affiche le lien de la matrice seulement après vérification de sa session ; les tests automatisés contrôlent ce comportement.
- Avant d'activer des droits communs : auditer les modes d'exécution Google Apps Script, les anciennes URLs de déploiement, l'identité réellement vérifiée côté serveur et les partages Google Sheets. La Caisse/Jour J est un premier système nominatif autonome ; les autres applications ne sont pas encore reliées à ce contrôle.

## Répartition confirmée le 9 décembre 2026 — « 1er en ville »

À la demande du responsable de la Cayenne, la rubrique complète « 1er en ville » a été **déplacée** de `bureau-jeunes.html` vers `bureau.html#premier-en-ville`. Les accès vers l’application d’origine, les Progressions, les Entretiens et `SUIVI_RAPIDE` sont conservés sans changement. Les anciens liens comportant `#premier-en-ville` depuis la page jeunes sont redirigés vers le Bureau des compagnons. La caisse et les présences jeunes restent dans leur propre accueil.

La modification est un déplacement des **raccourcis du portail**, pas une modification de droits : les permissions du registre et de l’application « 1er en ville » restent contrôlées par leurs systèmes existants. Aucun dossier, statut, mot de passe ou partage n’a été modifié.

## Portes d'entrée par code — décembre 2026

Les deux pages GitHub `bureau.html` et `bureau-jeunes.html` sont désormais des portes d'entrée vers `/exec?page=admin` et `/exec?page=jeunes`. L'utilisateur saisit son code dans Apps Script, qui attribue une session de rôle `bureau` ou `youth`. Aucune vérification de mot de passe n'est effectuée par JavaScript sur GitHub Pages.

Une fois la session Bureau principal validée, le tableau de bord affiche les liens vers l'application « 1er en ville », les progressions, les entretiens, le registre rapide, le pilotage des autres modules et les anciens coffres chiffrés du navigateur. Les anciennes pages sont préservées dans `outils-compagnons.html`, mais cette archive statique ne doit jamais être considérée comme une autorisation d'accès.

Les deux codes existants sont **conservés**, mais leur stockage est migré lors de la première connexion : stockage des empreintes salées en propriétés privées Apps Script, vérification puis effacement des valeurs historiques dans `PARAMETRES`. Les anciens déploiements qui consulteraient directement ces cellules ne doivent pas être réouverts sans contrôle de sécurité. Les codes ayant déjà figuré dans un fichier partagé ou une version historique du dépôt, il est recommandé de les renouveler depuis le panneau Réglages immédiatement après la migration.

Aucun partage Drive ni droits des caisses, quittances ou réservations n'est modifié par ce routage ; le risque de partages directs larges reste à traiter.

## Audit complémentaire — 10 décembre 2026

**Déploiement contrôlé :** GitHub Actions n° 360 : tests automatiques et vérification des interfaces publiées **réussis**. Le contrôle automatique ne remplace pas un essai d’accès avec deux comptes réels ni une recette sur smartphone.

**Corrections complémentaires :**
- L’authentification des deux Bureaux conserve des rôles et des codes distincts ; les pages GitHub n’effectuent aucune vérification de secret.
- Le mécanisme de migration vers `ScriptProperties` (empreintes salées) a été renforcé : si un ancien code réapparaît par restauration dans `PARAMETRES`, il doit être effacé à nouveau même si le marqueur de migration était déjà positionné.
- Une vérification réservée au Bureau principal est visible dans **Réglages → Vérification de la sécurité des codes**. Elle n’expose aucun code ni empreinte.
- Une ligne prioritaire « Codes Bureau — classeur Présences » a été ajoutée au registre privé `AUDIT_PARTAGES`.

**Non terminé au contrôle du 10/12/2026 :** les anciennes valeurs de `admin_pin` et `jeunes_pin` figurent encore dans le classeur Présences, dont l’accès général est « toute personne ayant le lien : lecteur ». L’activation de la migration dans un contexte Apps Script authentifié n’a donc pas été constatée. **Ne pas effacer ces cellules manuellement avant confirmation du stockage privé** ; faire une connexion avec le code existant, vérifier le panneau de diagnostic, puis renouveler les deux codes. Les anciens codes ont été exposés par le partage du classeur, voire par l’historique de code, et ne doivent plus être considérés secrets.

**Autres anomalies contrôlées :**
- Comptabilité : cinq contrôles « À VÉRIFIER », compte de résultat d’engagement « NON PRODUIT », dix lignes de rapprochement aux totaux OK encore non comptabilisées, deux lignes BRED avec 20 € affichés malgré le statut « écart 0 ». Aucun ajustement fictif ajouté.
- SumUp : aucun rapport dans le journal d’import.
- Quittances : 21 lignes « ENVOYÉ » dans le journal consulté, sans preuve de réception ni contrôle de doublon final.
- DG 2027 : 94 fiches actives de Paris (trois rangs) comparées, 85 retrouvées, 9 sans correspondance exacte, 4 différences d’email ; 5 situations DG à confirmer. Les mouvements ne doivent pas déclencher des suppressions automatiques.
- « 1er en ville » : le registre rapide natif et ses liens sont opérationnels ; la réparation des onglets/boutons dans le projet Apps Script d’origine reste ouverte.
- Le Listing DG 2027 et le classeur Réservations 2026 restent modifiables par les détenteurs du lien. L’utilisateur avait choisi de conserver les partages existants ; aucune permission n’a été changée.

**Priorités suivantes :** 1) sécuriser et renouveler les codes, confirmer le bon fonctionnement des anciens déploiements ; 2) contrôler puis restreindre les droits directs Google Sheets avec accord ; 3) réparer le HTML « 1er en ville » dans son projet d’origine ; 4) fiabiliser réconciliation membres 2027, banque/SumUp, quittances ; 5) recette mobile et gestion nominative des droits des autres applications.

## Contrôle sécurité et fonctionnement des accès membres

La livraison ajoute une validation des **nouveaux** mots de passe (12–80 caractères, filtrage de valeurs manifestement faibles), un affichage/masquage facultatif, un retour automatique au masquage, ainsi qu’un code de récupération plus long (16 caractères hexadécimaux, 30 min, usage unique). La connexion aux anciens mots de passe reste inchangée et les anciens codes de récupération non expirés demeurent compatibles.

Le panneau d’administration propose des comptes par état (mot de passe, code temporaire, sans accès, adresse e-mail à corriger, échec/retard de délivrance) sans exposer de secrets. L’existence d’un statut « envoyé » ne prouve pas une réception ou une connexion réussie. La lecture est réservée à une session du Bureau principal.

**Recette restante :** vérifier un vrai premier accès, une récupération par e-mail sur un destinataire autorisé, la déconnexion et la restauration de session sur iPhone/Android. Vérifier les quotas, les anciens codes personnels et la cohérence des statuts sans envoi massif de test. L'authentification actuelle par mot de passe seul reste à renforcer cryptographiquement lors d'un chantier dédié, avec préservation des comptes.


## Tableau de bord des applications du Bureau des compagnons — 10 décembre 2026

Le Bureau des compagnons ouvre maintenant par défaut l’écran **Mes applications** après saisie de son code Apps Script. La vue d’ensemble des présences reste accessible par la navigation. L’ancienne page « Pilotage » est réservée au contrôle et ne remplace plus l’accueil.

L’écran recense **22 accès/outils**, organisés en cinq familles : gestion associative (événements, agapes, membres/mots de passe, listing et publipostage, DG 2027), trésorerie (comptabilité, caisse compagnons, inventaire, collecte SumUp, Caisse/Jour J), accompagnement (« 1er en ville », suivi rapide, progressions, entretiens), locatif (quittances, baux, réservations) et administration (pilotage, sécurité, accès Caisse/Jour J, raccourcis historiques, Bureau des jeunes).

Les cartes sont recherchables, adaptées aux écrans mobiles et accessibles au clavier. Une liaison vérifiée ouvre directement son module. **Caisse/Jour J** et **gestion des accès Caisse/Jour J** passent pour l’instant par les raccourcis chiffrés déjà configurés sur l’appareil : l’adresse du déploiement autonome reste dans les propriétés privées du projet d’origine et n’est pas republiée dans le dépôt GitHub. Les accès inter-applications ne sont **pas centralisés**. Le bloc SumUp donne accès à la feuille d’import mais n’atteste pas du rapprochement des transactions.

Les permissions propres à chaque Google Sheet/App Script restent applicables : le code du Bureau n’accorde pas automatiquement le droit de consulter la comptabilité ou les entretiens. Sur iPhone, utiliser Safari/Chrome avec le compte Google habilité pour l’outil visé ; l’ouverture depuis le navigateur intégré à une autre application peut utiliser un autre compte.

La modification ne touche ni aux fichiers financiers, ni aux codes et mots de passe, ni aux autorisations de partage. Les validations GitHub Actions contrôlent la navigation, la présence des principaux liens et la recherche, mais **pas** le comportement métier ni les accès sur un téléphone réel.


## Interface HTML uniquement — portail Bureau, 10 décembre 2026

À la demande de la Cayenne, la page **Mes applications** n'envoie plus sur des onglets Google Sheets. L'utilisateur ouvre les applications HTML existantes, ou les répertoires HTML créés dans l'espace authentifié du Bureau principal ; les tableurs demeurent les bases de données internes.

Raccordements établis à partir des liens déjà enregistrés dans les classeurs sources :
- Comptabilité générale : application Apps Script `/exec` citée dans `ACCUEIL!B12` du classeur comptable.
- SumUp : route HTML `/exec?module=sumup` citée dans `ACCUEIL!B27` du même classeur.
- Publipostage : répertoire Contacts HTML interne et interface de mouvements Apps Script `/exec` citée dans `Instructions!B26`.
- Listing DG 2027 : nouveau répertoire HTML **en lecture seule**, adossé à `listing 2027 dg` (sans mutation des données).
- Suivi 1er en ville, progression et entretiens : l'application Apps Script d'origine déjà enregistrée dans `Accueil!B5`, sans lien vers le tableur. Les boutons Progressions/Entretiens de **cette application externe** restent à vérifier/corriger ; leur affichage fonctionnel n'est pas garanti.
- Caisses des compagnons, inventaire, quittances, baux, réservations : URLs d'applications HTML existantes conservées.
- Caisse/Jour J et son gestionnaire : les liens de production ne sont pas publiés dans le dépôt. Le portail oriente vers les raccourcis chiffrés historiques propres au navigateur ; ce n'est pas un déploiement autonome validé de bout en bout.

Les appels `getBureauDirectory(kind,token)` pour `dg` et `contacts` imposent d'abord la **session Bureau principal**, lisent uniquement les données des registres sources, exposent une sélection limitée des champs et ne réalisent aucune écriture. Les résultats HTML sont affichés avec `textContent`, la recherche ne modifie pas les données et le contenu du navigateur est vidé au verrouillage. Le registre privé `INTEGRATIONS_CAYENNE` conserve les identifiants Sheets pour les vérifications, mais ses trois URLs d'application (publipostage, DG 2027, comptabilité) pointent désormais sur les interfaces HTML. Le diagnostic ne propose plus « Ouvrir le module » pour les URLs `docs.google.com`.

Les versions et les tests automatiques du portail ne prouvent pas la capacité des autres projets Apps Script à authentifier le compte Google actuel. Les programmes Comptabilité, SumUp, Mouvements et Suivi des jeunes doivent encore être essayés avec des comptes réellement habilités sur iPhone/Android. Pour les deux listings, la fonction de consultation HTML est opérationnelle en code et testée ; l'édition par HTML sera un chantier distinct. Aucune saisie comptable, fiche de membre ou permission Google n'a été modifiée pendant ce raccordement.
