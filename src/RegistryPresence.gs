/**
 * Les deux bureaux utilisent le même onglet MEMBRES. Appel privé, après
 * contrôle des droits du registre. Les écritures ont lieu sous verrou, sans invitation.
 */
function registryPresence_(book,op,dryRun) {
  const before=op.before||{}, after=op.after, sync=op.type==='Synchronisation';
  const refused=function(message){return {ok:false,message:message};};
  const skip=function(message){return {ok:true,message:message};};
  if(!after||typeof after.actif!=='boolean'||!after.id||!regNorm_(after.nom)||!regNorm_(after.prenom))
    return refused('Identité ou situation incomplète.');
  if(book.getId()!==UC_APP.spreadsheetId)return refused('Le classeur de présences ne correspond pas à cette application.');
  if(after.ambiguous)return refused('L’identité doit être confirmée avant de modifier Présences.');
  const identity=regIdentityEdit_(op),contact=regContactEdit_(op);
  // Une situation en attente n’est pas une sortie. Ne jamais fermer l’accès
  // d’un membre sur une simple modification de coordonnées.
  if(!identity&&!contact&&!after.actif&&['ACONFIRMER','MUTATIONADATER'].includes(regNorm_(after.situation)))
    return skip('Situation en attente. Aucun changement dans Présences.');
  const status=regRole_(after.statut), fields=op.fields||[];
  const returnToVisitor=status==='Visiteur'&&['Annulation','Changement de rang'].includes(op.type)
    &&UC_APP.defaults.statuses.includes(regRole_(before.statut));
  const active=after.actif&&!returnToVisitor;
  if(!identity&&!contact&&active&&(!UC_APP.defaults.statuses.includes(status)||regNorm_(after.cayenne)!=='PARIS'))
    return skip('Hors du périmètre des présences à Paris. Fiche inchangée.');
  if(contact&&(['nom','prenom','actif','statut','situation','cayenne','presenceKey','id'].some(k=>before[k]!==after[k])||
      fields.some(k=>!REG_COORDS_.includes(k))))return refused('Une correction de coordonnées ne peut changer ni la fiche ni les droits.');
  if((contact||!identity&&active&&op.type==='Annulation')&&before.actif===after.actif&&before.statut===after.statut&&
     !fields.some(function(k){return k==='email'||k==='telephone';}))
    return skip('Aucun champ de présence concerné.');

  const sheet=book.getSheetByName(UC_APP.sheets.membres),table=getTableData_(UC_APP.sheets.membres);
  if(!sheet||!table.headerRow)return refused('En-têtes de MEMBRES introuvables.');
  const headers=sheet.getRange(table.headerRow,1,1,sheet.getLastColumn()).getValues()[0].map(clean_);
  if(!['ID_Membre','Cle_Historique'].concat(UC_APP.headers.membres).every(function(h){return headers.indexOf(h)>=0&&headers.indexOf(h)===headers.lastIndexOf(h);}))
    return refused('Vérifier les colonnes et les identifiants de MEMBRES.');

  const existingKey=clean_(after.presenceKey||before.presenceKey), newKey='MEM-'+after.id;
  if(before.presenceKey&&after.presenceKey&&before.presenceKey!==after.presenceKey)
    return refused('La liaison avec Présences a changé.');
  const fullName=regName_(after.nom,after.prenom),oldName=regName_(before.nom,before.prenom);
  const addresses=[before.email,after.email].map(normalizePasswordResetEmail_).filter(Boolean);
  const candidates=[];
  table.rows.forEach(function(row,i){
    const label=regName_(row.Nom,row.Prenom),inverse=regName_(row.Prenom,row.Nom);
    const sameName=label===fullName||identity&&label===oldName;
    const reversed=inverse===fullName||identity&&inverse===oldName;
    const sameEmail=addresses.includes(normalizePasswordResetEmail_(row.Email));
    if(clean_(row.ID_Membre)===(existingKey||newKey)||sameName||reversed||sameEmail)
      candidates.push({member:row,row:table.rowNumbers[i],identified:sameName||(!identity&&!contact&&reversed&&sameEmail)});
  });
  if(candidates.length>1)return refused('Plusieurs fiches correspondent au nom ou à l’adresse e-mail dans Présences.');
  const hit=candidates[0],member=hit&&hit.member;
  if(identity||contact){
    if(!member&&!existingKey)return skip('Aucune fiche Présences liée. Aucun ajout.');
    if(!member||!existingKey||existingKey!==clean_(member.ID_Membre)||before.id!==after.id||
        before.presenceKey!==after.presenceKey||!hit.identified)
      return refused('Vérifier l’identité et le numéro permanent de la fiche Présences avant la correction.');
  }
  if(!member&&!active)return skip('Aucun accès Présences à désactiver.');
  if(existingKey&&(member?clean_(member.ID_Membre)!==existingKey:existingKey!==newKey))
    return refused('La clé de présence enregistrée ne correspond plus à la fiche.');
  if(member&&(!hit.identified||!clean_(member.ID_Membre)))
    return refused('Identité incertaine dans Présences. Vérifier le nom et le numéro de membre.');
  const key=member?clean_(member.ID_Membre):newKey;
  const linkedCorrection=(identity||contact)&&before.presenceKey===key&&after.presenceKey===key;
  if(op.delegated&&!linkedCorrection&&(key===op.actorKey||bureauMemberHasPrivilegedAccess_(key)))
    return refused('Seul un administrateur peut modifier une fiche liée à un accès Bureau.');
  if(member){
    if(op.type==='Admission'&&key!==newKey)return refused('Fiche déjà présente. Vérifier si une réintégration est nécessaire.');
    if(!existingKey&&key!==newKey&&member.Email&&addresses.length&&!addresses.includes(normalizePasswordResetEmail_(member.Email)))
      return refused('Le nom correspond à une autre adresse e-mail. Vérifier la liaison Présences.');
    if(regNorm_(member.Cayenne)!=='PARIS')return refused('La fiche Présences relève d’une autre Cayenne.');
  }
  const aliases=member?memberAliases_(member):[newKey];
  if(table.rows.some(function(other){return other!==member&&memberAliases_(other).some(function(k){return aliases.includes(k);});}))
    return refused('Identifiant ou clé historique en double dans Présences.');
  const ids={presenceKey:key};
  const ok=function(message){return {ok:true,message:message,ids:ids};};
  // Les modifications manuelles ou un tri de la feuille peuvent déplacer la fiche.
  const writable=function(columns){
    const range=sheet.getRange(hit.row,1,1,headers.length);
    const formulas=range.getFormulas()[0], values=range.getValues()[0];
    return columns.every(function(name){return !formulas[headers.indexOf(name)];})&&
      ['ID_Membre','Cle_Historique','Nom','Prenom','Statut','Cayenne','Email','Telephone','Actif'].every(function(name){
        return clean_(values[headers.indexOf(name)])===clean_(member[name]);
      });
  };

  if(identity){
    // Corriger sur place, même sur une fiche archivée. Ne jamais repasser
    // par les traitements d’admission, de départ ou de réactivation.
    const updates=[['nom','Nom'],['prenom','Prenom']].filter(([field,col])=>
      before[field]!==after[field]&&clean_(member[col])!==after[field]);
    if(!updates.length)return ok('Nom et prénom déjà à jour dans Présences.');
    if(updates.some(([field])=>/^[=+@-]/.test(clean_(after[field]))||clean_(after[field]).length>115)||
       !writable(updates.map(pair=>pair[1])))
      return refused('Vérifier les noms et les cellules calculées de la fiche Présences.');
    const start=headers.indexOf(updates[0][1]);
    if(updates.some((pair,i)=>headers.indexOf(pair[1])!==start+i))return refused('Vérifier les colonnes Nom et Prénom dans Présences.');
    if(!dryRun){
      registryPresenceQueue_();
      sheet.getRange(hit.row,start+1,1,updates.length).setValues([updates.map(pair=>sheetLiteral_(after[pair[0]]))]);
    }
    return ok('Correction dans Présences, avec conservation du numéro, des accès et de l’historique.');
  }
  if(!contact&&!active){
    try{assertBureauAdministratorRetained_(key,'deactivate');}
    catch(_){return refused('Conserver au moins un administrateur personnel actif avant cette sortie.');}
    if(!writable(['Actif']))return refused('Fiche modifiée ou statut piloté par formule. Vérifier Présences.');
    if(!dryRun){
      // Une interruption pendant la révocation ne doit jamais rouvrir le compte.
      if(isActive_(member.Actif))sheet.getRange(hit.row,headers.indexOf('Actif')+1).setValue('Non');
      registryPresenceRevoke_(member);
      if(isActive_(member.Actif))registryPresenceQueue_();
    }
    return ok('Désactivation des accès membre et bureaux. Présences et pointages conservés.');
  }

  const restore=!contact&&member&&!isActive_(member.Actif);
  const visitorAdmission=op.type==='Changement de rang'&&regRole_(before.statut)==='Visiteur'&&key===newKey;
  if(restore&&!visitorAdmission&&!sync&&!['Réintégration','Confirmation'].includes(op.type)&&!(op.type==='Annulation'&&before.actif===false))
    return refused('Fiche Présences désactivée. Confirmer la réintégration avant tout changement.');
  const changes={};
  if(!member){
    Object.assign(changes,{ID_Membre:key,Cle_Historique:'',Nom:clean_(after.nom),Prenom:clean_(after.prenom),Cayenne:'Paris',Actif:'Oui'});
  }else if(restore)changes.Actif='Oui';

  // Une correction du contact ne transfère jamais les accès Bureau, même à la relance.
  const preserveLogin=contact&&fields.includes('email')&&aliases.some(k=>k===op.actorKey||bureauMemberHasPrivilegedAccess_(k));
  const properties=[['email','Email'],['telephone','Telephone']];
  if(!contact)properties.unshift(['statut','Statut']);
  for(const [field,column] of properties){
    if(field==='email'&&preserveLogin)continue;
    const next=field==='statut'?status:clean_(after[field]);
    if(member&&!(sync&&next)&&!fields.includes(field)&&!(field==='statut'&&(restore||op.type==='Changement de rang'||op.type==='Confirmation')))continue;
    if(member&&sync&&!next)continue;
    const current=member?clean_(member[column]):'';
    const comparable=function(value){
      if(field==='telephone')return clean_(value).replace(/[ .()\-]/g,'');
      return field==='email'?normalizePasswordResetEmail_(value):regRole_(value);
    };
    if(member&&comparable(current)===comparable(next))continue;
    if(member&&sync&&field!=='statut'&&current)
      return refused('Écart dans Présences ('+column+'). Coordonnées conservées. Vérifier la fiche avec un administrateur.');
    if(member&&!sync&&current&&comparable(current)!==comparable(before[field])&&!(visitorAdmission&&field==='statut'))
      return refused('Écart préexistant dans Présences ('+column+'). Vérifier avant de synchroniser.');
    changes[column]=next;
  }
  if(changes.Email&&(!mailAddressValid_(changes.Email)||changes.Email.length>200))
    return refused('Adresse e-mail invalide pour Présences.');
  if(['Nom','Prenom','Email'].some(function(k){return changes[k]&&(/^[=+@]/.test(changes[k])||changes[k].length>200);}))
    return refused('Identité ou e-mail invalide pour Présences.');
  try{if(changes.Telephone)assertMemberTelephone_(changes.Telephone);}
  catch(_){return refused('Numéro de téléphone invalide pour Présences.');}
  const mailChange=member&&Object.prototype.hasOwnProperty.call(changes,'Email');
  if(mailChange&&op.delegated&&!contact)
    return refused('L’adresse de connexion dans Présences doit être vérifiée par un administrateur.');
  if(mailChange&&aliases.some(bureauMemberHasPrivilegedAccess_))
    return refused('Cette adresse protège un accès Bureau. La modifier d’abord dans la gestion des membres du Bureau principal.');
  const removeYouth=member&&changes.Statut==='Compagnon'&&youthMemberAllowed_(member)&&youthGrant_(key).enabled;
  function contactResult(){
    const r=ok(preserveLogin?'Adresse de contact dans le registre. L’adresse de connexion et de récupération du Bureau reste inchangée.'+
      (changes.Telephone!==undefined?' Téléphone mis à jour dans Présences.':''):
      mailChange?(changes.Email?'La nouvelle adresse sert aussi à la récupération du compte membre. Les anciens codes de récupération sont annulés.':
        'Adresse du compte membre retirée. La récupération par e-mail ne sera plus disponible.'):
      'Coordonnées vérifiées dans Présences. Statut et accès inchangés.');
    if(fields.includes('email'))r.separateEmail=preserveLogin&&normalizePasswordResetEmail_(member.Email)!==normalizePasswordResetEmail_(after.email);
    return r;
  }
  if(contact&&!Object.keys(changes).length)return contactResult();
  if(!Object.keys(changes).length)return ok('La fiche Présences est déjà à jour.');
  if(member&&!writable(Object.keys(changes)))return refused('Fiche modifiée ou donnée pilotée par formule. Vérifier Présences.');
  if(!dryRun){
    if(restore)registryPresenceRevoke_(member);
    else if(removeYouth){
      // Les droits indépendants du Bureau des compagnons sont conservés.
      bureauCancelInvitationForMember_(key);
      if(typeof droitsEnregistrer_==='function')droitsEnregistrer_(key,member,'sortieJeunes',null,()=>saveYouthGrant_(key,false,[]));
      else saveYouthGrant_(key,false,[]);
    }
    if(mailChange&&!restore){
      if(typeof droitsRetirer_==='function')droitsRetirer_(key);
      bureauCancelInvitationForMember_(key);
      aliases.forEach(prunePasswordResetTokens_);
    }
    if(!member)writeRecord_(UC_APP.sheets.membres,sheet.getLastRow()+1,changes);
    else {
      // Ne pas réécrire la colonne Notes, les identifiants ni les lignes voisines.
      if(changes.Telephone!==undefined)sheet.getRange(hit.row,headers.indexOf('Telephone')+1).setNumberFormat('@');
      const cols=Object.keys(changes).map(function(k){return headers.indexOf(k);}).sort(function(a,b){return a-b;});
      for(let i=0;i<cols.length;){
        const start=cols[i],values=[];
        while(i<cols.length&&cols[i]===start+values.length)values.push(sheetLiteral_(changes[headers[cols[i++]]]));
        sheet.getRange(hit.row,start+1,1,values.length).setValues([values]);
      }
    }
    registryPresenceQueue_();
  }
  if(contact)return contactResult();
  if(!member)return ok('Création de la fiche Présences sans code ni droit Bureau.');
  if(restore)return ok('Réactivation de la fiche sans rétablir les anciens codes ou droits.');
  return ok(removeYouth?'Passage Compagnon et retrait des droits du Bureau des jeunes.':'Mise à jour de la fiche Présences.');
}

function registryPresenceQueue_(){
  queueFollowup_(getRowsAsObjects_(UC_APP.sheets.calendrier).map(function(e){return e.ID_Evenement;}).filter(Boolean));
}

function registryPresenceRevoke_(member){
  const props=PropertiesService.getScriptProperties(),aliases=memberAliases_(member);
  deleteBureauAccessForMember_(memberKey_(member));
  aliases.forEach(function(alias){
    const hash=props.getProperty(memberAccessKey_(alias));
    if(hash&&aliases.includes(props.getProperty('uc.code.'+hash)))props.deleteProperty('uc.code.'+hash);
    props.deleteProperty(memberAccessKey_(alias));
    props.deleteProperty(memberCredentialKindKey_(alias));
    props.deleteProperty(youthGrantKey_(alias));
    pruneRememberedSessions_(alias,true);
    prunePasswordResetTokens_(alias);
  });
}
