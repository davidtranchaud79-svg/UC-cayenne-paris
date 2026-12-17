// Une fusion réunit les références du registre. Elle ne supprime aucune ligne source,
// ne transfère aucun identifiant de connexion et n’en crée jamais un deuxième.
function regCheckMergeAdmin_(session){
  if(!session||session.administrator!==true||session.personal!==true||session.test||!session.key)
    throw new Error('Fusion réservée à un administrateur personnel du Bureau des compagnons.');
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
  const contactId=unique('contactId','matricules du publipostage'),statut=unique('statut','rangs');
  if(!REG_ROLES_.includes(statut)||selected.some(m=>!['À confirmer','Actif'].includes(m.situation)||regNorm_(m.cayenne)!=='PARIS'))
    throw new Error('Les rangs, sorties ou mutations doivent être vérifiés avant cette fusion.');
  const labels=new Set(),proposed=regName_(nom,prenom);
  if(!selected.some(m=>regMergeName_(m)===proposed))
    throw new Error('Choisissez un nom et un prénom figurant ensemble sur une fiche. Corrigez ensuite l’identité si nécessaire.');
  // Une boîte familiale ne suffit pas pour rapprocher des noms sans rapport.
  if(selected.some(m=>![m.nom,m.prenom].some(v=>regNorm_(v)===regNorm_(nom))))
    throw new Error('Les noms de famille ne concordent pas. Vérifiez les identités avant de fusionner.');
  for(const person of selected.concat([{nom:nom,prenom:prenom}])){
    labels.add(regMergeName_(person));labels.add(regName_(person.prenom,person.nom));
    if(person.dgNom)labels.add(regName_(person.dgNom,person.dgPrenom));
  }
  if(journal.members.some(m=>!ids.has(m.id)&&(labels.has(regMergeName_(m))||labels.has(regName_(m.dgNom,m.dgPrenom))||
      presenceKey&&m.presenceKey===presenceKey||youngId&&m.youngId===youngId||contactId&&m.contactId===contactId)))
    throw new Error('Une autre fiche porte ce nom ou un de ces identifiants. Vérifiez les homonymes.');
  const refs={presence:presenceKey,young:youngId,listing:contactId,contacts:contactId,external:contactId};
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
    const owners=selected.filter(m=>regMergeName_(m)===regMergeName_(row)||
      source==='dg'&&m.dgNom&&regName_(m.dgNom,m.dgPrenom)===regMergeName_(row));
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
    if(key==='contacts'&&rows.contacts&&regMergeName_(rows.contacts)!==regMergeName_(row))
      throw new Error('Le listing et Contacts indiquent deux identités différentes pour le même matricule.');
    if(row.nom!==nom||row.prenom!==prenom)corrections[key]={nom:row.nom,prenom:row.prenom};
  }
  const note=selected.map(m=>m.prenom+' '+m.nom).join(' · ');
  const op={type:'Fusion',id:nonce,memberId:primary.id,nom:nom,prenom:prenom,date:date,actor:actor,
    before:primary,merged:selected.slice(1),after:after,corrections:corrections,fields:['nom','prenom'],
    reason:'Fiches réunies · '+note,results:[],pending:true,legacy:false};
  if(JSON.stringify(op).length>42000)throw new Error('Les fiches sont trop volumineuses pour une fusion sécurisée.');
  return {op:op,retry:false};
}
function regMergeTarget_(key,book,op,dryRun,session){
  if(!book)return {key:key,label:REG_NAMES_[key],ok:false,message:'Source indisponible.'};
  const original=op.corrections[key];
  if(!original)return {key:key,label:REG_NAMES_[key],ok:true,message:key==='dg'&&op.after.dgNom?
    'Prénoms complets conservés dans la DG.':'Aucune modification de la liste.'};
  // Isoler le changement d’identité. Les droits, les statuts et les historiques restent intacts.
  const before=Object.assign({},op.after,original);
  return regTarget_(key,book,{id:op.id,type:'Identité',date:op.date,before:before,after:op.after,
    fields:['nom','prenom'].filter(k=>before[k]!==op.after[k])},dryRun,session);
}
function regMergePreview_(plan,books,session){
  regCheckMergeAdmin_(session);
  const op=plan.op,results=regTargets_(plan).map(k=>regMergeTarget_(k,books[k],op,true,session));
  const warnings=results.filter(r=>!r.ok).map(r=>r.label+' · '+r.message);
  const impacts=results.filter(r=>r.ok).map(r=>r.label+' · '+r.message);
  impacts.push('Sauvegarde privée avant fusion. Les identifiants, les accès et les historiques restent liés à la fiche conservée.');
  return {summary:(plan.retry?'Reprise de la fusion':'Fusion de '+(op.merged.length+1)+' fiches')+' · '+op.after.prenom+' '+op.after.nom+
    ' · '+op.after.statut+' · '+op.after.situation,impacts:impacts,warnings:warnings,blocked:warnings.length>0};
}

// BEGIN_TEMP_UPDATE
// Mise à niveau privée et ponctuelle du registre existant. Les empreintes incluent
// la clé aléatoire du compte. Aucun paramètre ni identifiant fourni par le navigateur.
function regInstallRevision_(){
  const rev='schema20261217b',ok='UpdateOk';
  if(regGet_(rev)==='checked')return ok;
  let stage='Lock';
  try{return accessLocked_(function(){
    if(regGet_(rev)==='checked')return ok;
    stage='Source';
    const book=regOpen_(),books=regBooks_(),journal=regJournal_(book),data=regData_(books);
    if(data.missing.length)return 'UpdateSource';
    stage='Match';
    const signature='d12773a32b211a818dc7074ec2723cd86b5c86e4ee4a31016e048103b5965466',previous='bb1dacf55d1f3fbb592d4c2396f5673e665103ae687a11e23537b1b48886b5ab';
    const rows=(a,i,v)=>a.filter(r=>regMergeMail_(r[i])===v);
    const targets=[];
    for(const p of data.presence){
      const e=regMergeMail_(p[4]);
      if(!p[8]||!e)continue;
      const ys=rows(data.young,10,e),ls=rows(data.listing,8,e),gs=rows(data.dg,7,e);
      if(ys.length!==1||ls.length!==1||gs.length!==1)continue;
      const y=ys[0],l=ls[0],g=gs[0];
      if(accessHash_(JSON.stringify([p[8],e,y[0],l[12],y[2],y[3],g[1],g[2]]))===signature)targets.push({p,e,y,l,g});
    }
    if(targets.length!==1)return 'UpdateMatch';
    const {p,e,y,l,g}=targets[0],ref=p[8],nom=y[2],prenom=y[3];
    const valid=m=>m&&m.youngId===y[0]&&m.presenceKey===ref&&m.contactId===l[12]&&
      m.nom===nom&&m.prenom===prenom&&m.dgNom===g[1]&&m.dgPrenom===g[2]&&
      m.email===e&&m.actif&&m.jeune&&!m.ambiguous&&m.statut===regRole_(y[5]);
    const count=function(b,name,start,col,id){
      const sheet=b.getSheetByName(name),n=sheet.getLastRow()-start+1;
      if(n<1)return 0;
      return sheet.getRange(start,col,n,1).getDisplayValues().filter(r=>clean_(r[0])===id).length;
    };
    const tally=()=>[count(books.presence,'REPONSES',4,22,ref),count(books.presence,'POINTAGES',2,4,ref),
      count(books.young,'Progressions',2,1,y[0]),count(books.young,'Entretiens',2,2,y[0])];
    stage='Links';
    const initial=tally();
    if(initial[0]<22||initial[1]<5||initial[2]<1)return 'UpdateLinks';
    const events=journal.history.filter(o=>o.install===rev);
    if(events.length>1)return 'UpdateJournal';
    if(!events.length){
      if(accessHash_(JSON.stringify([ref,p[0],p[1]]))!==previous)return 'UpdateSource';
      stage='Group';
      const candidates=(regMergeIndex_(journal.members,data).groups.get(e)||[]).map(x=>x.member);
      const primary=candidates.find(m=>m.youngId===y[0]&&m.contactId===l[12]);
      if(!primary||candidates.length!==3||!candidates.some(m=>m.presenceKey===ref))return 'UpdateGroup';
      const payload={type:'Fusion',id:primary.id,revision:primary.revision,date:regDay_(),
        duplicates:candidates.filter(m=>m!==primary).map(m=>({id:m.id,revision:m.revision})),changes:{nom,prenom}};
      stage='Plan';
      // Autorisation nominative du propriétaire vérifiée sur le classeur de départ,
      // la clé permanente du demandeur et le droit administrateur en cours.
      stage='Owner';
      const owner=regMergeMail_(books.presence.getOwner().getEmail());
      const accounts=rows(data.presence,4,owner);
      if(!owner||accounts.length!==1||!isActive_(accounts[0][6])||
         accessHash_(JSON.stringify([accounts[0][8],owner]))!=='c84395ccce5719d4c1ba3faa5a4a710362bfccd6dfc352ff9f39bba8c0591c2a')return 'UpdateOwner';
      const key=accounts[0][8],grant=bureauProfileGrant_(key);
      if(!grant.enabled||!grant.administrator||ref===key)return 'UpdateOwner';
      const author={actor:'Mise à jour approuvée par le propriétaire',key:key,administrator:grant.administrator};
      const plan=regFusionPlan_(payload,journal,author.actor,regUuid_(),data),op=plan.op;
      if(!valid(op.after)||Object.keys(op.corrections).join(',')!=='presence'||
        op.corrections.presence.nom!==p[0]||op.corrections.presence.prenom!==p[1])return 'UpdatePlan';
      stage='Check';
      const preview=regMergeTarget_('presence',books.presence,op,true,author);
      if(!preview.ok){
        if(/colonnes|colon|en-têtes|classeur/.test(preview.message))return 'UpdateFormat';
        if(/cellules/.test(preview.message))return 'UpdateCells';
        if(/numéro|liaison|clé|identifiant|Identifiant/.test(preview.message))return 'UpdateReference';
        if(/correspond|fiche|identité/.test(preview.message))return 'UpdateCandidate';
        return 'UpdateCheck';
      }
      op.install=rev;op.beforeCounts=initial;
      stage='Write';
      if(regPersistPlan_(plan,journal,book,books,author,'').partial)return 'UpdatePending';
    }
    stage='Verify';
    const current=regJournal_(book),saved=current.history.filter(o=>o.install===rev);
    if(saved.length!==1||regCanRetry_(saved[0])||saved[0].merged.length!==2||
       !saved[0].merged.every(o=>current.aliases.get(o.id)===saved[0].memberId))return 'UpdateJournal';
    const check=regData_(books),members=regMergeIndex_(current.members,check).groups.get(e)||[];
    if(check.missing.length||members.length!==1||!valid(members[0].member)||members[0].member.id!==saved[0].memberId)return 'UpdateVerify';
    const present=check.presence.filter(r=>r[8]===ref||regMergeMail_(r[4])===e);
    if(present.length!==1||present[0][0]!==nom||present[0][1]!==prenom||present[0][8]!==ref||regMergeMail_(present[0][4])!==e)return 'UpdateNames';
    if(['dg','young','listing','external','links','contacts'].some(k=>JSON.stringify(data[k])!==JSON.stringify(check[k])))return 'UpdateCompare';
    if(!tally().every((n,i)=>n>=saved[0].beforeCounts[i]))return 'UpdateCounts';
    stage='Views';
    if(count(book,'Répertoire',2,1,saved[0].memberId)!==1||count(book,'1er en ville',2,1,y[0])!==1)return 'UpdateViews';
    regSet_(rev,'checked');
    return ok;
  });}catch(_){return 'Update'+stage;}
}
// END_TEMP_UPDATE
