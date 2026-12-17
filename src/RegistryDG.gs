/**
 * Les deux listes annuelles ne sont jamais une source de droits.
 * Les corrections d’identité sont limitées aux fiches existantes et vérifiées.
 * Seules les coordonnées déjà diffusées peuvent être actualisées. Aucun ajout
 * de personne, aucune cause de sortie ni destination de mutation ne sont publiés.
 */
function registryDG_(book,op,dryRun) {
  return registryAnnual_(book,op,dryRun,true);
}
function registryExternal_(book,op,dryRun) {
  return registryAnnual_(book,op,dryRun,false);
}

// Une correction de l’identité usuelle ne doit pas supprimer les autres
// prénoms de la DG. Seul un préfixe composé de mots entiers est remplaçable.
function regDgIdentityUpdate_(before,after){
  if(!before||(!before.dgNom&&!before.dgPrenom))return;
  const refuse=function(){throw new Error('Vérifier le nom et les prénoms complets dans la DG avant de corriger cette identité.');};
  if(!regNorm_(before.dgNom)||!regNorm_(before.dgPrenom)||!regNorm_(after.nom)||!regNorm_(after.prenom))refuse();
  let nom=before.dgNom,prenom=before.dgPrenom;
  if(before.nom!==after.nom){
    if(regNorm_(nom)!==regNorm_(before.nom))refuse();
    nom=after.nom;
  }
  if(before.prenom!==after.prenom){
    const first=regNorm_(before.prenom);
    if(!first)refuse();
    let end=0;
    for(let i=1;i<=prenom.length;i++){
      if((i===prenom.length||/\s/.test(prenom[i]))&&regNorm_(prenom.slice(0,i))===first){end=i;break;}
    }
    if(!end)refuse();
    const suffix=prenom.slice(end);
    if(suffix){
      // Ne pas rajouter un prénom qui vient d’être inclus à la saisie.
      const extra=suffix.trim().split(/\s+/),usual=after.prenom.trim().split(/\s+/);
      for(let n=1;n<=Math.min(extra.length,usual.length);n++){
        if(regNorm_(usual.slice(-n).join(' '))===regNorm_(extra.slice(0,n).join(' ')))refuse();
      }
    }
    prenom=after.prenom+suffix;
  }
  after.dgNom=nom;after.dgPrenom=prenom;
}

// Après fusion, mémoriser dans le seul journal privé une preuve de l’adresse
// DG déjà vérifiée si elle est restée distincte du nouveau courriel usuel.
function regDgProof_(member,mail){
  const value=String(mail||'').trim().toLowerCase();
  if(!member||!member.id||!member.dgNom||!member.dgPrenom||!value||typeof accessHash_!=='function')return '';
  const digest=accessHash_(JSON.stringify(['dg.email',member.id,value]));
  return /^[a-f0-9]{64}$/.test(digest)?digest:'';
}
function regDgMailMatches_(member,mail){
  const value=String(mail||'').trim().toLowerCase();
  if(!member||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value))return false;
  if(value===String(member.email||'').trim().toLowerCase())return true;
  return !!member.dgProof&&member.dgProof===regDgProof_(member,value);
}

// Corriger exclusivement les champs déjà publiés. Le registre privé reste
// la seule destination des valeurs inédites ou sans équivalent annuel.
function regAnnualContacts_(ctx){
  const {a,b,dg,usual,fields,rows,header,first,last,sheet,columns,names,mail,city,state,role,dryRun}=ctx;
  const done=message=>({ok:true,message:message}),pending=message=>({ok:false,message:message});
  const mismatch='Correspondance annuelle ambiguë. Vérifier la fiche avant de la modifier.';
  const skipped='Aucune coordonnée déjà publiée à modifier.';
  const text=v=>String(v==null?'':v).trim(),address=v=>text(v).toLowerCase();
  const validMail=v=>/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v);
  const same=(field,value)=>field==='email'?address(value):field==='telephone'?
    text(value).replace(/[ .()\/-]/g,'').replace(/^(?:0033|\+33)(?=\d{9}$)/,'0'):text(value);
  const old=address(b.email),next=address(a.email),link=dg?'':text(b.contactId);
  const name=regName_(a.nom,a.prenom),matches=[];
  rows.forEach(function(r,i){
    const direct=regName_(r[names[0]],r[names[1]]),reverse=regName_(r[names[1]],r[names[0]]);
    const email=address(r[mail]);
    if(direct===name||reverse===name||usual.includes(direct)||usual.includes(reverse)||
       (email&&(email===old||email===next))||(link&&text(r[12])===link))matches.push(i);
  });
  if(!matches.length)return done('Aucune fiche correspondante dans cette liste. Aucune création.');
  const index=matches[0],r=rows[index],email=address(r[mail]);
  if(matches.length!==1||regName_(r[names[0]],r[names[1]])!==name||
     (usual.length&&text(r[names[1]])!==b.prenom)||regNorm_(r[city])!=='PARIS')return pending(mismatch);
  const stored=dg?'':text(r[12]);
  if((link&&stored!==link)||(stored&&(!/^[1-9]\d{0,8}$/.test(stored)||
     rows.some((v,i)=>i!==index&&text(v[12])===stored))))return pending(mismatch);
  const published=fields.filter(([k,i])=>text(r[i])&&same(k,r[i])!==same(k,a[k]));
  if(!published.length){
    const result=done(skipped);
    if(usual.length&&email===next)result.dgProof='';
    return result;
  }
  // L’adresse actuelle doit être vérifiée par le registre ou par un ancien
  // rapprochement DG. La nouvelle adresse seule ne suffit pas sans l’identité.
  if((!link&&!validMail(email))||(email&&email!==old&&email!==next&&!(dg&&regDgMailMatches_(b,email)))||
     (email&&rows.some((v,i)=>i!==index&&address(v[mail])===email)))return pending(mismatch);
  const row=first+1+index,source=sheet.getRange(row,1,1,columns);
  const guard=names.concat([city,mail,role,state],dg?[]:[12]);
  const formulas=source.getFormulas()[0];
  const changed='La ligne a changé ou dépend d’une formule. Vérifier avant de relancer.';
  if(guard.some(i=>formulas[i])||sheet.getLastRow()!==last||
     JSON.stringify(source.getDisplayValues()[0])!==JSON.stringify(r))return pending(changed);
  const conflict=function(message){
    const result=pending(message);
    if(usual.length&&email!==next&&regDgMailMatches_(b,email))result.dgProof=regDgProof_(a,email);
    return result;
  };
  if(!((dg?['ACTIF','REINTEGRE']:['1']).includes(regNorm_(r[state]))||
       dg&&regNorm_(r[state])==='ACONFIRMER'&&regNorm_(a.situation)==='ACONFIRMER')||
      regRole_(r[role])!==regRole_(a.statut))return conflict('Vérifier le rang et la situation dans la liste annuelle.');
  for(const [k,i,label] of published){
    if(header[i]!==label||formulas[i])return conflict(changed);
    if(!text(b[k])||same(k,r[i])!==same(k,b[k]))
      return conflict('Un écart existe déjà dans la liste annuelle. Vérifier le champ « '+label+' ».');
    const value=a[k];
    if(typeof value!=='string'||value!==value.trim()||value.length>(k==='adresse'?250:k==='email'?200:115)||
       /[\x00-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/.test(value)||
       (k==='telephone'?value&&!/^\+?[\d ().\/-]+$/.test(value):/^[=+@'’-]/.test(value))||
       (k==='email'&&value&&!validMail(value)))return conflict('Vérifier la valeur du champ « '+label+' ».');
  }
  const labels=published.map(x=>x[2]).join(', ');
  if(dryRun!==false)return done('Correction prévue dans la liste partagée pour les champs déjà publiés ('+labels+').');
  // Écrire le courriel en dernier pour qu’une relance puisse encore reconnaître
  // la ligne si la modification de l’une des autres coordonnées est interrompue.
  published.sort((x,y)=>Number(x[1]===mail)-Number(y[1]===mail));
  for(const [k,i] of published){
    const live=source.getDisplayValues()[0],locks=source.getFormulas()[0];
    if(sheet.getLastRow()!==last||guard.concat(i).some(c=>locks[c]||live[c]!==r[c]))return conflict(changed);
    const cell=sheet.getRange(row,i+1);
    if(k==='telephone'||k==='cp')cell.setNumberFormat('@');
    cell.setValues([[a[k]]]);
  }
  SpreadsheetApp.flush();
  const actual=source.getDisplayValues()[0];
  if(published.some(([k,i])=>same(k,actual[i])!==same(k,a[k])))
    return pending('Relire les coordonnées enregistrées dans la liste annuelle.');
  const result=done('Champs déjà publiés mis à jour ('+labels+').');
  if(usual.length&&address(actual[mail])===next)result.dgProof='';
  return result;
}

function registryAnnual_(book,op,dryRun,dg) {
  const pending=message=>({ok:false,message:message});
  const done=message=>({ok:true,message:message});
  let a=op.after,b=op.before;
  const sync=op.type==='Synchronisation';
  const contact=op.type==='Coordonnées'||op.type==='Annulation'&&op.contactEdit===true;
  let fields=[];
  if(contact){
    if(!a||!b||!a.id||!Array.isArray(op.fields)||a.ambiguous||b.ambiguous||
       ['id','nom','prenom','dgNom','dgPrenom','contactId','statut','situation','actif','cayenne'].some(k=>a[k]!==b[k]))
      return pending('Vérifier les références de la fiche avant de corriger les coordonnées.');
    const available=dg?[['metier',5,'Métier'],['telephone',6,'Téléphone'],['email',7,'E-mail']]:
      [['province',5,'Nom de province'],['metier',6,'Métier'],['telephone',7,'Téléphone'],['email',8,'Email'],
        ['adresse',9,'Adresse'],['cp',10,'Code postal'],['ville',11,'Ville']];
    fields=available.filter(([k])=>op.fields.includes(k)&&a[k]!==b[k]);
    if(!fields.length)return done('Aucun champ concerné dans cette liste.');
    if((!a.actif&&regNorm_(a.situation)!=='ACONFIRMER')||(!dg&&a.statut==='Visiteur'))
      return done('Fiche hors du périmètre de diffusion. Liste inchangée.');
  }
  const usual=[];
  if(dg&&b&&a&&(b.dgNom||b.dgPrenom||a.dgNom||a.dgPrenom)){
    const expected=Object.assign({},a);
    const invalid='Vérifier l’identité complète et le lien avec la DG après fusion.';
    if(!b.dgNom||!b.dgPrenom||!a.dgNom||!a.dgPrenom||(!contact&&!b.dgProof&&!String(b.email||'').trim()))return pending(invalid);
    try{regDgIdentityUpdate_(b,expected);}catch(_){return pending(invalid);}
    if(regName_(expected.dgNom,expected.dgPrenom)!==regName_(a.dgNom,a.dgPrenom))return pending(invalid);
    usual.push(regName_(b.nom,b.prenom),regName_(a.nom,a.prenom));
    b=Object.assign({},b,{nom:b.dgNom,prenom:b.dgPrenom});
    a=Object.assign({},a,{nom:a.dgNom,prenom:a.dgPrenom});
  }
  const identity=b&&a&&(op.type==='Identité'||op.type==='Annulation'&&(b.nom!==a.nom||b.prenom!==a.prenom));
  const leaving=['Mutation','Démission','Décès'].includes(op.type);
  // Le fichier externe suit le périmètre du publipostage. Les visiteurs
  // restent au registre, à la DG et au 1er en ville.
  if(!dg&&op.type==='Admission'&&a&&a.statut==='Visiteur')return done('Visiteur hors du listing externe.');
  if(op.type==='Admission')return pending('Admission à valider avant toute publication dans cette liste partagée.');
  if(!contact&&!identity&&op.type==='Annulation'&&b&&a&&b.actif===a.actif&&b.statut===a.statut&&b.situation===a.situation){
    return pending('Coordonnées privées non diffusées. Vérifier la fiche dans cette liste si nécessaire.');
  }
  if((!identity&&!contact&&!['Changement de rang','Mutation','Démission','Décès','Réintégration','Annulation','Synchronisation','Confirmation'].includes(op.type))||
      !b||!a||!regNorm_(a.nom)||!regNorm_(a.prenom)||typeof a.actif!=='boolean'||
      (a.actif&&(leaving||regNorm_(a.cayenne)!=='PARIS'))||
      (!identity&&regName_(a.nom,a.prenom)!==regName_(b.nom,b.prenom))){
    return pending('Identité ou mouvement à vérifier.');
  }
  if(identity&&(['id','email','contactId','actif','statut','situation','cayenne'].some(k=>a[k]!==b[k])||
      !regNorm_(b.nom)||!regNorm_(b.prenom)||a.ambiguous||b.ambiguous||
      [a.nom,a.prenom].some(s=>typeof s!=='string'||s!==s.trim()||/^[=+@'-]|[\x00-\x1f]/.test(s)))){
    return pending('Vérifier la correction d’identité avant de modifier la liste partagée.');
  }
  // Le fichier externe 2027 conserve un onglet appelé « listing 2026 ».
  // Vérifier son identifiant en plus du titre pour épargner le vrai millésime 2026.
  const tab=dg?'listing 2027 dg':'listing 2026',gid=dg?188426246:1769495468;
  const first=dg?6:1,columns=dg?12:13;
  const names=dg?[1,2]:[4,3],role=dg?3:1,state=dg?4:0,mail=dg?7:8,city=dg?8:2;
  const expected=dg?{1:'Nom',2:'Prénom',3:'Statut',4:'Situation 2027',7:'E-mail',8:'Cayenne 2027',
    9:'Dernier mouvement',10:'Date d’effet enregistrée',11:'Mutation vers'}:
    {0:'Actif (1/0)',1:'Statut',2:'Cayenne',3:'Prénom',4:'Nom',8:'Email',12:'N Mat (liaison)'};
  const mismatch='Onglet annuel modifié ou indisponible. Vérifier sa structure.';
  try{
    const sheet=book.getSheetByName(tab);
    if(!sheet||sheet.getSheetId()!==gid)return pending(mismatch);
    const last=sheet.getLastRow();
    if(last<first||last-first>2000)return pending(mismatch);
    const rows=sheet.getRange(first,1,last-first+1,columns).getDisplayValues();
    const header=rows.shift();
    if(Object.keys(expected).some(i=>header[i]!==expected[i]))return pending(mismatch);
    if(contact)return regAnnualContacts_({a,b,dg,usual,fields,rows,header,first,last,sheet,columns,names,mail,city,state,role,dryRun});
    const key=regName_(a.nom,a.prenom),previous=regName_(b.nom,b.prenom);
    const targetActive=a.actif&&(dg||a.statut!=='Visiteur');
    const priorActive=b.actif&&(dg||b.statut!=='Visiteur');
    let email=String(b.email||a.email||'').trim().toLowerCase();
    const link=dg?'':String(b.contactId||a.contactId||'').trim();
    const matches=[];
    rows.forEach(function(r,i){
      // Une identité inversée ou un identifiant porté par une autre ligne
      // déclenche un contrôle, jamais une écriture fondée sur ce seul indice.
      const current=regName_(r[names[0]],r[names[1]]),reversed=regName_(r[names[1]],r[names[0]]);
      if(current===key||reversed===key||usual.includes(current)||usual.includes(reversed)||(identity&&(current===previous||reversed===previous))||
         (link&&r[12].trim()===link)||(email&&r[mail].trim().toLowerCase()===email))matches.push(i);
    });
    if(usual.length){
      const linked=matches.length===1&&rows[matches[0]][mail].trim().toLowerCase();
      if(!linked||!regDgMailMatches_(b,linked)||rows.some((r,i)=>i!==matches[0]&&r[mail].trim().toLowerCase()===linked))
        return pending('Identité DG absente ou ambiguë après fusion. Vérifier le nom complet et l’adresse e-mail.');
      email=linked;
    }
    if(identity&&!matches.length)return done('Aucune fiche correspondante dans cette liste. Aucune création.');
    if(!matches.length)return targetActive?pending('Fiche absente. Ajout à valider dans la liste partagée.'):done('Déjà absent de la liste.');
    const index=matches[0],r=rows[index];
    const current=regName_(r[names[0]],r[names[1]]),place=regNorm_(r[city]);
    const archivedElsewhere=identity&&!a.actif&&place&&place===regNorm_(a.cayenne);
    if(matches.length!==1||(current!==key&&!(identity&&current===previous))||
       (link&&r[12].trim()!==link)||(place!=='PARIS'&&!archivedElsewhere)||
       (email&&r[mail].trim()&&r[mail].trim().toLowerCase()!==email)){
      return pending('Correspondance ambiguë. Vérifier l’identité et le rattachement à Paris.');
    }
    if(identity){
      // Une ressemblance de nom seule ne suffit pas pour une liste partagée.
      // La DG n'a pas d'identifiant M et exige donc toujours le même e-mail.
      if(usual.length&&a.prenom!==b.prenom&&![b.prenom,a.prenom].includes(r[names[1]].trim()))
        return pending('Les prénoms de la DG ont changé. Vérifier la fiche avant de les remplacer.');
      const emailMatch=/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&r[mail].trim().toLowerCase()===email;
      const stored=dg?'':r[12].trim();
      if((!link&&!emailMatch)||(stored&&(!/^[1-9]\d{0,8}$/.test(stored)||rows.some((v,i)=>i!==index&&v[12].trim()===stored))))
        return pending('Liaison insuffisante pour corriger cette identité dans la liste partagée.');
      const row=first+1+index,source=sheet.getRange(row,1,1,columns),formulas=source.getFormulas()[0];
      if(names.concat([mail,city],dg?[]:[12]).some(i=>formulas[i])||sheet.getLastRow()!==last||
          JSON.stringify(source.getDisplayValues()[0])!==JSON.stringify(r)){
        return pending('La ligne a changé ou dépend d’une formule. Vérifier avant de relancer.');
      }
      const patch={};
      if(a.nom!==b.nom&&r[names[0]]!==a.nom)patch[names[0]]=a.nom;
      if(a.prenom!==b.prenom&&r[names[1]]!==a.prenom)patch[names[1]]=a.prenom;
      const changed=Object.keys(patch).map(Number);
      if(!changed.length)return done('Identité déjà corrigée.');
      if(dryRun!==false)return done('Correction du nom ou du prénom dans la liste partagée sur la fiche existante.');
      sheet.getRange(row,changed[0]+1,1,changed.length).setValues([changed.map(i=>patch[i])]);
      SpreadsheetApp.flush();
      return done('Identité corrigée sans modifier le statut ni les références.');
    }

    const rankChange=sync||op.type==='Changement de rang'||b.statut!==a.statut;
    // Une mutation déjà déclarée dans la DG peut rester à dater dans les
    // autres listes, alors que le registre central la considère déjà inactive.
    const activityChange=sync||leaving||op.type==='Confirmation'||op.type==='Annulation'||priorActive!==targetActive;
    const existingRole=regRole_(r[role]),target=regRole_(a.statut);
    const ranks=['Visiteur','Sociétaire','Aspirant','Compagnon','Compagnon vétéran','Mère / Dh'];
    const status=regNorm_(r[state]);
    const active=dg?['ACTIF','REINTEGRE'].includes(status):status==='1';
    const inactive=dg?['INACTIF','MUTATION','DEMISSION','DECES','ANNULE'].includes(status):status==='0';
    const unresolved=dg&&status==='ACONFIRMER';
    const returnToReview=dg&&op.type==='Annulation'&&regNorm_(a.situation)==='ACONFIRMER';
    if(!active&&!inactive&&!(unresolved&&activityChange&&(returnToReview||regNorm_(a.situation)!=='ACONFIRMER'))){
      return pending('Situation à confirmer avant mise à jour.');
    }
    if(!activityChange&&active!==targetActive)return pending('Activité différente du registre. Vérifier la fiche.');
    if(rankChange&&(!ranks.includes(target)||!ranks.includes(existingRole)||
       (!sync&&existingRole!==regRole_(b.statut)&&existingRole!==target))){
      return pending('Le rang a changé dans cette liste. Vérifier avant synchronisation.');
    }
    const patch={};
    if(rankChange&&existingRole!==target){
      patch[role]=dg?target:target.replace(/^Compagnon\b/,'Compagnons');
    }
    if(returnToReview){
      if(!unresolved)patch[state]='À confirmer';
    }else if(activityChange&&!(targetActive?active:inactive)){
      patch[state]=dg?(targetActive?'Actif':'Inactif'):(targetActive?1:0);
    }
    const changed=Object.keys(patch).map(Number);
    if(!changed.length&&(!dg||sync))return done('État demandé déjà appliqué.');

    // Relire la ligne juste avant la mutation, sans réécrire les colonnes
    // voisines, les formules de facturation ou les références historiques.
    const row=first+1+index,source=sheet.getRange(row,1,1,columns);
    const formulas=source.getFormulas()[0];
    if(names.concat([mail,city],dg?[]:[12],changed).some(i=>formulas[i])||
       JSON.stringify(source.getDisplayValues()[0])!==JSON.stringify(r)){
      return pending('La ligne a changé ou dépend d’une formule. Vérifier avant de relancer.');
    }
    let updateStamp=false,preserved=false,label,stamp,cell;
    const marker='Dernier mouvement géré par le registre des membres.';
    if(dg&&!sync){
      cell=sheet.getRange(row,10);
      const note=cell.getNote();
      const writable=!formulas.slice(9,12).some(Boolean)&&!r[11]&&
        ((!r[9]&&!r[10]&&!note)||note===marker);
      label=!a.actif?'Sortie':op.type;
      preserved=!writable;
      updateStamp=writable&&(r[9]!==label||r[10]!==op.date.split('-').reverse().join('/'));
      if(updateStamp)stamp=regDate_(op.date);
    }
    if(!changed.length&&!updateStamp)return done(preserved?'État conforme. Lien historique préservé.':'Déjà à jour.');
    const detail=preserved?' Lien historique conservé, date dans le registre.':'';
    if(dryRun!==false)return done('Mise à jour prévue sur la fiche existante.'+detail);
    // Les deux champs sont contigus dans chacun des deux modèles.
    if(changed.length)sheet.getRange(row,changed[0]+1,1,changed.length).setValues([changed.map(i=>patch[i])]);
    if(updateStamp){
      cell.setNote(marker);
      sheet.getRange(row,10,1,2).setValues([[label,stamp]]);
    }
    SpreadsheetApp.flush();
    return done((targetActive?'Fiche à jour.':'Sortie prise en compte, ligne conservée.')+detail);
  }catch(_){
    return pending('Mise à jour non confirmée. Vérifier les droits et la ligne avant de relancer.');
  }
}
