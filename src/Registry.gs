// Registre privé. Les feuilles d'origine ne font autorité ni sur les droits ni sur les mouvements.
// Seul le journal du registre est rejoué. Les vues peuvent être reconstruites après interruption.
let regStage_='Start';
const REG_SOURCES_ = {
  presence:['Présences et excuses','7916776b1409984de44d0736b2e353d42f8d904fd10b3997b37060d84b46ff18'],
  contacts:['Listing et publipostage','ea0c471ad8205023086375cd077b77d4f599423abc1004eb258fdcb0d92a8a94'],
  young:['Suivi 1er en ville','03ec9dbfb648818866351a451dcf2d8a39263ac59c5bcc94038ff9be6e45aeca'],
  dg:['Listing DG 2027','8078c39ce47d9120dcd128f4a91d766adbf521c372f2ae7ff01a9cb76e0baf83'],
  external:['Listing externe 2027','4f46f5d6025a9ed0316fa88bfc4f8ac48a9cbea10d37c4f09e9354b9efe6faa3']
};
const REG_ROLES_=['Visiteur','Sociétaire','Aspirant','Compagnon','Compagnon vétéran','Mère / Dh'];
const REG_COORDS_=['email','telephone','adresse','cp','ville','metier','secteur','province'];
const REG_NAMES_={presence:'Présences et bureaux',contacts:'Listing et contacts',young:'1er en ville',dg:'DG 2027',external:'Liste externe 2027'};
function regUuid_(){return Utilities.getUuid();}
function regNorm_(s){return clean_(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]/g,'');}
function regName_(nom,prenom){return regNorm_(nom)+'|'+regNorm_(prenom);}
function regIdentityEdit_(op){
  return !!op.before&&(op.type==='Identité'||op.type==='Annulation'&&
    (op.before.nom!==op.after.nom||op.before.prenom!==op.after.prenom));
}
function regContactEdit_(op){
  return !!op.before&&(op.type==='Coordonnées'||op.type==='Annulation'&&op.contactEdit===true);
}
function regRole_(s){
  const n=regNorm_(s).replace(/^COMPAGNONS/,'COMPAGNON');
  if(['MERE','MEREDH','DAMEHOTESSE'].includes(n))return 'Mère / Dh';
  if(n==='VETERAN')return 'Compagnon vétéran';
  return REG_ROLES_.find(x=>regNorm_(x)===n)||clean_(s);
}
function regSafe_(s){return typeof s==='string'&&/^[\s]*[=+@'-]/.test(s)?"'"+s:s;}
function regDate_(iso){return Utilities.parseDate(iso+' 12:00','Europe/Paris','yyyy-MM-dd HH:mm');}
function regDay_(date){return Utilities.formatDate(date||new Date(),'Europe/Paris','yyyy-MM-dd');}
function regProp_(){return PropertiesService.getScriptProperties();}
function regKey_(n){return 'uc.registry.v1.'+n;}
function regGet_(n){return regProp_().getProperty(regKey_(n))||'';}
function regSet_(n,v){regProp_().setProperty(regKey_(n),String(v));}
function regAuth_(token,mode){
  if(mode!=='read'&&mode!=='manage')throw new Error('Autorisation du registre invalide.');
  const s=assertBureauAccess_(token,'registre',mode);
  if(!s||s.test||s.personal!==true||!s.key)throw new Error('Accès non autorisé. Utilisez votre accès personnel du Bureau des compagnons.');
  return s;
}
function regBooks_(){
  const cfg=getSpreadsheet_().getSheetByName('INTEGRATIONS_CAYENNE').getRange(2,1,1,2).getDisplayValues()[0];
  if(cfg[0]!=='REGISTRE_PRIVE'||accessHash_(cfg[1])!=='15f5246978c9e07e1a6c0ec5e6483cfb0f7878ce087bcdce56ce289d1d51f026')
    throw new Error('Le registre privé des applications doit être vérifié.');
  const sheet=SpreadsheetApp.openById(cfg[1]).getSheetByName('INTEGRATIONS_CAYENNE');
  const rows=sheet.getRange(2,1,Math.min(50,sheet.getLastRow()-1),2).getDisplayValues();
  const books={};
  Object.keys(REG_SOURCES_).forEach(function(k){
    const src=REG_SOURCES_[k],hits=rows.filter(r=>r[0]===src[0]);
    if(hits.length!==1||accessHash_(hits[0][1])!==src[1])return;
    try{books[k]=k==='presence'?getSpreadsheet_():SpreadsheetApp.openById(hits[0][1]);}catch(_){}
  });
  return books;
}
function regReadSource_(book,tab,gid,header,groups,expected){
  const sheet=book&&book.getSheetByName(tab);
  if(!sheet||sheet.getSheetId()!==gid)throw new Error('Source non reconnue');
  const n=sheet.getLastRow()-header;
  if(n<0||n>2500)throw new Error('Taille de source inattendue');
  const rows=Array.from({length:n},()=>[]),head=[];
  groups.forEach(function(g){
    const values=sheet.getRange(header,g[0],n+1,g[1]).getDisplayValues();
    values.forEach((v,i)=>v.forEach((cell,j)=>{(i?rows[i-1]:head)[g[0]-1+j]=clean_(cell);}));
  });
  if(Object.keys(expected).some(i=>head[i]!==expected[i]))throw new Error('En-têtes modifiés');
  return rows;
}
function regData_(books){
  // Pas d'entretiens, de notes, de colonnes de paiement ou de secrets d'accès.
  const data={missing:[]};
  const source=function(field,k,tab,gid,header,groups,cols){
    try{data[field]=regReadSource_(books[k],tab,gid,header,groups,cols);}
    catch(_){data[field]=[];data.missing.push(tab+' ('+REG_NAMES_[k]+')');}
  };
  source('presence','presence','MEMBRES',101001,3,[[1,7],[9,1]],{0:'Nom',1:'Prenom',2:'Statut',6:'Actif',8:'ID_Membre'});
  source('listing','contacts','listing 2026',922757281,1,[[1,13]],{0:'Actif (1/0)',3:'Prénom',4:'Nom',12:'N Mat (liaison)'});
  source('contacts','contacts','Contacts',1275803827,1,[[3,4],[17,9]],{2:'Nom',3:'Prénom',24:'Identifiant membre interne'});
  source('young','young','Jeunes',6400102,1,[[1,7],[11,2],[18,1]],{0:'ID jeune',2:'Nom',3:'Prénom',5:'Statut',17:'Situation'});
  source('links','young','Liaison publipostage',1606318393,1,[[1,2]],{0:'ID jeune',1:'N Mat listing'});
  source('dg','dg','listing 2027 dg',188426246,6,[[2,11]],{1:'Nom',2:'Prénom',4:'Situation 2027'});
  source('moves','dg','Mouvements',506151768,6,[[2,6],[9,3]],{1:'Nom',2:'Prénom',3:'Mouvement'});
  source('external','external','listing 2026',1769495468,1,[[1,13]],{0:'Actif (1/0)',3:'Prénom',4:'Nom'});
  return data;
}
// Seuls les classeurs techniques créés par ce projet sont admissibles.
// Drive vérifie aussi l'absence de droits hérités ou de lien de partage.
function regDrivePrivate_(id){
  if(typeof UrlFetchApp==='undefined'||!/^[a-zA-Z0-9_-]{20,100}$/.test(id))return null;
  try{
    const reply=UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/'+id+'?fields=id,ownedByMe,shared,trashed,permissions(type,role)',{
      headers:{Authorization:'Bearer '+ScriptApp.getOAuthToken()},followRedirects:false,muteHttpExceptions:true});
    if(reply.getResponseCode()!==200)return null;
    const file=JSON.parse(reply.getContentText());
    if(file.id!==id||file.trashed||file.shared||file.ownedByMe===false)return false;
    if(file.ownedByMe!==true||file.shared!==false)return null;
    return !file.permissions||file.permissions.every(p=>p.type==='user'&&p.role==='owner');
  }catch(_){return null;}
}
function regNewBook_(title,key){
  regStage_='Create';
  let book;
  try{book=SpreadsheetApp.create(title);}
  catch(error){
    // Certaines sessions ne permettent pas la création via SpreadsheetApp.
    // Ne jamais réessayer après une réponse perdue ou un délai dépassé.
    if(!/permission|autorisa|access denied|droits|not allowed/i.test(String(error)))throw error;
    regStage_='Drive';
    const reply=UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files?fields=id',{
      method:'post',headers:{Authorization:'Bearer '+ScriptApp.getOAuthToken()},followRedirects:false,muteHttpExceptions:true,
      contentType:'application/json',payload:JSON.stringify({name:title,mimeType:'application/vnd.google-apps.spreadsheet'})});
    if(reply.getResponseCode()!==200)throw new Error('Création du registre indisponible.');
    const file=JSON.parse(reply.getContentText());
    if(!file.id)throw new Error('Identifiant du classeur absent.');
    regSet_(key,file.id);
    return file.id;
  }
  regStage_='SaveId';
  const id=book.getId();
  regSet_(key,id);
  SpreadsheetApp.flush();
  return id;
}
function regPrivateBook_(key,title,initial){
  let id=regGet_(key);
  if(!id&&!initial)throw new Error('Aucun registre initialisé. Contrôlez les sources avant de continuer.');
  if(!id)id=regNewBook_(title,key);
  regStage_='Open';
  const book=SpreadsheetApp.openById(id);
  regStage_='Owner';
  const privateFile=regDrivePrivate_(id);
  if(privateFile===true)return book;
  if(privateFile===false){regStage_='Sharing';throw new Error('Le registre doit rester privé.');}
  const owner=book.getOwner(),me=clean_(Session.getEffectiveUser().getEmail()).toLowerCase();
  if(!owner||!me||clean_(owner.getEmail()).toLowerCase()!==me)throw new Error('Le propriétaire du registre est à vérifier.');
  regStage_='Editors';
  const others=book.getEditors().filter(u=>clean_(u.getEmail()).toLowerCase()!==me);
  regStage_='Readers';
  if(others.length||book.getViewers().some(u=>clean_(u.getEmail()).toLowerCase()!==me)){
    regStage_='Sharing';
    throw new Error('Le registre technique doit rester privé et appartenir au compte de déploiement.');
  }
  return book;
}
function regMain_(initial){return regPrivateBook_('book','Cayenne de Paris — Registre central des membres',initial);}
function regTable_(book,name,head,first){
  regStage_='Tabs';
  let s=book.getSheetByName(name);
  if(s&&s.getLastRow())return s;
  if(!s){
    if(first&&book.getSheets().length===1&&!book.getSheets()[0].getLastRow()){
      s=book.getSheets()[0];s.setName(name);
    }else s=book.insertSheet(name);
  }
  regStage_='Headers';
  s.setFrozenRows(1);
  s.getRange(1,1,1,head.length).setValues([head]).setFontWeight('bold').setFontColor('#542335').setBackground('#f3e8eb');
  s.setColumnWidths(1,head.length,160);
  s.setRowHeight(1,34);
  return s;
}
function regFill_(sheet,rows,width){
  const old=sheet.getLastRow()-1;
  if(rows.length+1>sheet.getMaxRows())sheet.insertRowsAfter(sheet.getMaxRows(),rows.length+1-sheet.getMaxRows());
  if(rows.length)sheet.getRange(2,1,rows.length,width).setValues(rows.map(r=>r.map(regSafe_)));
  if(old>rows.length)sheet.getRange(rows.length+2,1,old-rows.length,width).clearContent();
}
function regTables_(book){
  const directory=regTable_(book,'Répertoire',['N° permanent','Nom','Prénom','Rang','Situation','Cayenne','1er en ville','Métier','Secteur','E-mail','Téléphone','Adresse','Code postal','Ville','Province'],true);
  const youth=regTable_(book,'1er en ville',['Identifiant jeune','Nom','Prénom','Rang','Secteur','Métier','Suivi','N° permanent']);
  const issues=regTable_(book,'Contrôles',['N° permanent','Nom','Prénom','Point à vérifier']);
  const history=regTable_(book,'Historique',['Date d’effet','Nom','Prénom','Mouvement','Responsable','État','N° mouvement','Détail technique']);
  const base=regTable_(book,'Base initiale',['N° permanent','État d’origine']);
  regStage_='Format';
  directory.setColumnWidth(10,260);directory.setColumnWidth(12,265);
  issues.setColumnWidth(4,640);history.setColumnWidth(7,300);history.hideColumns(8);
  if(!base.isSheetHidden||!base.isSheetHidden())base.hideSheet();
  return {directory,youth,issues,history,base};
}
function regProjection_(book,members){
  const list=members.slice().sort((a,b)=>a.nom.localeCompare(b.nom,'fr')||a.prenom.localeCompare(b.prenom,'fr'));
  regFill_(book.getSheetByName('Répertoire'),list.map(m=>[m.id,m.nom,m.prenom,m.statut,m.situation,m.cayenne,m.youngId||'',m.metier,m.secteur,m.email,m.telephone,m.adresse,m.cp,m.ville,m.province].map(clean_)),15);
  regFill_(book.getSheetByName('1er en ville'),list.filter(m=>m.youngId||m.jeune).map(m=>[m.youngId||'À relier',m.nom,m.prenom,m.statut,m.secteur,m.metier,!m.youngId?'À relier':m.jeune?'En cours':m.situation==='À confirmer'?'À confirmer':'Archivé',m.id].map(clean_)),8);
  const issues=[];
  list.forEach(m=>(m.issues||[]).forEach(note=>issues.push([m.id,m.nom,m.prenom,note])));
  regFill_(book.getSheetByName('Contrôles'),issues,4);
}
function regStatus_(e){
  if(e.legacy)return 'Historique importé';
  if(e.pending)return 'À reprendre';
  return e.results.some(x=>!x.ok)?'À vérifier':'Terminé';
}
function regEventRow_(e){
  return [e.date||'Non daté',e.nom,e.prenom,e.type,e.actor,regStatus_(e),e.id,JSON.stringify(e)].map(regSafe_);
}
function regJournal_(book){
  const base=book.getSheetByName('Base initiale'),journal=book.getSheetByName('Historique');
  if(!base||!journal||base.getLastRow()<2)throw new Error('Registre incomplet. Opération interrompue.');
  const members=base.getRange(2,2,base.getLastRow()-1,1).getValues().map(r=>JSON.parse(r[0]));
  const map=new Map(members.map(m=>[m.id,m]));
  if(map.size!==members.length)throw new Error('Identifiants du registre en double.');
  const history=journal.getLastRow()<2?[]:journal.getRange(2,8,journal.getLastRow()-1,1).getValues().map(r=>JSON.parse(r[0]));
  const latest=new Map(),aliases=new Map();
  history.forEach(function(e,i){
    if(e.legacy)return;
    const m=map.get(e.memberId);
    if(aliases.has(e.memberId)||(m?m.revision:'')!==(e.before?e.before.revision:'')||e.after.id!==e.memberId)
      throw new Error('Ordre du journal incohérent. Vérifier la dernière sauvegarde.');
    if(e.type==='Fusion'){
      if(!m||!Array.isArray(e.merged)||!e.merged.length)throw new Error('Journal de fusion incomplet.');
      for(const other of e.merged){
        const source=map.get(other.id);
        if(!source||source.revision!==other.revision||other.id===e.memberId)throw new Error('Révision de fusion incohérente.');
        aliases.forEach((value,k)=>{if(value===other.id)aliases.set(k,e.memberId);});
        aliases.set(other.id,e.memberId);map.delete(other.id);latest.delete(other.id);
      }
    }
    map.set(e.memberId,e.after);
    latest.set(e.memberId,{event:e,row:i+2});
  });
  return {members:Array.from(map.values()),history:history,latest:latest,aliases:aliases};
}

function regDailySave_(journal,force){
  const day=regDay_();
  if(!force&&regGet_('saved')===day)return;
  // Deuxième classeur, privé également. Les lignes sont des instantanés, pas des formules.
  const backup=regPrivateBook_('backup','Cayenne de Paris — Sauvegardes du registre central',true);
  const sheet=regTable_(backup,'Sauvegardes',['Date à Paris','Fiches','Mouvements','Empreinte SHA-256','Instantané compressé (gzip, base64)'],true);
  regStage_='Compress';
  const raw=JSON.stringify({schema:1,members:journal.members,history:journal.history});
  const encoded=Utilities.base64Encode(Utilities.gzip(Utilities.newBlob(raw,'application/json')).getBytes());
  const row=[day,journal.members.length,journal.history.length,accessHash_(raw)].concat(encoded.match(/.{1,38000}/g));
  regStage_='Snapshot';
  const n=sheet.getLastRow()+1;
  if(row.length>sheet.getMaxColumns())sheet.insertColumnsAfter(sheet.getMaxColumns(),row.length-sheet.getMaxColumns());
  if(n>sheet.getMaxRows())sheet.insertRowsAfter(n-1,100);
  sheet.getRange(n,1,1,row.length).setNumberFormat('@').setValues([row]);
  const stored=sheet.getRange(n,5,1,row.length-4).getValues()[0].join('');
  if(stored!==encoded)throw new Error('Contrôle de la sauvegarde impossible.');
  regSet_('saved',day);
}
function regInit_(){
  regStage_='Read';
  const data=regData_(regBooks_());
  if(data.missing.length||!data.presence.length||!data.listing.length||!data.dg.length||!data.young.length||!data.moves.length)
    throw new Error('Lecture des listes incomplète. Aucun lancement partiel du registre.');
  regStage_='Match';
  const seed=regSeed_(data);
  // Ne jamais recommencer une migration sur un registre déjà exploité.
  if(!seed.members.length||new Set(seed.members.map(m=>m.id)).size!==seed.members.length||
     seed.members.filter(m=>m.youngId).length!==data.young.filter(r=>r[0]&&r[2]&&r[3]).length||
     seed.history.length!==data.moves.filter(r=>r[1]&&r[2]&&r[3]).length)throw new Error('Rapprochement incomplet, vérifier les identités.');
  regStage_='Private';
  const book=regMain_(true),sheets=regTables_(book);
  regStage_='CheckBase';
  if(sheets.history.getLastRow()>1){
    const previous=regJournal_(book);
    if(previous.history.some(e=>!e.legacy))throw new Error('Registre déjà en service. Réinitialisation refusée.');
  }
  regStage_='Store';
  regFill_(sheets.base,seed.members.map(m=>[m.id,JSON.stringify(m)]),2);
  regFill_(sheets.history,seed.history.map(regEventRow_),8);
  regStage_='Views';
  regProjection_(book,seed.members);
  SpreadsheetApp.flush();
  regStage_='Verify';
  const actual=regJournal_(book);
  if(actual.members.length!==seed.members.length||actual.history.length!==seed.history.length)throw new Error('Relecture du registre incomplète.');
  regStage_='Backup';
  regDailySave_(actual,true);
  regSet_('checked',new Date().toISOString());
  regSet_('ready',book.getId());
}
function regMaintenance_(){
  return accessLocked_(function(){
    if(!regGet_('ready')){regInit_();return;}
    const book=regMain_(),journal=regJournal_(book);
    regDailySave_(journal,false);
    const books=regBooks_(),data=regData_(books);
    if(data.missing.length)throw new Error('Une source est indisponible.');
    regNumbersStatus_(books);
    regProjection_(book,regAudit_(journal.members,data));
    regSet_('checked',new Date().toISOString());
    regSet_('problem','');
  });
}
function regClock_(){
  try{regMaintenance_();}catch(_){regSet_('problem','Contrôle automatique incomplet. Vérifiez les sources et la dernière sauvegarde.');}
}
function regEnsure_(){
  const now=Date.now();
  if(regGet_('ready')&&regGet_('numberInstall')==='1'&&Number(regGet_('next'))>now)return regGet_('clock')==='1'?'Ready':'Manual';
  if(Number(regGet_('tryAfter'))>now)return 'Waiting';
  const lock=LockService.getScriptLock();
  if(!lock.tryLock(150))return 'Waiting';
  try{
    if(Number(regGet_('tryAfter'))>now)return 'Waiting';
    regSet_('tryAfter',now+60000);
    // Appelé uniquement avec les identifiants fixes du déploiement, sans paramètre utilisateur.
    if(!regGet_('ready'))regInit_();
    try{
      if(!ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()==='regClock_'))
        ScriptApp.newTrigger('regClock_').timeBased().atHour(3).everyDays(1).inTimezone('Europe/Paris').create();
      regSet_('clock','1');regSet_('next',now+86400000);
      // Au premier déploiement, initialiser les deux colonnes dérivées par
      // le même traitement que le contrôle quotidien, hors requête web.
      if(regGet_('numberInstall')!=='1'){
        try{
          if(!ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()==='regFirstNumbers_'))
            ScriptApp.newTrigger('regFirstNumbers_').timeBased().after(60000).create();
        }catch(_){/* Le contrôle quotidien et celui du gestionnaire restent disponibles. */}
        regSet_('numberInstall','1');
      }
    }catch(_){regSet_('clock','0');regSet_('next',now+3600000);}
    return regGet_('clock')==='1'?'Ready':'Manual';
  }catch(error){
    // Code de diagnostic fermé : ni donnée personnelle ni message de service dans la page.
    const msg=String(error);
    const category=/permission|autorisa|scope|access denied/i.test(msg)?'Access':/quota|too many|limit/i.test(msg)?'Limit':
      /is not a function/i.test(msg)?'Method':/range|plage/i.test(msg)?'Range':/internal|service error|service spreadsheets/i.test(msg)?'Service':'';
    return regStage_+category;
  }
  finally{lock.releaseLock();}
}
function regOpen_(){
  if(!regGet_('ready')||regGet_('ready')!==regGet_('book'))throw new Error('Registre en préparation. Actualisez dans une minute.');
  return regMain_();
}
function regCanUndo_(e){
  return !e.legacy&&!['Annulation','Synchronisation','Confirmation','Fusion'].includes(e.type)&&
    (e.type==='Identité'||e.type==='Coordonnées'||!e.before||e.before.situation!=='Mutation à dater');
}
function regCanRetry_(e){return !e.legacy&&(e.pending||e.results.some(r=>!r.ok));}
function regPublicHistory_(journal,canWrite,canMerge){
  return journal.history.slice().reverse().map(function(e){
    const memberId=journal.aliases.get(e.memberId)||e.memberId||'';
    const last=journal.latest.get(memberId),allowed=e.type==='Fusion'?canMerge:canWrite;
    const current=allowed&&last&&last.event.id===e.id;
    const previous=canWrite&&regIdentityEdit_(e)?'Ancienne identité · '+e.before.prenom+' '+e.before.nom:'';
    return {id:e.id,memberId:memberId,nom:e.nom,prenom:e.prenom,type:e.type,date:e.date||'',
      actor:canWrite?(e.actor||'Historique DG'):'',reason:allowed?[previous,e.reason].filter(Boolean).join(' · '):'',results:canWrite||allowed?(e.results||[]):[],
      canUndo:!!current&&regCanUndo_(e),canRetry:!!current&&regCanRetry_(e)};
  });
}
// Un raccourci de liste ne décide jamais de la fiche à modifier. Rechercher
// la ligne dans les données relues et exiger une correspondance unique.
function regDirectoryFocus_(session,focus,members,data){
  if(!focus||typeof focus!=='object'||!data||data.missing.length)return '';
  const dg=focus.directory==='dg',scope=dg?'listing_dg':'contacts';
  if(!dg&&focus.directory!=='contacts'||!session.administrator&&!['read','manage'].includes(session.modules[scope]))return '';
  if(['nom','prenom','email'].some(k=>typeof focus[k]!=='string'||focus[k].length>250))return '';
  const label=regName_(focus.nom,focus.prenom),mail=regMergeMail_(focus.email);
  if(!regNorm_(focus.nom)||!regNorm_(focus.prenom))return '';
  const source=dg?data.dg:data.contacts;
  const hits=source.filter(r=>regName_(r[dg?1:2],r[dg?2:3])===label);
  if(hits.length!==1||regMergeMail_(hits[0][dg?7:5])!==mail)return '';
  const ref=clean_(hits[0][24]);
  if(!dg&&(!ref||source.filter(r=>clean_(r[24])===ref).length!==1))return '';
  const matches=members.filter(m=>{
    if(dg)return regName_(m.dgNom||m.nom,m.dgPrenom||m.prenom)===label&&
      (!mail||!m.email||regDgMailMatches_(m,mail));
    return m.contactId===ref&&regName_(m.nom,m.prenom)===label;
  });
  return matches.length===1&&!matches[0].ambiguous?matches[0].id:'';
}
// Lire les indicateurs en une seule fois. La décision d’écriture est toujours
// contrôlée séparément sur la ligne de Présences et ses identifiants historiques.
function regProtectedKeys_(members){
  const set=new Set(),props=regProp_();
  if(typeof props.getProperties!=='function'){
    members.forEach(m=>{if(m.presenceKey&&bureauMemberHasPrivilegedAccess_(m.presenceKey))set.add(m.presenceKey);});
    return set;
  }
  const values=props.getProperties();
  members.forEach(m=>{
    if(!m.presenceKey)return;
    const hash=accessHash_(m.presenceKey);
    for(const prefix of ['uc.bureau.profile.','uc.youth.profile.']){
      const raw=values[prefix+hash];
      if(!raw)continue;
      try{if(JSON.parse(raw).enabled===true)set.add(m.presenceKey);}catch(_){set.add(m.presenceKey);}
    }
  });
  return set;
}
// Deux suggestions privées du Bureau. Aucun identifiant source dans le navigateur.
// Le nom, le lien et la clé de la source doivent désigner une seule fiche.
// Les propositions ne font jamais partie des écritures ou de la maintenance.
function regPrepared_(members,history,rules){
  const drafts=[];
  for(const [field,signature] of rules||[
    ['youngId','61c9673cc43b3c03b3c134cfb7481426d2c0d4b802c1cdc167171a0a99d51782'],
    ['presenceKey','120d262dd4cfe64b8757612fee3d3d3fcb6bf0ddd534b16e338675a839aa350f']
  ]){
    const hits=members.filter(m=>m[field]&&m.contactId&&
      accessHash_(['uc.draft.2027',regName_(m.nom,m.prenom),m[field],m.contactId].join('/'))===signature);
    if(hits.length!==1)continue;
    const m=hits[0],entry=field==='youngId';
    if(m.ambiguous||members.some(x=>x!==m&&(x[field]===m[field]||x.contactId===m.contactId||
        regName_(x.nom,x.prenom)===regName_(m.nom,m.prenom))))continue;
    if(history.some(e=>!e.legacy&&e.memberId===m.id&&
        (entry?['Confirmation','Réintégration','Changement de rang','Mutation','Démission','Décès']:['Mutation']).includes(e.type)))continue;
    if(entry&&!m.actif&&['À confirmer','Inactif'].includes(m.situation)){
      drafts.push({id:m.id,type:m.situation==='À confirmer'?'Confirmation':'Réintégration',
        statut:'Sociétaire',secteur:m.secteur||'Métiers de bouche'});
    }else if(!entry&&((m.actif&&regNorm_(m.cayenne)==='PARIS')||
        (!m.actif&&m.situation==='Mutation à dater'&&regNorm_(m.cayenne)==='RENNES'))){
      drafts.push({id:m.id,type:'Mutation',destination:'Rennes'});
    }
  }
  return drafts;
}
// Les références dérivées sont indépendantes du journal des mouvements.
// Le contrôle reste consultable si le tableur annuel n’est pas accessible.
function regFirstNumbers_(){
  return accessLocked_(function(){
    if(!regGet_('ready'))return;
    regOpen_();
    regNumbersStatus_(regBooks_());
  });
}
function regNumbersStatus_(books){
  let notice;
  try{
    const r=regRefreshNumbers_(books);
    notice='Listing 2027 · '+r.linked+' liaisons vérifiées, '+r.unresolved+' à contrôler dans Contacts.';
  }catch(_){notice='Liaison des numéros du listing 2027 à vérifier. Relancez le contrôle des listes.';}
  regSet_('numberStatus',notice);
  return notice;
}
function getMemberRegistry(token,focusKey,checkNumbers){
  regAuth_(token,'read');
  return accessLocked_(function(){
    const session=regAuth_(token,'read'),canWrite=session.administrator===true||session.modules.registre==='manage';
    const book=regOpen_(),journal=regJournal_(book),notices=[],canMerge=regMayMerge_(session);
    let members=journal.members,mergeIndex=null,directoryId='',drafts=[];
    try{
      const books=regBooks_(),data=regData_(books);
      if(!data.missing.length){
        members=regAudit_(members,data);
        if(canWrite)drafts=regPrepared_(members,journal.history);
      }
      if(canWrite&&checkNumbers===true)regNumbersStatus_(books);
      if(canWrite&&regGet_('numberStatus'))notices.push(regGet_('numberStatus'));
      if(canWrite&&focusKey&&typeof focusKey==='object')directoryId=regDirectoryFocus_(session,focusKey,members,data);
      if(!data.missing.length&&canMerge)mergeIndex=regMergeIndex_(members,data);
      if(data.missing.length)notices.push('Sources non contrôlées • '+data.missing.join(', '));
    }catch(_){notices.push('Rapprochement en direct indisponible. Les fiches affichées proviennent du registre privé.');}
    // Raccourci depuis Membres. Ne jamais associer deux fiches par le nom affiché.
    const fromPresence=canWrite&&typeof focusKey==='string'&&focusKey.length>0&&
      (session.administrator===true||['read','manage'].includes(session.modules.presences));
    const targets=fromPresence?members.filter(m=>m.presenceKey===focusKey):[];
    const focusId=targets.length===1&&!targets[0].ambiguous?targets[0].id:directoryId;
    const protectedKeys=canWrite?regProtectedKeys_(members):new Set();
    const history=regPublicHistory_(journal,canWrite,canMerge);
    const visible=members.map(function(m){
      const o=Object.assign({},m,{issues:(m.issues||[]).slice()});
      if(canWrite)o.protectedEmail=protectedKeys.has(m.presenceKey)||m.presenceKey===session.key;
      delete o.presenceKey;delete o.youngId;delete o.contactId;delete o.dgNom;delete o.dgPrenom;
      delete o.dgProof;delete o.separateEmail;
      if(mergeIndex){
        const info=mergeIndex.lookup.get(m.id);o.links=info.links;o.mergeGroup=info.group||'';
      }
      const last=journal.latest.get(m.id);
      if(last&&regCanRetry_(last.event))o.issues.push((last.event.type==='Fusion'?canMerge:canWrite)?'Mise à jour incomplète. Voir le dernier mouvement pour la relancer.':'Mise à jour incomplète. Prévenir un gestionnaire du registre.');
      return o;
    });
    if(regGet_('clock')!=='1')notices.push('Planification automatique à contrôler.');
    if(regGet_('problem'))notices.push(regGet_('problem'));
    if(!regGet_('saved')||Date.now()-regDate_(regGet_('saved')).getTime()>40*3600000)notices.push('Sauvegarde quotidienne à vérifier.');
    return {members:visible,drafts:drafts,history:history,checkedAt:new Date().toISOString(),backup:regGet_('saved'),canWrite:canWrite,canMerge:canMerge,mergeAvailable:!!mergeIndex,focusId:focusId,notice:notices.join(' ')};
  });
}
