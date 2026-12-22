// Adaptateur du 1er en ville. Les fiches de progression et les entretiens
// restent attachés à leur ID jeune, y compris après un départ ou une réception.
function registryYoung_(book,op,dryRun) {
  const b=op.before||{}, a=op.after, fields=op.fields||[], sync=op.type==='Synchronisation';
  const contactEdit=op.type==='Coordonnées'||op.type==='Annulation'&&op.contactEdit===true;
  const rename=op.before&&(op.type==='Identité'||op.type==='Annulation'&&(b.nom!==a.nom||b.prenom!==a.prenom));
  const text=v=>String(v==null?'':v).trim(), email=v=>text(v).toLowerCase();
  const phone=v=>text(v).replace(/\D/g,'').replace(/^(?:0033|33)(?=\d{9}$)/,'0');
  const fail=message=>({ok:false,message:message});
  const pending=regNorm_(a.situation)==='ACONFIRMER';
  const undoReview=op.type==='Annulation'&&pending;
  const young=a.actif&&['Visiteur','Sociétaire','Aspirant'].includes(a.statut)&&regNorm_(a.cayenne)==='PARIS';
  const promoted=['Compagnon','Compagnon vétéran'].includes(a.statut);
  const known=text(a.youngId||b.youngId);
  const generated='J-'+text(a.id).replace(/^UC-/,'');
  const id=known||generated;
  const contact=text(a.contactId||b.contactId);
  const name=regName_(a.nom,a.prenom), reversed=regName_(a.prenom,a.nom);
  if (!text(a.nom)||!text(a.prenom)||!text(a.id)||!/^J-[a-zA-Z0-9_-]+$/.test(id)) return fail('Identité du jeune à vérifier.');
  if (op.type==='Identité'&&!op.before) return fail('La fiche à corriger est introuvable.');
  if (rename&&(b.id!==a.id||text(b.youngId)!==text(a.youngId)||text(b.contactId)!==text(a.contactId)||
      !regNorm_(b.nom)||!regNorm_(b.prenom)||!regNorm_(a.nom)||!regNorm_(a.prenom)))
    return fail('La correction doit conserver les identifiants de la fiche du 1er en ville.');
  if (contactEdit) {
    if (!op.before||['id','nom','prenom','youngId','contactId','statut','situation','actif','cayenne'].some(k=>a[k]!==b[k])||
        fields.some(k=>!['email','telephone','metier','secteur','province','adresse','cp','ville'].includes(k)))
      return fail('La correction doit conserver les identifiants, le rang et la situation de la fiche du 1er en ville.');
    if (!['email','telephone','metier','secteur','province'].some(k=>fields.includes(k)&&text(a[k])!==text(b[k])))
      return {ok:true,message:'Aucun champ du 1er en ville concerné.'};
  }
  if (!rename&&!young&&!b.jeune&&!known&&!sync) return {ok:true,message:'Hors du suivi des jeunes.'};
  if (known&&b.youngId&&text(b.youngId)!==known) return fail('Deux identifiants jeunes différents pour cette fiche.');
  if (sync&&text(b.contactId)&&text(b.contactId)!==contact) return fail('Deux identifiants du publipostage différents pour cette fiche.');
  if (contact&&!/^[1-9]\d{0,8}$/.test(contact)) return fail('Identifiant du publipostage à vérifier.');

  const sheet=book.getSheetByName('Jeunes');
  if (!sheet) return fail('Onglet Jeunes introuvable.');
  // A:G, K:L et R:T uniquement. Le parrain et les données de l’entreprise ne sont pas importés.
  const length=sheet.getLastRow();
  if (!length||length>2000) return fail('Vérifier la taille de l’onglet Jeunes.');
  const people=sheet.getRange(1,1,length,7).getDisplayValues();
  const contacts=sheet.getRange(1,11,length,2).getDisplayValues();
  const states=sheet.getRange(1,18,length,3).getDisplayValues();
  const header=people[0].concat(contacts[0],states[0]);
  const expected=['ID jeune','Secteur','Nom','Prénom','Métier','Statut','Province','Email','Téléphone','Situation','Dernière mise à jour','Version'];
  if (expected.some((value,j)=>regNorm_(header[j])!==regNorm_(value))) return fail('Colonnes du 1er en ville modifiées. Vérification nécessaire.');

  const candidates=[], emails=[email(b.email),email(a.email)].filter(Boolean);
  const names=[name,reversed];
  if (rename) names.push(regName_(b.nom,b.prenom),regName_(b.prenom,b.nom));
  for (let i=1;i<length;i++) {
    const row=people[i], rowName=regName_(row[2],row[3]);
    if (text(row[0])===id||names.includes(rowName)||emails.includes(email(contacts[i][0]))) candidates.push(i);
  }
  if (candidates.length>1) return fail('Plusieurs fiches possibles dans Jeunes. Vérifier les identités avant de relancer.');
  const index=candidates[0], create=index===undefined;
  if (create&&known) return fail('ID jeune absent du listing. Vérifier le lien avec le 1er en ville.');
  if (create&&!young&&!rename&&!contactEdit) return {ok:true,message:'Aucune fiche jeune à archiver.'};
  const row=people[index]||[], state=states[index]||[], coords=contacts[index]||[];
  const sameEmail=!!email(coords[0])&&emails.includes(email(coords[0]));
  const rowName=regName_(row[2],row[3]);
  // Seules les variantes validées aussi par le rapprochement initial peuvent être suivies.
  const variant=!rename&&!create&&rowName!==name&&rowName!==reversed;
  function nearSurname(x,y) {
    if (Math.min(x.length,y.length)<4||Math.abs(x.length-y.length)>1) return false;
    let i=0;
    while (i<x.length&&x[i]===y[i]) i++;
    return x.slice(i+(x.length>=y.length?1:0))===y.slice(i+(y.length>=x.length?1:0));
  }
  if (!create) {
    if (op.type==='Admission'&&text(row[0])!==id) return fail('Une fiche existe déjà. Vérifier son identité avant toute nouvelle admission.');
    if (!text(row[0])||(known&&text(row[0])!==known)||(contactEdit&&!known)) return fail('Identifiant différent de celui du suivi. Aucun écrasement.');
    if (rename) {
      // Une relance peut retrouver la nouvelle identité. Ni un nom seul, ni un
      // e-mail seul, ni une inversion ne suffisent à identifier la ligne.
      if (!known||text(row[0])!==known||(rowName!==name&&rowName!==regName_(b.nom,b.prenom))||
          (email(coords[0])&&emails.length&&!sameEmail))
        return fail('Le nom, le prénom ou le lien du jeune ne correspond pas à la fiche à corriger.');
    } else if (rowName!==name&&(!known||!sameEmail)) return fail('Identité différente de celle du suivi. Aucun écrasement.');
    if (variant&&(!nearSurname(regNorm_(a.nom),regNorm_(row[2]))||!contact||!phone(coords[1])||![phone(a.telephone),phone(b.telephone)].includes(phone(coords[1]))||
        regNorm_(a.prenom)!==regNorm_(row[3]))) return fail('Correspondance du jeune à confirmer.');
    if (!known&&text(row[0])!==id&&email(coords[0])&&!emails.includes(email(coords[0]))) return fail('Confirmer le rapprochement du jeune avant de modifier sa fiche.');
  }
  const youngId=create?id:text(row[0]);
  const issues=[];
  let newLink=null,missingProof=false;
  const result=message=>{
    if (newLink) {
      if (!dryRun) {
        const ids=newLink.sheet.getRange(1,1,newLink.last,2).getDisplayValues();
        if (newLink.sheet.getLastRow()!==newLink.last||JSON.stringify(ids)!==newLink.snapshot)
          return fail('Les liens ont changé. Relancer la liaison du jeune.');
        newLink.sheet.getRange(newLink.last+1,1,1,2).setValues([[regSafe_(youngId),Number(contact)]]);
      }
      if (sync) message+=dryRun?' Liaison au publipostage prévue.':' Liaison au publipostage rétablie.';
    }
    const outcome={ok:true,message:message,ids:{youngId:youngId}};
    if (issues.length) {
      outcome.incomplete=true;
      outcome.message='À vérifier dans le 1er en ville : '+issues.join(', ')+'. '+message;
    }
    return outcome;
  };
  if (!contact&&young&&(sync||op.type==='Confirmation')) issues.push('identifiant du publipostage manquant');
  if (contact) {
    const links=book.getSheetByName('Liaison publipostage');
    if (!links||links.getLastRow()<1||links.getLastRow()>2000) return fail('Liaison publipostage du 1er en ville à vérifier.');
    const ids=links.getRange(1,1,links.getLastRow(),2).getDisplayValues();
    if (text(ids[0][0])!=='ID jeune'||text(ids[0][1])!=='N Mat listing') return fail('Colonnes des liens du 1er en ville à vérifier.');
    const matches=ids.slice(1).filter(pair=>text(pair[0])===youngId||text(pair[1])===contact);
    if (matches.length>1||matches.some(pair=>text(pair[0])!==youngId||text(pair[1])!==contact))
      return fail('Le lien entre le jeune et le publipostage est ambigu. Vérifier les identifiants.');
    if ((rename||contactEdit)&&create&&matches.length) return fail('Le lien du 1er en ville désigne une fiche introuvable.');
    if (variant&&!matches.length) return fail('Le nom diffère et le lien du jeune ne peut pas être confirmé.');
    // L'ID issu du registre rend la reprise possible si Contacts a échoué à l'admission.
    // Les instantanés de l'ancien synchroniseur (colonnes C à H) restent sous son contrôle.
    if (!rename&&!contactEdit&&!matches.length&&young) {
      // Une liaison historique ne se recrée pas à partir du seul nom. Il faut
      // les deux identifiants, une identité exacte et deux coordonnées uniques.
      const num=phone(a.telephone);
      const verified=sync&&known===youngId&&rowName===name&&email(coords[0])===email(a.email)&&
        !/^(?:aucun@|email@email\.|--@)/.test(email(a.email))&&
        /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email(a.email))&&/^0[1-9]\d{8}$/.test(num)&&
        phone(coords[1])===num&&!contacts.some((v,i)=>i>0&&i!==index&&phone(v[1])===num)&&
        !(op.results||[]).some(r=>r.key==='contacts'&&(!r.ok||r.incomplete));
      if (verified||youngId===generated&&(!sync||create)) {
        if (ids.length>=links.getMaxRows()) return fail('Agrandir la liaison publipostage du 1er en ville.');
        newLink={sheet:links,last:ids.length,snapshot:JSON.stringify(ids)};
      } else if (sync||op.type==='Confirmation') {
        missingProof=true;
        issues.push('liaison au publipostage absente, contrôler les identifiants, l’e-mail et le téléphone');
      }
    }
  }
  if ((rename||contactEdit)&&create) return {ok:true,message:'Aucune fiche du 1er en ville à corriger.'};
  const sectors=['Bâtiment','Métiers de bouche'];
  const sector=sectors.find(value=>regNorm_(value)===regNorm_(a.secteur));
  const activeState=pending?'Situation à confirmer':'Confirmé';
  const timestamp=new Date().toISOString();
  if (create) {
    if (!sector) return fail('Renseigner le secteur du jeune (Bâtiment ou Métiers de bouche).');
    if (length>=sheet.getMaxRows()) return fail('Agrandir le listing Jeunes avant d’ajouter une fiche.');
    const cells=[youngId,sector,a.nom,a.prenom,a.metier,a.statut,a.province,'','','',a.email,a.telephone,'','','','','',activeState,timestamp,1];
    if (!dryRun) {
      if (sheet.getLastRow()!==length) return fail('Le listing Jeunes a changé. Relancer le mouvement.');
      const values=cells.map(v=>regSafe_(v==null?'':v));
      if (op.type==='Admission') values[7]=regDate_(op.date);
      sheet.getRange(length+1,1,1,values.length).setValues([values]);
    }
    return result(dryRun?'Création d’une fiche dans le 1er en ville.':'Nouvelle fiche créée dans le 1er en ville.');
  }

  const changes=[];
  if (rename) {
    // Une correction ne réactive pas un dossier archivé et ne modifie aucun lien.
    if (a.nom!==b.nom&&text(row[2])!==a.nom) changes.push([3,a.nom]);
    if (a.prenom!==b.prenom&&text(row[3])!==a.prenom) changes.push([4,a.prenom]);
  } else {
    const archived=['Archivé — Compagnon','Archivé — retrait'].includes(text(state[0]));
    const confirmed=op.type==='Confirmation'&&b.situation==='À confirmer'&&a.situation==='Actif'&&
      known===youngId&&text(state[0])==='Archivé — retrait';
    const restore=!contactEdit&&(sync||confirmed||op.type==='Réintégration'||op.type==='Annulation'&&!b.jeune);
    if (young&&archived&&!restore) return fail('Fiche déjà archivée. Valider la réintégration ou la synchronisation.');
    // Une correction de coordonnées et son annulation ne modifient ni le statut
    // ni la situation du dossier, même en attente de confirmation ou archivé.
    if (!contactEdit) {
      if (op.type==='Admission') return result(newLink?'Liaison de la fiche existante au publipostage.':'La fiche du 1er en ville existe déjà.');
      if (!young&&!b.jeune&&!sync&&!undoReview&&op.type!=='Confirmation') return result('Historique du jeune conservé.');
      if (undoReview) {
        if (text(state[0])!==activeState) changes.push([18,activeState]);
      } else if (!young) {
        const reason=a.actif&&promoted?'Archivé — Compagnon':'Archivé — retrait';
        if (text(state[0])!==reason&&(!archived||b.jeune)) changes.push([18,reason]);
      } else if (archived||sync||op.type==='Réintégration'||op.type==='Confirmation') {
        if (text(state[0])!==activeState) changes.push([18,activeState]);
      }
      const rank=a.statut==='Compagnon vétéran'?'Vétéran':a.statut;
      if ((young||a.actif&&promoted||undoReview&&['Visiteur','Sociétaire','Aspirant'].includes(a.statut))&&
          (sync||fields.includes('statut')||op.type==='Réintégration'||op.type==='Changement de rang'||op.type==='Confirmation')) {
        if (regRole_(row[5])!==a.statut&&text(row[5])!==rank) {
          if (!sync&&text(row[5])&&regRole_(row[5])!==b.statut) return fail('Rang différent dans Jeunes. Confirmer le rang avant de le remplacer.');
          changes.push([6,rank]);
        }
      }
    }
    if (young||contactEdit) {
      const attrs=[['secteur',2,row[1]],['metier',5,row[4]],['province',7,row[6]],['email',11,coords[0]],['telephone',12,coords[1]]];
      for (const [field,col,current] of attrs) {
        if (sync?!text(a[field]):!fields.includes(field)) continue;
        // Ne pas produire nous-mêmes une preuve manquante pour le prochain essai.
        if (missingProof&&['email','telephone'].includes(field)&&!text(current)) continue;
        if (contactEdit&&text(a[field])===text(b[field])) continue;
        if (field==='secteur'&&!sector) return fail('Choisir Bâtiment ou Métiers de bouche pour le secteur.');
        const value=field==='secteur'?sector:text(a[field]);
        const compare=field==='email'?email:field==='telephone'?phone:text;
        if (contactEdit?text(current)===text(value):compare(current)===compare(value)) continue;
        if (sync&&text(current)) {
          const label={secteur:'secteur',metier:'métier',province:'province',email:'e-mail',telephone:'téléphone'};
          issues.push(label[field]+' à confirmer');
          continue;
        }
        if (text(current)&&compare(current)!==compare(b[field])&&compare(current)!==compare(value)) return fail('Une coordonnée diffère déjà dans Jeunes. Vérifier avant de la remplacer.');
        changes.push([col,value]);
      }
    }
  }
  if (!changes.length&&!newLink) return result(issues.length?'Aucun champ modifié.':'La fiche du 1er en ville est à jour.');
  if (!/^\d+$/.test(text(state[2]))) return fail('Version de la fiche du jeune à vérifier.');
  if (changes.length) changes.push([19,timestamp],[20,Number(state[2])+1]);
  const target=index+1;
  const formulas=sheet.getRange(target,1,1,20).getFormulas()[0];
  if (changes.some(([col])=>formulas[col-1])) return fail('Une formule du suivi serait remplacée. Vérifier la fiche.');
  if (!dryRun) {
    if (sheet.getRange(target,1).getDisplayValue()!==youngId||sheet.getRange(target,20).getDisplayValue()!==text(state[2]))
      return fail('Cette fiche a été déplacée ou modifiée. Relancer la synchronisation.');
    if (rename) {
      const current=sheet.getRange(target,3,1,2).getDisplayValues()[0];
      if (current[0]!==row[2]||current[1]!==row[3]) return fail('Le nom ou le prénom a changé. Vérifier le 1er en ville.');
    }
    if (contactEdit||sync||op.type==='Confirmation') {
      const current=sheet.getRange(target,1,1,7).getDisplayValues()[0].concat(sheet.getRange(target,11,1,2).getDisplayValues()[0]);
      const first=row.concat(coords);
      if (current.some((v,i)=>v!==first[i])||sheet.getRange(target,18).getDisplayValue()!==state[0])
        return fail('La fiche du 1er en ville vient de changer. Relancer la correction.');
    }
    // Grouper uniquement les cellules contiguës, sans toucher à l’ordre technique en U.
    changes.sort((u,v)=>u[0]-v[0]);
    for (let j=0;j<changes.length;) {
      const col=changes[j][0], values=[];
      while (j<changes.length&&changes[j][0]===col+values.length) values.push(regSafe_(changes[j++][1]));
      sheet.getRange(target,col,1,values.length).setValues([values]);
    }
  }
  if (!changes.length) return result('Identité du jeune vérifiée.');
  if (rename) return result(dryRun?'Correction du nom ou du prénom dans le 1er en ville.':'Identité corrigée dans le 1er en ville.');
  if (contactEdit) return result('Correction des coordonnées du 1er en ville sans modifier la situation du dossier.');
  if (undoReview) return result('Retour de la fiche en situation à confirmer.');
  if (!young) return result(dryRun?'Archivage du jeune avec conservation de son dossier.':'Fiche archivée. Progression et entretiens conservés.');
  return result(dryRun?'Mise à jour de la fiche du 1er en ville.':'Fiche du 1er en ville mise à jour.');
}
