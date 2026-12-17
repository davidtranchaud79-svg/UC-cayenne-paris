// Une fusion réunit les références du registre. Elle ne supprime aucune ligne source,
// ne transfère aucun identifiant de connexion et n’en crée jamais un deuxième.
function regMayMerge_(session){
  if(!session||session.personal!==true||session.test||!session.key)return false;
  const rights=session.modules||{};
  return session.administrator===true||
    (['read','manage'].includes(rights.registre)&&rights.fusion_registre==='manage');
}
function regCheckMergeRight_(session,op){
  if(!regMayMerge_(session))throw new Error('Accès non autorisé. Le droit « Fusionner les doublons » est nécessaire sur votre profil personnel.');
  if(!op||session.administrator===true)return;
  // La délégation sert uniquement aux fiches ordinaires. Inclure les identifiants
  // historiques, même si Présences est déjà à jour ou si on relance une autre liste.
  const selected=[op.before,op.after].concat(op.merged||[]).filter(Boolean);
  const keys=new Set(selected.map(m=>clean_(m.presenceKey)).filter(Boolean));
  const names=new Set(selected.flatMap(m=>[regName_(m.nom,m.prenom),regName_(m.prenom,m.nom)]));
  const emails=new Set(selected.map(m=>regMergeMail_(m.email)).filter(Boolean));
  const table=getTableData_(UC_APP.sheets.membres);
  if(!table.headerRow||!table.rows.length)throw new Error('Vérification des accès Bureau indisponible.');
  const linked=table.rows.filter(m=>keys.has(clean_(m.ID_Membre))||names.has(regName_(m.Nom,m.Prenom))||
    emails.has(regMergeMail_(m.Email))||memberAliases_(m).some(k=>keys.has(k)));
  if(keys.size>1||linked.length!==keys.size||linked.some(m=>!keys.has(clean_(m.ID_Membre))))
    throw new Error('Identifiants Présences à vérifier avant de fusionner ces fiches.');
  const aliases=new Set(linked.flatMap(m=>memberAliases_(m)));
  if(table.rows.some(m=>!linked.includes(m)&&memberAliases_(m).some(k=>aliases.has(k))))
    throw new Error('Identifiant historique ambigu dans Présences.');
  for(const key of new Set([...keys,...aliases])){
    if(key===session.key||bureauMemberHasPrivilegedAccess_(key))
      throw new Error('Cette fusion concerne votre compte ou un accès Bureau. Elle nécessite un administrateur.');
  }
}
function regMergeMail_(s){return clean_(s).toLowerCase();}
function regMergeName_(m){return regName_(m.nom,m.prenom);}
function regMergeIndex_(members,data){
  const records={},groups=new Map(),lookup=new Map();
  const columns={presence:[0,1,4,8],young:[2,3,10,0],listing:[4,3,8,12],
    contacts:[2,3,5,24],external:[4,3,8,12],dg:[1,2,7,-1]};
  Object.keys(columns).forEach(function(source){
    const [last,first,mail,ref]=columns[source];
    records[source]=(data[source]||[]).map(r=>({nom:clean_(r[last]),prenom:clean_(r[first]),
      email:regMergeMail_(r[mail]),ref:clean_(r[ref]),row:r})).filter(r=>r.nom||r.prenom||r.ref||r.email);
  });
  members.forEach(function(m){
    const usual=regMergeName_(m);
    const dg=records.dg.filter(r=>regMergeName_(r)===(m.dgNom?regName_(m.dgNom,m.dgPrenom):usual));
    const external=records.external.filter(r=>regMergeName_(r)===usual);
    // Une fiche importée de la DG seule ne porte pas de courriel personnel.
    // Utiliser sa ligne unique pour le rapprochement, sans exposer son courriel.
    const email=regMergeMail_(m.email)||(dg.length===1&&dg[0].email)||(external.length===1&&external[0].email)||'';
    const links={presence:!!m.presenceKey,young:!!m.youngId,contacts:!!m.contactId,dg:dg.length===1,external:external.length===1};
    const item={email:email,links:links,member:m};
    lookup.set(m.id,item);
    if(!email)return;
    if(!groups.has(email))groups.set(email,[]);
    groups.get(email).push(item);
  });
  groups.forEach(function(items){
    if(items.length>1)items.forEach(x=>x.group=items[0].member.id);
  });
  return {records:records,groups:groups,lookup:lookup};
}
// Comparaison réservée à la vérification croisée des deux matricules.
// Le nom d’état civil et les clés de recherche globales ne sont jamais réécrits ici.
function regLinkedSurname_(value){
  const words=clean_(value).split(/[\s\u2010-\u2015-]+/).filter(Boolean);
  if(words.length>1){
    if(/^ST\.?$/i.test(words[0]))words[0]='SAINT';
    else if(/^STE\.?$/i.test(words[0]))words[0]='SAINTE';
  }
  return words.map(regNorm_).filter(Boolean).join(' ');
}
// Une seule ligne existe de chaque côté, mais le lien interne M/Y est rompu.
// La DG et Présences attestent le nom complet de Contacts. Le listing externe
// et la liaison du 1er en ville attestent la clé M. Aucun alias de matricule global.
function regResolveMailLink_(selected,index,data,chosen,prior){
  const fail=reason=>{throw new Error('Conflit de matricules. '+reason);};
  if(!data||data.missing.length)fail('Une liste est indisponible. Relancez « Contrôler les listes ».');
  if(selected.length!==2)fail('Il faut exactement deux fiches pour rétablir cette liaison.');
  const full=selected.find(m=>m.presenceKey&&!m.youngId);
  const short=selected.find(m=>m.youngId&&!m.presenceKey);
  const email=regMergeMail_(chosen.email);
  if(!full||!short)fail('Vérifiez qu’une fiche correspond à Présences et l’autre au 1er en ville.');
  if(!email||selected.some(m=>regMergeMail_(m.email)!==email||m.separateEmail))
    fail('Vérifiez les adresses e-mail des deux fiches et celle du compte Présences.');
  if(!full.actif||full.situation!=='Actif'||!['Sociétaire','Aspirant'].includes(full.statut)||
    selected.some(m=>m.statut!==full.statut||regNorm_(m.cayenne)!=='PARIS'||!['À confirmer','Actif'].includes(m.situation)))
    fail('Vérifiez le rang, la situation et la Cayenne des deux fiches.');
  const from=clean_(full.contactId),to=clean_(short.contactId);
  if(from===to||![from,to].every(v=>/^[1-9]\d{0,8}$/.test(v)))fail('Les deux numéros de liaison doivent être valides et distincts.');
  const a=regMergeName_(full),b=regMergeName_(short);
  const first=regNorm_(full.prenom),other=regNorm_(short.prenom);
  // Un nom composé peut avoir été abrégé au dernier mot entier conservé.
  const longName=regLinkedSurname_(full.nom),shortName=regLinkedSurname_(short.nom);
  if(!shortName||(longName!==shortName&&
     (regNorm_(shortName).length<4||/^(?:SAINT|SAINTE)$/.test(shortName)||!longName.startsWith(shortName+' '))))
    fail('Le nom de famille du 1er en ville ne correspond pas au nom complet du listing DG.');
  if(!first||(first!==other&&(Math.min(first.length,other.length)<5||!(first+'E'===other||other+'E'===first))))
    fail('Vérifiez le prénom dans le 1er en ville et le listing DG.');
  const names=new Set([a,b,regName_(full.prenom,full.nom),regName_(short.prenom,short.nom)]);
  const rows={},roles={listing:1,external:1,contacts:4,presence:2,young:5,dg:3};
  const labels={listing:'le listing de publipostage',external:'la liste externe',contacts:'Contacts',
    presence:'Présences',young:'le 1er en ville',dg:'le listing DG'};
  for(const key of Object.keys(roles)){
    const postal=['listing','contacts','external'].includes(key);
    const candidates=index.records[key].filter(r=>r.email===email||names.has(regMergeName_(r))||
        (postal?[from,to].includes(r.ref):key==='presence'?r.ref===full.presenceKey:key==='young'&&r.ref===short.youngId));
    const r=candidates[0],source=labels[key];
    if(!r)fail('Aucune ligne correspondante dans '+source+'.');
    if(candidates.length!==1)fail('Plusieurs lignes correspondent dans '+source+'. Vérifiez les doublons.');
    if(r.email!==email)fail('Vérifiez l’adresse e-mail dans '+source+'.');
    if(regRole_(r.row[roles[key]])!==full.statut)fail('Vérifiez le rang dans '+source+'.');
    const expected=['contacts','presence','dg'].includes(key)?a:b;
    if(regMergeName_(r)!==expected&&!(prior&&expected===b&&regMergeName_(r)===a))
      fail('Vérifiez le nom et le prénom dans '+source+'.');
    rows[key]=r;
  }
  const {listing,external,contacts,presence,young,dg}=rows;
  const refs={listing:to,external:to,contacts:from,presence:full.presenceKey,young:short.youngId};
  for(const key of Object.keys(refs)){
    if(rows[key].ref!==refs[key]&&!(prior&&key==='contacts'&&contacts.ref===to))
      fail('Le numéro de liaison a changé dans '+labels[key]+'. Actualisez le registre.');
  }
  for(const key of ['listing','external']){
    if(rows[key].row[0]!=='1'||regNorm_(rows[key].row[2])!=='PARIS')
      fail('Vérifiez que la fiche est active à Paris dans '+labels[key]+'.');
  }
  if(regNorm_(presence.row[3])!=='PARIS'||['NON','FALSE','0'].includes(regNorm_(presence.row[6])))
    fail('Vérifiez que la fiche Présences est active à Paris.');
  if(regNorm_(dg.row[8])!=='PARIS'||!['ACTIF','REINTEGRE'].includes(regNorm_(dg.row[4])))
    fail('Vérifiez la situation et la Cayenne dans le listing DG.');
  if(/^ARCHIV/.test(regNorm_(young.row[17])))fail('Le dossier du 1er en ville est archivé.');
  const phone=regSeedPhone_(listing.row[7]);
  if(!/^0[1-9]\d{8}$/.test(phone))fail('Vérifiez le téléphone dans le listing de publipostage.');
  for(const [value,source,required] of [[dg.row[6],labels.dg,true],[young.row[11],labels.young,true],
      [short.telephone,'la fiche du jeune dans le registre',true],[full.telephone,'la fiche principale du registre'],
      [contacts.row[16],labels.contacts],[presence.row[5],labels.presence]]){
    if((required||clean_(value))&&regSeedPhone_(value)!==phone)
      fail('Le téléphone dans '+source+' doit correspondre à celui du listing de publipostage.');
  }
  const links=data.links.filter(r=>clean_(r[0])===short.youngId||[from,to].includes(clean_(r[1])));
  if(links.length!==1||clean_(links[0][0])!==short.youngId||clean_(links[0][1])!==to)
    fail('Vérifiez la liaison entre le 1er en ville et le matricule du listing de publipostage.');
  if(regMergeName_(chosen)!==a||chosen.prenom!==full.prenom||chosen.nom!==full.nom)
    throw new Error('Pour corriger ces deux matricules, reprenez le nom et le prénom de la fiche du listing DG dans « Identité à conserver ».');
  if(prior){
    if(prior.from!==from||prior.to!==to||chosen.contactId!==to||chosen.presenceKey!==full.presenceKey||
        chosen.youngId!==short.youngId||regSeedPhone_(chosen.telephone)!==phone||
        regMergeName_(prior.listing)!==b||regMergeName_(prior.contacts)!==a)
      fail('Les références ont changé depuis la première tentative. Vérifiez l’historique avant de relancer.');
    return prior;
  }
  const identity=r=>({nom:r.nom,prenom:r.prenom});
  return {from:from,to:to,listing:identity(listing),contacts:identity(contacts)};
}
function regFusionPlan_(payload,journal,actor,nonce,data){
  const p=payload||{},changes=p.changes||{};
  if(!Array.isArray(p.duplicates)||!p.duplicates.length||p.duplicates.length>3)
    throw new Error('Sélectionnez une à trois fiches à regrouper avec la référence.');
  if(!data||data.missing.length)throw new Error('Une liste est indisponible. Relancez le contrôle avant la fusion.');
  const date=regValidDate_(regText_(p.date,10)),nom=regText_(changes.nom,115),prenom=regText_(changes.prenom,115);
  if(Object.keys(changes).some(k=>!['nom','prenom'].includes(k))||[nom,prenom].some(s=>!regNorm_(s)||/^[=+@’'-]|[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/.test(s)))
    throw new Error('Vérifier le nom et le prénom à conserver. Les autres champs ne sont pas modifiables pendant une fusion.');
  const index=regMergeIndex_(journal.members,data),ids=new Set();
  const selected=[p].concat(p.duplicates).map(function(ref){
    const m=ref&&index.lookup.get(ref.id)?.member;
    if(!m||!m.revision||m.revision!==ref.revision||ids.has(m.id))throw new Error('Fiche modifiée, manquante ou sélectionnée en double. Actualisez le registre.');
    ids.add(m.id);
    const last=journal.latest.get(m.id);
    if(last&&regCanRetry_(last.event))throw new Error('Terminez d’abord le dernier mouvement en attente de cette fiche.');
    return m;
  });
  const primary=selected[0],email=index.lookup.get(primary.id).email;
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)||selected.some(m=>index.lookup.get(m.id).email!==email))
    throw new Error('Les adresses e-mail des fiches ne concordent pas.');
  if(index.groups.get(email).length!==selected.length)
    throw new Error('D’autres fiches utilisent la même adresse. Vérifiez toute la sélection avant de fusionner.');
  function unique(field,label,normal){
    const values=selected.map(m=>clean_(m[field])).filter(Boolean);
    if(new Set(values.map(normal||String)).size>1)throw new Error('Conflit de '+label+'. Aucun rapprochement automatique.');
    return values[0]||'';
  }
  const presenceKey=unique('presenceKey','comptes Présences'),youngId=unique('youngId','dossiers du 1er en ville');
  const postalIds=new Set(selected.map(m=>clean_(m.contactId)).filter(Boolean));
  const relink=postalIds.size>1?regResolveMailLink_(selected,index,data,{nom,prenom,email}):null;
  const contactId=relink?relink.to:unique('contactId','matricules du publipostage'),statut=unique('statut','rangs');
  if(!REG_ROLES_.includes(statut)||selected.some(m=>!['À confirmer','Actif'].includes(m.situation)||regNorm_(m.cayenne)!=='PARIS'))
    throw new Error('Les rangs, sorties ou mutations doivent être vérifiés avant cette fusion.');
  const labels=new Set(),proposed=regName_(nom,prenom);
  if(!selected.some(m=>regMergeName_(m)===proposed))
    throw new Error('Choisissez un nom et un prénom figurant ensemble sur une fiche. Corrigez ensuite l’identité si nécessaire.');
  // Une boîte familiale ne suffit pas pour rapprocher des noms sans rapport.
  if(!relink&&selected.some(m=>![m.nom,m.prenom].some(v=>regNorm_(v)===regNorm_(nom))))
    throw new Error('Les noms de famille ne concordent pas. Vérifiez les identités avant de fusionner.');
  // Ne pas confondre deux membres d’une famille partageant une boîte mail.
  // Un prénom usuel peut être suivi des autres prénoms dans le fichier DG.
  const firstNames=selected.filter(m=>regNorm_(m.nom)===regNorm_(nom))
    .map(m=>regNorm_(clean_(m.prenom).split(/\s+/)[0]));
  if(!relink&&new Set(firstNames).size>1)
    throw new Error('Des prénoms différents utilisent la même adresse. Vérifiez les fiches avant toute fusion.');
  for(const person of selected.concat([{nom:nom,prenom:prenom}])){
    labels.add(regMergeName_(person));labels.add(regName_(person.prenom,person.nom));
    if(person.dgNom)labels.add(regName_(person.dgNom,person.dgPrenom));
  }
  if(journal.members.some(m=>!ids.has(m.id)&&(labels.has(regMergeName_(m))||labels.has(regName_(m.dgNom,m.dgPrenom))||
      presenceKey&&m.presenceKey===presenceKey||youngId&&m.youngId===youngId||postalIds.has(clean_(m.contactId)))))
    throw new Error('Une autre fiche porte ce nom ou un de ces identifiants. Vérifiez les homonymes.');
  const refs={presence:presenceKey,young:youngId,listing:contactId,contacts:relink?relink.from:contactId,external:contactId};
  const rows={},proofs=new Set();
  for(const source of Object.keys(index.records)){
    const ref=refs[source];
    const matches=index.records[source].filter(r=>r.email===email||labels.has(regMergeName_(r))||ref&&r.ref===ref);
    if(!matches.length){
      if(ref&&['presence','young','listing'].includes(source))throw new Error('Identifiant lié introuvable. Vérifiez les listes avant de fusionner.');
      continue;
    }
    const row=matches[0];
    if(matches.length!==1||!row.nom||!row.prenom||row.email&&row.email!==email||
       (source==='dg'&&row.email!==email)||(source==='external'&&!ref&&row.email!==email)||
       (!['dg','external'].includes(source)&&(!ref||ref!==row.ref))||
       (source==='external'&&ref&&row.ref!==ref))
      throw new Error('Plusieurs correspondances ou liaison incertaine dans '+(REG_NAMES_[source]||'le listing')+'. Aucune fusion.');
    let owners=selected.filter(m=>regMergeName_(m)===regMergeName_(row)||
      source==='dg'&&m.dgNom&&regName_(m.dgNom,m.dgPrenom)===regMergeName_(row));
    if(owners.length>1&&row.ref&&ref){
      const field=source==='presence'?'presenceKey':source==='young'?'youngId':'contactId';
      owners=owners.filter(m=>m[field]===row.ref);
    }
    if(owners.length!==1)throw new Error('Identité de la source à contrôler. Une fiche a pu changer.');
    proofs.add(owners[0].id);
    rows[source]=row;
  }
  if(proofs.size!==selected.length||!selected.some(m=>regMergeMail_(m.email)===email))
    throw new Error('Chaque fiche doit être rattachée à une source distincte et vérifiée.');
  if(youngId&&contactId){
    const links=(data.links||[]).filter(r=>clean_(r[0])===youngId||clean_(r[1])===contactId);
    if(links.length!==1||clean_(links[0][0])!==youngId||clean_(links[0][1])!==contactId)
      throw new Error('La liaison entre le 1er en ville et le listing est à vérifier.');
  }
  const active=selected.some(m=>m.actif&&m.situation==='Actif');
  if(rows.dg&&(!['ACTIF','REINTEGRE'].includes(regNorm_(rows.dg.row[4]))||regNorm_(rows.dg.row[8])!=='PARIS'||!active))
    throw new Error('Vérifier la situation dans la DG avant la fusion.');
  if(rows.presence&&['NON','FALSE','0'].includes(regNorm_(rows.presence.row[6])))
    throw new Error('Compte Présences désactivé. Ne pas le réactiver par une fusion.');
  const after=Object.assign({},primary,{nom:nom,prenom:prenom,revision:nonce,presenceKey:presenceKey,youngId:youngId,
    contactId:contactId,email:email,statut:statut,actif:active,situation:active?'Actif':'À confirmer',
    jeune:active&&REG_ROLES_.slice(0,3).includes(statut),suiviJeune:!!youngId,ambiguous:false,issues:[]});
  for(const field of REG_COORDS_.filter(k=>k!=='email')){
    after[field]=unique(field,field==='telephone'?'téléphones':'coordonnées ('+field+')',field==='telephone'?regSeedPhone_:regNorm_);
  }
  if(rows.dg){
    after.dgNom=rows.dg.nom;after.dgPrenom=rows.dg.prenom;
  }
  const corrections={};
  for(const key of ['presence','young','contacts','external']){
    const row=key==='contacts'?rows.listing:rows[key];
    if(!row)continue;
    if(relink&&(key==='contacts'||key==='presence'&&regMergeName_(row)===proposed))continue;
    if(key==='contacts'&&rows.contacts&&regMergeName_(rows.contacts)!==regMergeName_(row))
      throw new Error('Le listing et Contacts indiquent deux identités différentes pour le même matricule.');
    if(row.nom!==nom||row.prenom!==prenom)corrections[key]={nom:row.nom,prenom:row.prenom};
  }
  const note=selected.map(m=>m.prenom+' '+m.nom).join(' · ');
  const op={type:'Fusion',id:nonce,memberId:primary.id,nom:nom,prenom:prenom,date:date,actor:actor,
    before:primary,merged:selected.slice(1),after:after,corrections:corrections,fields:['nom','prenom'],
    reason:'Fiches réunies · '+note,results:[],pending:true,legacy:false};
  if(relink){
    op.relink=relink;
    op.reason+=' · Liaison Contacts '+relink.from+' → '+relink.to;
  }
  if(JSON.stringify(op).length>42000)throw new Error('Les fiches sont trop volumineuses pour une fusion sécurisée.');
  return {op:op,retry:false};
}
function regMergeTarget_(key,book,op,dryRun,session){
  if(!book)return {key:key,label:REG_NAMES_[key],ok:false,message:'Source indisponible.'};
  if(key==='contacts'&&op.relink)return regTarget_(key,book,op,dryRun,session);
  const original=op.corrections[key];
  if(!original)return {key:key,label:REG_NAMES_[key],ok:true,message:key==='dg'&&op.after.dgNom?
    'Prénoms complets conservés dans la DG.':'Aucune modification de la liste.'};
  // Isoler le changement d’identité. Les droits, les statuts et les historiques restent intacts.
  const before=Object.assign({},op.after,original);
  return regTarget_(key,book,{id:op.id,type:'Identité',date:op.date,before:before,after:op.after,
    fields:['nom','prenom'].filter(k=>before[k]!==op.after[k])},dryRun,session);
}
function regMergePreview_(plan,books,session){
  regCheckMergeRight_(session,plan.op);
  const op=plan.op,results=regTargets_(plan).map(k=>regMergeTarget_(k,books[k],op,true,session));
  const warnings=results.filter(r=>!r.ok).map(r=>r.label+' · '+r.message);
  const impacts=results.filter(r=>r.ok).map(r=>r.label+' · '+r.message);
  impacts.push('Sauvegarde privée avant fusion. Les identifiants, les accès et les historiques restent liés à la fiche conservée.');
  if(op.relink)impacts.unshift('Matricule de liaison de Contacts · '+op.relink.from+' → '+op.relink.to+
      '. Le listing, la liste externe et le 1er en ville gardent le numéro '+op.relink.to+
      '. Le nom complet de la DG sera conservé. Aucune ligne supprimée.');
  return {summary:(plan.retry?'Reprise de la fusion':'Fusion de '+(op.merged.length+1)+' fiches')+' · '+op.after.prenom+' '+op.after.nom+
    ' · '+op.after.statut+' · '+op.after.situation,impacts:impacts,warnings:warnings,blocked:warnings.length>0,relink:!!op.relink};
}
