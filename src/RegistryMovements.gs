// Une demande est préparée, puis validée une seule fois après contrôle de révision.
// Le navigateur ne fournit jamais d'ID de fichier, d'ID de liaison ou d'identité d'opérateur.
function regText_(val,max){
  if(val==null)return '';
  if(typeof val!=='string'||val.length>max||/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(val))throw new Error('Un champ est invalide ou trop long.');
  return val.trim();
}
function regValidDate_(s){
  if(!/^\d{4}-\d\d-\d\d$/.test(s)||s< '1900-01-01'||s>regDay_()||regDay_(regDate_(s))!==s)
    throw new Error('Indiquez une date d’effet valide, au plus tard aujourd’hui.');
  return s;
}
function regPlan_(input,journal,actor,nonce){
  const p=input||{},type=regText_(p.type,40),date=regValidDate_(regText_(p.date,10));
  const add=type==='Admission',rank=type==='Changement de rang',restore=type==='Réintégration';
  const review=type==='Confirmation',undo=type==='Annulation',retry=type==='Relance',sync=type==='Synchronisation';
  const exit=['Mutation','Démission','Décès'].includes(type),rename=type==='Identité';
  if(!add&&!rank&&!restore&&!review&&!undo&&!retry&&!sync&&!exit&&!rename&&type!=='Coordonnées')
    throw new Error('Mouvement non reconnu.');
  const before=add?null:journal.members.find(m=>m.id===p.id);
  if(!add&&(!before||!before.revision||before.revision!==p.revision))throw new Error('La fiche a changé. Actualisez le registre.');
  if(add&&(p.id||p.revision))throw new Error('Demande d’admission invalide.');
  if(before&&before.ambiguous)throw new Error('Identité à rapprocher. Aucune modification tant que plusieurs fiches correspondent.');
  const last=before&&journal.latest.get(before.id);
  const changes=p.changes||{};
  if(typeof changes!=='object'||Array.isArray(changes))throw new Error('Données du mouvement invalides.');
  const reason=regText_(p.reason,500),destination=regText_(p.destination,100);
  if(undo||retry){
    if(!last||last.event.id!==p.eventId)throw new Error('Seul le dernier mouvement de la fiche peut être repris.');
    if(retry){
      if(!regCanRetry_(last.event))throw new Error('Ce mouvement a déjà été traité.');
      return {op:JSON.parse(JSON.stringify(last.event)),retry:true,row:last.row};
    }
    if(!regCanUndo_(last.event)||!reason)throw new Error('Annulation impossible ou motif manquant.');
  }
  const identity=rename||undo&&last.event.type==='Identité';
  const contactEdit=type==='Coordonnées'||undo&&last.event.type==='Coordonnées';
  if(before&&last&&last.event.pending&&(!undo||identity||contactEdit))throw new Error('Reprenez d’abord le dernier mouvement interrompu.');
  if(!undo&&before&&!identity&&!contactEdit){
    const waiting=before.situation==='À confirmer',transfer=before.situation==='Mutation à dater';
    if(waiting!==review||transfer&&type!=='Mutation'||!waiting&&!transfer&&!before.actif&&!restore&&!sync||
       restore&&(before.actif||waiting||transfer||before.situation==='Décès'))
      throw new Error('Cette action ne correspond pas à la situation du membre.');
  }
  if(type==='Mutation'&&(!regNorm_(destination)||regNorm_(destination)==='PARIS'))
    throw new Error('Précisez la Cayenne de destination, différente de Paris.');
  if(!identity&&!contactEdit&&before&&before.situation==='Mutation à dater'&&regNorm_(before.cayenne)!==regNorm_(destination))
    throw new Error('Vérifiez la destination déjà déclarée dans le registre.');
  const permitted=add?['nom','prenom','statut'].concat(REG_COORDS_):
    rename?['nom','prenom']:rank||restore||review?['statut','secteur']:type==='Coordonnées'?REG_COORDS_:[];
  let after=before?Object.assign({},before):{id:'UC-'+nonce,actif:true,situation:'Actif',cayenne:'Paris',
    jeune:false,suiviJeune:false,youngId:'',contactId:'',presenceKey:'',ambiguous:false};
  if(add)REG_COORDS_.forEach(k=>after[k]='');
  Object.keys(changes).forEach(function(k){
    if(!permitted.includes(k))throw new Error('Champ non autorisé pour cette opération.');
    after[k]=regText_(changes[k],k==='adresse'?250:k==='email'?200:115);
  });
  if(undo){
    const old=last.event.before;
    after=old?Object.assign({},old):Object.assign({},before,{actif:false,situation:'Annulé'});
    // Les identifiants créés depuis servent à retrouver les mêmes dossiers en cas de retour.
    ['contactId','youngId','presenceKey'].forEach(k=>{if(before[k])after[k]=before[k];});
  }else if(exit){
    after.actif=false;after.situation=type;
    if(type==='Mutation')after.cayenne=destination;
  }else if(restore||review){
    after.actif=true;after.situation='Actif';after.cayenne='Paris';
  }
  if(identity&&(after.nom===before.nom&&after.prenom===before.prenom))
    throw new Error('Modifiez le nom ou le prénom pour enregistrer la correction.');
  if(identity&&[after.nom,after.prenom].some(v=>/^['’]|[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/.test(v)))
    throw new Error('Vérifier le nom et le prénom.');
  if(!regNorm_(after.nom)||!regNorm_(after.prenom)||/^[=+@-]/.test(after.nom)||/^[=+@-]/.test(after.prenom))
    throw new Error('Vérifier le nom et le prénom.');
  if(!identity&&!contactEdit&&!REG_ROLES_.includes(after.statut)||rank&&after.statut===before.statut||review&&!changes.statut)
    throw new Error('Choisissez un rang valide pour ce mouvement.');
  const changedMail=contactEdit&&normalizePasswordResetEmail_(before.email)!==normalizePasswordResetEmail_(after.email);
  if((add||changedMail||Object.prototype.hasOwnProperty.call(changes,'email'))&&after.email&&
      (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(after.email)||/^[=+@'-]|[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/.test(after.email)))
    throw new Error('Adresse e-mail invalide.');
  const label=regName_(after.nom,after.prenom),reverse=regName_(after.prenom,after.nom);
  if(rename&&before.dgNom)regDgIdentityUpdate_(before,after);
  if(journal.members.some(m=>m.id!==after.id&&([label,reverse].includes(regName_(m.nom,m.prenom))||
      m.dgNom&&[label,reverse].includes(regName_(m.dgNom,m.dgPrenom)))))
    throw new Error('Une fiche porte déjà ce nom et ce prénom. Vérifier les homonymes ou une réintégration.');
  if((add||restore||review||sync||changedMail)&&after.email&&journal.members.some(m=>m.id!==after.id&&clean_(m.email).toLowerCase()===after.email.toLowerCase()))
    throw new Error('Une autre fiche utilise cette adresse e-mail. Vérifier les identités.');
  if(!identity&&!contactEdit){
    after.jeune=after.actif&&REG_ROLES_.slice(0,3).includes(after.statut);
    after.suiviJeune=!!after.youngId;
  }
  if((changes.secteur||after.jeune&&(add||review||restore||rank&&!before.jeune))&&!['Métiers de bouche','Bâtiment'].includes(after.secteur))
    throw new Error('Sélectionnez le secteur du 1er en ville.');
  const fields=['nom','prenom','statut','actif','cayenne','situation'].concat(REG_COORDS_).filter(k=>!before||after[k]!==before[k]);
  if(identity&&fields.some(k=>k!=='nom'&&k!=='prenom'))throw new Error('Une correction d’identité ne doit modifier que le nom et le prénom.');
  if(contactEdit&&fields.some(k=>!REG_COORDS_.includes(k)))throw new Error('Une modification de coordonnées ne peut changer ni l’identité ni la situation.');
  if(contactEdit&&fields.some(k=>k!=='telephone'&&/^[=+@']|[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(after[k])))
    throw new Error('Vérifiez les coordonnées. Les formules et les caractères de contrôle ne sont pas autorisés.');
  if(contactEdit&&fields.includes('telephone')&&after.telephone&&!/^\+?[\d ().\/-]+$/.test(after.telephone))
    throw new Error('Numéro de téléphone invalide.');
  if(type==='Coordonnées'&&!fields.length)throw new Error('Aucun changement de coordonnées.');
  after.revision=nonce;
  after.issues=[];
  return {op:{id:nonce,memberId:after.id,type:type,date:date,actor:actor,reason:reason,destination:destination,
    nom:after.nom,prenom:after.prenom,before:before,after:after,fields:fields,results:[],pending:true,
    logDG:!!(add||rank||exit||review||restore||undo&&last.event.logDG),
    reverses:undo?last.event.id:'',contactEdit:contactEdit,legacy:false},retry:false};
}
function regHandlers_(){
  return {presence:registryPresence_,contacts:registryContacts_,young:registryYoung_,dg:registryDG_,external:registryExternal_};
}
function regTargets_(plan){
  const op=plan.op;
  if(!plan.retry)return Object.keys(REG_NAMES_);
  const todo=Object.keys(REG_NAMES_).filter(k=>!op.results.some(r=>r.key===k&&r.ok));
  if(op.type!=='Fusion'&&!regIdentityEdit_(op)&&!regContactEdit_(op)&&todo.includes('contacts')&&op.after.jeune&&!todo.includes('young'))todo.push('young');
  return todo;
}
// Un mouvement peut retirer un accès ou changer une adresse de récupération.
// Contrôler aussi les relances partielles qui ne repassent plus par Présences.
function regGuardDelegation_(op,session){
  const before=op.before||{},after=op.after;
  const previous=normalizePasswordResetEmail_(before.email),next=normalizePasswordResetEmail_(after.email);
  const identity=regIdentityEdit_(op),contact=regContactEdit_(op);
  if(session.administrator===true&&!contact)return;
  if(op.before&&previous!==next&&!contact)throw new Error('Modifiez l’adresse depuis les coordonnées de la fiche.');
  const keys=new Set([before.presenceKey,after.presenceKey,'MEM-'+after.id].filter(Boolean));
  const names=[regName_(after.nom,after.prenom),regName_(after.prenom,after.nom)];
  if(identity)names.push(regName_(before.nom,before.prenom),regName_(before.prenom,before.nom));
  const table=getTableData_(UC_APP.sheets.membres);
  if(!table.headerRow||!table.rows.length)throw new Error('Impossible de vérifier les accès Bureau liés à cette fiche.');
  const linked=new Set();
  table.rows.forEach(function(m){
    const aliases=memberAliases_(m);
    const same=!!before.presenceKey&&before.presenceKey===after.presenceKey&&clean_(m.ID_Membre)===before.presenceKey;
    if(same&&(identity||contact)&&before.id===after.id)aliases.forEach(k=>linked.add(k));
    if(contact&&previous!==next&&next&&!same&&next===normalizePasswordResetEmail_(m.Email))
      throw new Error('Cette adresse correspond déjà à un autre compte Présences.');
    if(aliases.some(k=>keys.has(k))||names.includes(regName_(m.Nom,m.Prenom))||
        (next&&next===normalizePasswordResetEmail_(m.Email)))aliases.forEach(k=>keys.add(k));
  });
  for(const key of keys){
    // L’adaptateur Présences contrôle aussi la ligne et protège l’adresse de connexion.
    // Ce droit ne vaut pour aucune sortie, activation ou modification du rang.
    if(linked.has(key)||session.administrator===true)continue;
    if(key===session.key||bureauMemberHasPrivilegedAccess_(key))
      throw new Error('Cette fiche est liée à un accès Bureau. Seul un administrateur peut la modifier.');
  }
}
function regTarget_(k,book,op,dryRun,session,publishExisting,publishAnnual){
  const fallback='Mise à jour à vérifier dans le classeur. Contrôlez les droits et la structure, puis relancez.';
  let r;
  if(!book)r={ok:false,message:'Classeur indisponible. Contrôler son accès et sa référence.'};
  else try{
    // Le contexte temporaire provient de la session vérifiée, jamais du journal ni du formulaire.
    r=regHandlers_()[k](book,Object.assign({},op,{delegated:session.administrator!==true,actorKey:session.key,
      publishAnnual:!dryRun&&(k==='dg'||k==='external')&&publishAnnual===true,
      publishExisting:k==='contacts'&&regContactEdit_(op)&&!dryRun&&publishExisting===true}),dryRun);
    if(!dryRun)SpreadsheetApp.flush();
    if(k==='dg'&&r&&r.ok&&!r.incomplete&&op.logDG===true){
      const log=regDGLog_(book,op,dryRun);
      r={...r,ok:log.ok===true,message:r.message+' '+log.message};
      if(!dryRun)SpreadsheetApp.flush();
    }
  }catch(_){r={ok:false,message:fallback};}
  const out={key:k,label:REG_NAMES_[k],ok:!!r&&r.ok===true&&r.incomplete!==true,message:clean_(r&&r.message||fallback).slice(0,370)};
  if(dryRun&&['dg','external'].includes(k)&&r&&r.annualPublication===true)out.annualPublication=true;
  if(dryRun&&k==='contacts'&&r&&r.publication===true)out.publication=true;
  if(!dryRun&&k==='dg'&&r&&typeof r.dgProof==='string'&&/^(?:[a-f0-9]{64})?$/.test(r.dgProof)){
    if(r.dgProof)op.after.dgProof=r.dgProof;
    else delete op.after.dgProof;
  }
  if(!dryRun&&k==='presence'&&out.ok&&r&&typeof r.separateEmail==='boolean'){
    if(r.separateEmail)op.after.separateEmail=true;
    else delete op.after.separateEmail;
  }
  if(!dryRun&&r&&r.ids){
    const field={presence:'presenceKey',contacts:'contactId',young:'youngId'}[k];
    const value=field&&clean_(r.ids[field]);
    if(value&&(!op.after[field]||op.after[field]===value)){
      op.after[field]=value;
      if(field==='youngId')op.after.suiviJeune=true;
    }else if(value){
      out.ok=false;out.message='La liaison existante a changé. Vérification manuelle nécessaire.';
    }
  }
  return out;
}
function regPreflight_(plan,books,session){
  if(plan.op.type==='Fusion')return regMergePreview_(plan,books,session);
  regGuardDelegation_(plan.op,session);
  const op=plan.op,results=regTargets_(plan).map(k=>regTarget_(k,books[k],op,true,session));
  const impacts=results.filter(r=>r.ok).map(r=>r.label+' · '+r.message);
  const warnings=results.filter(r=>!r.ok).map(r=>r.label+' · '+r.message);
  if(op.type==='Synchronisation')warnings.push('Vérifiez les écarts de rang et d’activité. Les coordonnées divergentes sont conservées et signalées.');
  if(!op.after.actif&&!regIdentityEdit_(op)&&!regContactEdit_(op))warnings.push('Les autorisations supprimées ne seront pas rétablies par une annulation.');
  const blocked=results.some(r=>r.key==='presence'&&!r.ok);
  const shown=op.after;
  const prior=regIdentityEdit_(op)?op.before.prenom+' '+op.before.nom+' → ':'';
  const summary=(plan.retry?'Relance du mouvement • ':'')+op.type+' · '+prior+shown.prenom+' '+shown.nom+
    ' · '+shown.statut+' · '+shown.situation+' · '+shown.cayenne;
  const view={summary:summary,impacts:impacts,warnings:warnings,blocked:blocked,publication:results.some(r=>r.publication===true)};
  const targets=results.filter(r=>r.annualPublication).map(r=>r.key);
  if(targets.length)view.annualTargets=targets;
  return view;
}
function regApproval_(plan,preview,token){
  return accessHash_(JSON.stringify([token,plan.retry,plan.op,preview]));
}
function regRequestPlan_(payload,journal,session,nonce,books){
  if(payload&&payload.type==='Fusion'){
    regCheckMergeRight_(session);
    return regFusionPlan_(payload,journal,session.actor,nonce,regData_(books));
  }
  const plan=regPlan_(payload,journal,session.actor,nonce);
  // L’historique, jamais le navigateur, détermine le droit exigé pour la reprise.
  if(plan.op.type==='Fusion'){
    regCheckMergeRight_(session);
    if(plan.op.relink){
      const op=plan.op,selected=[op.before].concat(op.merged),data=regData_(books);
      if(journal.members.some(m=>m.id!==op.memberId&&([op.relink.from,op.relink.to].includes(clean_(m.contactId))||
          m.presenceKey===op.after.presenceKey||m.youngId===op.after.youngId||
          regMergeMail_(m.email)===regMergeMail_(op.after.email))))
        throw new Error('La liaison est utilisée sur une autre fiche. Vérifiez le registre.');
      regResolveMailLink_(selected,regMergeIndex_(selected,data),data,op.after,op.relink);
    }
  }
  else if(!session.administrator&&session.modules.registre!=='manage')throw new Error('Accès non autorisé pour ce mouvement.');
  return plan;
}
function regMovementAuth_(token,payload){
  const type=payload&&payload.type;
  if(type!=='Fusion'&&type!=='Relance')return regAuth_(token,'manage');
  const session=regAuth_(token,'read');
  if(type==='Fusion'||(!session.administrator&&session.modules.registre!=='manage'))regCheckMergeRight_(session);
  return session;
}
function previewRegistryMovement(payload,token){
  const session=regMovementAuth_(token,payload);
  const journal=regJournal_(regOpen_()),nonce=regUuid_(),books=regBooks_();
  const plan=regRequestPlan_(payload,journal,session,nonce,books),preview=regPreflight_(plan,books,session);
  if(preview.blocked)return preview;
  CacheService.getScriptCache().put(regKey_('approval.'+nonce),regApproval_(plan,preview,token),600);
  preview.confirmation=nonce;
  return preview;
}
function regWriteEvent_(sheet,row,op){
  if(row>sheet.getMaxRows())sheet.insertRowsAfter(sheet.getMaxRows(),100);
  sheet.getRange(row,1,1,8).setValues([regEventRow_(op)]);
  SpreadsheetApp.flush();
}
function applyRegistryMovement(payload,token){
  regMovementAuth_(token,payload);
  return accessLocked_(function(){
    const session=regMovementAuth_(token,payload),nonce=regText_(payload&&payload.confirmation,80);
    const cache=CacheService.getScriptCache(),key=regKey_('approval.'+nonce),approval=cache.get(key);
    if(!nonce||!approval)throw new Error('Validation expirée ou déjà utilisée. Vérifiez à nouveau la fiche.');
    const book=regOpen_(),journal=regJournal_(book),books=regBooks_();
    const plan=regRequestPlan_(payload,journal,session,nonce,books);
    const preview=regPreflight_(plan,books,session);
    if(preview.blocked||approval!==regApproval_(plan,preview,token))
      throw new Error('La fiche ou une destination a changé. Contrôlez le nouvel aperçu.');
    if(preview.relink===true&&payload.confirmRelink!==true)
      throw new Error('Confirmez la correction du matricule de liaison avant de fusionner les fiches.');
    // L’accord ne concerne que les valeurs déjà publiées vues dans cet aperçu.
    // Ni le journal ni une relance ne peuvent réutiliser cette décision.
    plan.annualTargets=payload.publishAnnual===true&&Array.isArray(preview.annualTargets)?preview.annualTargets:[];
    plan.publishExisting=preview.publication===true&&payload.publishExisting===true;
    return regCommitPlan_(plan,journal,book,books,session,key);
  });
}
// Appel interne sous le verrou du registre, après relecture et validation de l’aperçu.
function regCommitPlan_(plan,journal,book,books,session,approvalKey){
    const op=plan.op,merge=op.type==='Fusion';
    if(merge)regCheckMergeRight_(session,op);
    else if(!session.administrator&&session.modules.registre!=='manage')throw new Error('Accès non autorisé pour ce mouvement.');
    const sheet=book.getSheetByName('Historique'),row=plan.retry?plan.row:sheet.getLastRow()+1;
    regDailySave_(journal,merge&&!plan.retry);
    if(approvalKey)CacheService.getScriptCache().remove(approvalKey);
    const targets=regTargets_(plan);
    // L'auteur reste identifiable dans le journal privé même si son nom change.
    if(merge||regIdentityEdit_(op)||regContactEdit_(op))op[plan.retry?'lastRetryRef':'actorRef']=accessHash_('registry.actor.'+session.key);
    op.pending=true;
    op.updatedAt=new Date().toISOString();
    if(plan.retry)op.lastRetryBy=session.actor;
    // Rendre l’intention durable avant toute écriture externe, puis consigner chaque résultat.
    regWriteEvent_(sheet,row,op);
    for(const k of targets){
      const result=merge?regMergeTarget_(k,books[k],op,false,session):regTarget_(k,books[k],op,false,session,plan.publishExisting,(plan.annualTargets||[]).includes(k));
      op.results=op.results.filter(r=>r.key!==k).concat([result]);
      regWriteEvent_(sheet,row,op);
      if((k==='presence'||merge&&op.relink&&k==='contacts')&&!result.ok)break;
    }
    op.pending=op.results.length!==Object.keys(REG_NAMES_).length||merge&&op.results.some(r=>!r.ok);
    regWriteEvent_(sheet,row,op);
    const partial=regCanRetry_(op);
    if(targets.some(k=>k==='contacts'||k==='external'))regNumbersStatus_(books);
    try{
      const data=regData_(books);
      regProjection_(book,regAudit_(regJournal_(book).members,data));
    }catch(_){regSet_('problem','Les vues privées seront à reconstruire lors du prochain contrôle.');}
    if(merge)return {partial:partial,message:partial?'Fusion inscrite. Relancez les mises à jour en attente depuis l’historique.':
      'Fusion effectuée. La fiche de référence conserve les liens et les historiques.'};
    return {partial:partial,message:partial?'Mouvement enregistré. Certaines destinations restent à vérifier dans l’historique.':
      'Mouvement enregistré et contrôlé dans les listes concernées.'};
}
