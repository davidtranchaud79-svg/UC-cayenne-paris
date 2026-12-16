// Registre autonome, privé et précréé par le trésorier. Aucun droit Drive n’est ajouté.
// Les onglets CALENDRIER, REPONSES et POINTAGES restent les sources de référence.
const EVENT_ARCHIVE_BOOK_ = '1gHJeBSVlasywoHeQrtDD7rOke1Q2XxO2uxjS6ilDSLg';
const EVENT_ARCHIVE_INDEX_ = 1516460672;

function eventArchivePeople_(responses, marks, members) {
  const people = new Map(), groups = new Map();
  members.forEach(function(m) { people.set(memberKey_(m),m); });
  function getGroup(id) {
    if (!groups.has(id)) groups.set(id,new Map());
    return groups.get(id);
  }
  responses.forEach(function(row) {
    const group=getGroup(row.ID_Evenement), key=row.Cle_Personne;
    const prev=group.get(key);
    if (!prev || asDate_(row.Horodatage)>=asDate_(prev.reply.Horodatage)) group.set(key,{reply:row});
  });
  marks.forEach(function(row) {
    const group=getGroup(row.ID_Evenement), key=row.Cle_Personne;
    if (!group.has(key)) group.set(key,{});
    group.get(key).mark=row;
  });
  const result=new Map();
  groups.forEach(function(group,id) {
    const rows=[];
    group.forEach(function(entry,key) {
      const r=entry.reply||{}, m=people.get(key)||{};
      // Ni coordonnées, ni motifs d’excuse, ni observations privées dans le registre.
      rows.push([clean_(r.Nom||m.Nom)||'Ancien membre',clean_(r.Prenom||m.Prenom),
        clean_(r.Statut||m.Statut),clean_(r.Cayenne||m.Cayenne),
        clean_(r.Reponse)||'Sans réponse',clean_((entry.mark||{}).Presence_Reelle)||'Non pointé',
        clean_(r.Aide_Disponible),clean_(r.Participation),clean_(r.Creneaux)]);
    });
    rows.sort(function(a,b) { return (a[0]+' '+a[1]).localeCompare(b[0]+' '+b[1],'fr'); });
    result.set(id,rows);
  });
  return result;
}

function eventArchiveSnapshot_(e, rows, agenda, report) {
  const id=clean_(e.ID_Evenement), date=formatDate_(e.Date);
  const fields=[date.split('-').reverse().join('/'),clean_(e.Titre),formatEventTime_(e.Heure_Debut),
    formatEventTime_(e.Heure_Fin),clean_(e.Type_Evenement),clean_(e.Lieu),clean_(e.Cayenne)];
  const counts=[rows.filter(function(r){return r[4]==='Présent';}).length,
    rows.filter(function(r){return r[4]==='Absent excusé';}).length,
    rows.filter(function(r){return r[5]==='Présent';}).length];
  const files=[agenda,report].map(function(meta) {
    return meta && /^[a-zA-Z0-9_-]+$/.test(meta.fileId) ? 'https://drive.google.com/open?id='+meta.fileId : '';
  });
  const digest=accessHash_(JSON.stringify([id,fields,rows,files]));
  const label=fields[1].replace(/[\[\]:?\/\\*']/g,' ').slice(0,39).trim();
  const tab=fields[0].replace(/\//g,'-')+' '+label+' · '+accessHash_(id).slice(0,12);
  return {id:id,tab:tab,digest:digest,fields:fields,counts:counts,files:files,rows:rows};
}

function eventArchiveLink_(cell,label,url){
  cell.setRichTextValue(SpreadsheetApp.newRichTextValue().setText(label).setLinkUrl(url).build());
}

function writeEventArchiveSheet_(book,sheet,record){
  const f=record.fields, c=record.counts, rows=record.rows;
  const n=Math.max(1,rows.length);
  const data=[
    ['Cayenne de Paris   /   '+f[0],'','','','','','','',''],
    [f[1],'','','','','','','',''],
    [[f[4],f[5],f[6],f[2]?'Début '+f[2]:'',f[3]?'Fin '+f[3]:'Fin de journée'].filter(Boolean).join('   ·   '),'','','','','','','',''],
    ['Présences annoncées',c[0],'Excusés',c[1],'Présents pointés',c[2],'','',''],
    ['Registre','','','','','','','',''],
    ['Nom','Prénom','Statut','Cayenne','Réponse annoncée','Présence réelle','Aide','Participation','Créneaux']
  ].concat(rows.length?rows:[['Aucune réponse ni aucun pointage.','','','','','','','','']]);
  if(!sheet){
    sheet=book.insertSheet(record.tab);
    // Réduire uniquement la grille neuve pour limiter la taille du classeur.
    if(sheet.getMaxColumns()>9)sheet.deleteColumns(10,sheet.getMaxColumns()-9);
    if(sheet.getMaxRows()>n+20)sheet.deleteRows(n+21,sheet.getMaxRows()-n-20);
  }
  const last=sheet.getLastRow();
  if(last>0 && sheet.getRange(1,1).getNote()!==record.id)throw new Error('Fiche d’archive non reconnue.');
  if(sheet.getMaxRows()<n+6)sheet.insertRowsAfter(sheet.getMaxRows(),n+6-sheet.getMaxRows());
  sheet.getRange(1,1).setNote(record.id);
  if(last===0){
    sheet.setHiddenGridlines(true);sheet.setFrozenRows(6);
    [195,145,128,120,175,155,85,220,165].forEach(function(w,i){sheet.setColumnWidth(i+1,w);});
    for(let i=1;i<=3;i++)sheet.getRange(i,1,1,9).merge();
    sheet.getRange(1,1,2,9).setBackground('#671f32').setFontColor('#ffffff').setFontWeight('bold');
    sheet.getRange(2,1).setFontSize(15);
    sheet.setRowHeights(1,6,36);
    sheet.getRange(3,1,2,9).setBackground('#f6f1ec');
    sheet.getRange(4,1,1,9).setFontWeight('bold');
    sheet.getRange(6,1,1,9).setBackground('#3f3640').setFontColor('#ffffff').setFontWeight('bold');
  }
  sheet.getRange(1,1,data.length,9).setVerticalAlignment('middle').setWrap(true)
    .setValues(data.map(function(line){return line.map(sheetLiteral_);}));
  if(last>data.length)sheet.getRange(data.length+1,1,last-data.length,9).clearContent();
  sheet.getRange(7,6,n,1).setBackground('#e9f4ed');
  sheet.autoResizeRows(2,2);
  sheet.autoResizeRows(7,n);
  eventArchiveLink_(sheet.getRange(5,1),'Retour au registre',book.getUrl().split('#')[0]+'#gid='+EVENT_ARCHIVE_INDEX_);
  record.files.forEach(function(url,i){
    if(url)eventArchiveLink_(sheet.getRange(5,3+i*2),i?'Compte rendu':'Ordre du jour',url);
  });
  return sheet;
}

// Appelé sous le verrou dédié aux archives. Une interruption avant la dernière
// écriture laisse l’empreinte en attente et la même fiche sera reprise.
function processEventArchives_(){
  const start=Date.now();
  const events=calendarRows_().filter(function(e){return isActive_(e.Actif)&&eventWindow_(e,start).finished;});
  if(!events.length)return 0;
  const book=SpreadsheetApp.openById(EVENT_ARCHIVE_BOOK_);
  if(book.getId()!==EVENT_ARCHIVE_BOOK_||book.getId()===UC_APP.spreadsheetId)throw new Error('Registre introuvable.');
  const index=book.getSheetByName('Registre');
  if(!index||index.getSheetId()!==EVENT_ARCHIVE_INDEX_||
      index.getRange(4,12,1,2).getValues()[0].join('|')!=='ID événement|Empreinte')throw new Error('Registre non reconnu.');
  const slots=new Map(), tabs=new Map();
  book.getSheets().forEach(function(sheet){tabs.set(sheet.getName().slice(-12),sheet);});
  let last=Math.max(index.getLastRow(),4);
  if(last>4)index.getRange(5,12,last-4,2).getValues().forEach(function(pair,i){
    const id=clean_(pair[0]);if(!id)return;
    if(slots.has(id))throw new Error('Identifiant en double dans le registre.');
    slots.set(id,{line:i+5,digest:clean_(pair[1])});
  });
  const resolve=identityResolver_();
  const marks=getRowsAsObjects_(UC_APP.sheets.pointages).map(function(r){return Object.assign({},r,{Cle_Personne:resolve(r)});});
  const groups=eventArchivePeople_(responseRows_(),marks,getRowsAsObjects_(UC_APP.sheets.membres));
  let changed=0,errors=0;
  events.sort(function(a,b){return asDate_(b.Date)-asDate_(a.Date);});
  for(const event of events){
    if(changed>=8||Date.now()-start>55000)break;
    const id=clean_(event.ID_Evenement),slot=slots.get(id);
    try {
      const snapshot=eventArchiveSnapshot_(event,groups.get(id)||[],agendaMeta_(id),reportMeta_(id));
      const tab=tabs.get(snapshot.tab.slice(-12));
      if(tab && slot && slot.digest===snapshot.digest)continue;
      const sheet=writeEventArchiveSheet_(book,tab,snapshot);
      const line=slot?slot.line:++last;
      if(line>index.getMaxRows())index.insertRowsAfter(index.getMaxRows(),100);
      // Réserver l’identifiant avant toute écriture susceptible d’être interrompue.
      if(!slot)index.getRange(line,12).setNumberFormat('@').setValue(sheetLiteral_(id));
      index.getRange(line,1,1,7).setNumberFormat('@').setValues([snapshot.fields.map(sheetLiteral_)]);
      index.getRange(line,8,1,3).setValues([snapshot.counts]);
      eventArchiveLink_(index.getRange(line,11),'Ouvrir la fiche',book.getUrl().split('#')[0]+'#gid='+sheet.getSheetId());
      SpreadsheetApp.flush();
      index.getRange(line,12,1,2).setNumberFormat('@').setValues([[sheetLiteral_(id),snapshot.digest]]);
      changed++;
    }catch(error){
      if(!errors)archiveFailureLocation_=archiveFailureLine_(error);
      errors++;
    }
  }
  if(errors)throw new Error('Des fiches doivent être reprises.');
  return changed;
}

// L’horloge est indépendante des rappels et des migrations. Aucune commande HTTP
// ne peut choisir le classeur, lancer une copie, ni obtenir des informations.
function archiveRuleNote_(status){
  try{
    const cell=getSpreadsheet_().getSheetByName(UC_APP.sheets.calendrier).getRange(3,7);
    const prefix='Clôture automatique · ';
    if(cell.getValue()!=='Heure_Fin'||(cell.getNote()&&!cell.getNote().startsWith(prefix)))return;
    const message=prefix+'heure de Paris. Sans heure de fin, l’événement reste ouvert jusqu’à minuit.\n'+status;
    if(cell.getNote()!==message)cell.setNote(message);
  }catch(_){}
}

// Menu natif réservé au propriétaire. Il permet de conserver un registre à
// propriétaire unique même lorsque le site fonctionne sous un autre compte.
function activerArchivesPrivees_(){
  assertMailOperator_();
  const book=SpreadsheetApp.openById(EVENT_ARCHIVE_BOOK_);
  if(book.getOwner().getEmail().toLowerCase()!==Session.getEffectiveUser().getEmail().toLowerCase())throw new Error('Utilisez le compte propriétaire du registre.');
  const props=PropertiesService.getScriptProperties();
  props.deleteProperty('uc.archive.checkAfter.v2');
  if(!ensureArchiveClock_())throw new Error('Vérifiez les autorisations du registre et réessayez.');
  runEventArchives_();
  getSpreadsheet_().toast(props.getProperty('uc.archive.error')||'Synchronisation automatique activée.', 'Archives',8);
}

function ensureArchiveClock_(){
  const props=PropertiesService.getScriptProperties(), now=Date.now();
  if(Number(props.getProperty('uc.archive.checkAfter.v2'))>now)return;
  // Respecter une horloge en bon état, même si elle appartient à l'autre compte.
  const lastRun=Date.parse(props.getProperty('uc.archive.lastRun')||'');
  if(now-lastRun<15*60000){
    props.setProperty('uc.archive.checkAfter.v2',String(now+3600000));
    return true;
  }
  const lock=LockService.getScriptLock();
  if(!lock.tryLock(100))return;
  let office=false,stage='initialisation';
  try{
    if(Number(props.getProperty('uc.archive.checkAfter.v2'))>now)return;
    props.setProperty('uc.archive.checkAfter.v2',String(now+15*60000));
    const account=Session.getEffectiveUser().getEmail().toLowerCase();
    office=accessHash_(account)==='ca6b2fc6fbe7d0b329c2cd8f4b5fa6b0704a795e2cb6a2b6f1af4a3ce8cbac7a';
    stage='accès au registre';
    const book=SpreadsheetApp.openById(EVENT_ARCHIVE_BOOK_),owner=book.getOwner();
    const index=book.getSheetByName('Registre');
    if(!index||index.getSheetId()!==EVENT_ARCHIVE_INDEX_)throw new Error('Registre non reconnu.');
    if(!account||!owner)throw new Error('Compte inconnu.');
    // Le compte de service ne peut intervenir que si le propriétaire lui a
    // explicitement donné le droit de modifier ce classeur.
    if(account!==owner.getEmail().toLowerCase()&&!(office&&index.getRange(4,13).canEdit()))throw new Error('Accès en écriture requis.');
    stage='planification';
    const clocks=ScriptApp.getProjectTriggers().filter(function(t){return t.getHandlerFunction()==='runEventArchives_';});
    if(!clocks.length){
      ScriptApp.newTrigger('runEventArchives_').timeBased().everyMinutes(5).create();
      // Premier passage après installation, sans faire attendre le chargement du site.
      try{ScriptApp.newTrigger('firstEventArchive_').timeBased().after(60000).create();}catch(_){}
    }
    props.setProperty('uc.archive.checkAfter.v2',String(now+86400000));
    if(!index.getRange(4,13).getNote())index.getRange(4,13).setNote('Synchronisation planifiée toutes les cinq minutes.');
    archiveRuleNote_('Synchronisation Drive planifiée.');
    return true;
  }catch(error){
    const who=office?'Compte de la Cayenne':'Compte du déploiement';
    const msg=who+' · '+stage+' à vérifier. Le propriétaire du registre peut aussi utiliser Présences UC → Activer et synchroniser les archives.';
    props.setProperty('uc.archive.error',msg);
    archiveRuleNote_(msg);
    return false;
  }finally{lock.releaseLock();}
}

function firstEventArchive_(){runEventArchives_();}

let archiveFailureLocation_='';
function archiveFailureLine_(error){
  // Conserver seulement le numéro de ligne, jamais le contenu d’une réponse.
  const part=String(error&&error.stack||'').match(/(?:EventArchives|Reliability|Code)(?:\.gs)?:\d+/);
  return part?part[0]:'';
}
function runEventArchives_(){
  const props=PropertiesService.getScriptProperties();
  const lease=accessLocked_(function(){
    if(Number(props.getProperty('uc.archive.lease'))>Date.now())return null;
    const until=String(Date.now()+7*60000);
    props.setProperty('uc.archive.lease',until);
    return until;
  });
  if(!lease)return;
  let status='';
  try{
    const count=processEventArchives_();
    const previousError=props.getProperty('uc.archive.error');
    if(count||previousError||!props.getProperty('uc.archive.lastRun'))status='Synchronisation réussie.';
    props.setProperty('uc.archive.lastRun',new Date().toISOString());
    props.deleteProperty('uc.archive.error');
    if(status)archiveRuleNote_('Synchronisation Drive active.');
  }catch(error){
    props.setProperty('uc.archive.error','Synchronisation Drive incomplète. Les données sont conservées et une nouvelle tentative est prévue.');
    status='Reprise programmée. '+(archiveFailureLocation_||archiveFailureLine_(error));
  }finally{
    try{
      if(status){
        const index=SpreadsheetApp.openById(EVENT_ARCHIVE_BOOK_).getSheetByName('Registre');
        if(index&&index.getSheetId()===EVENT_ARCHIVE_INDEX_){
          index.getRange(4,13).setNote(Utilities.formatDate(new Date(),'Europe/Paris','dd/MM/yyyy HH:mm')+' · '+status);
        }
      }
    }catch(_){}
    accessLocked_(function(){if(props.getProperty('uc.archive.lease')===lease)props.deleteProperty('uc.archive.lease');});
  }
}
