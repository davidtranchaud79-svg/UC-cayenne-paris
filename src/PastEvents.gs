// Les fiches historiques lisent le dernier pointage enregistré. Elles ne dépendent
// ni des réponses prévisionnelles, ni d'une copie Drive qui peut encore être en attente.
function pastEventAccess_(role, token, publish) {
  if (role === 'admin') {
    const session = assertBureauAccess_(token, 'presences', publish ? 'manage' : 'read');
    return session.administrator === true || session.modules.presences === 'manage';
  }
  if (role === 'youth') {
    const session = assertYouthRight_(token, 'attendance');
    if (publish) assertYouthRight_(token, 'documents');
    return session.info.rights.includes('documents');
  }
  throw new Error('Bureau non autorisé.');
}

function pastEventRow_(eventId, role, member) {
  const id = clean_(eventId);
  const denied = 'Événement passé indisponible pour ce profil.';
  if (!id || id.length > 180) throw new Error(denied);
  const table = getTableData_(UC_APP.sheets.calendrier);
  let index = -1;
  table.rows.forEach(function(row,i) {
    if (clean_(row.ID_Evenement) !== id) return;
    if (index !== -1) throw new Error(denied);
    index = i;
  });
  const event = table.rows[index];
  if (!event || !isActive_(event.Actif) || !eventWindow_(event).finished) throw new Error(denied);
  if (role === 'member' && (!member || !eventForMember_(event, member) ||
      (clean_(event.Type_Evenement) === 'Réunion compagnon' && clean_(member.Statut) !== 'Compagnon'))) throw new Error(denied);
  if (role === 'youth' && !youthAttendanceEventAllowed_(event)) throw new Error(denied);
  return {event:event, number:table.rowNumbers[index]};
}

function pastEventNames_(event, role) {
  const latest = attendanceLatest_();
  const groups = {present:[], absent:[], excused:[], unmarked:[]};
  const prefix = event.ID_Evenement + '|';
  const members = getRowsAsObjects_(UC_APP.sheets.membres).filter(function(m) {
    return clean_(m.Nom) && clean_(m.Prenom) && isActive_(m.Actif) && eventForMember_(event,m) &&
      (role !== 'youth' || youthMemberAllowed_(m));
  });
  sortMemberObjects_(members).forEach(function(m) {
    const mark = latest[prefix + memberKey_(m)];
    const actual = mark && clean_(mark.Presence_Reelle);
    const group = actual === 'Présent' ? 'present' : actual === 'Absent' ? 'absent' :
      actual === 'Excusé' ? 'excused' : 'unmarked';
    if (role !== 'member' || group === 'present') groups[group].push(clean_(m.Prenom) + ' ' + clean_(m.Nom));
  });
  return groups;
}

// La publication est liée à la réunion et à son public. Un changement du
// périmètre ne doit pas rendre un texte ancien visible à un public plus large.
function pastSummaryScope_(event) {
  return accessHash_(JSON.stringify([clean_(event.ID_Evenement),formatDate_(event.Date),
    clean_(event.Type_Evenement), clean_(event.Public_Statuts), clean_(event.Public_Cayennes)]));
}
function pastSummary_(event) {
  if (!event.Resume_Membres) return '';
  let record;
  try { record = JSON.parse(event.Resume_Membres); } catch (_) { return ''; }
  return record && record.scope === pastSummaryScope_(event) && typeof record.summary === 'string' ? record.summary : '';
}
function pastSummaryRevision_(event) {
  return accessHash_(JSON.stringify([event.ID_Evenement, eventVersion_(event), clean_(event.Resume_Membres)]));
}

function getMemberPastEvent(eventId, token) {
  const member = assertMember_(token);
  if (memberCredentialKind_(member) !== 'password') throw new Error('Choisissez votre mot de passe personnel pour consulter les présences.');
  const event = pastEventRow_(eventId, 'member', member).event;
  return {eventId:clean_(event.ID_Evenement), present:pastEventNames_(event,'member').present, summary:pastSummary_(event)};
}

function getBureauPastEvent(eventId, role, token) {
  const canPublish = pastEventAccess_(role, token, false);
  const event = pastEventRow_(eventId, role).event;
  return {eventId:clean_(event.ID_Evenement), groups:pastEventNames_(event,role), summary:pastSummary_(event),
    revision:pastSummaryRevision_(event), version:eventVersion_(event), canPublish:canPublish};
}

function savePastEventSummary(payload, role, token) {
  pastEventAccess_(role, token, true);
  if (!payload || typeof payload.summary !== 'string' || payload.summary.length > 4000) {
    throw new Error('Le résumé est limité à 4 000 caractères.');
  }
  const summary = payload.summary.trim();
  return accessLocked_(function() {
    if (!pastEventAccess_(role, token, true)) throw new Error('Publication non autorisée.');
    const row = pastEventRow_(payload.eventId, role), event = row.event;
    if (payload.revision !== pastSummaryRevision_(event)) throw new Error('Le résumé ou l’événement a été modifié. Actualisez la fiche avant de publier.');
    const name = UC_APP.sheets.calendrier;
    // Une seule cellule de la ligne, créée à la première publication. Ni PDF,
    // ni liste de personnes, ni document de travail ne sont copiés ici.
    const headers = appendSchemaColumns_(name, ['Resume_Membres']);
    const col = headers.indexOf('Resume_Membres');
    if (col < 0 || col !== headers.lastIndexOf('Resume_Membres')) throw new Error('Colonne de résumé invalide.');
    const cell = getSpreadsheet_().getSheetByName(name).getRange(row.number, col+1);
    const value = JSON.stringify({scope:pastSummaryScope_(event), summary:summary, id:Utilities.getUuid()});
    cell.setValue(value);
    SpreadsheetApp.flush();
    event.Resume_Membres = value;
    return {eventId:clean_(event.ID_Evenement), summary:summary, revision:pastSummaryRevision_(event)};
  });
}
