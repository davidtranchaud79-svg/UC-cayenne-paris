/**
 * Les deux listes annuelles ne sont jamais une source de droits.
 * Les corrections d’identité sont limitées aux fiches existantes et vérifiées.
 * Seules les coordonnées déjà diffusées peuvent être actualisées. L'inscription
 * minimale exige un aperçu, un accord ciblé et un classeur à accès nominatif.
 * Aucune cause de sortie ni destination de mutation n'est publiée.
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

function regAnnualColumns_(dg){
  return dg?[['metier',5,'Métier'],['telephone',6,'Téléphone'],['email',7,'E-mail']]:
    [['province',5,'Nom de province'],['metier',6,'Métier'],['telephone',7,'Téléphone'],['email',8,'Email'],
      ['adresse',9,'Adresse'],['cp',10,'Code postal'],['ville',11,'Ville']];
}
function regAnnualValue_(field,value){
  const text=String(value==null?'':value).trim();
  if(field==='email')return text.toLowerCase();
  if(field==='telephone')return text.replace(/[ .()\/-]/g,'').replace(/^(?:0033|\+?33)(?=\d{9}$)/,'0').replace(/^([1-9]\d{8})$/,'0$1');
  return text;
}

// Une correction de rang peut aboutir sans que les coordonnées concordent.
// Les champs non publiés ou différents restent intacts et sont signalés au bureau.
function regAnnualGaps_(a,row,columns,includeMissing=true){
  const missing=[],different=[];
  for(const [k,i,label] of columns){
    const expected=regAnnualValue_(k,a[k]),actual=regAnnualValue_(k,row[i]);
    if(!expected)continue;
    if(!actual){if(includeMissing)missing.push(label);}
    else if(expected!==actual)different.push(label);
  }
  return (different.length?' Écart à vérifier ('+different.join(', ')+').':'')+
    (missing.length?' Champs non publiés ('+missing.join(', ')+').':'');
}

// Ne pas inscrire d'identifiant du membre ni de matricule dans les listes
// annuelles. Cette note identifie uniquement la ligne créée par le registre.
function regAnnualMark_(member,dg){
  if(!member.id||typeof accessHash_!=='function')return '';
  const mark=accessHash_(JSON.stringify(['annual',dg?'dg':'external',member.id]));
  return /^[a-f0-9]{64}$/.test(mark)?'Liaison registre · '+mark:'';
}

// Pied externe connu. La seule insertion possible précède le total. Les
// anciennes lignes de membres restent en place et le total inclut la nouvelle.
function regAnnualFooter_(ctx,privateBook){
  const {book,sheet,op,dryRun,a,mark,last,columns,header,rows}=ctx;
  const no=()=>({ok:false,message:'Fiche absente. Réserver une ligne entièrement vide juste avant le total, incluse dans sa formule.'});
  const uncertain=()=>({ok:false,message:'Ajout non confirmé. Vérifier la dernière fiche et le total avant de relancer.'});
  if(typeof UrlFetchApp==='undefined'||sheet.getMaxColumns()<16||ctx.reserved||
    rows.slice(0,-1).some(r=>!r[3].trim()||!r[4].trim()||!['0','1'].includes(r[0])))return no();
  const compact=s=>String(s||'').replace(/,/g,';').replace(/\s/g,'').toUpperCase();
  const lookup=(r,col)=>'=IF(M'+r+'="";"";XLOOKUP(M'+r+';Contacts!$Y$2:$Y;Contacts!$'+col+'$2:$'+col+';""))';
  const sum=r=>'=SUM(A2:A'+(r-1)+')';
  const valid=()=>{
    const foot=sheet.getRange(last,1,1,sheet.getMaxColumns()),f=foot.getFormulas()[0],v=foot.getValues()[0];
    return sheet.getLastRow()===last&&!foot.isPartOfMerge()&&!foot.getNotes()[0].some(Boolean)&&
      String(v[13])==='1000'&&v.every((x,i)=>[0,13].includes(i)||x==='')&&
      f.every((x,i)=>compact(x)===compact(({0:sum(last),14:lookup(last,'A'),15:lookup(last,'B')})[i]))&&
      JSON.stringify(sheet.getRange(1,1,last,columns).getDisplayValues())===JSON.stringify([header].concat(rows));
  };
  if(!valid())return no();
  const id=String(book.getId()),gid=sheet.getSheetId();
  if(!/^[A-Za-z0-9_-]{20,100}$/.test(id))return no();
  const url='https://sheets.googleapis.com/v4/spreadsheets/'+id;
  const options={headers:{Authorization:'Bearer '+ScriptApp.getOAuthToken()},muteHttpExceptions:true,followRedirects:false};
  try{
    const check=UrlFetchApp.fetch(url+'?fields=sheets(properties(sheetId))',options);
    if(check.getResponseCode()!==200||!JSON.parse(check.getContentText()).sheets.some(s=>s.properties.sheetId===gid))return no();
  }catch(_){return no();}
  if(dryRun!==false)return {ok:false,annualPublication:true,message:'Insérer avant le total et étendre sa somme. Nom, prénom, rang, activité et Paris uniquement. Aucune coordonnée ni aucun matricule.'};
  if(op.publishAnnual!==true)return {ok:false,message:'Fiche absente. Autoriser l’ajout avant le total dans l’aperçu.'};
  if(!privateBook()||!valid())return no();
  const data=[1,a.statut.replace(/^Compagnon\b/,'Compagnons'),'PARIS',a.prenom,a.nom];
  const values=data.map((v,i)=>({userEnteredValue:i?{stringValue:v}:{numberValue:v}}));
  values[4].note=mark;
  const patch=(r,cells,fields)=>({updateCells:{start:{sheetId:gid,rowIndex:r-1,columnIndex:0},rows:[{values:cells}],fields:fields}});
  const requests=[
    {insertDimension:{range:{sheetId:gid,dimension:'ROWS',startIndex:last-1,endIndex:last},inheritFromBefore:true}},
    patch(last,values,'userEnteredValue,note'),
    patch(last+1,[{userEnteredValue:{formulaValue:sum(last+1)}}],'userEnteredValue')
  ];
  const payload={requests:requests,includeSpreadsheetInResponse:true,responseIncludeGridData:true,
    responseRanges:["'listing 2026'!A"+last+':P'+(last+1)]};
  try{
    const reply=UrlFetchApp.fetch(url+':batchUpdate',Object.assign({},options,{method:'post',contentType:'application/json',payload:JSON.stringify(payload)}));
    if(reply.getResponseCode()!==200)return uncertain();
    const result=JSON.parse(reply.getContentText()).updatedSpreadsheet.sheets.find(s=>s.properties.sheetId===gid);
    const [added,total]=result.data[0].rowData.map(r=>r.values);
    if(added[4].note!==mark||data.some((v,i)=>added[i].userEnteredValue[i?'stringValue':'numberValue']!==v)||
      total[0].userEnteredValue.formulaValue!==sum(last+1)||String(total[13].formattedValue)!=='1000'||
      ['A','B'].some((col,i)=>compact(total[14+i].userEnteredValue.formulaValue)!==compact(lookup(last+1,col))))return uncertain();
    return {ok:true,message:'Fiche ajoutée avant le total, somme étendue. Aucune coordonnée ni aucun matricule publié.'};
  }catch(_){return uncertain();}
}

// Hors pied externe, utiliser une ligne vide sans déplacer de données.
function regAnnualInsert_(ctx){
  const {a,b,dg,op,book,sheet,first,last,header,rows,columns,names,mark,dryRun}=ctx;
  const pending=message=>({ok:false,message:'Fiche absente. '+message});
  const privateBook=()=>typeof registryMailPrivate_==='function'&&registryMailPrivate_(book)===true;
  if(!privateBook())return pending('Ajout bloqué. Vérifier les droits et le partage nominatif du classeur.');
  if(!mark||a.ambiguous||b.ambiguous||a.id!==b.id||a.situation!=='Actif'||a.actif!==true||
     !['Visiteur','Sociétaire','Aspirant','Compagnon','Compagnon vétéran','Mère / Dh'].includes(a.statut)||
     [a.nom,a.prenom].some(v=>typeof v!=='string'||v.length>115||v.trim()!==v||
       /^[=+@’'-]|[\x00-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/.test(v)))
    return pending('Vérifier l’identité, le rang et la situation avant ajout.');
  const phone=regAnnualValue_('telephone',a.telephone);
  if(phone&&rows.some(r=>regAnnualValue_('telephone',r[dg?6:7])===phone))
    return pending('Téléphone déjà associé à une autre ligne. Vérifier les doublons.');
  const shape='Structure ou fin de liste à vérifier. Aucune ligne déplacée.';
  if(last-first>=2000||sheet.getMaxColumns()<columns||sheet.getMaxColumns()>200)return pending(shape);
  let target=ctx.reserved===last?last:last+1;
  const validSum=()=>sheet.getRange(last,1).getFormulas()[0][0].toUpperCase().replace(/[\s$]/g,'')==='=SUM(A2:A'+(last-1)+')';
  const tail=rows[rows.length-1];
  if(!dg&&tail&&ctx.reserved!==last&&!tail[names[0]].trim()&&!tail[names[1]].trim()){
    if(!validSum())return pending('Fin de liste ou total à vérifier. Aucune ligne déplacée.');
    if(rows.length<2||rows[rows.length-2].some(Boolean))return regAnnualFooter_(ctx,privateBook);
    target=last-1;
  }
  if(ctx.reserved&&target!==ctx.reserved||target>sheet.getMaxRows()||rows.slice(0,target-first-1).some(r=>names.some(i=>!r[i].trim())))
    return pending(shape);
  const range=sheet.getRange(target,1,1,sheet.getMaxColumns());
  const free=()=> (target!==last-1||validSum())&&!range.isPartOfMerge()&&!range.getValues()[0].some(v=>v!=='')&&
    !range.getFormulas()[0].some(Boolean)&&!range.getNotes()[0].some((v,i)=>v&&!(i===names[0]&&v===mark));
  if(!free())return pending('Ligne occupée ou protégée par une formule, une fusion ou une note. Aucune création.');
  const detail='Nom, prénom, rang, activité et Cayenne de Paris uniquement. Aucune coordonnée ni aucun matricule.';
  if(dryRun!==false)return {ok:false,annualPublication:true,message:'Ajout proposé. '+detail};
  if(op.publishAnnual!==true)return pending('Ajout non autorisé. Vérifier l’aperçu et cocher cette liste pour autoriser l’ajout.');
  if(!privateBook()||sheet.getLastRow()!==last||
    JSON.stringify(sheet.getRange(first,1,last-first+1,columns).getDisplayValues())!==JSON.stringify([header].concat(rows))||
    !free())return pending('Le partage ou la liste a changé. Refaire l’aperçu.');
  const data=dg?[a.nom,a.prenom,a.statut,'Actif','','','','PARIS']:
    [1,a.statut.replace(/^Compagnon\b/,'Compagnons'),'PARIS',a.prenom,a.nom];
  const note=sheet.getRange(target,names[0]+1),dest=sheet.getRange(target,dg?2:1,1,data.length);
  if(note.getNote()!==mark)note.setNote(mark);
  if(!free()||note.getNote()!==mark)return pending('La ligne réservée a changé. Vérifier avant de relancer.');
  dest.setValues([data]);
  SpreadsheetApp.flush();
  if(note.getNote()!==mark||dest.getDisplayValues()[0].some((v,i)=>v!==String(data[i])))
    return {ok:false,message:'Ajout à vérifier dans la liste avant de relancer.'};
  return {ok:true,message:'Fiche ajoutée. '+detail};
}

// Corriger exclusivement les champs déjà publiés. Le registre privé reste
// la seule destination des valeurs inédites ou sans équivalent annuel.
function regAnnualContacts_(ctx){
  const {a,b,dg,usual,fields,rows,header,first,last,sheet,columns,names,mail,city,state,role,dryRun}=ctx;
  const done=message=>({ok:true,message:message}),pending=message=>({ok:false,message:message});
  const mismatch='Correspondance annuelle ambiguë. Vérifier la fiche avant de la modifier.';
  const skipped='Coordonnées publiées déjà à jour.';
  const text=v=>String(v==null?'':v).trim(),address=v=>text(v).toLowerCase();
  const validMail=v=>/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v);
  const same=regAnnualValue_;
  const old=address(b.email),next=address(a.email),link=dg?'':text(b.contactId);
  const name=regName_(a.nom,a.prenom),matches=[];
  rows.forEach(function(r,i){
    const direct=regName_(r[names[0]],r[names[1]]),reverse=regName_(r[names[1]],r[names[0]]);
    const email=address(r[mail]);
    if(ctx.linked.has(i)||direct===name||reverse===name||usual.includes(direct)||usual.includes(reverse)||
       (email&&(email===old||email===next))||(link&&text(r[12])===link))matches.push(i);
  });
  if(!matches.length)return {ok:true,incomplete:true,message:'Fiche absente de cette liste. Aucune création lors d’une correction de coordonnées.'};
  const index=matches[0],r=rows[index],email=address(r[mail]);
  if(matches.length!==1||ctx.other.has(index)||regName_(r[names[0]],r[names[1]])!==name||
     (usual.length&&text(r[names[1]])!==b.prenom)||regNorm_(r[city])!=='PARIS')return pending(mismatch);
  const stored=dg?'':text(r[12]);
  if((link&&stored!==link&&(stored||!ctx.linked.has(index)))||(stored&&(!/^[1-9]\d{0,8}$/.test(stored)||
     rows.some((v,i)=>i!==index&&text(v[12])===stored))))return pending(mismatch);
  const published=fields.filter(([k,i])=>text(r[i])&&same(k,r[i])!==same(k,a[k]));
  const gap=regAnnualGaps_(a,r,fields.filter(([,i])=>!text(r[i])));
  const report=message=>gap?{ok:true,incomplete:true,message:message+gap}:done(message);
  if(!published.length){
    const result=report(gap?'Aucune correction nécessaire sur les champs déjà publiés.':skipped);
    if(usual.length&&email===next)result.dgProof='';
    return result;
  }
  // L’adresse actuelle doit être vérifiée par le registre ou par un ancien
  // rapprochement DG. La nouvelle adresse seule ne suffit pas sans l’identité.
  if(email&&email!==old&&email!==next&&!(dg&&regDgMailMatches_(b,email)))
    return pending('E-mail différent de la fiche du registre. Vérifier la correspondance avant toute correction.');
  if((!link&&!validMail(email)&&!ctx.linked.has(index))||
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
  if(dryRun!==false)return report('Correction prévue dans la liste partagée pour les champs déjà publiés ('+labels+').');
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
  const result=report('Champs déjà publiés mis à jour ('+labels+').');
  if(usual.length&&address(actual[mail])===next)result.dgProof='';
  return result;
}

function registryAnnual_(book,op,dryRun,dg) {
  const pending=message=>({ok:false,message:message});
  const done=message=>({ok:true,message:message});
  let a=op.after,b=op.before;
  const sync=op.type==='Synchronisation';
  const admission=op.type==='Admission';
  if(admission&&b)return pending('Vérifier la référence de cette admission.');
  if(admission)b=a;
  const available=regAnnualColumns_(dg);
  const contact=op.type==='Coordonnées'||op.type==='Annulation'&&op.contactEdit===true;
  let fields=[];
  if(contact){
    if(!a||!b||!a.id||!Array.isArray(op.fields)||a.ambiguous||b.ambiguous||
       ['id','nom','prenom','dgNom','dgPrenom','contactId','statut','situation','actif','cayenne'].some(k=>a[k]!==b[k]))
      return pending('Vérifier les références de la fiche avant de corriger les coordonnées.');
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
  if(!contact&&!identity&&op.type==='Annulation'&&b&&a&&b.actif===a.actif&&b.statut===a.statut&&b.situation===a.situation){
    return pending('Coordonnées privées non diffusées. Vérifier la fiche dans cette liste si nécessaire.');
  }
  if((!identity&&!contact&&!admission&&!['Changement de rang','Mutation','Démission','Décès','Réintégration','Annulation','Synchronisation','Confirmation'].includes(op.type))||
      !b||!a||a.ambiguous||b.ambiguous||!regNorm_(a.nom)||!regNorm_(a.prenom)||typeof a.actif!=='boolean'||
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
    const mayAdd=sync||admission||op.type==='Confirmation'||op.type==='Réintégration';
    const missing=(mayAdd?available:fields).filter(([,i,label])=>header[i]!==label);
    if(missing.length)return pending('Colonnes absentes ou déplacées ('+missing.map(v=>v[2]).join(', ')+'). Vérifier la structure.');
    let mark=regAnnualMark_(a,dg);
    const linked=new Set(),other=new Set();
    if(mark&&rows.length){
      const notes=sheet.getRange(first+1,names[0]+1,rows.length,1);
      if(typeof notes.getNotes!=='function')mark='';
      else notes.getNotes().forEach(([note],i)=>{
        if(note===mark)linked.add(i);
        else if(note.startsWith('Liaison registre · '))other.add(i);
      });
    }
    if(contact)return regAnnualContacts_({a,b,dg,usual,fields,rows,header,first,last,sheet,columns,names,mail,city,state,role,dryRun,linked,other});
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
      if(linked.has(i)||current===key||reversed===key||usual.includes(current)||usual.includes(reversed)||(identity&&(current===previous||reversed===previous))||
         (link&&r[12].trim()===link)||(email&&r[mail].trim().toLowerCase()===email))matches.push(i);
    });
    if(usual.length){
      const linked=matches.length===1&&rows[matches[0]][mail].trim().toLowerCase();
      if(!linked||!regDgMailMatches_(b,linked)||rows.some((r,i)=>i!==matches[0]&&r[mail].trim().toLowerCase()===linked))
        return pending('Identité DG absente ou ambiguë après fusion. Vérifier le nom complet et l’adresse e-mail.');
      email=linked;
    }
    if(identity&&!matches.length)return done('Aucune fiche correspondante dans cette liste. Aucune création.');
    // Une coupure après la pose de la note peut laisser la ligne vide.
    // Seule cette même ligne peut alors être reprise, après un nouvel accord.
    const reserved=matches.length===1&&linked.has(matches[0])&&!rows[matches[0]].some(Boolean)?first+1+matches[0]:0;
    if((!matches.length||reserved)&&targetActive&&mayAdd)
      return regAnnualInsert_({a,b,dg,op,book,sheet,first,last,header,rows,columns,names,mark,dryRun,reserved});
    if(!matches.length)return targetActive?pending('Fiche absente. Ajout à valider dans la liste partagée.'):done('Déjà absent de la liste.');
    const index=matches[0],r=rows[index];
    const current=regName_(r[names[0]],r[names[1]]),place=regNorm_(r[city]);
    const archivedElsewhere=identity&&!a.actif&&place&&place===regNorm_(a.cayenne);
    const storedId=dg?'':r[12].trim();
    if(matches.length!==1||other.has(index)||(current!==key&&!(identity&&current===previous))||
       (link&&storedId!==link&&(storedId||!linked.has(index)))||(place!=='PARIS'&&!archivedElsewhere)){
      return pending('Correspondance ambiguë. Vérifier l’identité et le rattachement à Paris.');
    }
    if(admission&&!linked.has(index))return pending('Fiche déjà présente. Vérifier les doublons avant toute admission.');
    const gaps=sync?regAnnualGaps_(a,r,available,targetActive):'';
    const report=message=>gaps?{ok:true,incomplete:true,message:message+gaps}:done(message);
    if(email&&r[mail].trim()&&r[mail].trim().toLowerCase()!==email){
      const phone=regAnnualValue_('telephone',a.telephone);
      const proven=linked.has(index)||link&&storedId===link||
        (phone&&regAnnualValue_('telephone',r[mail-1])===phone&&
          !rows.some((v,i)=>i!==index&&regAnnualValue_('telephone',v[mail-1])===phone));
      if(!sync||!proven)return pending('E-mail différent. Vérifier l’identité avant toute mise à jour.'+gaps);
    }
    if(identity){
      // Une ressemblance de nom seule ne suffit pas pour une liste partagée.
      // Une ligne créée par le registre est reconnue par sa liaison technique.
      if(usual.length&&a.prenom!==b.prenom&&![b.prenom,a.prenom].includes(r[names[1]].trim()))
        return pending('Les prénoms de la DG ont changé. Vérifier la fiche avant de les remplacer.');
      const emailMatch=/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&r[mail].trim().toLowerCase()===email;
      const stored=dg?'':r[12].trim();
      if((!link&&!emailMatch&&!linked.has(index))||(stored&&(!/^[1-9]\d{0,8}$/.test(stored)||rows.some((v,i)=>i!==index&&v[12].trim()===stored))))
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
    if(admission)return active&&existingRole===target?
      done('Fiche déjà ajoutée. Aucune nouvelle publication.'):pending('La fiche a changé depuis l’admission. Vérifier le rang et la situation.');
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
    if(!changed.length&&(!dg||sync||linked.has(index)&&mayAdd))return report('État demandé déjà appliqué.');

    // Relire la ligne juste avant la mutation, sans réécrire les colonnes
    // voisines, les formules de facturation ou les références historiques.
    const row=first+1+index,source=sheet.getRange(row,1,1,columns);
    const formulas=source.getFormulas()[0];
    if(sheet.getLastRow()!==last||names.concat([mail,city],dg?[]:[12],changed).some(i=>formulas[i])||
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
    if(!changed.length&&!updateStamp)return report(preserved?'État conforme. Lien historique préservé.':'Déjà à jour.');
    const detail=preserved?' Lien historique conservé, date dans le registre.':'';
    if(dryRun!==false)return report('Mise à jour prévue sur la fiche existante.'+detail);
    // Les deux champs sont contigus dans chacun des deux modèles.
    if(changed.length)sheet.getRange(row,changed[0]+1,1,changed.length).setValues([changed.map(i=>patch[i])]);
    if(updateStamp){
      cell.setNote(marker);
      sheet.getRange(row,10,1,2).setValues([[label,stamp]]);
    }
    SpreadsheetApp.flush();
    if(changed.some(i=>source.getDisplayValues()[0][i]!==String(patch[i])))
      return pending('Rang ou activité non confirmé après écriture. Vérifier la ligne.'+gaps);
    return report((targetActive?'Rang et activité à jour.':'Sortie prise en compte, ligne conservée.')+detail);
  }catch(_){
    return pending('Mise à jour non confirmée. Vérifier les droits et la ligne avant de relancer.');
  }
}
