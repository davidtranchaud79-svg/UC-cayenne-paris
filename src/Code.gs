const UC_APP = {
  version: '2026.12.22.1',
  spreadsheetId: '1_atXm_AKfq2864aCabWhcyFerbix0xFPh2VUUC_pPs4',
  sheets: {
    parametres: 'PARAMETRES',
    membres: 'MEMBRES',
    calendrier: 'CALENDRIER',
    reponses: 'REPONSES',
    pointages: 'POINTAGES',
    mails: 'JOURNAL_MAILS',
    suivi: 'SUIVI_ANNUEL',
    dashboard: 'DASHBOARD',
    modeleCr: 'MODELE_CR_EVENEMENT',
    eventBase: 'BASE_EVENEMENTS',
    importEvents: 'IMPORT_EVENEMENTS'
  },
  headers: {
    mails: ['ID_Notification', 'Type', 'ID_Evenement', 'ID_Reponse', 'Cle_Personne', 'Destinataire', 'Etat', 'Cree_Le', 'Envoye_Le', 'Detail'],
    pointages: ['ID_Pointage', 'Horodatage', 'ID_Evenement', 'Cle_Personne', 'Presence_Reelle'],
    membres: ['Nom', 'Prenom', 'Statut', 'Cayenne', 'Email', 'Telephone', 'Actif', 'Notes'],
    calendrier: ['ID_Evenement', 'Annee', 'Date', 'Titre', 'Type_Evenement', 'Heure_Debut', 'Heure_Fin', 'Lieu', 'Cayenne', 'Categorie_CR', 'Actif', 'Commentaire', 'Modalites'],
    reponses: ['ID_Reponse', 'Horodatage', 'Source', 'Annee', 'ID_Evenement', 'Date_Evenement', 'Titre_Evenement', 'Type_Evenement', 'Nom', 'Prenom', 'Email', 'Telephone', 'Statut', 'Cayenne', 'Reponse', 'Causes', 'Precision', 'Aide_Disponible', 'Heure_Debut_Aide', 'Heure_Fin_Aide', 'Commentaire', 'Cle_Personne', 'Mois', 'Semaine', 'Feuille_CR', 'Participation', 'Creneaux'],
    eventBase: ['Template_ID', 'Nom_Modele', 'Type_Evenement', 'Titre_Par_Defaut', 'Heure_Debut', 'Heure_Fin', 'Lieu', 'Cayenne', 'Categorie_CR', 'Actif', 'Commentaire', 'Modalites']
  },
  defaults: {
    activeYear: 2026,
    adminPin: '',
    webAppUrl: 'https://script.google.com/macros/s/AKfycbwRbj-nFZWsktiKDQoc_l1dey_IKIe_QVi1ptfQtnHKlCZ3DxuF3EMTNdZbntT_3lTH2w/exec',
    adminAppUrl: 'https://script.google.com/macros/s/AKfycbwRbj-nFZWsktiKDQoc_l1dey_IKIe_QVi1ptfQtnHKlCZ3DxuF3EMTNdZbntT_3lTH2w/exec?page=admin',
    landingPageUrl: 'https://davidtranchaud79-svg.github.io/UC-cayenne-paris/',
    youthImportSpreadsheetId: '1I3XwVdrc0K7XXkCtvA9E3rzjnhXIBADkA-oXOF9_eTc',
    youthImportSpreadsheetUrl: 'https://docs.google.com/spreadsheets/d/1I3XwVdrc0K7XXkCtvA9E3rzjnhXIBADkA-oXOF9_eTc/edit',
    statuses: ['Sociétaire', 'Aspirant', 'Compagnon'],
    cayennes: ['Paris', 'Autre'],
    reponses: ['Présent', 'Absent', 'Je ne sais pas encore', 'Absent excusé', 'Disponible pour aider'],
    causes: [
      'Familiale',
      'Travail',
      'Engagement compagnonnique ailleurs',
      'Maladie',
      'Arrêt de travail',
      'Vacances',
      'Repos',
      'Trop d’engagements / je fais un break',
      'Autres'
    ],
    eventTypes: [
      'Réunion des jeunes',
      'Réunion compagnon',
      'Cours en Cayenne',
      'Fête de juin',
      'Fête de novembre',
      'JEP',
      'Autre'
    ],
    eventTemplates: [
      ['TPL-JEUNES-19', 'Réunion des jeunes — 19 h à confirmer', 'Réunion des jeunes', 'Réunion des jeunes', '19:00', '', 'Cayenne de Paris', 'Paris', 'Réunion', 'Oui', 'Horaire probable : 19 h. La date est celle indiquée sur ce rendez-vous.', 'Standard'],
      ['TPL-COMPAGNONS-19', 'Réunion compagnon — 19 h à confirmer', 'Réunion compagnon', 'Réunion compagnon', '19:00', '', 'Cayenne de Paris', 'Paris', 'Réunion', 'Oui', 'Horaire probable : 19 h. La date est celle indiquée sur ce rendez-vous.', 'Standard'],
      ['TPL-FETE-DIMANCHE', 'Fête Paris — dimanche', 'Autre', 'Fête Paris — dimanche', '', '', 'Cayenne de Paris', 'Paris', 'Événement', 'Oui', 'Choisissez repas seulement, repas et aide aux organisateurs, ou aide sans repas. Horaires à confirmer.', 'Repas et aide'],
      ['TPL-RECEPTION-SAMEDI', 'Réception — samedi', 'Autre', 'Réception — samedi', '', '', 'Cayenne de Paris', 'Paris', 'Événement', 'Oui', 'Indiquez votre présence le matin et/ou le soir. Horaires à confirmer.', 'Réception'],
      ['TPL-JEUNES', 'Réunion des jeunes', 'Réunion des jeunes', 'Réunion des jeunes', '19:00', '22:00', 'Cayenne de Paris', 'Paris', 'Réunion', 'Oui', 'Horaire probable : 19 h. Date à préciser par le bureau.'],
      ['TPL-COMPAGNONS', 'Réunion compagnon', 'Réunion compagnon', 'Réunion compagnon', '19:00', '22:00', 'Cayenne de Paris', 'Paris', 'Réunion', 'Oui', 'Horaire probable : 19 h. Date à préciser par le bureau.'],
      ['TPL-COURS', 'Cours en Cayenne', 'Cours en Cayenne', 'Cours en Cayenne', '09:00', '12:00', 'Cayenne de Paris', 'Paris', 'Cours', 'Oui', 'Cours ou atelier à préciser'],
      ['TPL-FETE-JUIN', 'Fête de juin', 'Fête de juin', 'Fête de juin', '08:00', '23:00', 'Cayenne de Paris', 'Paris', 'Événement', 'Oui', 'Fête annuelle de juin'],
      ['TPL-FETE-NOVEMBRE', 'Fête de novembre', 'Fête de novembre', 'Fête de novembre', '08:00', '23:00', 'Cayenne de Paris', 'Paris', 'Événement', 'Oui', 'Fête annuelle de novembre'],
      ['TPL-JEP', 'Journées européennes du patrimoine', 'JEP', 'Journées européennes du patrimoine', '09:00', '18:00', 'Cayenne de Paris', 'Paris', 'Événement', 'Oui', 'JEP'],
      ['TPL-AG', 'Assemblée générale', 'Autre', 'Assemblée générale', '19:30', '22:00', 'Cayenne de Paris', 'Paris', 'Réunion', 'Oui', 'Assemblée générale'],
      ['TPL-TRAVAIL-UC', 'Travail UC', 'Autre', 'Travail UC', '09:00', '17:00', 'Cayenne de Paris', 'Paris', 'Travail', 'Oui', 'Travail compagnonnique à préciser']
    ]
  }
};

// Shared by web requests and spreadsheet menu actions; never depends on an open tab.
let ucSpreadsheet_;
function getSpreadsheet_() {
  if (!ucSpreadsheet_) ucSpreadsheet_ = SpreadsheetApp.openById(UC_APP.spreadsheetId);
  return ucSpreadsheet_;
}

// Run once in the Apps Script editor to grant access and verify the connection.
function verifierConnexionSheet_() {
  const ss = getSpreadsheet_();
  const result = {
    ok: true,
    spreadsheetId: ss.getId(),
    spreadsheetName: ss.getName(),
    events: getRowsAsObjects_(UC_APP.sheets.calendrier).length,
    responses: getRowsAsObjects_(UC_APP.sheets.reponses).length
  };
  console.log(JSON.stringify(result));
  return result;
}

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Présences UC')
    .addItem('Installer / réparer le classeur', 'setupSystem_')
    .addItem('Activer et synchroniser les archives', 'activerArchivesPrivees_')
    .addItem('Actualiser le dashboard', 'refreshDashboardFromMenu_')
    .addItem('Générer les feuilles événement', 'generateAllEventSheetsForActiveYear_')
    .addSeparator()
    .addItem('Importer les événements en masse', 'importEventsFromSheet')
    .addItem('Exporter la feuille active en PDF', 'exportActiveSheetPdf_')
    .addItem('Activer les confirmations et rappels mail', 'activerNotifications_')
    .addItem('Désactiver les mails automatiques', 'desactiverNotifications_')
    .addToUi();
}

function doGet(e) {
  // Seul le serveur vérifie la planification, sans paramètre ni données du visiteur.
  try { ensureArchiveClock_(); } catch (_) { /* La page reste disponible. */ }
  const page = String(e && e.parameter && e.parameter.page || 'public').toLowerCase();
  const templateName = page === 'admin' ? 'Admin' : page === 'jeunes' ? 'Youth' : ['activation-bureau','mot-de-passe-bureau'].includes(page) ? 'BureauActivation' : 'Public';
  const template = HtmlService.createTemplateFromFile(templateName);
  const urls = getAppUrls_();
  template.publicUrl = urls.publicUrl;
  template.adminUrl = urls.adminUrl;
  template.youthUrl = urls.youthUrl;
  template.appVersion = UC_APP.version;
  // Les raccourcis ne présélectionnent qu'un écran connu et une année valide.
  // Les droits restent vérifiés après connexion, même pour un lien enregistré.
  template.registryState = 'ucRegWaiting';
  if(page==='admin'){
    try{template.registryState='ucReg'+regEnsure_();}catch(_){}
  }
  const bureauView = page === 'admin' ? String(e.parameter.vue || '') : '';
  template.youthInitialTab = page === 'jeunes' && e.parameter.vue === 'passes' ? 'past' : '';
  const youthYear = page === 'jeunes' && typeof e.parameter.annee === 'string' ? e.parameter.annee : '';
  template.youthInitialYear = /^\d{4}$/.test(youthYear) && Number(youthYear) >= 2020 && Number(youthYear) <= 2100 ? youthYear : '';
  template.bureauInitialTab = bureauView === 'passes' ? 'past' : bureauView === 'acces' ? 'access-admin'
    : ['agapes', 'integrations', 'registre', 'doublons'].includes(bureauView) ? bureauView : '';
  template.bureauCredentialFlow = page === 'mot-de-passe-bureau' ? 'reset' : 'activation';
  // L'accueil commun évite une boucle vers les portes d'entrée qui demandent leur code.
  template.homeUrl = UC_APP.defaults.landingPageUrl;
  const memberView = page === 'public' && e && e.parameter ? String(e.parameter.vue || '').toLowerCase() : '';
  template.memberInitialTab = memberView === 'passes' ? 'past' : memberView === 'caisse-jeunes' ? 'cash' : memberView === 'agapes' ? 'agapes' : 'main';

  return template
    .evaluate()
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setTitle(page === 'admin' ? 'Dashboard admin - Présences Cayenne de Paris' : page === 'jeunes' ? 'Bureau des jeunes - Cayenne de Paris' : page === 'activation-bureau' ? 'Créer mon accès Bureau - Cayenne de Paris' : page === 'mot-de-passe-bureau' ? 'Réinitialiser mon mot de passe Bureau - Cayenne de Paris' : 'Présences Cayenne de Paris')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

function setupSystem_() {
  const ss = getSpreadsheet_();
  ensureSheet_(ss, UC_APP.sheets.parametres);
  ensureSheet_(ss, UC_APP.sheets.membres);
  ensureSheet_(ss, UC_APP.sheets.calendrier);
  ensureSheet_(ss, UC_APP.sheets.reponses);
  ensureSheet_(ss, UC_APP.sheets.suivi);
  ensureSheet_(ss, UC_APP.sheets.dashboard);
  ensureSheet_(ss, UC_APP.sheets.modeleCr);
  ensureSheet_(ss, UC_APP.sheets.eventBase);
  ensureSheet_(ss, UC_APP.sheets.importEvents);

  setupParametres_(ss.getSheetByName(UC_APP.sheets.parametres));
  setupTable_(ss.getSheetByName(UC_APP.sheets.membres), UC_APP.headers.membres);
  setupTable_(ss.getSheetByName(UC_APP.sheets.calendrier), UC_APP.headers.calendrier);
  setupTable_(ss.getSheetByName(UC_APP.sheets.reponses), UC_APP.headers.reponses);
  setupTable_(ss.getSheetByName(UC_APP.sheets.eventBase), UC_APP.headers.eventBase);
  seedEventBase_(ss.getSheetByName(UC_APP.sheets.eventBase));
  setupEventImportSheet_();
  seedCalendar_(ss.getSheetByName(UC_APP.sheets.calendrier));
  setupSuiviSheet_(ss.getSheetByName(UC_APP.sheets.suivi));
  refreshDashboardSheet_();
  setupModeleCr_(ss.getSheetByName(UC_APP.sheets.modeleCr));
  applyValidations_();
  sortMembersByRank_();
  try { ensureMemberSortTrigger_(); } catch (_) {}
  const eventSheets = generateAllEventSheets_(getSettings_().annee_active);

  return {
    ok: true,
    message: 'Classeur prêt. ' + eventSheets.length + ' feuille(s) événement générée(s). Complétez MEMBRES et CALENDRIER, puis déployez le formulaire.'
  };
}

function memberDashboard_(year) {
  const data = computeDashboard_(year);
  return {
    year: data.year,
    kpis: {
      events: Number(data.kpis.events || 0),
      members: Number(data.kpis.members || 0),
      responses: Number(data.kpis.responses || 0),
      presents: Number(data.kpis.presents || 0),
      absent: Number(data.kpis.absent || 0),
      excused: Number(data.kpis.excused || 0),
      aids: Number(data.kpis.aids || 0),
      noResponse: Number(data.kpis.noResponse || 0)
    },
    monthly: (data.monthly || []).map(function(month) {
      return {
        month: month.month,
        label: month.label,
        events: Number(month.events || 0),
        responses: Number(month.responses || 0),
        presents: Number(month.presents || 0),
        absent: Number(month.absent || 0),
        excused: Number(month.excused || 0),
        aids: Number(month.aids || 0),
        noResponse: Number(month.noResponse || 0)
      };
    }),
    events: (data.events || []).map(function(event) {
      return {
        id: event.id,
        finished: event.finished, endsAt: event.endsAt,
        title: event.title,
        type: event.type,
        date: event.date,
        presents: Number(event.presents || 0),
        absent: Number(event.absent || 0),
        excused: Number(event.excused || 0),
        aids: Number(event.aids || 0),
        noResponse: Number(event.noResponse || 0),
        meals: Number(event.meals || 0),
        agapeYes: Number(event.agapeYes || 0),
        agapeNo: Number(event.agapeNo || 0),
        morning: Number(event.morning || 0),
        evening: Number(event.evening || 0)
      };
    })
  };
}

/**
 * Prépare en une seule lecture les listes nominatives des présences annoncées.
 * Une réponse ancienne n'est pas comptée si une réponse plus récente l'annule.
 * Aucune donnée privée (absence, excuse, commentaire, coordonnées) n'est exposée.
 */
function presentMemberLists_(events) {
  const available = {};
  const result = {};
  events.forEach(function(event) {
    const id = clean_(event.ID_Evenement);
    if (!id) return;
    available[id] = event;
    result[id] = {eventId:id, count:0, members:[]};
  });
  const membersByKey = {};
  getRowsAsObjects_(UC_APP.sheets.membres).forEach(function(person) {
    if (!person.Nom || !person.Prenom || !isActive_(person.Actif)) return;
    membersByKey[memberKey_(person)] = person;
  });
  const latest = {};
  responseRows_().forEach(function(row) {
    const id = clean_(row.ID_Evenement), key = clean_(row.Cle_Personne);
    const person = membersByKey[key], event = available[id];
    if (!event || !person || !eventForMember_(event, person)) return;
    const compound = id + '\u001f' + key;
    const current = latest[compound];
    if (!current || asDate_(row.Horodatage) >= asDate_(current.Horodatage)) latest[compound] = row;
  });
  Object.keys(latest).forEach(function(key) {
    const row = latest[key], id = clean_(row.ID_Evenement);
    if (clean_(row.Reponse) !== 'Présent') return;
    const person = membersByKey[clean_(row.Cle_Personne)];
    if (!person || !result[id]) return;
    result[id].members.push({
      name: clean_(person.Prenom + ' ' + person.Nom),
      _sort: memberSortText_(person.Nom) + '\u001f' + memberSortText_(person.Prenom)
    });
  });
  Object.keys(result).forEach(function(id) {
    result[id].members.sort(function(a,b) { return a._sort.localeCompare(b._sort, 'fr'); });
    result[id].members = result[id].members.map(function(row) { return {name:row.name}; });
    result[id].count = result[id].members.length;
  });
  return result;
}

/** Recharge les présences annoncées sans recharger ni effacer les réponses en cours. */
function getMemberPresentLists(year, token) {
  const member = assertMember_(token);
  if (memberCredentialKind_(member) !== 'password') {
    throw new Error('Choisissez votre mot de passe personnel pour consulter les inscrits.');
  }
  setupSystemIfMissing_();
  const target = Number(year);
  if (!Number.isInteger(target) || target < 2020 || target > 2100) throw new Error('Année invalide.');
  const visible = getEventsForYear_(target).filter(function(e) { return eventForMember_(e, member) && !eventWindow_(e).finished; });
  return presentMemberLists_(visible);
}

function getPublicConfig(token, requestedYear) {
  const member = assertMember_(token);
  setupSystemIfMissing_();
  const settings = getSettings_();
  const urls = getAppUrls_(settings);
  const year = requestedYear == null || requestedYear === '' ? Number(settings.annee_active || UC_APP.defaults.activeYear) : Number(requestedYear);
  if (!Number.isInteger(year) || year < 2020 || year > 2100) throw new Error('Année invalide.');
  const permittedEvents = getEventsForYear_(year).filter(function(e) { return eventForMember_(e, member); });
  const formatted = permittedEvents.map(function(e) { return formatEventForClient_(e, member); });
  const passwordReady = memberCredentialKind_(member) === 'password';
  // Les inscriptions n'ont de sens qu'avant la fin. Le pointage se lit à la demande.
  const upcoming = permittedEvents.filter(function(e,i) { return !formatted[i].finished; });
  return {
    activeYear: year,
    version: UC_APP.version,
    today: formatDate_(new Date()),
    profile: memberProfile_(member),
    mustChoosePassword: memberCredentialKind_(member) !== 'password',
    notifications: {enabled: PropertiesService.getScriptProperties().getProperty('uc.mail.enabled') === 'true'},
    responses: memberResponses_(member, year),
    dashboard: memberDashboard_(year),
    // Noms des seuls inscrits « Présent », limités aux événements autorisés.
    presentMembers: passwordReady ? presentMemberLists_(upcoming) : {},
    urls: { publicUrl: urls.publicUrl },
    statuses: getOptionList_('D', UC_APP.defaults.statuses),
    cayennes: getOptionList_('E', UC_APP.defaults.cayennes),
    responseTypes: ['Présent', 'Absent', 'Absent excusé'],
    causes: Array.from(new Set(getOptionList_('G', UC_APP.defaults.causes).concat(['Autres']))),
    eventTypes: getOptionList_('H', UC_APP.defaults.eventTypes),
    events: formatted.filter(function(e) { return !e.finished; }),
    archivedEvents: formatted.filter(function(e) {
      return e.finished && (clean_(e.type) !== 'Réunion compagnon' || clean_(member.Statut) === 'Compagnon');
    }).reverse()
  };
}

/**
 * Liste nominative des seules présences annoncées à un événement.
 * Lecture réservée à un membre connecté, dont le statut/Cayenne
 * autorise l'accès à cet événement. Les coordonnées, excuses, motifs,
 * commentaires et pointages réels ne sont jamais renvoyés.
 */
function getEventPresentMembers(eventId, token) {
  const member = assertMember_(token);
  if (memberCredentialKind_(member) !== 'password') {
    throw new Error('Choisissez votre mot de passe personnel pour consulter les inscrits.');
  }
  setupSystemIfMissing_();
  const id = clean_(eventId);
  if (!id || id.length > 180) throw new Error('Événement invalide.');
  const event = calendarRows_().find(function(row) { return row.ID_Evenement === id; });
  if (!event || !isActive_(event.Actif) || !eventForMember_(event, member)) {
    throw new Error('Cet événement ne fait pas partie des rendez-vous accessibles à votre profil.');
  }
  if (eventWindow_(event).finished) throw new Error('Cet événement est terminé. Consultez les événements passés.');
  return presentMemberLists_([event])[id];
}

function getBootstrapConfig() {
  setupSystemIfMissing_();
  const settings = getSettings_();
  return {
    version: UC_APP.version,
    statuses: getOptionList_('D', UC_APP.defaults.statuses),
    activeYear: Number(settings.annee_active || UC_APP.defaults.activeYear),
    urls: getAppUrls_(settings),
    eventTemplates: getEventTemplates_(),
    eventTypes: getOptionList_('H', UC_APP.defaults.eventTypes),
    cayennes: getOptionList_('E', UC_APP.defaults.cayennes)
  };
}

function getAdminConfig(adminPin) {
  assertBureauAccess_(adminPin, 'presences', 'read');
  setupSystemIfMissing_();
  const settings = getSettings_();
  return {
    version: UC_APP.version,
    statuses: getOptionList_('D', UC_APP.defaults.statuses),
    activeYear: Number(settings.annee_active || UC_APP.defaults.activeYear),
    urls: getAppUrls_(settings),
    eventTemplates: getEventTemplates_(),
    eventTypes: getOptionList_('H', UC_APP.defaults.eventTypes),
    cayennes: getOptionList_('E', UC_APP.defaults.cayennes)
  };
}

function createEventFromTemplate(payload, adminPin) {
  assertBureauAccess_(adminPin, 'presences', 'manage');
  setupSystemIfMissing_();
  return accessLocked_(function() {
  assertBureauAccess_(adminPin, 'presences', 'manage');
  payload = payload || {};
  if (payload.agapes && payload.agapes.enabled === true) assertBureauAccess_(adminPin, 'agapes', 'manage');

  const date = parseInputDate_(payload.date);
  if (!date) throw new Error('Date obligatoire pour créer l’événement.');

  const templates = getEventTemplates_();
  const template = templates.filter(function(row) { return row.id === clean_(payload.templateId); })[0] || {};
  const title = clean_(payload.title || template.defaultTitle || template.name);
  if (!title) throw new Error('Titre obligatoire.');

  const event = {
    ID_Evenement: makeEventId_(date, title),
    Annee: date.getFullYear(),
    Date: date,
    Titre: title,
    Type_Evenement: clean_(payload.type || template.type || 'Autre'),
    Heure_Debut: clean_(payload.start || template.start),
    Heure_Fin: clean_(payload.end || template.end),
    Lieu: clean_(payload.place || template.place || 'Cayenne de Paris'),
    Cayenne: clean_(payload.cayenne || template.cayenne || 'Paris'),
    Categorie_CR: clean_(payload.category || template.category || 'Événement'),
    Actif: payload.active === false ? 'Non' : 'Oui',
    Commentaire: clean_(payload.comment || template.comment),
    Modalites: clean_(payload.modalites || template.modalites || 'Standard')
  };

  if (!['Standard', 'Repas et aide', 'Réception'].includes(event.Modalites)) throw new Error('Modalités invalides.');
  // Valider les agapes avant l’écriture de l’événement pour limiter les créations partielles.
  if (payload.agapes && payload.agapes.enabled === true) {
    agapesConfigValid_(event, payload.agapes);
    agapesTable_('config');
  }

  if (event.Titre.length > 200 || event.Commentaire.length > 2000 || event.Lieu.length > 300) throw new Error('Texte trop long.');
  ['Heure_Debut','Heure_Fin'].forEach(function(k) { if (event[k] && !/^([01]\d|2[0-3]):[0-5]\d$/.test(event[k])) throw new Error('Horaire invalide.'); });
  Object.assign(event, validateAudience_(payload), {Version: Utilities.getUuid(), Modifie_Le: new Date()});
  const sheet = getSpreadsheet_().getSheetByName(UC_APP.sheets.calendrier);
  queueFollowup_([event.ID_Evenement]);
  writeRecord_(UC_APP.sheets.calendrier, sheet.getLastRow() + 1, event);
  let agapesMessage = '';
  if (payload.agapes && payload.agapes.enabled === true) {
    try {
      agapesUpsertConfig_(event, payload.agapes);
      agapesMessage = ' Inscriptions à la préparation des agapes ouvertes.';
    } catch (error) {
      // Le calendrier est déjà enregistré : ne pas demander au bureau de créer
      // un doublon. Le module Organisation agapes permet de reprendre la liaison.
      agapesMessage = ' L’événement est créé, mais les agapes doivent être vérifiées dans « Organisation agapes ».';
    }
  }

  return {
    ok: true,
    event: formatEventForClient_(event),
    message: 'Événement créé : ' + event.Titre + agapesMessage
  };
  });
}


function eventImportHeaders_() {
  return ['À importer','Modèle (optionnel)','Date','Titre','Type événement','Heure début','Heure fin','Lieu','Cayenne','Catégorie CR','Modalités','Sociétaire','Aspirant','Compagnon','Paris','Autre','Commentaire','Actif','Contrôle','Résultat import','ID créé','Importé le'];
}

function setupEventImportSheet_() {
  const ss = getSpreadsheet_(), sheet = ensureSheet_(ss, UC_APP.sheets.importEvents);
  const width = eventImportHeaders_().length;

  sheet.getRange(1,1).setValue('IMPORT MASSIF DES ÉVÉNEMENTS');
  sheet.getRange(2,1).setValue('1 ligne = 1 événement. Remplissez les lignes, cochez « À importer », puis utilisez Présences UC > Importer les événements en masse.');
  sheet.getRange(3,1).setValue('Le modèle est optionnel : s’il est choisi, les champs laissés vides reprennent ses valeurs. Vos saisies manuelles restent prioritaires.');
  sheet.getRange(4,1).setValue('Public concerné : cochez les statuts et/ou Cayennes voulus. Aucune case cochée = événement visible par tout le monde.');
  sheet.getRange(5,1).setValue('Fonctionnement Cayenne : Réunions = agapes proposées automatiquement ; « Repas et aide » = repas/aide jour J ; « Réception » = créneaux matin/soir. Les doublons date + titre sont ignorés.');
  sheet.getRange(6,1,1,width).setValues([eventImportHeaders_()]);

  sheet.setFrozenRows(6);
  try { sheet.setHiddenGridlines(true); } catch (_) {}

  sheet.getRange(1,1,1,width).setBackground('#72111E').setFontColor('#FFFFFF').setFontWeight('bold').setFontSize(14);
  sheet.getRange(2,1,4,width).setWrap(true).setFontColor('#4B5563');
  sheet.getRange(6,1,1,width).setBackground('#72111E').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center').setVerticalAlignment('middle').setWrap(true);
  sheet.getRange('A7:V500').setVerticalAlignment('middle').setWrap(true);
  sheet.getRange('A7:A500').insertCheckboxes();
  sheet.getRange('L7:P500').insertCheckboxes();
  sheet.getRange('C7:C500').setNumberFormat('yyyy-mm-dd');
  sheet.getRange('F7:G500').setNumberFormat('hh:mm');
  sheet.getRange('V7:V500').setNumberFormat('yyyy-mm-dd hh:mm');
  sheet.getRange('S7:V500').setBackground('#F7F7F7').setFontColor('#595959').setFontStyle('italic');

  const templates = getEventTemplates_().map(function(t){ return clean_(t.name); }).filter(Boolean);
  if (templates.length) setListValidation_(sheet.getRange('B7:B500'), templates);
  setListValidation_(sheet.getRange('E7:E500'), getOptionList_('H', UC_APP.defaults.eventTypes));
  setListValidation_(sheet.getRange('I7:I500'), getOptionList_('E', UC_APP.defaults.cayennes));
  setListValidation_(sheet.getRange('J7:J500'), ['Réunion','Cours','Événement','Travail']);
  setListValidation_(sheet.getRange('K7:K500'), ['Standard','Repas et aide','Réception']);
  setListValidation_(sheet.getRange('R7:R500'), ['Oui','Non']);

  const widths = [85,220,105,220,175,90,90,190,100,120,130,85,85,85,75,75,270,80,95,270,190,145];
  widths.forEach(function(value,index){ sheet.setColumnWidth(index+1,value); });
  sheet.setRowHeight(6,42);
  return sheet;
}

function eventImportSelected_(value) {
  if (value === true) return true;
  const text = clean_(value).toLowerCase();
  return text === 'oui' || text === 'true' || text === '1' || text === 'x';
}

function eventImportDate_(value) {
  if (value instanceof Date && !isNaN(value)) return parseInputDate_(Utilities.formatDate(value, Session.getScriptTimeZone(), 'yyyy-MM-dd'));
  return parseInputDate_(clean_(value));
}

function eventImportTime_(value) {
  if (value instanceof Date && !isNaN(value)) return formatEventTime_(value);
  return clean_(value);
}

function eventImportId_(date, title, used) {
  const base = 'EVT-' + Utilities.formatDate(date, Session.getScriptTimeZone(), 'yyyyMMdd') + '-' + slug_(title).substring(0, 40);
  let id = base, suffix = 2;
  while (used.has(id)) id = base + '-' + suffix++;
  used.add(id);
  return id;
}

function importEventsFromSheet() {
  // Cette entrée est réservée au menu/tableur ouvert par son propriétaire.
  // Elle ne doit pas servir de détour public aux droits du portail.
  assertMailOperator_();
  setupSystemIfMissing_();
  const result = accessLocked_(function() {
    const ss = getSpreadsheet_(), importSheet = ss.getSheetByName(UC_APP.sheets.importEvents);
    if (!importSheet) throw new Error('Onglet IMPORT_EVENEMENTS introuvable.');
    const firstRow = 7, width = eventImportHeaders_().length, lastRow = importSheet.getLastRow();
    if (lastRow < firstRow) return {ok:true, imported:0, skipped:0, errors:0, eventIds:[]};

    const values = importSheet.getRange(firstRow,1,lastRow-firstRow+1,width).getValues();
    const templates = getEventTemplates_(), allowedTypes = getOptionList_('H', UC_APP.defaults.eventTypes), allowedCayennes = getOptionList_('E', UC_APP.defaults.cayennes);
    const calendarSheet = ss.getSheetByName(UC_APP.sheets.calendrier), table = getTableData_(UC_APP.sheets.calendrier);
    const headers = calendarSheet.getRange(table.headerRow,1,1,calendarSheet.getLastColumn()).getValues()[0].map(clean_);
    const existing = calendarRows_(), usedIds = new Set(existing.map(function(e){ return clean_(e.ID_Evenement); }).filter(Boolean));
    const duplicateKeys = new Map();
    existing.forEach(function(e){ duplicateKeys.set(formatDate_(e.Date)+'|'+slug_(e.Titre), clean_(e.ID_Evenement)); });

    const records = [], importedIds = [];
    let imported = 0, skipped = 0, errors = 0;
    const now = new Date();

    values.forEach(function(row, index) {
      if (!eventImportSelected_(row[0])) return;
      const line = firstRow + index;
      try {
        if (clean_(row[20])) {
          row[0] = false; row[18] = 'OK'; row[19] = 'Déjà importé : ' + clean_(row[20]); skipped++; return;
        }

        const templateRef = clean_(row[1]);
        const template = templates.filter(function(t){ return t.id === templateRef || t.name === templateRef; })[0] || {};
        if (templateRef && !template.id) throw new Error('Modèle inconnu.');

        const date = eventImportDate_(row[2]);
        const title = clean_(row[3] || template.defaultTitle || template.name);
        const type = clean_(row[4] || template.type || 'Autre');
        const start = eventImportTime_(row[5]) || clean_(template.start);
        const end = eventImportTime_(row[6]) || clean_(template.end);
        const place = clean_(row[7] || template.place || 'Cayenne de Paris');
        const cayenne = clean_(row[8] || template.cayenne || 'Paris');
        const category = clean_(row[9] || template.category || 'Événement');
        const modalites = clean_(row[10] || template.modalites || 'Standard');
        const comment = clean_(row[16] || template.comment);
        const active = clean_(row[17] || template.active || 'Oui');
        const statuses = ['Sociétaire','Aspirant','Compagnon'].filter(function(_, i){ return eventImportSelected_(row[11+i]); });
        const publicCayennes = ['Paris','Autre'].filter(function(_, i){ return eventImportSelected_(row[14+i]); });

        if (!date) throw new Error('Date obligatoire au format AAAA-MM-JJ.');
        if (!title) throw new Error('Titre obligatoire, directement ou via un modèle.');
        if (!allowedTypes.includes(type)) throw new Error('Type d’événement invalide.');
        if (!allowedCayennes.includes(cayenne)) throw new Error('Cayenne invalide.');
        if (!['Standard','Repas et aide','Réception'].includes(modalites)) throw new Error('Modalités invalides.');
        if (!['Oui','Non'].includes(active)) throw new Error('Actif doit être Oui ou Non.');
        if (title.length > 200 || comment.length > 2000 || place.length > 300) throw new Error('Texte trop long.');
        [start,end].forEach(function(time){ if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error('Horaire invalide.'); });

        const duplicateKey = formatDate_(date)+'|'+slug_(title);
        if (duplicateKeys.has(duplicateKey)) {
          const existingId = duplicateKeys.get(duplicateKey);
          row[0] = false; row[18] = 'OK'; row[19] = 'Déjà présent dans CALENDRIER'; row[20] = existingId; skipped++; return;
        }

        const event = {
          ID_Evenement:eventImportId_(date,title,usedIds), Annee:date.getFullYear(), Date:date, Titre:title, Type_Evenement:type,
          Heure_Debut:start, Heure_Fin:end, Lieu:place, Cayenne:cayenne, Categorie_CR:category, Actif:active,
          Commentaire:comment, Modalites:modalites, Public_Statuts:statuses.join(' ; '), Public_Cayennes:publicCayennes.join(' ; '),
          Version:Utilities.getUuid(), Modifie_Le:now
        };
        const recordRow = headers.map(function(header){
          if (header === 'Date') return formatDate_(date);
          return Object.prototype.hasOwnProperty.call(event,header) ? sheetLiteral_(event[header]) : '';
        });
        records.push(recordRow); importedIds.push(event.ID_Evenement); duplicateKeys.set(duplicateKey,event.ID_Evenement);
        row[0] = false; row[18] = 'OK'; row[19] = 'Importé : ' + title; row[20] = event.ID_Evenement; row[21] = now; imported++;
      } catch (error) {
        row[18] = 'ERREUR'; row[19] = 'Ligne ' + line + ' · ' + clean_(error.message || error).slice(0, 240); errors++;
      }
    });

    if (records.length) {
      const start = calendarSheet.getLastRow()+1;
      // Prevent Google Sheets from converting a literal 19:00 into a
      // time-only Date anchored in 1899 (Paris had a +00:09:21 offset).
      calendarSheet.getRange(start,3,records.length,1).setNumberFormat('@');
      calendarSheet.getRange(start,6,records.length,2).setNumberFormat('@');
      calendarSheet.getRange(start,1,records.length,headers.length).setValues(records);
    }
    values.sort(function(a,b){
      const dateA=eventImportDate_(a[2]),dateB=eventImportDate_(b[2]);
      if(dateA&&dateB){const delta=dateA-dateB;return delta||clean_(a[3]).localeCompare(clean_(b[3]),'fr');}
      if(dateA)return -1;if(dateB)return 1;
      const filledA=a.slice(1,11).some(function(value){return clean_(value);}),filledB=b.slice(1,11).some(function(value){return clean_(value);});
      return filledA===filledB?0:filledA?-1:1;
    });
    importSheet.getRange(firstRow,1,values.length,width).setValues(values);
    return {ok:errors===0, imported:imported, skipped:skipped, errors:errors, eventIds:importedIds};
  });

  if (result.eventIds.length) queueFollowup_(result.eventIds);
  try {
    if (SpreadsheetApp.getUi) SpreadsheetApp.getUi().alert('Import massif terminé', result.imported + ' événement(s) importé(s), ' + result.skipped + ' ignoré(s), ' + result.errors + ' erreur(s).', SpreadsheetApp.getUi().ButtonSet.OK);
  } catch (_) {}
  return result;
}

function submitResponses(payload, token) {
  // Persist first under the write lock. Slow mail/report work must happen only
  // after releasing it so members do not block one another.
  const result = accessLocked_(function() {
    return submitMemberResponses_(payload, assertMember_(token));
  });

  const responseIds = Array.isArray(result._newResponseIds) ? result._newResponseIds.slice() : [];
  delete result._newResponseIds;
  if (!responseIds.length) return result;

  let mailResult = null;
  try {
    // Confirm only the rows created by this save. The 5-minute worker remains
    // the fallback for quota/pending work and continues to handle reminders.
    mailResult = traiterMails_(responseIds, new Date());
  } catch (error) {
    result.warning = 'Vos réponses sont enregistrées. L’état de la confirmation mail doit être vérifié par le bureau.';
  }

  try {
    // Consume the dashboard/event jobs immediately when the worker is free.
    // Jobs remain durable, so a busy/failing worker will retry them later.
    withBackgroundLease_(function() { return {ok:true, done:processFollowups_()}; });
  } catch (error) {
    // Saving the member response is authoritative; synthesis failures must
    // never roll it back. The queued jobs remain for the 5-minute fallback.
  }

  if (!result.warning) {
    if (mailResult && mailResult.enabled && mailResult.sent >= responseIds.length) {
      result.message += responseIds.length === 1
        ? ' Confirmation envoyée immédiatement par mail.'
        : ' Confirmations envoyées immédiatement par mail.';
    } else if (mailResult && mailResult.enabled && mailResult.sent > 0) {
      result.message += ' Une partie des confirmations a été envoyée immédiatement ; les autres restent suivies par le système.';
    } else if (mailResult && mailResult.enabled && mailResult.pending > 0) {
      result.message += ' La confirmation mail n’a pas été remise immédiatement ; elle reste suivie par le système.';
    } else if (mailResult && !mailResult.enabled) {
      result.message += ' Les mails ne sont pas encore activés par le bureau.';
    }
  }
  return result;
}

function submitMemberResponses_(payload, member) {
  setupSystemIfMissing_();
  payload = Object.assign({}, payload || {}, memberProfile_(member));
  if (!payload.nom || !payload.prenom || !getOptionList_('D', UC_APP.defaults.statuses).includes(payload.statut) || !getOptionList_('E', UC_APP.defaults.cayennes).includes(payload.cayenne)) throw new Error('Votre profil doit être corrigé par le bureau : statut ou Cayenne invalide.');
  if (!/^[a-zA-Z0-9-]{16,80}$/.test(payload.requestId || '')) throw new Error('Actualisez la page avant de réessayer.');
  const batch = Array.isArray(payload.answers);
  const answers = batch ? payload.answers : Array.from(new Set(payload.eventIds || [])).map(function(id) { return Object.assign({}, payload, {eventId:id}); });
  if (!answers.length || answers.length > 200) throw new Error('Répondez à au moins un événement (200 maximum par envoi).');
  const eventsById = indexBy_(calendarRows_(), 'ID_Evenement');
  const seen = new Set();
  const causesAllowed = getOptionList_('G', UC_APP.defaults.causes).concat(['Autres']);
  // Validate the entire batch before writing a single response.
  const normalized = answers.map(function(answer) {
    const a = Object.assign({}, answer);
    a.eventId = clean_(a.eventId);
    const event = eventsById[a.eventId];
    if (!event || !isActive_(event.Actif)) throw new Error('Un événement sélectionné n’est plus disponible. Actualisez le calendrier.');
    if (!eventForMember_(event, member)) throw new Error('Cet événement ne concerne plus votre profil. Actualisez le calendrier.');
    if (a.eventVersion && a.eventVersion !== eventVersion_(event)) throw new Error('Un événement a été modifié par le bureau. Actualisez le calendrier avant de confirmer.');
    if (seen.has(a.eventId)) throw new Error('Un événement apparaît deux fois dans votre envoi.');
    seen.add(a.eventId);
    a.reponse = clean_(a.reponse);
    if (!['Présent', 'Absent', 'Absent excusé', 'Disponible pour aider'].includes(a.reponse)) throw new Error('Réponse invalide. Choisissez Présent, Absent ou Absent excusé.');
    const legacyAid = a.reponse === 'Disponible pour aider';
    if (legacyAid) a.reponse = 'Présent';
    a.causes = Array.isArray(a.causes) ? a.causes.map(clean_).filter(Boolean) : [];
    if (a.causes.some(function(c) { return !causesAllowed.includes(c); })) throw new Error('Motif d’absence invalide.');
    ['precision','commentaire'].forEach(function(key) { a[key] = clean_(a[key]); if (a[key].length > 2000) throw new Error('Limitez vos précisions à 2 000 caractères.'); });
    if (a.reponse !== 'Absent excusé') { a.causes = []; a.precision = ''; }
    else {
      if (batch && !a.causes.length) throw new Error('Choisissez un motif pour votre excuse.');
      if ((a.causes.includes('Autres') || a.causes.includes('Engagement compagnonnique ailleurs')) && !a.precision) throw new Error('Précisez le motif de votre excuse.');
    }
    a.participation = clean_(a.participation);
    a.creneaux = Array.isArray(a.creneaux) ? Array.from(new Set(a.creneaux.map(clean_))) : [];
    const mode = clean_(event.Modalites || 'Standard');
    const meetingWithAgape = ['Réunion des jeunes','Réunion compagnon'].includes(clean_(event.Type_Evenement));
    if (a.reponse !== 'Présent') { a.participation = ''; a.creneaux = []; }
    else if (meetingWithAgape) {
      if (!['Agapes : Oui','Agapes : Non'].includes(a.participation)) throw new Error('Indiquez si vous participerez aux agapes après la réunion.');
      a.creneaux = [];
    } else if (mode === 'Repas et aide') {
      if (!['Repas seulement', 'Repas et aide', 'Aide seulement (sans repas)'].includes(a.participation)) throw new Error('Choisissez votre participation au repas et à l’aide.');
      a.creneaux = [];
    } else if (mode === 'Réception') {
      if (!a.creneaux.length || a.creneaux.some(function(v) { return !['Matin', 'Soir'].includes(v); })) throw new Error('Choisissez le matin et/ou le soir pour la réception.');
      a.participation = '';
    } else { a.participation = ''; a.creneaux = []; }
    a.aide = a.reponse === 'Présent' && (mode === 'Repas et aide' ? a.participation !== 'Repas seulement' : legacyAid || a.aideDisponible === true);
    ['heureDebutAide', 'heureFinAide'].forEach(function(key) {
      a[key] = a.aide ? clean_(a[key]) : '';
      if (a[key] && !/^([01]\d|2[0-3]):[0-5]\d$/.test(a[key])) throw new Error('Horaire d’aide invalide.');
    });
    return a;
  });
  const sheet = getSpreadsheet_().getSheetByName(UC_APP.sheets.reponses);
  const existing = indexBy_(responseRows_(), 'ID_Reponse');
  const existingIds = new Set(Object.keys(existing));
  const now = new Date(), key = memberKey_(member), receipts = [];
  const savedRows = [];
  normalized.forEach(function(a) {
    const event = eventsById[a.eventId], date = asDate_(event.Date);
    const responseId = payload.requestId + ':' + accessHash_(key) + ':' + a.eventId;
    receipts.push({eventId: a.eventId, savedAt: existing[responseId] ? asDate_(existing[responseId].Horodatage).toISOString() : now.toISOString()});
    if (existingIds.has(responseId)) return;
    if (eventWindow_(event).finished) throw new Error('Cet événement est terminé. Votre réponse précédente est conservée. Actualisez le calendrier.');
    savedRows.push([responseId, now, 'Réponse événement', eventYear_(event), event.ID_Evenement, date, event.Titre, event.Type_Evenement,
      payload.nom, payload.prenom, clean_(payload.email), clean_(payload.telephone), payload.statut, payload.cayenne,
      a.reponse, a.causes.join(' ; '), a.precision, a.aide ? 'Oui' : 'Non', a.heureDebutAide, a.heureFinAide, a.commentaire, key,
      date ? Utilities.formatDate(date, Session.getScriptTimeZone(), 'yyyy-MM') : '', date ? getWeekNumber_(date) : '', '', a.participation, a.creneaux.join(' ; ')]);
  });
  if (savedRows.length) {
    sheet.getRange(sheet.getLastRow() + 1, 1, savedRows.length, UC_APP.headers.reponses.length).setValues(savedRows.map(function(row) { return row.map(sheetLiteral_); }));
    SpreadsheetApp.flush();
    // Queue only after the write is durable so a concurrent worker can never
    // rebuild a dashboard/report from data that has not been committed yet.
    queueFollowup_(savedRows.map(function(row) { return row[4]; }));
  }
  return {
    ok:true,
    saved:answers.length,
    receipts:receipts,
    warning:'',
    message:answers.length + ' réponse(s) enregistrée(s). Vous pouvez les modifier à tout moment.',
    _newResponseIds:savedRows.map(function(row) { return row[0]; })
  };
}

function getDashboardData(year, adminPin) {
  const access = assertBureauAccess_(adminPin, 'presences', 'read');
  setupSystemIfMissing_();
  const data = computeDashboard_(Number(year || getSettings_().annee_active || UC_APP.defaults.activeYear));
  if (access.administrator) {
    data.notifications = notificationStatus_();
    data.background = backgroundStatus_();
    data.archiveFolderUrl = 'https://drive.google.com/drive/folders/1qsNgPXGC-N--VxaLpq-mAs5NFKt0x0ln';
    data.archiveError = data.background.archiveError || '';
  } else {
    // Les motifs d'absence et le diagnostic système restent à l'administration.
    delete data.causes;
  }
  data.version = UC_APP.version;
  data.calendar = calendarRows_().filter(function(e) { return eventYear_(e) === data.year; }).sort(function(a,b) { return asDate_(a.Date) - asDate_(b.Date); }).map(function(e) { return Object.assign(formatEventForClient_(e), {agenda: agendaAdminInfo_(e)}); });
  return data;
}

function getYouthDashboardData(year, token) {
  const session = assertYouthAdmin_(token);
  setupSystemIfMissing_();
  const targetYear = Number(year || getSettings_().annee_active || UC_APP.defaults.activeYear);
  if (!Number.isInteger(targetYear) || targetYear < 2020 || targetYear > 2100) throw new Error('Année invalide.');
  const data = computeDashboard_(targetYear, youthMemberAllowed_, function(event) { return clean_(event.Type_Evenement) !== 'Réunion compagnon'; });
  const youthMembers = getRowsAsObjects_(UC_APP.sheets.membres).filter(function(member) {
    return member.Nom && member.Prenom && isActive_(member.Actif) && youthMemberAllowed_(member);
  });
  data.version = UC_APP.version;
  // Revoir les droits à chaque actualisation, y compris si un profil vient d’être modifié.
  const grant = session.shared === false && session.key ? youthGrant_(session.key) : null;
  data.youthRights = grant ? (grant.enabled ? grant.rights : []) : youthSharedRightIds_();
  if (!data.youthRights.includes('attendance')) delete data.attendance;
  if (grant && grant.enabled && grant.rights.includes('caisse_jeunes')) {
    const mouvements = bureauLaunchTargets_().caisse_jeunes;
    data.youthCashLinks = {mouvements:mouvements, comptage:mouvements.replace('?page=mouvements','?page=comptage')};
  }
  data.eventTypes = getOptionList_('H', UC_APP.defaults.eventTypes).filter(function(type) { return clean_(type) !== 'Réunion compagnon'; });
  data.cayennes = getOptionList_('E', UC_APP.defaults.cayennes);
  data.calendar = calendarRows_()
    .filter(function(e) {
      return eventYear_(e) === data.year && isActive_(e.Actif) && clean_(e.Type_Evenement) !== 'Réunion compagnon' && youthMembers.some(function(member) { return eventForMember_(e, member); });
    })
    .sort(function(a,b) { return asDate_(a.Date) - asDate_(b.Date); })
    .map(function(e) { return Object.assign(formatEventForClient_(e), {agenda:agendaAdminInfo_(e), report:reportAdminInfo_(e)}); });
  return data;
}


function youthEventImportHeaders_() {
  return ['À importer','Modèle (optionnel)','Date','Nom de l’événement','Début','Fin','Lieu','Choix proposés aux membres','Type','Cayenne','Commentaire','Contrôle','Résultat import','ID créé','Importé le'];
}

function getYouthEventImportInfo(token) {
  assertYouthRight_(token, 'import');
  return {
    url: UC_APP.defaults.youthImportSpreadsheetUrl,
    spreadsheetId: UC_APP.defaults.youthImportSpreadsheetId,
    sheetName: 'IMPORT_JEUNES',
    note: 'Le tableau reprend les mêmes champs que la création d’un événement dans le Bureau des jeunes.'
  };
}

function getYouthImportSheet_() {
  let ss;
  try {
    ss = SpreadsheetApp.openById(UC_APP.defaults.youthImportSpreadsheetId);
  } catch (error) {
    throw new Error('Impossible d’ouvrir le fichier d’import. Vérifiez dans Google Drive que le compte de la Cayenne peut modifier ce fichier, puis réessayez. Aucune ligne n’a été importée.');
  }
  const sheet = ss.getSheetByName('IMPORT_JEUNES');
  if (!sheet) throw new Error('Onglet IMPORT_JEUNES introuvable dans le fichier du Bureau des jeunes.');
  // Never recreate checkboxes while reading. insertCheckboxes resets checked rows.
  const headers = youthEventImportHeaders_();
  const actual = sheet.getRange(6,1,1,headers.length).getValues()[0];
  if (!headers.every(function(h,i) { return clean_(actual[i]) === h; })) {
    throw new Error('Les colonnes de la ligne 6 ont changé. Rétablissez les en-têtes du modèle avant de continuer.');
  }
  return sheet;
}

function previewYouthEventsImport(token) {
  assertYouthRight_(token, 'import');
  return processYouthEventsImport_(true);
}

function importYouthEventsFromSheet(token) {
  assertYouthRight_(token, 'import');
  setupSystemIfMissing_();
  return accessLocked_(function() { return processYouthEventsImport_(false); });
}

// Group consecutive rows, preserving unchecked rows and all user inputs in B:K.
// Store outcomes before clearing successful checkboxes, so a retry is safe.
function writeYouthImportResults_(sheet, updates) {
  for (let i=0; i<updates.length;) {
    const start = updates[i].line, width = updates[i].values.length, state = updates[i].values[0];
    const values = [];
    while (i<updates.length && updates[i].line === start + values.length && updates[i].values.length === width && updates[i].values[0] === state) {
      values.push(updates[i++].values);
    }
    sheet.getRange(start,12,values.length,width).setValues(values);
    if (state === 'OK') {
      sheet.getRange(start,1,values.length,1).setValues(values.map(function() { return [false]; }));
    }
  }
}

function processYouthEventsImport_(preview) {
  const sheet = getYouthImportSheet_(), first = 7, count = sheet.getLastRow() - first + 1;
  const values = count > 0 ? sheet.getRange(first,1,count,youthEventImportHeaders_().length).getValues() : [];
  const result = {ok:true, imported:0, ready:0, skipped:0, errors:0, eventIds:[], rows:[]};
  if (!values.some(function(r) { return eventImportSelected_(r[0]); })) {
    result.message = 'Aucune ligne cochée. Cochez « À importer » dans le tableau.';
    return result;
  }

  const templates = getEventTemplates_().filter(function(t) { return clean_(t.type) !== 'Réunion compagnon'; });
  const allowedTypes = getOptionList_('H', UC_APP.defaults.eventTypes);
  const allowedCayennes = getOptionList_('E', UC_APP.defaults.cayennes);
  const usedIds = new Set(), duplicateKeys = new Map(), batch = new Map();
  calendarRows_().forEach(function(e) {
    usedIds.add(clean_(e.ID_Evenement));
    duplicateKeys.set(formatDate_(e.Date)+'|'+slug_(e.Titre), clean_(e.ID_Evenement));
  });
  const events = [], updates = [], now = new Date();
  values.forEach(function(row,index) {
    if (!eventImportSelected_(row[0])) return;
    const line = first + index;
    const info = {line:line, date:'', title:clean_(row[3]).slice(0,200), status:'', message:''};
    result.rows.push(info);
    try {
      const raw = row[2];
      const date = eventImportDate_(typeof raw === 'string' ? raw.trim().replace(/^(\d{2})\/(\d{2})\/(\d{4})$/, '$3-$2-$1') : raw);
      if (date) info.date = formatDate_(date).split('-').reverse().join('/');
      if (row[13] !== false && clean_(row[13])) {
        info.status = 'Déjà importé';
        info.message = 'Cette ligne a déjà un identifiant. Utilisez une ligne vide pour un nouvel événement.';
        result.skipped++;
        updates.push({line:line,values:['OK', 'Déjà importé · '+clean_(row[13])]});
        return;
      }
      const ref = clean_(row[1]);
      const template = ref ? templates.find(function(t) { return t.id === ref || t.name === ref; }) : {};
      if (!template) throw new Error('Modèle inconnu ou interdit au Bureau des jeunes.');
      const title = clean_(row[3] || template.defaultTitle || template.name);
      info.title = title.slice(0,200);
      const start = eventImportTime_(row[4]) || clean_(template.start);
      const end = eventImportTime_(row[5]) || clean_(template.end);
      const place = clean_(row[6] || template.place || 'Cayenne de Paris');
      const modalites = clean_(row[7] || template.modalites || 'Standard');
      const type = clean_(row[8] || template.type || 'Autre');
      const cayenne = clean_(row[9] || template.cayenne || 'Paris');
      const comment = clean_(row[10] || template.comment);
      if (!date) throw new Error('Date obligatoire entre 2020 et 2100, au format JJ/MM/AAAA ou AAAA-MM-JJ.');
      if (!title) throw new Error('Indiquez le nom de l’événement ou choisissez un modèle.');
      if (type === 'Réunion compagnon') throw new Error('Le Bureau des jeunes ne peut pas importer une Réunion compagnon.');
      if (!allowedTypes.includes(type)) throw new Error('Type d’événement invalide pour le Bureau des jeunes.');
      if (!allowedCayennes.includes(cayenne)) throw new Error('Cayenne invalide.');
      if (!['Standard','Repas et aide','Réception'].includes(modalites)) throw new Error('Choix proposés aux membres invalide.');
      if (title.length > 200 || comment.length > 2000 || place.length > 300) throw new Error('Limites de caractères dépassées (nom 200, lieu 300, commentaire 2 000).');
      [start,end].forEach(function(time) { if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error('Horaire invalide. Utilisez le format 19:00.'); });

      const key = formatDate_(date)+'|'+slug_(title);
      if (duplicateKeys.has(key)) {
        info.status = 'Doublon';
        info.message = batch.has(key) ? 'Même date et même nom que la ligne '+batch.get(key)+'.' : 'Un événement de même nom existe déjà à cette date.';
        result.skipped++;
        updates.push({line:line,values:['OK', 'Doublon · '+info.message, sheetLiteral_(duplicateKeys.get(key))]});
        return;
      }
      batch.set(key,line);
      info.status = preview ? 'Prêt' : 'Importé';
      info.message = [type, [start,end].filter(Boolean).join(' – '),place].filter(Boolean).join(' · ');
      if (preview) { duplicateKeys.set(key,''); return; }
      const event = {
        ID_Evenement:eventImportId_(date,title,usedIds), Annee:date.getFullYear(), Date:date, Titre:title, Type_Evenement:type,
        Heure_Debut:start, Heure_Fin:end, Lieu:place, Cayenne:cayenne, Categorie_CR:'Événement', Actif:'Oui',
        Commentaire:comment, Modalites:modalites, Public_Statuts:'Sociétaire ; Aspirant ; Compagnon', Public_Cayennes:'',
        Version:Utilities.getUuid(), Modifie_Le:now
      };
      events.push(event);
      result.eventIds.push(event.ID_Evenement);
      duplicateKeys.set(key,event.ID_Evenement);
      updates.push({line:line,values:['OK','Importé · '+title,event.ID_Evenement,now]});
    } catch (error) {
      info.status = 'Erreur';
      info.message = clean_(error.message || error).slice(0,240);
      result.errors++;
      updates.push({line:line,values:['ERREUR','Ligne '+line+' · '+info.message]});
    }
  });

  if (events.length) {
    const calendar = getSpreadsheet_().getSheetByName(UC_APP.sheets.calendrier);
    const table = getTableData_(UC_APP.sheets.calendrier);
    const headers = calendar.getRange(table.headerRow,1,1,calendar.getLastColumn()).getValues()[0].map(clean_);
    const records = events.map(function(event) {
      return headers.map(function(h) {
        if (h === 'Date') return formatDate_(event.Date);
        return Object.prototype.hasOwnProperty.call(event,h) ? sheetLiteral_(event[h]) : '';
      });
    });
    const firstNew = calendar.getLastRow()+1;
    const extra = firstNew + records.length - 1 - calendar.getMaxRows();
    if (extra > 0) calendar.insertRowsAfter(calendar.getMaxRows(),extra);
    // Keep literal time values, avoiding historical timezone offsets in 1899.
    calendar.getRange(firstNew,3,records.length,1).setNumberFormat('@');
    calendar.getRange(firstNew,6,records.length,2).setNumberFormat('@');
    calendar.getRange(firstNew,1,records.length,headers.length).setValues(records);
    result.imported = records.length;
    queueFollowup_(result.eventIds);
  }
  if (!preview) writeYouthImportResults_(sheet,updates);
  result.ok = result.errors === 0;
  result.ready = result.rows.length - result.skipped - result.errors;
  result.message = (preview ? 'Prêts à importer · '+result.ready : 'Événements créés · '+result.imported) +
    '   |   Ignorés · '+result.skipped+'   |   Erreurs · '+result.errors+'.' +
    (result.errors ? ' Corrigez les lignes en erreur dans le tableau.' : '') +
    (result.imported ? ' Sélectionnez l’année des événements pour les retrouver dans le calendrier.' : '');
  return result;
}

function createYouthEvent(payload, token) {
  assertYouthRight_(token, 'events'); setupSystemIfMissing_();
  return accessLocked_(function() {
    payload = payload || {};
    const date = parseInputDate_(payload.date), title = clean_(payload.title), type = clean_(payload.type || 'Réunion des jeunes');
    if (!date || !title || title.length > 200) throw new Error('Date et titre valides obligatoires.');
    if (type === 'Réunion compagnon') throw new Error('Le Bureau des jeunes ne peut pas créer une Réunion compagnon.');
    if (!getOptionList_('H', UC_APP.defaults.eventTypes).includes(type)) throw new Error('Type d’événement invalide.');
    const event = {
      ID_Evenement:makeEventId_(date,title), Annee:date.getFullYear(), Date:date, Titre:title, Type_Evenement:type,
      Heure_Debut:clean_(payload.start), Heure_Fin:clean_(payload.end), Lieu:clean_(payload.place || 'Cayenne de Paris'),
      Cayenne:clean_(payload.cayenne || 'Paris'), Categorie_CR:'Événement', Actif:'Oui', Commentaire:clean_(payload.comment),
      Modalites:clean_(payload.modalites || 'Standard'), Public_Statuts:'Sociétaire ; Aspirant ; Compagnon', Public_Cayennes:'',
      Version:Utilities.getUuid(), Modifie_Le:new Date()
    };
    if (!getOptionList_('E', UC_APP.defaults.cayennes).includes(event.Cayenne)) throw new Error('Cayenne invalide.');
    if (!['Standard','Repas et aide','Réception'].includes(event.Modalites)) throw new Error('Modalités invalides.');
    ['Heure_Debut','Heure_Fin'].forEach(function(k) { if (event[k] && !/^([01]\d|2[0-3]):[0-5]\d$/.test(event[k])) throw new Error('Horaire invalide.'); });
    if (event.Commentaire.length > 2000 || event.Lieu.length > 300) throw new Error('Texte trop long.');
    if (payload.agapes && payload.agapes.enabled === true) {
      agapesConfigValid_(event,payload.agapes);
      agapesTable_('config');
    }
    const sheet=getSpreadsheet_().getSheetByName(UC_APP.sheets.calendrier);
    queueFollowup_([event.ID_Evenement]);writeRecord_(UC_APP.sheets.calendrier,sheet.getLastRow()+1,event);
    let note='';
    if(payload.agapes && payload.agapes.enabled===true){
      try{agapesUpsertConfig_(event,payload.agapes);note=' Inscriptions aux agapes ouvertes.';}
      catch(error){note=' L’événement est créé, mais les agapes doivent être vérifiées dans le bureau principal.';}
    }
    return {ok:true,event:formatEventForClient_(event),message:'Événement créé : '+event.Titre+note};
  });
}

function generateEventSheet(eventId, adminPin) {
  assertBureauAccess_(adminPin, 'presences', 'manage');
  const result = withBackgroundLease_(function() { return generateEventSheet_(eventId); });
  if (result.busy) throw new Error('Les feuilles sont en cours de mise à jour. Réessayez dans quelques instants.');
  return result;
}

function generateEventSheet_(eventId) {
  setupSystemIfMissing_();

  const events = calendarRows_();
  const event = events.filter(function(row) { return row.ID_Evenement === eventId; })[0];
  if (!event) throw new Error('Événement introuvable.');

  const ss = getSpreadsheet_();
  const sheetName = makeCrSheetName_(event);
  let sheet = ss.getSheetByName(sheetName);
  if (!sheet) sheet = ss.insertSheet(sheetName);
  sheet.clear();
  sheet.setHiddenGridlines(true);

  const rows = buildEventRows_(event.ID_Evenement);
  const pointages = attendanceLatest_();
  const presentCount = rows.filter(function(row) { return row.reponse === 'Présent'; }).length;
  const excusedCount = rows.filter(function(row) { return row.reponse === 'Absent excusé'; }).length;
  const noResponseCount = rows.filter(function(row) { return row.reponse === 'Sans réponse'; }).length;
  const aidCount = rows.filter(function(row) { return row.aide === 'Oui'; }).length;

  sheet.getRange('A1:I1').merge().setValue((isActive_(event.Actif) ? 'Compte rendu présences - ' : 'ÉVÉNEMENT ANNULÉ - ') + event.Titre);
  sheet.getRange('A2:I2').merge().setValue(formatDate_(event.Date) + ' | ' + event.Type_Evenement + ' | ' + (event.Lieu || 'Lieu à préciser'));
  sheet.getRange('A1:I2').setFontWeight('bold').setFontColor('#FFFFFF').setBackground('#7A1F2B');
  sheet.getRange('A1').setFontSize(16);

  sheet.getRange('A4:B8').setValues([
    ['Présences annoncées', presentCount],
    ['Absents excusés', excusedCount],
    ['Sans réponse', noResponseCount],
    ['Disponibles pour aider', aidCount],
    ['Total suivi', rows.length]
  ]);
  sheet.getRange('D4:E6').setValues([['Absents', rows.filter(function(r) { return r.reponse === 'Absent'; }).length], ['Indécis', rows.filter(function(r) { return r.reponse === 'Je ne sais pas encore'; }).length], ['Repas confirmés', rows.filter(function(r) { return r.reponse === 'Présent' && ['Repas seulement', 'Repas et aide'].includes(r.participation); }).length]]);
  sheet.getRange('A4:A8').setFontWeight('bold').setBackground('#F2E7E9');
  sheet.getRange('B4:B8').setNumberFormat('0');

  const headers = ['Nom', 'Prénom', 'Statut', 'Cayenne', 'Réponse annoncée', 'Aide', 'Horaire', 'Participation repas / aide', 'Créneaux', 'Présence réelle'];
  sheet.getRange(10, 1, 1, headers.length).setValues([headers]);
  sheet.getRange(10, 1, 1, headers.length).setFontWeight('bold').setFontColor('#FFFFFF').setBackground('#3F3F46');

  if (rows.length) {
    const values = rows.map(function(row) {
      return [
        row.nom,
        row.prenom,
        row.statut,
        row.cayenne,
        row.reponse,
        row.aide,
        [row.heureDebut, row.heureFin].filter(Boolean).join(' - '),
        row.participation, row.creneaux,
        (pointages[eventId + '|' + row.key] || {}).Presence_Reelle || 'Non pointé'
      ];
    });
    sheet.getRange(11, 1, values.length, headers.length).setValues(values.map(function(row) { return row.map(sheetLiteral_); }));
  }

  sheet.autoResizeColumns(1, headers.length);
  sheet.setFrozenRows(10);
  colorResponseColumn_(sheet, 11, Math.max(rows.length, 1));
  markResponseReportSheet_(event.ID_Evenement, sheetName);

  return {
    ok: true,
    sheetName: sheetName,
    sheetUrl: ss.getUrl() + '#gid=' + sheet.getSheetId(),
    counts: {
      presents: presentCount,
      excuses: excusedCount,
      sansReponse: noResponseCount,
      aides: aidCount
    }
  };
}

function generateAllEventSheets(year, adminPin) {
  assertBureauAccess_(adminPin, 'presences', 'manage');
  return generateAllEventSheets_(year);
}

function generateAllEventSheets_(year) {
  setupSystemIfMissing_();
  const targetYear = Number(year || getSettings_().annee_active || UC_APP.defaults.activeYear);
  if (!Number.isInteger(targetYear) || targetYear < 2020 || targetYear > 2100) throw new Error('Année invalide.');
  return accessLocked_(function() {
    const events = getEventsForYear_(targetYear);
    queueFollowup_(events.map(function(e) { return e.ID_Evenement; }));
    return {queued:events.length,message:events.length + ' compte(s) rendu(s) ajouté(s) aux mises à jour automatiques.'};
  });
}

function generateAllEventSheetsForActiveYear_() {
  const results = generateAllEventSheets_(getSettings_().annee_active);
  SpreadsheetApp.getUi().alert(results.message);
}

function refreshDashboardFromMenu_() {
  const result = withBackgroundLease_(function() { setupSystemIfMissing_(); refreshDashboardSheet_(); return {ok:true}; });
  SpreadsheetApp.getUi().alert(result.busy ? result.message : 'Dashboard actualisé.');
}

function refreshDashboardSheet_() {
  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(UC_APP.sheets.dashboard);
  if (!sheet) return;
  if (sheet.getMaxColumns() < 22) sheet.insertColumnsAfter(sheet.getMaxColumns(), 22 - sheet.getMaxColumns());
  const settings = getSettings_();
  const year = Number(settings.annee_active || UC_APP.defaults.activeYear);
  const data = computeDashboard_(year);
  setupSuiviSheet_(ss.getSheetByName(UC_APP.sheets.suivi), data);

  sheet.clear();
  sheet.setHiddenGridlines(true);
  sheet.getRange('A1:H1').merge().setValue('Dashboard annuel des présences - ' + year);
  sheet.getRange('A1').setFontSize(16).setFontWeight('bold').setFontColor('#FFFFFF').setBackground('#7A1F2B');

  sheet.getRange('A3:B8').setValues([
    ['Événements actifs', data.kpis.events],
    ['Membres actifs', data.kpis.members],
    ['Présences annoncées', data.kpis.presents],
    ['Absents excusés', data.kpis.excused],
    ['Sans réponse', data.kpis.noResponse],
    ['Aides proposées', data.kpis.aids]
  ]);
  sheet.getRange('A3:A8').setFontWeight('bold').setBackground('#F2E7E9');
  sheet.getRange('B3:B8').setFontWeight('bold').setNumberFormat('0');

  const urls = getAppUrls_(settings);
  if (urls.publicUrl || urls.adminUrl) {
    sheet.getRange('A10:B11').clearContent();
    sheet.getRange('A10:A11')
      .setValues([['Formulaire public'], ['Dashboard admin']])
      .setFontWeight('bold')
      .setBackground('#F2E7E9');
    setLinkedText_(sheet.getRange('B10'), 'Ouvrir le formulaire public', urls.publicUrl);
    setLinkedText_(sheet.getRange('B11'), 'Ouvrir le dashboard admin', urls.adminUrl);
  }

  sheet.getRange('D3:J3').setValues([['Événement', 'Date', 'Présents', 'Excusés', 'Sans réponse', 'Absents', 'Indécis']]);
  sheet.getRange('D3:J3').setFontWeight('bold').setFontColor('#FFFFFF').setBackground('#3F3F46');
  const eventRows = data.events.map(function(event) {
    return [event.title, event.date, event.presents, event.excused, event.noResponse, event.absent, event.undecided];
  });
  if (eventRows.length) sheet.getRange(4, 4, eventRows.length, 7).setValues(eventRows);

  sheet.getRange('U3:V4').setValues([['Absents sans excuse', data.kpis.absent], ['Indécis', data.kpis.undecided]]);
  const causeRows = data.causes.map(function(cause) {
    return [cause.cause, cause.count];
  });
  sheet.getRange('A13:B13').setValues([['Causes d’absence', 'Total']]);
  sheet.getRange('A13:B13').setFontWeight('bold').setFontColor('#FFFFFF').setBackground('#3F3F46');
  if (causeRows.length) sheet.getRange(14, 1, causeRows.length, 2).setValues(causeRows);

  const memberRows = data.members.map(function(member) {
    return [member.nom, member.prenom, member.statut, member.cayenne, member.presents, member.excused, member.noResponse, member.aids, member.presenceRate, member.absent, member.undecided];
  });
  sheet.getRange('A23:K23').setValues([['Nom', 'Prénom', 'Statut', 'Cayenne', 'Présences annoncées', 'Excusés', 'Sans réponse', 'Aides', 'Taux', 'Absents', 'Indécis']]);
  sheet.getRange('A23:K23').setFontWeight('bold').setFontColor('#FFFFFF').setBackground('#3F3F46');
  if (memberRows.length) {
    sheet.getRange(24, 1, memberRows.length, 11).setValues(memberRows);
    sheet.getRange(24, 9, memberRows.length, 1).setNumberFormat('0%');
  }

  sheet.getRange('K3:S3').setValues([['Mois', 'Événements', 'Réponses', 'Présences annoncées', 'Excusés', 'Aides', 'Sans réponse', 'Absents', 'Indécis']]);
  sheet.getRange('K3:S3').setFontWeight('bold').setFontColor('#FFFFFF').setBackground('#3F3F46');
  const monthlyRows = data.monthly.map(function(month) {
    return [month.label, month.events, month.responses, month.presents, month.excused, month.aids, month.noResponse, month.absent, month.undecided];
  });
  if (monthlyRows.length) sheet.getRange(4, 11, monthlyRows.length, 9).setValues(monthlyRows);

  const actualSheet = ensureSheet_(ss, 'SYNTHESE_POINTAGES');
  actualSheet.clearContents();
  const actual = data.attendance;
  const actualRows = [['Pointage réel - ' + year, 'Présents', 'Absents', 'Excusés', 'Non pointés'],
    ['Année', actual.total.present, actual.total.absent, actual.total.excused, actual.total.unmarked]];
  actual.monthly.forEach(function(m) { actualRows.push(['Mois ' + m.month, m.present, m.absent, m.excused, m.unmarked]); });
  actualRows.push(['Membre', 'Présents', 'Absents', 'Excusés', 'Non pointés']);
  actual.members.forEach(function(m) { actualRows.push([m.name, m.present, m.absent, m.excused, m.unmarked]); });
  actualSheet.getRange(1, 1, actualRows.length, 5).setValues(actualRows.map(function(row) { return row.map(sheetLiteral_); }));
  actualSheet.setFrozenRows(1);
  actualSheet.autoResizeColumns(1, 5);

  sheet.autoResizeColumns(1, 22);
}

function exportActiveSheetPdf_() {
  const ss = getSpreadsheet_();
  const sheet = ss.getActiveSheet();
  const file = exportSheetToPdf_(sheet);
  SpreadsheetApp.getUi().alert('PDF créé : ' + file.getUrl());
}

function setupSystemIfMissing_() {
  const ss = getSpreadsheet_();
  if (!ss.getSheetByName(UC_APP.sheets.reponses) || !ss.getSheetByName(UC_APP.sheets.eventBase)) setupSystem_();
  if (!ss.getSheetByName(UC_APP.sheets.importEvents)) setupEventImportSheet_();
  ensureYouthSetting_();
  ensureParticipationSchema_();
  ensureAuditSchema_();
}

function ensureYouthSetting_() {
  const sheet = getSpreadsheet_().getSheetByName(UC_APP.sheets.parametres);
  if (!sheet) return;
  const rows = sheet.getRange(2, 1, 49, 1).getValues();
  if (rows.some(function(row) { return clean_(row[0]) === 'jeunes_pin'; })) return;
  const blank = rows.findIndex(function(row) { return !clean_(row[0]); });
  const targetRow = blank >= 0 ? blank + 2 : Math.min(sheet.getLastRow() + 1, 50);
  sheet.getRange(targetRow, 1, 1, 3).setValues([['jeunes_pin', '', 'Code séparé du Bureau des jeunes']]);
}

function ensureSheet_(ss, name) {
  return ss.getSheetByName(name) || ss.insertSheet(name);
}

function setupTable_(sheet, headers) {
  if (sheet.getLastRow() === 0 || sheet.getRange(1, 1).getValue() === '') {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  } else {
    const current = sheet.getRange(1, 1, 1, headers.length).getValues()[0];
    const shouldRewrite = headers.some(function(header, index) { return current[index] !== header; });
    if (shouldRewrite) sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  }
  sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setFontColor('#FFFFFF').setBackground('#7A1F2B');
  sheet.setFrozenRows(1);
  sheet.autoResizeColumns(1, headers.length);
}

function setupParametres_(sheet) {
  // Sauvegarder et nettoyer les codes historiques AVANT tout reformatage du tableur.
  bureauSecretRecord_('bureau');
  bureauSecretRecord_('jeunes');
  const existingSettings = getSettingsFromSheet_(sheet);
  const publicUrl = clean_(existingSettings.web_app_url || UC_APP.defaults.webAppUrl);
  const adminUrl = clean_(existingSettings.admin_app_url || makeAdminUrl_(publicUrl));

  sheet.clear();
  sheet.setHiddenGridlines(true);
  sheet.getRange('A1:C1').setValues([['Paramètre', 'Valeur', 'Description']]);
  sheet.getRange('A1:C1').setFontWeight('bold').setFontColor('#FFFFFF').setBackground('#7A1F2B');
  sheet.getRange('A2:C9').setValues([
    ['annee_active', existingSettings.annee_active || UC_APP.defaults.activeYear, 'Année suivie par défaut'],
    ['cayenne_principale', existingSettings.cayenne_principale || 'Paris', 'Cayenne proposée en premier'],
    ['admin_pin', '', 'Code conservé uniquement dans les propriétés privées du script'],
    ['jeunes_pin', '', 'Code conservé uniquement dans les propriétés privées du script'],
    ['nom_application', existingSettings.nom_application || 'Présences Cayenne de Paris', 'Titre affiché dans le formulaire'],
    ['derniere_generation', '', 'Renseigné automatiquement si besoin'],
    ['web_app_url', publicUrl, 'Lien public du formulaire Apps Script déployé'],
    ['admin_app_url', adminUrl, 'Lien séparé du dashboard admin']
  ]);

  writeVerticalList_(sheet, 'D', 'Statuts', UC_APP.defaults.statuses);
  writeVerticalList_(sheet, 'E', 'Cayennes', UC_APP.defaults.cayennes);
  writeVerticalList_(sheet, 'F', 'Réponses', UC_APP.defaults.reponses);
  writeVerticalList_(sheet, 'G', 'Causes', UC_APP.defaults.causes);
  writeVerticalList_(sheet, 'H', 'Types événements', UC_APP.defaults.eventTypes);
  sheet.autoResizeColumns(1, 8);
}

function setupSuiviSheet_(sheet, data) {
  if (!sheet) return;
  data = data || computeDashboard_(Number(getSettings_().annee_active || UC_APP.defaults.activeYear));
  sheet.clear();
  sheet.setHiddenGridlines(true);
  sheet.getRange('A1:M1').merge().setValue('Suivi annuel par personne — ' + data.year);
  const headers = ['Nom', 'Prénom', 'Statut', 'Cayenne', 'Clé personne', 'Présences annoncées', 'Excusés', 'Absents', 'Indécis', 'Sans réponse', 'Aides', 'Taux annoncé', 'Dernière réponse'];
  sheet.getRange(3, 1, 1, headers.length).setValues([headers]).setFontWeight('bold').setFontColor('#FFFFFF').setBackground('#7A1F2B');
  const rows = data.members.map(function(m) { return [m.nom, m.prenom, m.statut, m.cayenne, m.key, m.presents, m.excused, m.absent, m.undecided, m.noResponse, m.aids, m.presenceRate, m.lastResponse]; });
  if (rows.length) {
    sheet.getRange(4, 1, rows.length, headers.length).setValues(rows.map(function(row) { return row.map(sheetLiteral_); }));
    sheet.getRange(4, 12, rows.length, 1).setNumberFormat('0%');
  }
  sheet.setFrozenRows(3);
  sheet.autoResizeColumns(1, headers.length);
}

function setupModeleCr_(sheet) {
  sheet.clear();
  sheet.setHiddenGridlines(true);
  sheet.getRange('A1:I1').merge().setValue('Modèle de feuille événement');
  sheet.getRange('A1').setFontSize(16).setFontWeight('bold').setFontColor('#FFFFFF').setBackground('#7A1F2B');
  sheet.getRange('A3:I3').merge().setValue('Le menu Présences UC génère automatiquement une feuille CR_ par événement. Cette feuille sert seulement de modèle visuel.');
  sheet.getRange('A5:B9').setValues([
    ['Présents', ''],
    ['Absents excusés', ''],
    ['Sans réponse', ''],
    ['Disponibles pour aider', ''],
    ['Total suivi', '']
  ]);
  sheet.getRange('A11:I11').setValues([['Nom', 'Prénom', 'Statut', 'Cayenne', 'Réponse annoncée', 'Aide', 'Horaire', 'Participation', 'Présence réelle']]);
  sheet.getRange('A11:I11').setFontWeight('bold').setFontColor('#FFFFFF').setBackground('#3F3F46');
  sheet.autoResizeColumns(1, 9);
}

function seedCalendar_(sheet) {
  if (sheet.getLastRow() > 1) return;
  const year = UC_APP.defaults.activeYear;
  const rows = [
    ['EVT-2026-JEUNES-01', year, new Date(year, 0, 15), 'Réunion des jeunes janvier', 'Réunion des jeunes', '19:00', '22:00', 'Cayenne de Paris', 'Paris', 'Réunion', 'Oui', 'Exemple à ajuster'],
    ['EVT-2026-COMPAGNONS-01', year, new Date(year, 1, 12), 'Réunion compagnon février', 'Réunion compagnon', '19:00', '22:00', 'Cayenne de Paris', 'Paris', 'Réunion', 'Oui', 'Exemple à ajuster'],
    ['EVT-2026-COURS-01', year, new Date(year, 2, 14), 'Cours en Cayenne', 'Cours en Cayenne', '09:00', '12:00', 'Cayenne de Paris', 'Paris', 'Cours', 'Oui', 'Date exemple'],
    ['EVT-2026-FETE-JUIN', year, new Date(year, 5, 20), 'Fête de juin', 'Fête de juin', '08:00', '23:00', 'Cayenne de Paris', 'Paris', 'Événement', 'Oui', 'Date à confirmer'],
    ['EVT-2026-JEP', year, new Date(year, 8, 19), 'Journées européennes du patrimoine', 'JEP', '09:00', '18:00', 'Cayenne de Paris', 'Paris', 'Événement', 'Oui', 'Date à confirmer'],
    ['EVT-2026-FETE-NOVEMBRE', year, new Date(year, 10, 21), 'Fête de novembre', 'Fête de novembre', '08:00', '23:00', 'Cayenne de Paris', 'Paris', 'Événement', 'Oui', 'Date à confirmer']
  ];
  sheet.getRange(2, 1, rows.length, rows[0].length).setValues(rows);
  sheet.getRange(2, 3, rows.length, 1).setNumberFormat('yyyy-mm-dd');
}

function seedEventBase_(sheet) {
  const existing = getRowsAsObjects_(UC_APP.sheets.eventBase)
    .map(function(row) { return clean_(row.Template_ID); })
    .filter(Boolean);
  const existingMap = {};
  existing.forEach(function(id) { existingMap[id] = true; });
  const missing = UC_APP.defaults.eventTemplates.filter(function(row) {
    return !existingMap[row[0]];
  });
  if (!missing.length) return;
  sheet.getRange(sheet.getLastRow() + 1, 1, missing.length, UC_APP.headers.eventBase.length).setValues(missing.map(function(row) { return row.length === 12 ? row : row.concat(['Standard']); }));
  sheet.autoResizeColumns(1, UC_APP.headers.eventBase.length);
}

function applyValidations_() {
  const ss = getSpreadsheet_();
  const membres = ss.getSheetByName(UC_APP.sheets.membres);
  const calendrier = ss.getSheetByName(UC_APP.sheets.calendrier);
  const reponses = ss.getSheetByName(UC_APP.sheets.reponses);
  const statuses = getOptionList_('D', UC_APP.defaults.statuses);
  const cayennes = getOptionList_('E', UC_APP.defaults.cayennes);
  const responseTypes = ['Présent', 'Absent', 'Je ne sais pas encore', 'Absent excusé'];
  const eventTypes = getOptionList_('H', UC_APP.defaults.eventTypes);

  setListValidation_(membres.getRange('C2:C500'), statuses);
  setListValidation_(membres.getRange('D2:D500'), cayennes);
  setListValidation_(membres.getRange('G2:G500'), ['Oui', 'Non']);
  setListValidation_(calendrier.getRange('E2:E500'), eventTypes);
  setListValidation_(calendrier.getRange('I2:I500'), cayennes);
  setListValidation_(calendrier.getRange('K2:K500'), ['Oui', 'Non']);
  const eventBase = ss.getSheetByName(UC_APP.sheets.eventBase);
  if (eventBase) {
    setListValidation_(eventBase.getRange('C2:C200'), eventTypes);
    setListValidation_(eventBase.getRange('H2:H200'), cayennes);
    setListValidation_(eventBase.getRange('J2:J200'), ['Oui', 'Non']);
  }
  setListValidation_(reponses.getRange('M2:M2000'), statuses);
  setListValidation_(reponses.getRange('N2:N2000'), cayennes);
  setListValidation_(reponses.getRange('O2:O2000'), responseTypes);
  setListValidation_(reponses.getRange('R2:R2000'), ['Oui', 'Non']);
}

function setListValidation_(range, values) {
  const rule = SpreadsheetApp.newDataValidation()
    .requireValueInList(values, true)
    .setAllowInvalid(false)
    .build();
  range.setDataValidation(rule);
}

function writeVerticalList_(sheet, columnLetter, title, values) {
  sheet.getRange(columnLetter + '1').setValue(title).setFontWeight('bold').setFontColor('#FFFFFF').setBackground('#3F3F46');
  sheet.getRange(columnLetter + '2:' + columnLetter + (values.length + 1)).setValues(values.map(function(value) { return [value]; }));
}

function getOptionList_(columnLetter, fallback) {
  const sheet = getSpreadsheet_().getSheetByName(UC_APP.sheets.parametres);
  if (!sheet) return fallback;
  const values = sheet.getRange(columnLetter + '2:' + columnLetter + '100').getValues()
    .map(function(row) { return clean_(row[0]); })
    .filter(Boolean);
  return values.length ? values : fallback;
}

function getSettings_() {
  const sheet = getSpreadsheet_().getSheetByName(UC_APP.sheets.parametres);
  return getSettingsFromSheet_(sheet);
}

function getSettingsFromSheet_(sheet) {
  if (!sheet || sheet.getLastRow() < 2) return {};
  const lastRow = Math.min(sheet.getLastRow(), 50);
  const values = sheet.getRange(2, 1, lastRow - 1, 2).getValues();
  return values.reduce(function(settings, row) {
    const key = clean_(row[0]);
    if (key) settings[key] = row[1];
    return settings;
  }, {});
}

function getAppUrls_(settings) {
  // Use the deployed service URL so a newly published app does not send its
  // visitors back to an older deployment. The fallback also supports editor
  // actions and previews without exposing a /dev link to members.
  let publicUrl = UC_APP.defaults.webAppUrl;
  try {
    const serviceUrl = clean_(ScriptApp.getService().getUrl());
    if (/^https:\/\/script\.google\.com\/macros\/s\/AKfy[A-Za-z0-9_-]+\/exec$/.test(serviceUrl)) {
      publicUrl = serviceUrl;
    }
  } catch (error) {
    // The configured public URL remains available outside a web app context.
  }
  const adminUrl = makeAdminUrl_(publicUrl), youthUrl = makeYouthUrl_(publicUrl);
  return {
    publicUrl: publicUrl,
    adminUrl: adminUrl,
    youthUrl: youthUrl
  };
}

function makeAdminUrl_(publicUrl) {
  const url = clean_(publicUrl || UC_APP.defaults.webAppUrl);
  if (!url) return '';
  if (url.indexOf('page=admin') !== -1) return url;
  return url + (url.indexOf('?') === -1 ? '?' : '&') + 'page=admin';
}
function makeYouthUrl_(publicUrl) {
  const url = clean_(publicUrl || UC_APP.defaults.webAppUrl);
  if (!url) return '';
  if (url.indexOf('page=jeunes') !== -1) return url;
  return url + (url.indexOf('?') === -1 ? '?' : '&') + 'page=jeunes';
}

function setLinkedText_(range, text, url) {
  const label = clean_(text);
  if (!label) {
    range.clearContent();
    return;
  }
  range.setRichTextValue(
    SpreadsheetApp.newRichTextValue()
      .setText(label)
      .setLinkUrl(clean_(url || label))
      .build()
  );
}

function assertAdmin_(pin) {
  const session = assertBureauSession_(pin);
  if (!session.administrator) throw new Error('Accès réservé à un administrateur.');
  return session;
}

// Heure civile de la Cayenne. Les dates de la feuille sont stockées sans fuseau.
function eventClockMs_() { return Date.now(); }
function eventWindow_(event, nowMs) {
  const unknown={finished:false,endsAt:null};
  if (!event.Date) return unknown;
  if (typeof event.Date==='string' && /^\d{4}-\d{2}-\d{2}$/.test(event.Date.trim()) && !parseInputDate_(event.Date.trim())) return unknown;
  const day=formatDate_(event.Date);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !parseInputDate_(day)) return unknown;
  const start=formatEventTime_(event.Heure_Debut), end=formatEventTime_(event.Heure_Fin);
  const valid=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
  if (end && !valid.test(end)) return unknown;
  const nextDay=!end || (valid.test(start) && end<start) || (!start && end==='00:00');
  const wall=Date.parse(day+'T'+(end||'00:00')+':00Z')+(nextDay?86400000:0);
  // Paris est à UTC+1 ou +2. En octobre, retenir la seconde occurrence de
  // l'heure répétée. En mars, décaler les heures inexistantes d'une heure.
  const winter=wall-3600000;
  const summer=wall-7200000;
  const expected=new Date(wall).toISOString().slice(0,16).replace('T',' ');
  const endsAt=Utilities.formatDate(new Date(winter),'Europe/Paris','yyyy-MM-dd HH:mm')===expected
    ? winter : (Utilities.formatDate(new Date(summer),'Europe/Paris','yyyy-MM-dd HH:mm')===expected ? summer : winter);
  return {endsAt:endsAt,finished:(nowMs==null?eventClockMs_():nowMs)>=endsAt};
}

function getEventsForYear_(year) {
  return calendarRows_()
    .filter(function(row) {
      return eventYear_(row) === Number(year) && isActive_(row.Actif);
    })
    .sort(function(a, b) { return asDate_(a.Date) - asDate_(b.Date); });
}

function formatEventForClient_(event, member) {
  const timing=eventWindow_(event);
  return {
    finished:timing.finished, endsAt:timing.endsAt,
    id: event.ID_Evenement,
    year: eventYear_(event),
    version: eventVersion_(event),
    active: isActive_(event.Actif),
    statuses: audienceList_(event.Public_Statuts),
    cayennes: audienceList_(event.Public_Cayennes),
    date: formatDate_(event.Date),
    title: event.Titre,
    type: event.Type_Evenement,
    start: formatEventTime_(event.Heure_Debut),
    end: formatEventTime_(event.Heure_Fin),
    place: event.Lieu,
    cayenne: event.Cayenne,
    comment: clean_(event.Commentaire),
    modalites: clean_(event.Modalites || 'Standard'),
    agenda: member ? agendaClientInfo_(event, member) : null
  };
}

function getEventTemplates_() {
  const rows = getRowsAsObjects_(UC_APP.sheets.eventBase);
  const source = rows.concat(UC_APP.defaults.eventTemplates.filter(function(row) { return !rows.some(function(r) { return r.Template_ID === row[0]; }); }).map(function(row) {
    return {
      Template_ID: row[0],
      Nom_Modele: row[1],
      Type_Evenement: row[2],
      Titre_Par_Defaut: row[3],
      Heure_Debut: row[4],
      Heure_Fin: row[5],
      Lieu: row[6],
      Cayenne: row[7],
      Categorie_CR: row[8],
      Actif: row[9],
      Commentaire: row[10],
      Modalites: row[11] || 'Standard'
    };
  }));

  return source
    .filter(function(row) { return clean_(row.Template_ID) && isActive_(row.Actif); })
    .map(function(row) {
      return {
        id: clean_(row.Template_ID),
        name: clean_(row.Nom_Modele),
        type: clean_(row.Type_Evenement),
        defaultTitle: clean_(row.Titre_Par_Defaut),
        start: formatEventTime_(row.Heure_Debut),
        end: formatEventTime_(row.Heure_Fin),
        place: clean_(row.Lieu),
        cayenne: clean_(row.Cayenne),
        category: clean_(row.Categorie_CR),
        active: clean_(row.Actif || 'Oui'),
        comment: clean_(row.Commentaire),
        modalites: clean_(row.Modalites || 'Standard')
      };
    });
}

function makeEventId_(date, title) {
  const base = 'EVT-' +
    Utilities.formatDate(date, Session.getScriptTimeZone(), 'yyyyMMdd') +
    '-' +
    slug_(title).substring(0, 40);
  const existing = {};
  getRowsAsObjects_(UC_APP.sheets.calendrier).forEach(function(row) {
    existing[clean_(row.ID_Evenement)] = true;
  });
  if (!existing[base]) return base;
  let suffix = 2;
  while (existing[base + '-' + suffix]) suffix++;
  return base + '-' + suffix;
}

function computeDashboard_(year, memberFilter, eventFilter) {
  const allEvents = getEventsForYear_(year);
  const members = getRowsAsObjects_(UC_APP.sheets.membres).filter(function(member) {
    return member.Nom && member.Prenom && isActive_(member.Actif) && (!memberFilter || memberFilter(member));
  });
  const events = memberFilter || eventFilter ? allEvents.filter(function(event) {
    return (!eventFilter || eventFilter(event)) && (!memberFilter || members.some(function(member) { return eventForMember_(event, member); }));
  }) : allEvents;
  const responses = responseRows_().filter(function(row) {
    const event = events.find(function(e) { return e.ID_Evenement === row.ID_Evenement; });
    const member = members.find(function(m) { return memberKey_(m) === row.Cle_Personne; });
    return event && member && eventForMember_(event, member);
  });

  const latestByEventPerson = {};
  responses.forEach(function(row) {
    const key = row.ID_Evenement + '|' + row.Cle_Personne;
    const current = latestByEventPerson[key];
    if (!current || asDate_(row.Horodatage) >= asDate_(current.Horodatage)) latestByEventPerson[key] = row;
  });
  const latestResponses = Object.keys(latestByEventPerson).map(function(key) { return latestByEventPerson[key]; });

  const membersByKey = {};
  members.forEach(function(member) {
    const key = memberKey_(member);
    membersByKey[key] = member;
  });

  const eventStats = events.map(function(event) {
    const timing=eventWindow_(event);
    const eventResponses = latestResponses.filter(function(row) { return row.ID_Evenement === event.ID_Evenement; });
    const responders = {};
    eventResponses.forEach(function(row) { responders[row.Cle_Personne] = true; });
    const missingMembers = members.filter(function(member) {
      return eventForMember_(event, member) && !responders[memberKey_(member)];
    }).map(function(member) {
      return {
        nom: member.Nom,
        prenom: member.Prenom,
        statut: member.Statut,
        cayenne: member.Cayenne
      };
    });
    const presents = eventResponses.filter(function(row) { return row.Reponse === 'Présent'; }).length;
    const absent = eventResponses.filter(function(row) { return row.Reponse === 'Absent'; }).length;
    const undecided = eventResponses.filter(function(row) { return row.Reponse === 'Je ne sais pas encore'; }).length;
    const excused = eventResponses.filter(function(row) { return row.Reponse === 'Absent excusé'; }).length;
    const aids = eventResponses.filter(function(row) { return row.Aide_Disponible === 'Oui'; }).length;
    return {
      id: event.ID_Evenement,
      title: event.Titre,
      type: event.Type_Evenement,
      date: formatDate_(event.Date),
      finished: timing.finished, endsAt: timing.endsAt,
      presents: presents,
      excused: excused,
      absent: absent,
      undecided: undecided,
      aids: aids,
      modalites: clean_(event.Modalites || 'Standard'),
      meals: eventResponses.filter(function(r) { return r.Reponse === 'Présent' && (['Repas seulement', 'Repas et aide'].includes(r.Participation) || r.Participation === 'Agapes : Oui'); }).length,
      agapeYes: eventResponses.filter(function(r) { return r.Reponse === 'Présent' && r.Participation === 'Agapes : Oui'; }).length,
      agapeNo: eventResponses.filter(function(r) { return r.Reponse === 'Présent' && r.Participation === 'Agapes : Non'; }).length,
      morning: eventResponses.filter(function(r) { return r.Reponse === 'Présent' && clean_(r.Creneaux).split(' ; ').includes('Matin'); }).length,
      evening: eventResponses.filter(function(r) { return r.Reponse === 'Présent' && clean_(r.Creneaux).split(' ; ').includes('Soir'); }).length,
      comment: clean_(event.Commentaire),
      start: formatEventTime_(event.Heure_Debut),
      end: formatEventTime_(event.Heure_Fin),
      noResponse: missingMembers.length,
      missingMembers: missingMembers.slice(0, 12),
      sheetName: makeCrSheetName_(event)
    };
  });

  const memberStats = members.map(function(member) {
    const key = memberKey_(member);
    const memberResponses = latestResponses.filter(function(row) { return row.Cle_Personne === key; });
    const answered = {};
    memberResponses.forEach(function(row) { answered[row.ID_Evenement] = true; });
    const presents = memberResponses.filter(function(row) { return row.Reponse === 'Présent'; }).length;
    const absent = memberResponses.filter(function(row) { return row.Reponse === 'Absent'; }).length;
    const undecided = memberResponses.filter(function(row) { return row.Reponse === 'Je ne sais pas encore'; }).length;
    const excused = memberResponses.filter(function(row) { return row.Reponse === 'Absent excusé'; }).length;
    const aids = memberResponses.filter(function(row) { return row.Aide_Disponible === 'Oui'; }).length;
    const noResponse = Math.max(0, events.filter(function(e) { return eventForMember_(e, member); }).length - Object.keys(answered).length);
    const denominator = presents + excused + absent + undecided + noResponse;
    return {
      key: key,
      nom: member.Nom,
      prenom: member.Prenom,
      statut: member.Statut,
      cayenne: member.Cayenne,
      presents: presents,
      excused: excused,
      absent: absent,
      undecided: undecided,
      noResponse: noResponse,
      aids: aids,
      lastResponse: memberResponses.length ? formatDate_(new Date(Math.max.apply(null, memberResponses.map(function(r) { return asDate_(r.Horodatage).getTime(); })))) : '',
      presenceRate: denominator ? presents / denominator : 0
    };
  });

  const causeMap = {};
  latestResponses.forEach(function(row) {
    if (row.Reponse !== 'Absent excusé') return;
    String(row.Causes || '').split(';').map(clean_).filter(Boolean).forEach(function(cause) {
      causeMap[cause] = (causeMap[cause] || 0) + 1;
    });
  });

  const totalNoResponse = eventStats.reduce(function(sum, event) { return sum + event.noResponse; }, 0);
  const followUps = eventStats
    .filter(function(event) { return !event.finished && event.noResponse > 0; })
    .sort(function(a, b) {
      const dateA = asDate_(a.date);
      const dateB = asDate_(b.date);
      return dateA - dateB;
    })
    .slice(0, 8)
    .map(function(event) {
      return {
        eventId: event.id,
        finished: event.finished, endsAt: event.endsAt,
        title: event.title,
        date: event.date,
        noResponse: event.noResponse,
        missingMembers: event.missingMembers
      };
    });
  const monthlyStats = buildMonthlyStats_(year, events, latestResponses, eventStats);
  const attendance = attendanceSummary_(events, members);
  return {
    attendance: attendance,
    year: year,
    kpis: {
      events: events.length,
      members: members.length,
      responses: latestResponses.length,
      presents: latestResponses.filter(function(row) { return row.Reponse === 'Présent'; }).length,
      absent: latestResponses.filter(function(row) { return row.Reponse === 'Absent'; }).length,
      undecided: latestResponses.filter(function(row) { return row.Reponse === 'Je ne sais pas encore'; }).length,
      excused: latestResponses.filter(function(row) { return row.Reponse === 'Absent excusé'; }).length,
      aids: latestResponses.filter(function(row) { return row.Aide_Disponible === 'Oui'; }).length,
      noResponse: totalNoResponse
    },
    events: eventStats,
    members: memberStats,
    monthly: monthlyStats,
    causes: Object.keys(causeMap).sort().map(function(cause) {
      return { cause: cause, count: causeMap[cause] };
    }),
    followUps: followUps
  };
}

function buildMonthlyStats_(year, events, latestResponses, eventStats) {
  const monthNames = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
  const stats = monthNames.map(function(label, index) {
    return {
      month: index + 1,
      label: label,
      events: 0,
      responses: 0,
      presents: 0,
      excused: 0,
      absent: 0,
      undecided: 0,
      aids: 0,
      noResponse: 0
    };
  });
  const eventMonthById = {};
  events.forEach(function(event) {
    const date = asDate_(event.Date);
    if (!date || date.getFullYear() !== Number(year)) return;
    const month = date.getMonth();
    eventMonthById[event.ID_Evenement] = month;
    stats[month].events++;
  });
  latestResponses.forEach(function(row) {
    const month = eventMonthById[row.ID_Evenement];
    if (typeof month !== 'number') return;
    stats[month].responses++;
    if (row.Reponse === 'Présent') stats[month].presents++;
    if (row.Reponse === 'Absent') stats[month].absent++;
    if (row.Reponse === 'Je ne sais pas encore') stats[month].undecided++;
    if (row.Reponse === 'Absent excusé') stats[month].excused++;
    if (row.Aide_Disponible === 'Oui') stats[month].aids++;
  });
  eventStats.forEach(function(event) {
    const month = eventMonthById[event.id];
    if (typeof month === 'number') stats[month].noResponse += Number(event.noResponse) || 0;
  });
  return stats.filter(function(month) {
    return month.events || month.responses || month.noResponse;
  });
}

function attendanceLatest_() {
  const latest = {}, resolve = identityResolver_();
  getRowsAsObjects_(UC_APP.sheets.pointages).forEach(function(row) {
    latest[row.ID_Evenement + '|' + resolve(row)] = row;
  });
  return latest;
}

function attendanceMemberCompare_(a, b) {
  return memberRankOrder_(a.statut) - memberRankOrder_(b.statut) ||
    memberSortText_(a.name).localeCompare(memberSortText_(b.name), 'fr');
}
function youthAttendanceEventAllowed_(event) {
  if (!event || clean_(event.Type_Evenement) === 'Réunion compagnon') return false;
  const youthMembers = getRowsAsObjects_(UC_APP.sheets.membres).filter(function(member) {
    return member.Nom && member.Prenom && isActive_(member.Actif) && youthMemberAllowed_(member);
  });
  return youthMembers.some(function(member) { return eventForMember_(event, member); });
}
function attendanceRoster_(eventId, eventAllowed, memberAllowed, defaultActual) {
  setupSystemIfMissing_();
  eventId = clean_(eventId);
  const event = calendarRows_().find(function(e) { return e.ID_Evenement === eventId && isActive_(e.Actif); });
  if (!event) throw new Error('Événement introuvable ou inactif.');
  if (eventAllowed && !eventAllowed(event)) throw new Error('Événement inaccessible dans cet espace.');
  const canEdit = formatDate_(event.Date) <= formatDate_(new Date());
  const latest = attendanceLatest_();
  const answers = {};
  responseRows_().filter(function(r) { return r.ID_Evenement === eventId; }).forEach(function(r) {
    if (!answers[r.Cle_Personne] || asDate_(r.Horodatage) >= asDate_(answers[r.Cle_Personne].Horodatage)) answers[r.Cle_Personne] = r;
  });
  const members = getRowsAsObjects_(UC_APP.sheets.membres).filter(function(m) {
    return m.Nom && m.Prenom && isActive_(m.Actif) && eventForMember_(event, m) && (!memberAllowed || memberAllowed(m));
  }).map(function(m) {
    const key = memberKey_(m);
    const row = latest[eventId + '|' + key];
    const storedActual = row ? row.Presence_Reelle : 'Non pointé';
    const actual = !row && canEdit && defaultActual ? defaultActual : storedActual;
    return {key:key, name:clean_(m.Prenom + ' ' + m.Nom), statut:clean_(m.Statut), cayenne:clean_(m.Cayenne),
      announced:answers[key] ? answers[key].Reponse : 'Sans réponse', actual:actual, storedActual:storedActual, version:row ? row.ID_Pointage : ''};
  }).sort(attendanceMemberCompare_);
  const groups = {'Présent':[], 'Absent':[], 'Excusé':[], 'Non pointé':[]};
  members.forEach(function(m) { (groups[m.actual] || groups['Non pointé']).push({name:m.name,statut:m.statut,key:m.key}); });
  Object.keys(groups).forEach(function(k) { groups[k].sort(attendanceMemberCompare_); });
  function names(key) { return groups[key].map(function(m) { return m.name; }); }
  return {eventId:eventId, eventTitle:clean_(event.Titre), eventDate:formatDate_(event.Date), canEdit:canEdit, members:members,
    counts:{present:groups['Présent'].length,absent:groups['Absent'].length,excused:groups['Excusé'].length,unmarked:groups['Non pointé'].length},
    groups:{present:names('Présent'),absent:names('Absent'),excused:names('Excusé'),unmarked:names('Non pointé')},
    groupMembers:{present:groups['Présent'],absent:groups['Absent'],excused:groups['Excusé'],unmarked:groups['Non pointé']}};
}
function getAttendance(eventId, token) {
  const access = assertBureauAccess_(token, 'presences', 'read');
  const roster = attendanceRoster_(eventId);
  if (!access.administrator && access.modules.presences !== 'manage') roster.canEdit = false;
  return roster;
}
function getYouthAttendance(eventId, token) {
  assertYouthRight_(token, 'attendance');
  return attendanceRoster_(eventId, youthAttendanceEventAllowed_, youthMemberAllowed_, 'Absent');
}
function saveAttendanceRows_(payload, roster) {
  if (!roster.canEdit) throw new Error('Le pointage ouvre le jour de l’événement.');
  const seen = new Set();
  const rows = payload.changes.map(function(change) {
    const member = roster.members.find(function(m) { return m.key === change.key; });
    if (!member || seen.has(change.key)) throw new Error('Membre introuvable ou en double.');
    seen.add(change.key);
    if (!['Présent', 'Absent', 'Excusé', 'Non pointé'].includes(change.actual)) throw new Error('Pointage invalide.');
    if (member.actual === change.actual) return null;
    if (member.version !== change.version) throw new Error('Pointage modifié entre-temps. Rechargez la liste avant de corriger.');
    return [Utilities.getUuid(), new Date(), payload.eventId, change.key, change.actual];
  }).filter(Boolean);
  if (rows.length) {
    queueFollowup_([payload.eventId]);
    const sheet = ensureSheet_(getSpreadsheet_(), UC_APP.sheets.pointages);
    if (!sheet.getLastRow()) sheet.getRange(1, 1, 1, UC_APP.headers.pointages.length).setValues([UC_APP.headers.pointages]);
    getTableData_(UC_APP.sheets.pointages);
    sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, 5).setValues(rows.map(function(row) { return row.map(sheetLiteral_); }));
  }
  return {ok:true,warning:''};
}
function saveAttendance(payload, token) {
  assertBureauAccess_(token, 'presences', 'manage');
  if (!payload || !Array.isArray(payload.changes) || !payload.changes.length) throw new Error('Aucun pointage à enregistrer.');
  return accessLocked_(function() { assertBureauAccess_(token, 'presences', 'manage'); return saveAttendanceRows_(payload, attendanceRoster_(payload.eventId)); });
}
function saveYouthAttendance(payload, token) {
  assertYouthRight_(token, 'attendance');
  if (!payload || !Array.isArray(payload.changes) || !payload.changes.length) throw new Error('Aucun pointage à enregistrer.');
  return accessLocked_(function() { return saveAttendanceRows_(payload, attendanceRoster_(payload.eventId, youthAttendanceEventAllowed_, youthMemberAllowed_)); });
}

function attendanceSummary_(events, members) {
  const latest = attendanceLatest_();
  function empty() { return {present: 0, absent: 0, excused: 0, unmarked: 0}; }
  const total = empty(), monthly = {}, byMember = {};
  const today = formatDate_(new Date());
  events.filter(function(e) { return formatDate_(e.Date) <= today; }).forEach(function(event) {
    const month = Number(formatDate_(event.Date).slice(5, 7));
    if (!monthly[month]) monthly[month] = empty();
    members.filter(function(m) { return eventForMember_(event, m); }).forEach(function(m) {
      const key = memberKey_(m);
      if (!byMember[key]) byMember[key] = Object.assign({name: m.Prenom + ' ' + m.Nom, statut: clean_(m.Statut)}, empty());
      const row = latest[event.ID_Evenement + '|' + key];
      const field = ({'Présent': 'present', 'Absent': 'absent', 'Excusé': 'excused'})[row && row.Presence_Reelle] || 'unmarked';
      total[field]++; monthly[month][field]++; byMember[key][field]++;
    });
  });
  return {total: total, monthly: Object.keys(monthly).map(function(month) { return Object.assign({month: Number(month)}, monthly[month]); }), members: Object.keys(byMember).map(function(key) { return Object.assign({key: key}, byMember[key]); }).sort(attendanceMemberCompare_)};
}

function eventResponseDetails_(eventId, memberAllowed, includePrivate) {
  eventId = clean_(eventId);
  if (!calendarRows_().some(function(e) { return e.ID_Evenement === eventId; })) throw new Error('Événement introuvable.');
  return buildEventRows_(eventId).filter(function(row) {
    return !memberAllowed || memberAllowed(row);
  }).map(function(row) {
    const item = {
      name: clean_(row.prenom + ' ' + row.nom),
      statut: clean_(row.statut),
      response: clean_(row.reponse)
    };
    if (includePrivate) {
      item.causes = clean_(row.causes);
      item.precision = clean_(row.precision);
      item.comment = clean_(row.commentaire);
    }
    return item;
  });
}
function getEventConfidentialDetails(eventId, adminPin) {
  assertAdmin_(adminPin);
  return eventResponseDetails_(eventId, null, true);
}
function getYouthEventResponseDetails(eventId, token) {
  assertYouthAdmin_(token);
  const event = calendarRows_().find(function(e) { return e.ID_Evenement === clean_(eventId) && isActive_(e.Actif); });
  if (!event || !youthAttendanceEventAllowed_(event)) throw new Error('Événement inaccessible dans cet espace.');
  return eventResponseDetails_(eventId, function(row) {
    return ['Aspirant', 'Sociétaire'].includes(clean_(row.statut));
  }, false);
}

function buildEventRows_(eventId) {
  const event = calendarRows_().find(function(e) { return e.ID_Evenement === eventId; });
  if (!event) throw new Error('Événement introuvable.');
  const members = getRowsAsObjects_(UC_APP.sheets.membres).filter(function(member) {
    return member.Nom && member.Prenom && isActive_(member.Actif) && eventForMember_(event, member);
  });
  const responses = responseRows_()
    .filter(function(row) { return row.ID_Evenement === eventId; });
  const latestByPerson = {};
  responses.forEach(function(row) {
    const key = row.Cle_Personne || personKey_(row.Nom, row.Prenom, row.Email);
    const current = latestByPerson[key];
    if (!current || asDate_(row.Horodatage) >= asDate_(current.Horodatage)) latestByPerson[key] = row;
  });

  const rows = members.map(function(member) {
    const key = memberKey_(member);
    const response = latestByPerson[key];
    return {
      nom: member.Nom,
      prenom: member.Prenom,
      statut: member.Statut,
      cayenne: member.Cayenne,
      key: key,
      reponse: response ? response.Reponse : 'Sans réponse',
      causes: response ? response.Causes : '',
      precision: response ? response.Precision : '',
      aide: response ? response.Aide_Disponible : 'Non',
      heureDebut: response ? response.Heure_Debut_Aide : '',
      heureFin: response ? response.Heure_Fin_Aide : '',
      participation: response ? response.Participation || '' : '',
      creneaux: response ? response.Creneaux || '' : '',
      commentaire: response ? response.Commentaire || '' : ''
    };
  });

  const order = { 'Présent': 1, 'Je ne sais pas encore': 2, 'Absent excusé': 3, 'Absent': 4, 'Sans réponse': 5 };
  return rows.sort(function(a, b) {
    return (order[a.reponse] || 9) - (order[b.reponse] || 9) ||
      memberRankOrder_(a.statut) - memberRankOrder_(b.statut) ||
      memberSortText_(a.nom).localeCompare(memberSortText_(b.nom), 'fr') ||
      memberSortText_(a.prenom).localeCompare(memberSortText_(b.prenom), 'fr');
  });
}

function getTableData_(sheetName) {
  const sheet = getSpreadsheet_().getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() === 0) return { rows: [], rowNumbers: [] };
  const values = sheet.getRange(1, 1, sheet.getLastRow(), sheet.getLastColumn()).getValues();
  const tableKey = Object.keys(UC_APP.headers).find(function(key) {
    return UC_APP.sheets[key] === sheetName;
  });
  const expected = tableKey ? UC_APP.headers[tableKey] : null;
  const headerIndex = values.slice(0, 10).findIndex(function(row) {
    if (expected) return expected.slice(0, ({reponses:25, calendrier:12, eventBase:11})[tableKey] || expected.length).every(function(header, index) { return clean_(row[index]) === header; });
    return row.filter(function(cell) { return clean_(cell); }).length > 1;
  });
  if (headerIndex < 0) throw new Error('Colonnes introuvables dans l’onglet ' + sheetName + '.');
  const headers = values[headerIndex].map(clean_);
  const result = { rows: [], rowNumbers: [], headerRow: headerIndex + 1 };
  values.slice(headerIndex + 1).forEach(function(row, index) {
    if (!row.some(function(cell) { return cell !== '' && cell !== null; })) return;
    // A prior installation may have also written a header above the original table.
    if (headers.every(function(header, column) { return !header || clean_(row[column]) === header; })) return;
    result.rows.push(headers.reduce(function(obj, header, column) {
      if (header) obj[header] = row[column];
      return obj;
    }, {}));
    result.rowNumbers.push(headerIndex + index + 2);
  });
  return result;
}

function getRowsAsObjects_(sheetName) {
  return getTableData_(sheetName).rows;
}

function memberRankOrder_(status) {
  return ({Compagnon:1,Aspirant:2,Sociétaire:3})[clean_(status)] || 9;
}
function memberSortText_(value) {
  return clean_(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase();
}
function sortMemberObjects_(rows) {
  return rows.slice().sort(function(a,b) {
    return memberRankOrder_(a.Statut)-memberRankOrder_(b.Statut) ||
      memberSortText_(a.Nom).localeCompare(memberSortText_(b.Nom),'fr') ||
      memberSortText_(a.Prenom).localeCompare(memberSortText_(b.Prenom),'fr');
  });
}
function sortMembersByRank_() {
  const sheet=getSpreadsheet_().getSheetByName(UC_APP.sheets.membres),table=getTableData_(UC_APP.sheets.membres);
  if(!sheet||table.rows.length<2)return;
  const headers=sheet.getRange(table.headerRow,1,1,sheet.getLastColumn()).getValues()[0].map(clean_);
  const statusCol=headers.indexOf('Statut'),nomCol=headers.indexOf('Nom'),prenomCol=headers.indexOf('Prenom');
  if(statusCol<0||nomCol<0||prenomCol<0)return;
  const entries=table.rowNumbers.map(function(row){return {row:row,values:sheet.getRange(row,1,1,headers.length).getValues()[0]};});
  entries.sort(function(a,b){
    return memberRankOrder_(a.values[statusCol])-memberRankOrder_(b.values[statusCol]) ||
      memberSortText_(a.values[nomCol]).localeCompare(memberSortText_(b.values[nomCol]),'fr') ||
      memberSortText_(a.values[prenomCol]).localeCompare(memberSortText_(b.values[prenomCol]),'fr');
  });
  const destinations=table.rowNumbers.slice().sort(function(a,b){return a-b;});
  entries.forEach(function(entry,i){sheet.getRange(destinations[i],1,1,headers.length).setValues([entry.values]);});
}
function ensureMemberSortTrigger_(){
  const exists=ScriptApp.getProjectTriggers().some(function(t){return t.getHandlerFunction&&t.getHandlerFunction()==='onMemberSheetEdit_';});
  if(!exists)ScriptApp.newTrigger('onMemberSheetEdit_').forSpreadsheet(getSpreadsheet_()).onEdit().create();
}
function onMemberSheetEdit_(e){
  try{
    const range=e&&e.range,sheet=range&&range.getSheet();if(!sheet||sheet.getName()!==UC_APP.sheets.membres)return;
    const table=getTableData_(UC_APP.sheets.membres),headers=sheet.getRange(table.headerRow,1,1,sheet.getLastColumn()).getValues()[0].map(clean_);
    const watched=['Nom','Prenom','Statut'].map(function(h){return headers.indexOf(h)+1;}).filter(Boolean);
    const first=range.getColumn(),last=range.getLastColumn();if(watched.some(function(c){return c>=first&&c<=last;}))sortMembersByRank_();
  }catch(_){}
}
function upsertMember_(member) {
  const sheet = getSpreadsheet_().getSheetByName(UC_APP.sheets.membres);
  const table = getTableData_(UC_APP.sheets.membres);
  const index = table.rows.findIndex(function(m) { return memberKey_(m) === memberKey_(member); });
  writeRecord_(UC_APP.sheets.membres, index < 0 ? sheet.getLastRow() + 1 : table.rowNumbers[index], member);
  sortMembersByRank_();
}

function markResponseReportSheet_(eventId, sheetName) {
  const sheet = getSpreadsheet_().getSheetByName(UC_APP.sheets.reponses);
  if (!sheet || sheet.getLastRow() < 2) return;
  const table = getTableData_(UC_APP.sheets.reponses);
  table.rows.forEach(function(row, index) {
    if (row.ID_Evenement === eventId && row.Feuille_CR !== sheetName) {
      sheet.getRange(table.rowNumbers[index], 25).setValue(sheetName);
    }
  });
}

function colorResponseColumn_(sheet, startRow, rowCount) {
  const range = sheet.getRange(startRow, 5, rowCount, 1);
  const rules = [
    SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Présent').setBackground('#DCFCE7').setRanges([range]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Absent excusé').setBackground('#FEF3C7').setRanges([range]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Sans réponse').setBackground('#FEE2E2').setRanges([range]).build()
  ];
  sheet.setConditionalFormatRules(rules);
}

function exportSheetToPdf_(sheet) {
  const ss = getSpreadsheet_();
  const url = ss.getUrl().replace(/edit.*$/, '') +
    'export?format=pdf&portrait=false&size=A4&fitw=true&sheetnames=false&printtitle=false&pagenumbers=true&gridlines=false&fzr=true&gid=' +
    sheet.getSheetId();
  const token = ScriptApp.getOAuthToken();
  const response = UrlFetchApp.fetch(url, {
    headers: { Authorization: 'Bearer ' + token }
  });
  const blob = response.getBlob().setName(sheet.getName() + '.pdf');
  return DriveApp.createFile(blob);
}

function makeCrSheetName_(event) {
  return 'CR_' + slug_(event.ID_Evenement).slice(0, 70) + '_' + accessHash_(event.ID_Evenement).slice(0, 8);
}

function indexBy_(rows, key) {
  return rows.reduce(function(map, row) {
    map[row[key]] = row;
    return map;
  }, {});
}

function clean_(value) {
  return String(value === null || typeof value === 'undefined' ? '' : value).trim();
}

function sheetLiteral_(value) {
  return typeof value === 'string' && value.charAt(0) === '=' ? "'" + value : value;
}

function isActive_(value) {
  const normalized = clean_(value).toLowerCase();
  return !(value === false || normalized === 'false' || normalized === 'non' || normalized === '0');
}

function personKey_(nom, prenom, email) {
  const mail = clean_(email).toLowerCase();
  if (mail) return mail;
  return (clean_(nom) + ' ' + clean_(prenom))
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .toUpperCase();
}

function slug_(value) {
  return clean_(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toUpperCase();
}

function asDate_(value) {
  if (value instanceof Date && !isNaN(value)) return value;
  if (!value) return null;
  const date = new Date(value);
  return isNaN(date) ? null : date;
}

function parseInputDate_(value) {
  const text = clean_(value);
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  return year >= 2020 && year <= 2100 && date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : null;
}

function formatDate_(value) {
  const date = asDate_(value);
  if (!date) return '';
  return Utilities.formatDate(date, Session.getScriptTimeZone(), 'yyyy-MM-dd');
}

function getWeekNumber_(date) {
  const copy = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = copy.getUTCDay() || 7;
  copy.setUTCDate(copy.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(copy.getUTCFullYear(), 0, 1));
  return Math.ceil((((copy - yearStart) / 86400000) + 1) / 7);
}

// Extend only optional columns and the response validation, never rewrite historical rows.
function ensureParticipationSchema_() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('uc.participation.schema') === '2') return;
  const ss = getSpreadsheet_();
  ['reponses', 'calendrier', 'eventBase'].forEach(function(key) {
    const sheet = ss.getSheetByName(UC_APP.sheets[key]);
    const table = getTableData_(UC_APP.sheets[key]);
    const start = ({reponses:25, calendrier:12, eventBase:11})[key];
    const extra = UC_APP.headers[key].slice(start);
    if (sheet.getMaxColumns() < start + extra.length) sheet.insertColumnsAfter(sheet.getMaxColumns(), start + extra.length - sheet.getMaxColumns());
    const range = sheet.getRange(table.headerRow, start + 1, 1, extra.length);
    const current = range.getValues()[0];
    if (current.some(function(v, i) { return clean_(v) && clean_(v) !== extra[i]; })) throw new Error('Colonnes supplémentaires occupées dans ' + UC_APP.sheets[key] + '. Contactez le bureau.');
    range.setValues([extra]);
    if (key === 'reponses') setListValidation_(sheet.getRange(table.headerRow + 1, 15, sheet.getMaxRows() - table.headerRow, 1), ['Présent', 'Absent', 'Je ne sais pas encore', 'Absent excusé']);
  });
  props.setProperty('uc.participation.schema', '2');
}

function formatEventTime_(value) { return value instanceof Date ? Utilities.formatDate(value, 'GMT', 'HH:mm') : clean_(value); }
