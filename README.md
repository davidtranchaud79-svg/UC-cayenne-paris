# Logiciel Présences, Engagements et Excuses - Cayenne

Version **2026.12.05.2** : identifiants stables, événements modifiables et ciblés, traitements en arrière-plan, suivi des mails et comptes rendus sans motifs privés. Voir [les changements et la publication de cette version](docs/MISE_EN_OEUVRE_AUDIT.md).

Ce pack contient une base Google Sheets + Apps Script pour suivre les présences sur l'année :

- espace personnel avec code individuel pour les sociétaires, aspirants et compagnons ;
- excuses possibles en avance sur plusieurs dates ;
- disponibilités pour aider sur les événements ;
- base d’événements types pour créer un calendrier sans repartir de zéro ;
- génération d'une feuille `CR_...` par événement ;
- suivi annuel par personne ;
- dashboard admin séparé, relié au Google Sheet et protégé par code ;
- export PDF d'une feuille événement pour l'intégrer au compte rendu.

## Liens directs

| Élément | Lien |
|---|---|
| Formulaire public | [Ouvrir le formulaire](https://script.google.com/macros/s/AKfycbwRbj-nFZWsktiKDQoc_l1dey_IKIe_QVi1ptfQtnHKlCZ3DxuF3EMTNdZbntT_3lTH2w/exec) |
| Dashboard admin | [Ouvrir le dashboard](https://script.google.com/macros/s/AKfycbwRbj-nFZWsktiKDQoc_l1dey_IKIe_QVi1ptfQtnHKlCZ3DxuF3EMTNdZbntT_3lTH2w/exec?page=admin) |
| Google Sheet de suivi | [Ouvrir le Sheet](https://docs.google.com/spreadsheets/d/1_atXm_AKfq2864aCabWhcyFerbix0xFPh2VUUC_pPs4/edit) |
| Page GitHub | [Ouvrir la page](https://davidtranchaud79-svg.github.io/UC-cayenne-paris/) |
| Dépôt GitHub | [Voir le code](https://github.com/davidtranchaud79-svg/UC-cayenne-paris) |

Important : GitHub sert à stocker le code et la notice. Le formulaire public et le dashboard admin sont déployés dans Google Apps Script, car le code utilise `google.script.run`.

Le workflow `Synchroniser Apps Script` publie automatiquement les changements des sources sur `main`, après les tests et la vérification du projet cible. Il conserve le déploiement existant, vérifie la nouvelle version auprès de Google, puis contrôle les interfaces membre, bureau et jeunes. Un changement dans `src/` peut donc mettre à jour l’application en production ; les modifications doivent être relues et testées avant le commit.

## Accueils distincts des Bureaux — 9 décembre 2026

- **Accueil général** : `index.html`, choix explicite entre Membres, Bureau des compagnons et Bureau des jeunes.
- **Bureau des compagnons** : `bureau.html` redirige vers l'application Apps Script `?page=admin` qui impose son code côté serveur. Les raccourcis 1er en ville, progressions, entretiens, pilotage et autres modules sont visibles dans l'espace authentifié. Les coffres chiffrés sur l'appareil sont conservés dans `outils-compagnons.html`, sans préjuger des droits des applications liées.
- **Bureau des jeunes** : `bureau-jeunes.html` redirige vers `?page=jeunes`, où le code dédié ou un profil jeune autorisé est exigé avant l'accès aux réunions, présences et caisse des jeunes.
- **Anciennes adresses** : `bureau.html#bureau-jeunes` conduit à l'accueil jeunes ; `bureau.html#premier-en-ville` reste désormais dans le Bureau des compagnons ; l'ancien `bureau-jeunes.html#premier-en-ville` redirige vers le Bureau des compagnons. Les liens Apps Script ne changent pas.
- **Authentification** : le Bureau principal conserve le rôle serveur `bureau` et son code ; le Bureau des jeunes conserve le rôle `youth`, son code ou un profil jeune autorisé. Une session d'un rôle ne doit jamais être réutilisée pour l'autre ; le contrôle est côté serveur.
- **Applications installées** : les retours « Accueil » reviennent au portail général pour éviter une nouvelle boucle d'authentification. Le manifeste PWA propose les deux raccourcis vers les portes d'entrée.

Ce découpage **ne constitue pas** une autorisation centralisée de toutes les autres Web Apps : Caisse / Jour J, 1er en ville, finances et quittances doivent conserver leurs propres contrôles. Les partages directs Google Sheets restent indépendants et ne sont pas modifiés par l'accueil.


### Codes des Bureaux : sécurité et migration (décembre 2026)

Les codes distincts sont vérifiés par `loginBureau` et `loginYouthBureau` dans Apps Script ; le site GitHub ne contient aucun mot de passe à comparer. À la **première connexion après le déploiement**, la migration version 2 transfère automatiquement les codes historiques depuis les cellules `admin_pin` et `jeunes_pin` de `PARAMETRES` vers deux empreintes salées dans `PropertiesService.getScriptProperties()`, confirme la sauvegarde, puis vide les anciennes cellules. Les changements de code ultérieurs modifient seulement les propriétés privées. Les sessions anciennes sont invalidées lorsque leur code change.

**Important :** le classeur Présences a été consultable par lien et le dépôt public conserve un historique de versions anciennes : les deux codes doivent être **renouvelés immédiatement après la première connexion** depuis les réglages du Bureau principal. Éviter de recopier les codes dans les tableurs, les courriels ou GitHub. Les codes personnels membres restent gérés séparément.

Le lien `outils-compagnons.html` n'est qu'une archive de raccourcis publics et de coffres chiffrés propres au navigateur ; il ne constitue pas un espace dont les fichiers HTML seraient protégés côté serveur. **Seules les opérations Apps Script contrôlées côté serveur et les permissions Google protègent réellement les données.**

## Branchement Sheet et GitHub

Le fichier `.clasp.json.example` prépare le lien entre le dépôt GitHub et le projet Apps Script attaché au Sheet. Il faut récupérer l'ID du script dans `Extensions > Apps Script > Paramètres du projet`, puis créer un fichier local `.clasp.json`.

La procédure détaillée est dans [`docs/BRANCHER_SHEET_GITHUB.md`](docs/BRANCHER_SHEET_GITHUB.md).

## Fichiers

| Fichier | Utilité |
|---|---|
| `index.html` | Page d’accueil aux couleurs de la Cayenne avec accès membres et bureau |
| `.clasp.json.example` | Modèle de liaison GitHub / Apps Script |
| `.github/workflows/deploy-apps-script.yml` | Tests puis synchronisation des sources vers Apps Script |
| `docs/BRANCHER_SHEET_GITHUB.md` | Notice détaillée de branchement |
| `Modele_Presences_Engagements_Cayenne.xlsx` | Modèle de classeur à importer dans Google Sheets |
| `src/Code.gs` | Code serveur Apps Script |
| `src/Access.gs` | Codes personnels, sessions et contrôle des accès |
| `src/Reliability.gs` | Migration additive des identifiants et modification des événements |
| `src/Background.gs` | File persistante, traitement des feuilles et consultation des envois |
| `src/AdminTools.html` | Modification des rendez-vous, emails et détails réservés au bureau |
| `src/Index.html` | Petite page routeur avec les deux accès |
| `src/Public.html` | Formulaire public membres |
| `src/Admin.html` | Dashboard bureau |
| `src/Styles.html` | Styles partagés et adaptation mobile |
| `src/Ui.html` | Icônes et fonctions de présentation |
| `src/Brand.html` | Écusson de la Cayenne de Paris |
| `src/appsscript.json` | Manifest Apps Script pour déploiement propre |

## GitHub

Le dépôt peut être poussé tel quel sur GitHub. Les fichiers temporaires, aperçus et archives ZIP sont exclus par `.gitignore`.

Structure conseillée :

- `src/Code.gs` : logique Google Sheets, dashboard, génération des feuilles `CR_...` ;
- `src/Index.html` : page routeur ;
- `src/Public.html` : formulaire public ;
- `src/Admin.html` : dashboard admin ;
- `BASE_EVENEMENTS` : bibliothèque de modèles pour créer rapidement les réunions, fêtes, JEP, cours et travaux UC ;
- `src/appsscript.json` : configuration Apps Script ;
- `outputs/Modele_Presences_Engagements_Cayenne.xlsx` : modèle Excel de départ ;
- `README.md` : notice d'installation.

## Mise en place

1. Ouvrir le Google Sheet modèle.
2. Aller dans `Extensions > Apps Script`.
3. Créer ou remplacer les fichiers `Code.gs` et `Access.gs` avec les contenus de `src/Code.gs` et `src/Access.gs`.
4. Créer six fichiers HTML nommés `Index`, `Public`, `Admin`, `Styles`, `Ui` et `Brand`.
5. Coller chaque contenu `src/*.html` dans le fichier correspondant. Les onglets `INDEX_HTML`, `PUBLIC_HTML`, `ADMIN_HTML`, `STYLES_HTML`, `UI_HTML` et `BRAND_HTML` du Sheet contiennent aussi les copies du code.
6. Vérifier le fichier `appsscript.json` ou recopier les autorisations depuis `src/appsscript.json`.
7. Pour un nouveau classeur uniquement, lancer la fonction `setupSystem_` depuis l’éditeur Apps Script.
8. Retourner dans le Sheet et compléter `MEMBRES`. Pour les événements, utiliser l’admin ou l’onglet `BASE_EVENEMENTS`.
9. Dans Apps Script, cliquer sur `Déployer > Nouveau déploiement > Application Web`.
10. Choisir :
   - Exécuter en tant que : `Moi`
   - Accès : selon votre choix, par exemple les personnes disposant du lien
11. Liens Web App actuels :
    - Public : https://script.google.com/macros/s/AKfycbwRbj-nFZWsktiKDQoc_l1dey_IKIe_QVi1ptfQtnHKlCZ3DxuF3EMTNdZbntT_3lTH2w/exec
    - Admin : https://script.google.com/macros/s/AKfycbwRbj-nFZWsktiKDQoc_l1dey_IKIe_QVi1ptfQtnHKlCZ3DxuF3EMTNdZbntT_3lTH2w/exec?page=admin

## Utilisation bureau

Depuis le Google Sheet, le menu `Présences UC` permet de :

- installer ou réparer le classeur ;
- actualiser le dashboard ;
- générer les feuilles événement ;
- exporter la feuille active en PDF.

Le code commun du bureau est celui de `PARAMETRES`, ligne `admin_pin`. Le code existant est conservé. Il peut être changé dans **Réglages > Code commun du bureau** (8 caractères minimum).

### Espaces personnels

1. Ouvrir l’espace bureau avec le code commun, puis **Ajouter / supprimer**. L’onglet **Membres** reste consacré aux statistiques de participation.
2. Pour une nouvelle personne, utiliser **Ajouter un membre** et renseigner prénom, nom, statut, Cayenne, puis éventuellement email et téléphone. Le système vérifie les doublons, crée un identifiant stable et trie la liste. Pour une personne déjà inscrite, utiliser la recherche et les filtres de la liste de gestion.
3. La création du membre ou d’un nouveau code envoie automatiquement ce code à l’adresse email valide renseignée. Sans adresse ou en cas d’échec de remise à Google, le code affiché une seule fois peut être copié et transmis manuellement. Aucun membre réel ne doit être créé pour tester le formulaire.
4. Le membre entre son code et retrouve son identité, ses réponses et les événements. Il retrouve sa réponse sous chaque événement : **Présent**, **Absent**, **Je ne sais pas encore**, **Excusé**. Le bouton **Enregistrer toutes mes réponses**, disponible avant et après les événements, enregistre tous ses choix modifiés en un seul clic, y compris ceux masqués par les filtres. **Enregistrer cet événement uniquement** enregistre seulement la fiche concernée ; une alerte précise les autres réponses encore à enregistrer. Aucune seconde validation n’est nécessaire pour une réponse déjà enregistrée.
5. **Réinitialiser l’accès** invalide l’ancien code et les sessions en cours. **Désactiver** révoque l’accès personnel, les sessions mémorisées et les demandes de récupération de mot de passe ; les réponses et pointages sont conservés dans le classeur. La personne sort des listes et synthèses actives. **Réactiver** réintègre sa fiche ; il faut ensuite créer un nouvel accès, car l’ancien a été révoqué. Les codes communs du bureau sont indépendants des fiches individuelles.
6. **Supprimer définitivement** efface la fiche, ses réponses, ses pointages et les traces de mails associées, puis révoque ses accès. Le panneau précise le nom concerné et exige la saisie de `SUPPRIMER` avant la confirmation finale. Les autres membres et le calendrier sont conservés. Les listes et calculs sont actualisés, et la régénération des feuilles de synthèse est programmée.

Ces actions concernent le classeur de présences. Elles ne constituent pas une synchronisation avec les autres classeurs de listing ou de publipostage.

Les codes personnels sont affichés une seule fois et conservés sous forme d’empreintes dans les propriétés du script, pas dans le Sheet ni dans GitHub. **Rester connecté sur cet appareil**, coché par défaut, permet au membre de revenir sans ressaisir son code pendant 90 jours. Seul un jeton aléatoire est mémorisé dans le navigateur ; le code personnel n’y est pas conservé. La session persistante est enregistrée côté serveur sous l’empreinte de ce jeton et ne dépend pas du cache temporaire Google. Cinq appareils au maximum sont mémorisés par membre ; l’ajout d’un sixième remplace un ancien accès. La déconnexion, le remplacement du code ou sa révocation invalident l’accès mémorisé ; un membre inactif ne peut plus utiliser sa session.

Sur un appareil partagé, décocher cette option : la connexion ne reste alors disponible que dans l’onglet courant, pendant quatre heures au maximum. Si le navigateur bloque la mémorisation, l’application le précise sans empêcher la connexion. L’effacement des données du navigateur peut imposer une nouvelle saisie du code. L’espace bureau conserve sa session de quatre heures ; les rôles restent distincts et contrôlés côté serveur à chaque appel.

L’identité d’un compte est rattachée à un identifiant stable `ID_Membre` ; les anciennes clés sont conservées pour retrouver l’historique. Modifier les coordonnées depuis le formulaire du bureau préserve cette liaison. Les doublons d’identité sont refusés. Les fonctions de maintenance terminées par `_` sont exécutables depuis le menu du classeur ou l’éditeur, pas depuis une page membre.

### Enregistrement et comptes rendus

La liaison vers une feuille CR met à jour uniquement la colonne `Feuille_CR`. Elle conserve les en-têtes historiques en ligne 3 et les validations des réponses : correction de l’erreur « M3 : Sociétaire, Aspirant, Compagnon ». Une relance de la même soumission ne crée pas de doublon. Si les réponses sont enregistrées mais qu’une feuille de synthèse échoue, l’application confirme l’enregistrement avec un avertissement.

## Base d’événements

L’onglet `BASE_EVENEMENTS` contient les modèles réutilisables : réunion des jeunes, réunion compagnon, cours en Cayenne, fête de juin, fête de novembre, JEP, assemblée générale et travail UC.

Dans le dashboard admin, choisir un modèle, renseigner la date, ajuster le titre ou le lieu si besoin, puis cliquer sur `Ajouter au calendrier`.

## Logique de suivi

Toutes les réponses arrivent dans `REPONSES`.  
Les feuilles `CR_...` sont générées automatiquement depuis `REPONSES`.  
Le suivi annuel et le dashboard sont recalculés depuis les mêmes données.

Le bureau garde donc une source unique et évite les copies manuelles.

## Interface et vérification

### Ordinateur et Android — 6 décembre 2026

La version `2026.12.06.3` utilise les mêmes applications et les mêmes données sur ordinateur, tablette et téléphone. Le menu du bureau dispose de six commandes lisibles sur téléphone ; les écrans Membres, Pointage et les tableaux de suivi restent consultables sur petit écran. Le portail et les pages des présences renvoient au même guide `installer.html` pour créer un raccourci sur l’appareil utilisé. Les styles adaptatifs et le guide déjà publiés dans le portail sont conservés. Ces raccourcis nécessitent une connexion Internet et ouvrent l’application existante ; aucun APK ni stockage hors ligne de données personnelles n’est ajouté.

L’identité graphique et la source de l’écusson sont décrites dans [`docs/IDENTITE_VISUELLE.md`](docs/IDENTITE_VISUELLE.md). Les styles sont partagés par les espaces membres et bureau ; le tableau des membres devient une liste de fiches sur téléphone.

`npm ci` puis `npm test` vérifient les interactions des interfaces avec un serveur simulé et la validation des déploiements. Ces tests n’envoient aucune réponse dans le classeur réel.


### Réponses par événement — septembre 2026

- Chaque événement affiche sa date complète, ses horaires et le commentaire du bureau. Les choix enregistrés sont préremplis lors d’une nouvelle connexion.
- **Excusé** ouvre un motif déroulant. **Autres** et **Engagement compagnonnique ailleurs** exigent une précision. Le code stocke « Absent excusé » pour préserver les anciennes données.
- **Repas et aide** propose repas seulement, repas et aide, aide seulement sans repas. **Réception** propose matin et/ou soir. L’aide peut comporter des horaires et chaque réponse un commentaire.
- Les modifications masquées par un filtre restent dans l’envoi. Un échec conserve la saisie ; un nouvel essai identique ne crée pas de doublon.
- La dernière réponse de chaque personne à chaque événement est retenue par les comptes rendus, le dashboard mensuel/annuel et `SUIVI_ANNUEL`. L’historique brut reste dans `REPONSES`.
- Absents, excusés, indécis et sans réponse sont comptés séparément. Les repas et créneaux sont visibles dans le suivi événement et les comptes rendus.

Dans **Bureau > Événements**, choisir un modèle **Réunion … — 19 h à confirmer**, **Fête Paris — dimanche** ou **Réception — samedi**. Renseigner la date réelle et adapter les horaires/précisions. Le champ **Choix proposés aux membres** règle les modalités. Ces modèles complètent ceux du classeur sans écraser les modèles personnalisés. Les dates et horaires des événements déjà créés ne sont pas remplacés automatiquement.

Pour un événement existant, compléter `Commentaire` et la nouvelle colonne `Modalites` dans `CALENDRIER` : `Standard`, `Repas et aide` ou `Réception`. Les modèles personnalisés peuvent utiliser la même colonne dans `BASE_EVENEMENTS`.

Après publication de la nouvelle version Google, les colonnes facultatives sont ajoutées à la première ouverture : `Modalites` dans le calendrier et la base, `Participation` et `Creneaux` dans les réponses. La migration conserve les lignes existantes et repère les en-têtes même en ligne 3. Il n’est pas nécessaire de réinstaller le classeur. Les feuilles calculées s’actualisent au prochain enregistrement ou depuis le menu du Sheet.

Les tests couvrent les envois mixtes, les modifications, la séparation des comptes, la reprise sur erreur, les modalités repas/créneaux et l’extension du classeur.

## Confirmations et rappels par mail

Chaque nouvelle réponse enregistrée reçoit un accusé par événement, à l’adresse du membre dans `MEMBRES`. Une modification reçoit un nouvel accusé. Il contient le rendez-vous, les horaires, la réponse, les modalités, la référence d’enregistrement et le lien de l’espace membre. Il atteste l’enregistrement de la réponse, pas la présence effective. Les codes personnels, motifs détaillés et commentaires privés ne figurent pas dans le mail.

Avant l’enregistrement, l’espace membre explique quel bouton utiliser et indique l’adresse de réception. Si les mails ne sont pas activés ou si l’adresse manque, le message le précise et confirme que les réponses peuvent quand même être enregistrées. L’envoi peut être différé ; la confirmation à l’écran fait foi pour l’enregistrement dans le Sheet, indépendamment de la réception du mail.

**Activation unique par le propriétaire du projet Google**, une fois les sources synchronisées :

1. Ouvrir le projet Apps Script associé au Sheet, sélectionner `activerMails` dans la liste des fonctions puis **Exécuter**. Accepter les autorisations Google d’envoi de mails et de gestion du déclencheur. Utiliser un seul compte propriétaire pour cette installation.
2. Cette fonction crée `JOURNAL_MAILS` et un déclencheur horaire. Elle est idempotente et n’envoie aucun mail pendant l’installation. Elle n’envoie pas de confirmations rétroactives pour les anciennes réponses.
3. Publier les sources mises à jour via **Déployer → Gérer les déploiements → crayon → Nouvelle version → Déployer**, sur le déploiement existant. Conserver le lien actuel et ses réglages d’accès. La synchronisation GitHub seule ne publie pas la version Web.
4. Dans **Bureau → Réglages**, actualiser pour consulter l’activation, le dernier passage et les envois en attente/à vérifier. Compléter les adresses manquantes dans les profils du Sheet.

Les rappels concernent les membres actifs ayant répondu **Présent** ou **Je ne sais pas encore** (également l’ancien choix « Disponible pour aider »). Ils utilisent la dernière réponse et la date actuelle de l’événement actif, même pour une inscription antérieure à l’activation. Les absents, excusés et membres sans réponse ne sont pas relancés.

Le déclencheur demande un passage toutes les cinq minutes : rappel la veille entre 9 h et 21 h, heure de Paris, sans garantie d’une minute précise. Un événement reporté pourra recevoir un rappel pour sa nouvelle date. Les confirmations sont traitées en arrière-plan après l’enregistrement (50 envois au maximum par passage), avec priorité aux rappels. Une confirmation encore en attente est remplacée par la dernière réponse du membre. Les quotas Google peuvent retarder les confirmations ; un rappel dont la journée est dépassée n’est pas envoyé tardivement.

Le journal conserve les états `ATTENTE`, `SANS_EMAIL`, `EN_COURS`, `ENVOYE`, `A_VERIFIER` et `ANNULE`. `ENVOYE` signifie que Google a accepté le message, pas une preuve de réception. Les entrées `EN_COURS` ou `A_VERIFIER` ne sont jamais renvoyées automatiquement après une erreur ambiguë : vérifier les exécutions et la remise du mail avant toute relance manuelle. Une erreur d’envoi ne supprime pas les réponses enregistrées.

Pour arrêter les mails, le propriétaire exécute `desactiverMails`. Le journal reste conservé. Les tests utilisent un service mail simulé : aucun message n’est envoyé à des membres réels.


## Améliorations accès membres — décembre 2026

L’accès membre utilise un code temporaire individuel envoyé par le Bureau, puis un mot de passe choisi par le membre. Les sessions mémorisées sont facultatives (90 jours, révocables) et le lien « Mot de passe oublié ? » envoie un code à usage unique et à durée limitée à l’adresse de la fiche membre.

**Dernières améliorations sans changement des mots de passe existants :**

- Les **nouveaux** mots de passe (création, remplacement, réinitialisation) demandent au moins **12 caractères** (maximum 80). Certains mots de passe manifestement prévisibles sont refusés. Les anciens mots de passe de 8 caractères continuent d’ouvrir leur session.
- Les formulaires proposent « Afficher / masquer » le mot de passe et une aide de longueur. La visibilité est automatiquement rétablie en mode masqué après enregistrement et déconnexion.
- Les nouveaux codes de récupération ont **16 caractères hexadécimaux** (4 groupes), restent valables **30 minutes** et sont utilisables **une seule fois**. Les anciens codes de 12 caractères encore valides restent acceptés jusqu’à expiration.
- Dans **Bureau des compagnons → Ajouter / supprimer**, les indicateurs calculés à partir des membres affichent séparément : mot de passe personnel, code temporaire, accès non créé, adresse email à corriger, envoi échoué ou quota atteint, compte inactif. Les filtres aident à retrouver les dossiers concernés sans renvoyer les codes à tout le monde.
- Le bouton « Envoyer tous les codes d’accès » conserve ses contrôles existants de quota, reprise de campagne et non-remplacement des mots de passe personnels déjà choisis.

**Limites à ne pas masquer :** le statut de Gmail « envoyé » ne démontre pas la réception du message ; le tableau indique uniquement des états techniques et non une preuve que chaque membre s’est connecté. La solution actuelle gère ses identifiants par hashes dans les propriétés du script ; une évolution vers une authentification Google/OAuth ou un schéma de vérification de mot de passe plus résistant à une attaque hors ligne, avec migration des identifiants, reste souhaitable et devra être testée avant déploiement.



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
