// Additive migrations: historical response and attendance rows are never rewritten.
let ucAuditReady_ = false;
function legacyMemberKey_(m) { return personKey_(m.Nom, m.Prenom, m.Email); }
function memberAliases_(m) { return [memberKey_(m), clean_(m.Cle_Historique)].filter(Boolean); }
function memberCodeHash_(m) {
  const props = PropertiesService.getScriptProperties();
  return memberAliases_(m).map(function(k) { return props.getProperty(memberAccessKey_(k)); }).filter(Boolean)[0] || '';
}
function identityResolver_() {
  const map = {};
  getRowsAsObjects_(UC_APP.sheets.membres).forEach(function(m) {
    memberAliases_(m).forEach(function(k) {
      if (map[k] && map[k] !== memberKey_(m)) throw new Error('Identités de membres en double : le bureau doit corriger MEMBRES.');
      map[k] = memberKey_(m);
    });
  });
  return function(row) { const key = clean_(row.Cle_Personne) || personKey_(row.Nom, row.Prenom, row.Email); return map[key] || key; };
}
function responseRows_() {
  const resolve = identityResolver_();
  return getRowsAsObjects_(UC_APP.sheets.reponses).map(function(r) {
    return Object.assign({}, r, {Cle_Personne: resolve(r), Reponse: r.Reponse === 'Disponible pour aider' ? 'Présent' : r.Reponse,
      Aide_Disponible: r.Reponse === 'Disponible pour aider' ? 'Oui' : r.Aide_Disponible});
  });
}
function appendSchemaColumns_(name, columns) {
  const sheet = getSpreadsheet_().getSheetByName(name), table = getTableData_(name);
  const headers = sheet.getRange(table.headerRow, 1, 1, sheet.getLastColumn()).getValues()[0].map(clean_);
  columns.forEach(function(column) {
    if (headers.includes(column)) return;
    headers.push(column);
    if (sheet.getMaxColumns() < headers.length) sheet.insertColumnsAfter(sheet.getMaxColumns(), headers.length - sheet.getMaxColumns());
    sheet.getRange(table.headerRow, headers.length).setValue(column);
  });
  return headers;
}
function ensureAuditSchema_() {
  if (ucAuditReady_) return;
  accessLocked_(function() {
    const props = PropertiesService.getScriptProperties();
    const headers = appendSchemaColumns_(UC_APP.sheets.membres, ['ID_Membre', 'Cle_Historique']);
    appendSchemaColumns_(UC_APP.sheets.calendrier, ['Public_Statuts', 'Public_Cayennes', 'Version', 'Modifie_Le']);
    const table = getTableData_(UC_APP.sheets.membres), used = new Set(), aliases = new Set();
    // Validate the whole migration before assigning any identifiers.
    const planned = table.rows.map(function(m, i) {
      if (!m.Nom || !m.Prenom) return null;
      const key = clean_(m.ID_Membre) || 'MEM-' + Utilities.getUuid();
      const alias = clean_(m.Cle_Historique) || (!m.ID_Membre ? legacyMemberKey_(m) : '');
      if (used.has(key) || (alias && aliases.has(alias))) throw new Error('Migration interrompue : identité de membre en double dans MEMBRES. Aucune réponse n’a été effacée.');
      used.add(key); if (alias) aliases.add(alias);
      return {row: table.rowNumbers[i], member: m, key: key, alias: alias};
    });
    const sheet = getSpreadsheet_().getSheetByName(UC_APP.sheets.membres);
    planned.filter(Boolean).forEach(function(p) {
      // Save the legacy key first, so an interrupted migration remains recoverable.
      if (p.alias && !p.member.Cle_Historique) sheet.getRange(p.row, headers.indexOf('Cle_Historique') + 1).setValue(sheetLiteral_(p.alias));
      if (!p.member.ID_Membre) sheet.getRange(p.row, headers.indexOf('ID_Membre') + 1).setValue(p.key);
    });
    if (props.getProperty('uc.audit.schema') !== '1') {
      queueFollowup_(getRowsAsObjects_(UC_APP.sheets.calendrier).map(function(e) { return e.ID_Evenement; }).filter(Boolean));
      props.setProperty('uc.audit.schema', '1');
    }
    try { ensureBackgroundTrigger_(); } catch (_) { props.setProperty('uc.worker.error', 'Activation Google nécessaire : exécuter activerTraitements dans Apps Script.'); }
    try { ensureMemberSortTrigger_(); } catch (_) {}
    ucAuditReady_ = true;
  });
}
function eventYear_(e) { const date = asDate_(e.Date); return date ? date.getFullYear() : Number(e.Annee); }
function calendarRows_() {
  const seen = new Set();
  return getRowsAsObjects_(UC_APP.sheets.calendrier).filter(function(e) { return clean_(e.ID_Evenement); }).map(function(e) {
    if (seen.has(e.ID_Evenement)) throw new Error('Identifiant d’événement en double dans CALENDRIER : ' + e.ID_Evenement + '. Le bureau doit vérifier les lignes concernées.');
    seen.add(e.ID_Evenement); return e;
  });
}
function audienceList_(value) { return clean_(value).split(' ; ').filter(Boolean); }
function eventForMember_(event, member) {
  const statuses = audienceList_(event.Public_Statuts), cayennes = audienceList_(event.Public_Cayennes);
  return (!statuses.length || statuses.includes(clean_(member.Statut))) && (!cayennes.length || cayennes.includes(clean_(member.Cayenne)));
}
function eventVersion_(event) {
  // A calendar event has the same version whether the cells are legacy
  // Google Sheets Dates or the newer ISO/text clock values.
  return accessHash_(JSON.stringify(['Date','Titre','Type_Evenement','Heure_Debut','Heure_Fin','Lieu','Cayenne','Actif','Commentaire','Modalites','Public_Statuts','Public_Cayennes','Version'].map(function(k) {
    if (k === 'Date') return formatDate_(event[k]);
    if (k === 'Heure_Debut' || k === 'Heure_Fin') return formatEventTime_(event[k]);
    return String(event[k] || '');
  })));
}
function validateAudience_(payload) {
  const statuses = Array.isArray(payload.statuses) ? payload.statuses : [], cayennes = Array.isArray(payload.cayennes) ? payload.cayennes : [];
  if (statuses.some(function(s) { return !getOptionList_('D', UC_APP.defaults.statuses).includes(s); }) || cayennes.some(function(s) { return !getOptionList_('E', UC_APP.defaults.cayennes).includes(s); })) throw new Error('Public concerné invalide.');
  return {Public_Statuts: Array.from(new Set(statuses)).join(' ; '), Public_Cayennes: Array.from(new Set(cayennes)).join(' ; ')};
}
function writeRecord_(sheetName, rowNumber, record) {
  const sheet = getSpreadsheet_().getSheetByName(sheetName), table = getTableData_(sheetName);
  const headers = sheet.getRange(table.headerRow, 1, 1, sheet.getLastColumn()).getValues()[0].map(clean_);
  if (rowNumber > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), rowNumber - sheet.getMaxRows());
  const range = sheet.getRange(rowNumber, 1, 1, headers.length), values = range.getValues()[0], formulas = range.getFormulas()[0];
  formulas.forEach(function(formula, i) { if (formula) values[i] = formula; });

  // Google Sheets time cells have an 1899/1900 anchor date. With the Paris
  // historical UTC offset, a time typed as 19:00 can round-trip as 19:09
  // (or be written back as 18:51). Store calendar dates and clock times as
  // ISO text instead of re-parsing them through spreadsheet time zones.
  const calendar = sheetName === UC_APP.sheets.calendrier;
  Object.keys(record).forEach(function(key) {
    const column = headers.indexOf(key); if (column < 0) throw new Error('Colonne manquante : ' + key);
    let value = record[key];
    if (calendar && key === 'Date' && value instanceof Date) value = formatDate_(value);
    if (calendar && (key === 'Heure_Debut' || key === 'Heure_Fin')) value = formatEventTime_(value);
    values[column] = sheetLiteral_(value);
  });
  if (calendar) {
    if (Object.prototype.hasOwnProperty.call(record, 'Date')) {
      const column = headers.indexOf('Date') + 1;
      sheet.getRange(rowNumber, column).setNumberFormat('@');
    }
    ['Heure_Debut','Heure_Fin'].forEach(function(key) {
      if (Object.prototype.hasOwnProperty.call(record, key)) {
        const column = headers.indexOf(key) + 1;
        sheet.getRange(rowNumber, column).setNumberFormat('@');
      }
    });
  }
  if (sheetName === UC_APP.sheets.membres && Object.prototype.hasOwnProperty.call(record, 'Telephone')) {
    // Telephone numbers are identifiers: preserve a leading + or 0 as entered.
    sheet.getRange(rowNumber, headers.indexOf('Telephone') + 1).setNumberFormat('@');
  }
  range.setValues([values]);
}

function agendaPropertyKey_(eventId) { return 'uc.agenda.' + accessHash_(clean_(eventId)); }
function agendaMeetingType_(event) {
  const type=clean_(event&&event.Type_Evenement);
  return type==='Réunion compagnon'||type==='Réunion des jeunes'?type:'';
}
function agendaMeta_(eventId) {
  const raw = PropertiesService.getScriptProperties().getProperty(agendaPropertyKey_(eventId));
  if (!raw) return null;
  try {
    const meta = JSON.parse(raw);
    return meta && clean_(meta.fileId) ? meta : null;
  } catch (_) { return null; }
}
function agendaAdminInfo_(event) {
  const meta = agendaMeta_(event.ID_Evenement);
  const type = agendaMeetingType_(event);
  return {
    eligible: !!type,
    available: !!meta,
    name: meta ? clean_(meta.name) : '',
    updatedAt: meta ? clean_(meta.updatedAt) : '',
    restrictedToCompanions: !!(meta && meta.visibility === 'companions') || type === 'Réunion compagnon'
  };
}
function canMemberReadAgenda_(event, member, meta) {
  if (!agendaMeetingType_(event) || !eventForMember_(event, member)) return false;
  const companionOnly = clean_(event.Type_Evenement) === 'Réunion compagnon' || (meta && meta.visibility === 'companions');
  return !companionOnly || clean_(member.Statut) === 'Compagnon';
}
function agendaClientInfo_(event, member) {
  const meta = agendaMeta_(event.ID_Evenement);
  if (!meta || !canMemberReadAgenda_(event, member, meta)) return null;
  return {available:true, name:clean_(meta.name), updatedAt:clean_(meta.updatedAt)};
}
function agendaFolder_() {
  const props = PropertiesService.getScriptProperties(), slot = 'uc.agenda.folder';
  const id = props.getProperty(slot);
  if (id) {
    try { return DriveApp.getFolderById(id); } catch (_) { props.deleteProperty(slot); }
  }
  const folder = DriveApp.createFolder('UC Cayenne de Paris - Ordres du jour');
  props.setProperty(slot, folder.getId());
  return folder;
}
function agendaPdfPayload_(meta) {
  let file;
  try { file = DriveApp.getFileById(meta.fileId); } catch (_) { throw new Error('Ordre du jour indisponible. Le bureau doit remettre le PDF.'); }
  const blob = file.getBlob(), bytes = blob.getBytes();
  return {name:clean_(meta.name) || file.getName() || 'ordre-du-jour.pdf', mimeType:'application/pdf', data:Utilities.base64Encode(bytes)};
}
function saveAgendaPdf(eventId, payload, token) {
  assertBureauAccess_(token, 'presences', 'manage'); setupSystemIfMissing_();
  const id = clean_(eventId), event = calendarRows_().find(function(e) { return clean_(e.ID_Evenement) === id; });
  if (!event) throw new Error('Événement introuvable.');
  const type = agendaMeetingType_(event);
  if (!type) throw new Error('Cet événement ne peut pas recevoir d’ordre du jour PDF.');
  payload = payload || {};
  const originalName = clean_(payload.name);
  if (!/\.pdf$/i.test(originalName) || clean_(payload.mimeType) !== 'application/pdf') throw new Error('Choisissez un fichier PDF.');
  const encoded = clean_(payload.data).replace(/^data:application\/pdf;base64,/i, '');
  if (!encoded || encoded.length > 6 * 1024 * 1024) throw new Error('Le PDF est trop volumineux. Limite : 4 Mo.');
  let bytes;
  try { bytes = Utilities.base64Decode(encoded); } catch (_) { throw new Error('Le fichier PDF est illisible.'); }
  if (!bytes || !bytes.length || bytes.length > 4 * 1024 * 1024) throw new Error('Le PDF est trop volumineux. Limite : 4 Mo.');
  const signature = bytes.slice(0, 5).map(function(b) { return String.fromCharCode((Number(b) + 256) % 256); }).join('');
  if (signature !== '%PDF-') throw new Error('Le fichier sélectionné n’est pas un PDF valide.');
  const safeName = ('ODJ_' + formatDate_(event.Date) + '_' + slug_(event.Titre).slice(0, 60) + '.pdf').replace(/_+/g, '_');
  const blob = Utilities.newBlob(bytes, 'application/pdf', safeName);
  const file = agendaFolder_().createFile(blob);
  try { file.setDescription('Ordre du jour — ' + clean_(event.Titre) + ' — ' + formatDate_(event.Date)); } catch (_) {}
  const old = agendaMeta_(id);
  const meta = {fileId:file.getId(), name:safeName, updatedAt:new Date().toISOString(), visibility:type === 'Réunion compagnon' ? 'companions' : 'members'};
  PropertiesService.getScriptProperties().setProperty(agendaPropertyKey_(id), JSON.stringify(meta));
  if (old && old.fileId && old.fileId !== meta.fileId) {
    try { DriveApp.getFileById(old.fileId).setTrashed(true); } catch (_) {}
  }
  return {ok:true, agenda:agendaAdminInfo_(event), message:type === 'Réunion compagnon' ? 'Ordre du jour enregistré. Il est accessible uniquement aux Compagnons.' : 'Ordre du jour enregistré. Il est rattaché à cet événement.'};
}
function getAgendaPdf(eventId, token) {
  const member = assertMember_(token), id = clean_(eventId);
  const event = calendarRows_().find(function(e) { return clean_(e.ID_Evenement) === id && isActive_(e.Actif); });
  if (!event || !eventForMember_(event, member)) throw new Error('Ordre du jour indisponible pour votre profil.');
  const meta = agendaMeta_(id);
  if (!meta) throw new Error('Aucun ordre du jour PDF n’a encore été ajouté.');
  if (!canMemberReadAgenda_(event, member, meta)) throw new Error('Cet ordre du jour est réservé aux Compagnons.');
  return agendaPdfPayload_(meta);
}
function getAgendaPdfAdmin(eventId, token) {
  assertBureauAccess_(token, 'presences', 'read');
  const id = clean_(eventId), event = calendarRows_().find(function(e) { return clean_(e.ID_Evenement) === id; });
  if (!event) throw new Error('Événement introuvable.');
  const meta = agendaMeta_(id);
  if (!meta) throw new Error('Aucun ordre du jour PDF n’a encore été ajouté.');
  return agendaPdfPayload_(meta);
}
function deleteAgendaForEvent_(eventId) {
  const props = PropertiesService.getScriptProperties(), key = agendaPropertyKey_(eventId), meta = agendaMeta_(eventId);
  props.deleteProperty(key);
  if (meta && meta.fileId) {
    try { DriveApp.getFileById(meta.fileId).setTrashed(true); } catch (_) {}
  }
  return !!meta;
}
function deleteAgendaPdf(eventId, token) {
  assertBureauAccess_(token, 'presences', 'manage');
  const id = clean_(eventId);
  if (!calendarRows_().some(function(e) { return clean_(e.ID_Evenement) === id; })) throw new Error('Événement introuvable.');
  const deleted = deleteAgendaForEvent_(id);
  return {ok:true, deleted:deleted, message:deleted ? 'Ordre du jour supprimé.' : 'Aucun ordre du jour n’était enregistré.'};
}

function youthEventForManagement_(eventId) {
  const id=clean_(eventId),event=calendarRows_().find(function(e){return clean_(e.ID_Evenement)===id;});
  if(!event)throw new Error('Événement introuvable.');
  if(clean_(event.Type_Evenement)==='Réunion compagnon')throw new Error('Les réunions de Compagnons ne sont pas accessibles au Bureau des jeunes.');
  const youthMembers=getRowsAsObjects_(UC_APP.sheets.membres).filter(function(member){return member.Nom&&member.Prenom&&isActive_(member.Actif)&&youthMemberAllowed_(member);});
  if(!youthMembers.some(function(member){return eventForMember_(event,member);}))throw new Error('Cet événement ne concerne pas le Bureau des jeunes.');
  return event;
}
function saveYouthAgendaPdf(eventId,payload,token){
  assertYouthRight_(token, 'documents');const event=youthEventForManagement_(eventId);
  if(clean_(event.Type_Evenement)==='Réunion compagnon')throw new Error('Les réunions de Compagnons ne sont pas accessibles au Bureau des jeunes.');
  return saveAgendaPdfForEvent_(event,payload,false);
}
function saveAgendaPdfForEvent_(event,payload,companionRestricted){
  const id=clean_(event.ID_Evenement),type=agendaMeetingType_(event);payload=payload||{};
  if(!type)throw new Error('Ordre du jour et compte rendu sont réservés aux réunions.');
  const originalName=clean_(payload.name);
  if(!/\.pdf$/i.test(originalName)||clean_(payload.mimeType)!=='application/pdf')throw new Error('Choisissez un fichier PDF.');
  const encoded=clean_(payload.data).replace(/^data:application\/pdf;base64,/i,'');
  if(!encoded||encoded.length>6*1024*1024)throw new Error('Le PDF est trop volumineux. Limite : 4 Mo.');
  let bytes;try{bytes=Utilities.base64Decode(encoded);}catch(_){throw new Error('Le fichier PDF est illisible.');}
  if(!bytes||!bytes.length||bytes.length>4*1024*1024)throw new Error('Le PDF est trop volumineux. Limite : 4 Mo.');
  const signature=bytes.slice(0,5).map(function(b){return String.fromCharCode((Number(b)+256)%256);}).join('');
  if(signature!=='%PDF-')throw new Error('Le fichier sélectionné n’est pas un PDF valide.');
  const safeName=('ODJ_'+formatDate_(event.Date)+'_'+slug_(event.Titre).slice(0,60)+'.pdf').replace(/_+/g,'_');
  const file=agendaFolder_().createFile(Utilities.newBlob(bytes,'application/pdf',safeName));
  try{file.setDescription('Ordre du jour — '+clean_(event.Titre)+' — '+formatDate_(event.Date));}catch(_){}
  const old=agendaMeta_(id),meta={fileId:file.getId(),name:safeName,updatedAt:new Date().toISOString(),visibility:companionRestricted?'companions':'members'};
  PropertiesService.getScriptProperties().setProperty(agendaPropertyKey_(id),JSON.stringify(meta));
  if(old&&old.fileId&&old.fileId!==meta.fileId){try{DriveApp.getFileById(old.fileId).setTrashed(true);}catch(_){}}
  return {ok:true,agenda:agendaAdminInfo_(event),message:'Ordre du jour enregistré.'};
}
function getYouthAgendaPdf(eventId,token){
  assertYouthAdmin_(token);const event=youthEventForManagement_(eventId);
  if(!agendaMeetingType_(event))throw new Error('Ordre du jour et compte rendu sont réservés aux réunions.');
  const meta=agendaMeta_(event.ID_Evenement);
  if(!meta)throw new Error('Aucun ordre du jour PDF n’a encore été ajouté.');
  if(clean_(meta.visibility)==='companions')throw new Error('Cet ordre du jour est réservé aux Compagnons.');
  return agendaPdfPayload_(meta);
}
function deleteYouthAgendaPdf(eventId,token){
  assertYouthRight_(token, 'documents');const event=youthEventForManagement_(eventId);
  if(!agendaMeetingType_(event))throw new Error('Ordre du jour et compte rendu sont réservés aux réunions.');
  const meta=agendaMeta_(event.ID_Evenement);
  if(meta&&clean_(meta.visibility)==='companions')throw new Error('Cet ordre du jour est réservé aux Compagnons.');
  const deleted=deleteAgendaForEvent_(event.ID_Evenement);
  return {ok:true,deleted:deleted,message:deleted?'Ordre du jour supprimé.':'Aucun ordre du jour n’était enregistré.'};
}

function reportPropertyKey_(eventId){return 'uc.report.'+accessHash_(clean_(eventId));}
function reportMeta_(eventId){
  const raw=PropertiesService.getScriptProperties().getProperty(reportPropertyKey_(eventId));if(!raw)return null;
  try{const meta=JSON.parse(raw);return meta&&clean_(meta.fileId)?meta:null;}catch(_){return null;}
}
function reportAdminInfo_(event){
  const meta=reportMeta_(event.ID_Evenement),eligible=!!agendaMeetingType_(event);
  return {eligible:eligible,available:eligible&&!!meta,name:eligible&&meta?clean_(meta.name):'',updatedAt:eligible&&meta?clean_(meta.updatedAt):''};
}
function reportFolder_(){
  const props=PropertiesService.getScriptProperties(),slot='uc.report.folder',id=props.getProperty(slot);
  if(id){try{return DriveApp.getFolderById(id);}catch(_){props.deleteProperty(slot);}}
  const folder=DriveApp.createFolder('UC Cayenne de Paris - Comptes rendus');props.setProperty(slot,folder.getId());return folder;
}
function reportPdfPayload_(meta){
  let file;try{file=DriveApp.getFileById(meta.fileId);}catch(_){throw new Error('Compte rendu indisponible. Le PDF doit être remis.');}
  const blob=file.getBlob();return {name:clean_(meta.name)||file.getName()||'compte-rendu.pdf',mimeType:'application/pdf',data:Utilities.base64Encode(blob.getBytes())};
}
function saveYouthReportPdf(eventId,payload,token){
  assertYouthRight_(token, 'documents');const event=youthEventForManagement_(eventId);payload=payload||{};
  if(!agendaMeetingType_(event))throw new Error('Ordre du jour et compte rendu sont réservés aux réunions.');
  const originalName=clean_(payload.name);
  if(!/\.pdf$/i.test(originalName)||clean_(payload.mimeType)!=='application/pdf')throw new Error('Choisissez un fichier PDF.');
  const encoded=clean_(payload.data).replace(/^data:application\/pdf;base64,/i,'');
  if(!encoded||encoded.length>6*1024*1024)throw new Error('Le PDF est trop volumineux. Limite : 4 Mo.');
  let bytes;try{bytes=Utilities.base64Decode(encoded);}catch(_){throw new Error('Le fichier PDF est illisible.');}
  if(!bytes||!bytes.length||bytes.length>4*1024*1024)throw new Error('Le PDF est trop volumineux. Limite : 4 Mo.');
  const signature=bytes.slice(0,5).map(function(b){return String.fromCharCode((Number(b)+256)%256);}).join('');
  if(signature!=='%PDF-')throw new Error('Le fichier sélectionné n’est pas un PDF valide.');
  const safeName=('CR_'+formatDate_(event.Date)+'_'+slug_(event.Titre).slice(0,60)+'.pdf').replace(/_+/g,'_');
  const file=reportFolder_().createFile(Utilities.newBlob(bytes,'application/pdf',safeName));
  try{file.setDescription('Compte rendu — '+clean_(event.Titre)+' — '+formatDate_(event.Date));}catch(_){}
  const old=reportMeta_(event.ID_Evenement),meta={fileId:file.getId(),name:safeName,updatedAt:new Date().toISOString()};
  PropertiesService.getScriptProperties().setProperty(reportPropertyKey_(event.ID_Evenement),JSON.stringify(meta));
  if(old&&old.fileId&&old.fileId!==meta.fileId){try{DriveApp.getFileById(old.fileId).setTrashed(true);}catch(_){}}
  return {ok:true,report:reportAdminInfo_(event),message:'Compte rendu enregistré.'};
}
function getYouthReportPdf(eventId,token){
  assertYouthAdmin_(token);const event=youthEventForManagement_(eventId);
  if(!agendaMeetingType_(event))throw new Error('Ordre du jour et compte rendu sont réservés aux réunions.');
  const meta=reportMeta_(event.ID_Evenement);
  if(!meta)throw new Error('Aucun compte rendu PDF n’a encore été ajouté.');
  return reportPdfPayload_(meta);
}
function deleteReportForEvent_(eventId){
  const props=PropertiesService.getScriptProperties(),key=reportPropertyKey_(eventId),meta=reportMeta_(eventId);props.deleteProperty(key);
  if(meta&&meta.fileId){try{DriveApp.getFileById(meta.fileId).setTrashed(true);}catch(_){}}
  return !!meta;
}
function deleteYouthReportPdf(eventId,token){
  assertYouthRight_(token, 'documents');const event=youthEventForManagement_(eventId);
  if(!agendaMeetingType_(event))throw new Error('Ordre du jour et compte rendu sont réservés aux réunions.');
  const deleted=deleteReportForEvent_(event.ID_Evenement);
  return {ok:true,deleted:deleted,message:deleted?'Compte rendu supprimé.':'Aucun compte rendu n’était enregistré.'};
}

function updateEvent(payload, token) {
  assertBureauAccess_(token, 'presences', 'manage'); setupSystemIfMissing_();
  return accessLocked_(function() {
    assertBureauAccess_(token, 'presences', 'manage');
    if (payload && payload.agapes && payload.agapes.enabled === true) assertBureauAccess_(token, 'agapes', 'manage');
    const table = getTableData_(UC_APP.sheets.calendrier);
    const matches = table.rows.map(function(e, i) { return {e:e, i:i}; }).filter(function(x) { return x.e.ID_Evenement === payload.id; });
    if (matches.length !== 1) throw new Error('Événement introuvable ou en double.');
    const current = matches[0].e;
    if (payload.version !== eventVersion_(current)) throw new Error('Cet événement a été modifié. Actualisez avant de réessayer.');
    const date = parseInputDate_(payload.date), title = clean_(payload.title);
    if (!date || !title || title.length > 200) throw new Error('Date et titre valides obligatoires.');
    const changes = Object.assign(validateAudience_(payload), {Date: date, Annee: date.getFullYear(), Titre:title,
      Type_Evenement:clean_(payload.type), Heure_Debut:clean_(payload.start), Heure_Fin:clean_(payload.end),
      Lieu:clean_(payload.place), Cayenne:clean_(payload.cayenne), Commentaire:clean_(payload.comment),
      Modalites:clean_(payload.modalites || 'Standard'), Actif:payload.active === false ? 'Non' : 'Oui',
      Version:Utilities.getUuid(), Modifie_Le:new Date()});
    if (!['Standard','Repas et aide','Réception'].includes(changes.Modalites)) throw new Error('Modalités invalides.');
    ['Heure_Debut','Heure_Fin'].forEach(function(k) { if (changes[k] && !/^([01]\d|2[0-3]):[0-5]\d$/.test(changes[k])) throw new Error('Horaire invalide.'); });
    if (changes.Commentaire.length > 2000 || changes.Lieu.length > 300) throw new Error('Texte trop long.');
    queueFollowup_([current.ID_Evenement]);
    writeRecord_(UC_APP.sheets.calendrier, table.rowNumbers[matches[0].i], changes);
    const agendaRemoved = clean_(current.Type_Evenement) !== changes.Type_Evenement && !!agendaMeta_(current.ID_Evenement) ? deleteAgendaForEvent_(current.ID_Evenement) : false;
    return {ok:true,message:(changes.Actif === 'Non' ? 'Événement annulé. Les réponses sont conservées.' : 'Événement mis à jour. Les réponses restent rattachées à ce rendez-vous.') + (agendaRemoved ? ' L’ordre du jour a été supprimé car le type de réunion a changé.' : '')};
  });
}
function updateYouthEvent(payload, token) {
  assertYouthRight_(token, 'events');setupSystemIfMissing_();
  return accessLocked_(function(){
    payload=payload||{};const table=getTableData_(UC_APP.sheets.calendrier);
    const index=table.rows.findIndex(function(e){return clean_(e.ID_Evenement)===clean_(payload.id);});
    if(index<0)throw new Error('Événement introuvable.');
    const current=table.rows[index];youthEventForManagement_(current.ID_Evenement);
    if(payload.version!==eventVersion_(current))throw new Error('Cet événement a été modifié. Actualisez avant de réessayer.');
    const date=parseInputDate_(payload.date),title=clean_(payload.title),type=clean_(payload.type);
    if(!date||!title||title.length>200)throw new Error('Date et titre valides obligatoires.');
    if(type==='Réunion compagnon')throw new Error('Le Bureau des jeunes ne peut ni créer ni modifier une Réunion compagnon.');
    if(!getOptionList_('H',UC_APP.defaults.eventTypes).includes(type))throw new Error('Type d’événement invalide.');
    const changes={Date:date,Annee:date.getFullYear(),Titre:title,Type_Evenement:type,Heure_Debut:clean_(payload.start),Heure_Fin:clean_(payload.end),
      Lieu:clean_(payload.place),Cayenne:clean_(payload.cayenne),Commentaire:clean_(payload.comment),Modalites:clean_(payload.modalites||'Standard'),
      Actif:current.Actif,Public_Statuts:current.Public_Statuts,Public_Cayennes:current.Public_Cayennes,Categorie_CR:current.Categorie_CR,
      Version:Utilities.getUuid(),Modifie_Le:new Date()};
    if(!getOptionList_('E',UC_APP.defaults.cayennes).includes(changes.Cayenne))throw new Error('Cayenne invalide.');
    if(!['Standard','Repas et aide','Réception'].includes(changes.Modalites))throw new Error('Modalités invalides.');
    ['Heure_Debut','Heure_Fin'].forEach(function(k){if(changes[k]&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(changes[k]))throw new Error('Horaire invalide.');});
    if(changes.Commentaire.length>2000||changes.Lieu.length>300)throw new Error('Texte trop long.');
    queueFollowup_([current.ID_Evenement]);writeRecord_(UC_APP.sheets.calendrier,table.rowNumbers[index],changes);
    const typeChanged=clean_(current.Type_Evenement)!==type;
    const agendaRemoved=typeChanged&&!!agendaMeta_(current.ID_Evenement)?deleteAgendaForEvent_(current.ID_Evenement):false;
    const reportRemoved=typeChanged&&!!reportMeta_(current.ID_Evenement)?deleteReportForEvent_(current.ID_Evenement):false;
    return {ok:true,message:'Événement mis à jour.'+(agendaRemoved?' L’ordre du jour a été supprimé car le type d’événement a changé.':'')+(reportRemoved?' Le compte rendu a été supprimé car le type d’événement a changé.':'')};
  });
}

function updateOwnEmail(email, token) {
  ensureAuditSchema_();
  const member = assertMember_(token), key = memberKey_(member), value = clean_(email);
  if (value && !mailAddressValid_(value)) throw new Error('Adresse email invalide.');
  return accessLocked_(function() {
    assertMember_(token);
    const table = getTableData_(UC_APP.sheets.membres), index = table.rows.findIndex(function(m) { return memberKey_(m) === key; });
    if (index < 0) throw new Error('Membre introuvable.');
    if (value.toLowerCase() !== clean_(table.rows[index].Email).toLowerCase() && bureauMemberHasPrivilegedAccess_(key)) {
      throw new Error('Votre adresse sert également à un accès Bureau. Demandez à un administrateur du Bureau principal de la modifier et de vous inviter à nouveau si nécessaire.');
    }
    if (value && value.toLowerCase() !== clean_(table.rows[index].Email).toLowerCase() && table.rows.some(function(other,otherIndex){
      return otherIndex !== index && clean_(other.Email).toLowerCase() === value.toLowerCase();
    })) throw new Error('Cette adresse email est déjà utilisée par une autre fiche membre.');
    writeRecord_(UC_APP.sheets.membres, table.rowNumbers[index], {Email:value});
    return {ok:true,email:value,message:value?'Adresse email mise à jour. Les prochaines confirmations utiliseront cette adresse.':'Adresse email retirée. Vous ne recevrez plus de confirmation par mail tant qu’une nouvelle adresse ne sera pas renseignée.'};
  });
}
function deleteEventRows_(sheetName, eventId) {
  const table = getTableData_(sheetName), sheet = getSpreadsheet_().getSheetByName(sheetName);
  const rows = table.rows.map(function(row,i) { return {row:row,number:table.rowNumbers[i]}; })
    .filter(function(item) { return clean_(item.row.ID_Evenement) === eventId; })
    .map(function(item) { return item.number; }).sort(function(a,b) { return b-a; });
  rows.forEach(function(rowNumber) { sheet.deleteRow(rowNumber); });
  return rows.length;
}
function deleteEventData_(eventId) {
  const id = clean_(eventId), table = getTableData_(UC_APP.sheets.calendrier);
  const matches = table.rows.map(function(e,i) { return {e:e,i:i}; }).filter(function(x) { return clean_(x.e.ID_Evenement) === id; });
  if (matches.length !== 1) throw new Error('Événement introuvable ou en double.');
  const deletedResponses = deleteEventRows_(UC_APP.sheets.reponses, id);
  const deletedAttendance = deleteEventRows_(UC_APP.sheets.pointages, id);
  const deletedMails = deleteEventRows_(UC_APP.sheets.mails, id);
  const deletedAgenda = deleteAgendaForEvent_(id);
  const deletedReport = deleteReportForEvent_(id);
  getSpreadsheet_().getSheetByName(UC_APP.sheets.calendrier).deleteRow(table.rowNumbers[matches[0].i]);
  PropertiesService.getScriptProperties().deleteProperty('uc.job.event.' + accessHash_(id));
  queueFollowup_([]);
  return {ok:true,deletedResponses:deletedResponses,deletedAttendance:deletedAttendance,deletedMails:deletedMails,deletedAgenda:deletedAgenda,deletedReport:deletedReport,
    message:'Événement supprimé définitivement avec ' + deletedResponses + ' réponse(s) associée(s).' + (deletedAgenda ? ' L’ordre du jour PDF a également été supprimé.' : '') + (deletedReport ? ' Le compte rendu PDF a également été supprimé.' : '')};
}
function deleteEvent(eventId, token) {
  assertBureauAccess_(token, 'presences', 'manage'); setupSystemIfMissing_();
  return accessLocked_(function() { assertBureauAccess_(token, 'presences', 'manage'); return deleteEventData_(eventId); });
}
function deleteYouthEvent(eventId, token) {
  assertYouthRight_(token, 'delete'); setupSystemIfMissing_();
  return accessLocked_(function() {
    const id = clean_(eventId);
    youthEventForManagement_(id);
    return deleteEventData_(id);
  });
}
function assertMemberTelephone_(value) {
  const telephone = clean_(value);
  // Allow + only for a telephone-like numeric value; keep legacy text compatibility.
  const international = /^\+[\d(][\d ().\-\u00a0\u202f]*$/.test(telephone) && /\d/.test(telephone);
  if (telephone.length > 200 || (/^[=+@]/.test(telephone) && !international)) {
    throw new Error('Téléphone invalide : après +, utilisez des chiffres, des espaces, des points, des tirets ou des parenthèses.');
  }
}

function updateMemberProfile(payload, token) {
  assertAdmin_(token); ensureAuditSchema_();
  return accessLocked_(function() {
    assertAdmin_(token);
    payload = payload || {};
    const table = getTableData_(UC_APP.sheets.membres), index = table.rows.findIndex(function(m) { return memberKey_(m) === clean_(payload.key); });
    if (index < 0) throw new Error('Membre introuvable.');
    const m = table.rows[index];
    const wasActive = isActive_(m.Actif);
    if (payload.previousEmail != null && clean_(payload.previousEmail) !== clean_(m.Email)) throw new Error('Le profil a changé. Actualisez la liste.');
    if (payload.active != null && typeof payload.active !== 'boolean') throw new Error('État du membre invalide.');
    const changes = {
      Nom:clean_(payload.nom == null ? m.Nom : payload.nom), Prenom:clean_(payload.prenom == null ? m.Prenom : payload.prenom),
      Statut:clean_(payload.statut == null ? m.Statut : payload.statut), Cayenne:clean_(payload.cayenne == null ? m.Cayenne : payload.cayenne),
      Email:clean_(payload.email == null ? m.Email : payload.email), Telephone:clean_(payload.telephone == null ? m.Telephone : payload.telephone),
      Actif:payload.active == null ? (wasActive ? 'Oui' : 'Non') : (payload.active ? 'Oui' : 'Non')
    };
    if (!changes.Nom || !changes.Prenom) throw new Error('Nom et prénom obligatoires.');
    if (!getOptionList_('D', UC_APP.defaults.statuses).includes(changes.Statut) || !getOptionList_('E', UC_APP.defaults.cayennes).includes(changes.Cayenne)) throw new Error('Statut ou Cayenne invalide.');
    if (changes.Email && !mailAddressValid_(changes.Email)) throw new Error('Adresse email invalide.');
    if ([changes.Nom,changes.Prenom,changes.Email].some(function(v) { return v.length > 200 || /^[=+@]/.test(v); })) throw new Error('Un champ est invalide ou trop long.');
    assertMemberTelephone_(changes.Telephone);
    const identity = legacyMemberKey_(changes);
    // Prevent new collisions without stopping the bureau from deactivating an
    // existing duplicate. Inactive records count too: restore them, do not clone them.
    if ((identity !== legacyMemberKey_(m) || (!wasActive && changes.Actif === 'Oui')) && table.rows.some(function(other, otherIndex) {
      return otherIndex !== index && legacyMemberKey_(other) === identity;
    })) throw new Error('Une autre fiche utilise déjà cette adresse email ou cette identité, y compris parmi les membres désactivés.');
    const bureauEmailChanged = changes.Email.toLowerCase() !== clean_(m.Email).toLowerCase();
    if (bureauEmailChanged) assertBureauAdministratorRetained_(memberKey_(m), 'change-email');
    if (changes.Actif === 'Non') assertBureauAdministratorRetained_(memberKey_(m), 'deactivate');
    if ((bureauEmailChanged||changes.Actif==='Non')&&typeof droitsRetirer_==='function')droitsRetirer_(memberKey_(m));
    queueFollowup_(calendarRows_().map(function(e) { return e.ID_Evenement; }));
    writeRecord_(UC_APP.sheets.membres, table.rowNumbers[index], changes);
    if (bureauEmailChanged) bureauCancelInvitationForMember_(memberKey_(m), 'cancelled');
    sortMembersByRank_();
    if (changes.Actif === 'Non') {
      deleteBureauAccessForMember_(memberKey_(m));
      const props = PropertiesService.getScriptProperties(), old = memberCodeHash_(m);
      memberAliases_(m).forEach(function(alias) { props.deleteProperty(memberAccessKey_(alias)); props.deleteProperty(memberCredentialKindKey_(alias)); pruneRememberedSessions_(alias, true); prunePasswordResetTokens_(alias); });
      if (old) props.deleteProperty('uc.code.' + old);
    }
    const requiresNewCode = !wasActive && changes.Actif === 'Oui' && !memberCodeHash_(m);
    return {ok:true,requiresNewCode:requiresNewCode,message:changes.Actif === 'Non' ? 'Membre mis à jour et désactivé. Son historique est conservé dans le classeur et son accès personnel a été révoqué.' : !wasActive ? 'Membre réactivé. Son historique est conservé.' + (requiresNewCode ? ' Créez un nouveau code d’accès depuis sa fiche pour lui permettre de se connecter.' : ' Son accès personnel est disponible.') : 'Membre mis à jour. Son historique et son accès sont conservés.'};
  });
}
function updateYouthMemberProfile(payload, token) {
  assertYouthRight_(token, 'members');ensureAuditSchema_();
  return accessLocked_(function(){
    assertYouthRight_(token, 'members');
    payload=payload||{};const table=getTableData_(UC_APP.sheets.membres),index=table.rows.findIndex(function(m){return memberKey_(m)===clean_(payload.key);});
    if(index<0)throw new Error('Membre introuvable.');
    const current=table.rows[index];if(!youthMemberAllowed_(current))throw new Error('Ce membre n’est pas accessible au Bureau des jeunes.');
    const targetStatus=clean_(payload.statut==null?current.Statut:payload.statut);
    if(!['Sociétaire','Aspirant'].includes(targetStatus))throw new Error('Le Bureau des jeunes ne peut gérer que les Sociétaires et Aspirants.');
    const changes={Nom:clean_(payload.nom==null?current.Nom:payload.nom),Prenom:clean_(payload.prenom==null?current.Prenom:payload.prenom),Statut:targetStatus,
      Cayenne:clean_(payload.cayenne==null?current.Cayenne:payload.cayenne),Email:clean_(payload.email==null?current.Email:payload.email),Telephone:clean_(payload.telephone==null?current.Telephone:payload.telephone),Actif:clean_(current.Actif||'Oui')};
    if (changes.Email !== clean_(current.Email) && bureauMemberHasPrivilegedAccess_(memberKey_(current))) throw new Error('Cette fiche dispose d’un accès Bureau. Son adresse email se modifie depuis le Bureau principal.');
    if(!changes.Nom||!changes.Prenom)throw new Error('Nom et prénom obligatoires.');
    if(!getOptionList_('E',UC_APP.defaults.cayennes).includes(changes.Cayenne))throw new Error('Cayenne invalide.');
    if(changes.Email&&!mailAddressValid_(changes.Email))throw new Error('Adresse email invalide.');
    if(changes.Email&&changes.Email.toLowerCase()!==clean_(current.Email).toLowerCase()&&table.rows.some(function(other,otherIndex){
      return otherIndex!==index&&clean_(other.Email).toLowerCase()===changes.Email.toLowerCase();
    }))throw new Error('Cette adresse email est déjà utilisée par une autre fiche membre.');
    writeRecord_(UC_APP.sheets.membres,table.rowNumbers[index],changes);sortMembersByRank_();
    queueFollowup_(calendarRows_().map(function(e){return e.ID_Evenement;}));
    return {ok:true,message:'Membre mis à jour dans l’espace Bureau des jeunes.'};
  });
}

function deleteMemberRows_(sheetName, keys) {
  const table = getTableData_(sheetName), sheet = getSpreadsheet_().getSheetByName(sheetName);
  const rows = table.rows.map(function(row,i) { return {row:row,number:table.rowNumbers[i]}; })
    .filter(function(item) { return keys.indexOf(clean_(item.row.Cle_Personne)) >= 0; })
    .map(function(item) { return item.number; }).sort(function(a,b) { return b-a; });
  rows.forEach(function(rowNumber) { sheet.deleteRow(rowNumber); });
  return rows.length;
}
function deleteMember(key, token) {
  assertAdmin_(token); ensureAuditSchema_();
  return accessLocked_(function() {
    assertAdmin_(token);
    const table = getTableData_(UC_APP.sheets.membres);
    const index = table.rows.findIndex(function(m) { return memberAliases_(m).includes(clean_(key)); });
    if (index < 0) throw new Error('Membre introuvable.');
    const member = table.rows[index], aliases = memberAliases_(member), currentKey = memberKey_(member);
    assertBureauAdministratorRetained_(currentKey, 'remove');
    if (aliases.indexOf(currentKey) < 0) aliases.push(currentKey);
    deleteBureauAccessForMember_(currentKey);
    const responses = deleteMemberRows_(UC_APP.sheets.reponses, aliases);
    const attendance = deleteMemberRows_(UC_APP.sheets.pointages, aliases);
    const mails = deleteMemberRows_(UC_APP.sheets.mails, aliases);
    const props = PropertiesService.getScriptProperties(), old = memberCodeHash_(member);
    aliases.forEach(function(alias) { props.deleteProperty(memberAccessKey_(alias)); props.deleteProperty(memberCredentialKindKey_(alias)); props.deleteProperty(accessDeliveryPropertyKey_(alias)); props.deleteProperty(youthGrantKey_(alias)); props.deleteProperty(passwordResetRateKey_(alias)); pruneRememberedSessions_(alias, true); prunePasswordResetTokens_(alias); });
    if (old) props.deleteProperty('uc.code.' + old);
    getSpreadsheet_().getSheetByName(UC_APP.sheets.membres).deleteRow(table.rowNumbers[index]);
    sortMembersByRank_();
    queueFollowup_(calendarRows_().map(function(e) { return e.ID_Evenement; }));
    return {ok:true,deletedResponses:responses,deletedAttendance:attendance,deletedMails:mails,
      message:'Membre supprimé définitivement avec ' + responses + ' réponse(s) associée(s).'};
  });
}
