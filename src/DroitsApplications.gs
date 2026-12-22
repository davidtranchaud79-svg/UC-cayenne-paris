/** Le registre privé contient uniquement des décisions nominatives, sans identifiant de session. */
function droitsTable_(){
  const registre=integrationRegistry_().getParent();
  if(registre.getId()===getSpreadsheet_().getId())throw new Error('Le registre privé des applications est indisponible.');
  const feuille=registre.getSheetByName('ACCES_APPLICATIONS');
  if(!feuille || feuille.getSheetId()!==724318922 || feuille.getRange(1,1,1,4).getValues()[0].join('|')!=="Identifiant membre (empreinte)|Compte Google|Autorisations des applications|Enregistré le (UTC)")
    throw new Error('Le registre privé des autorisations doit être vérifié.');
  return feuille;
}

function droitsListe_(bureau,jeunesse){
  const flags={};
  bureauModuleCatalog_().filter(m=>m.external).forEach(m=>{
    flags[m.id]=!!(bureau.enabled && (bureau.administrator || bureau.modules[m.id]==='open'));
  });
  if(jeunesse.enabled && jeunesse.rights.includes('caisse_jeunes'))flags.caisse_jeunes=true;
  return flags;
}

// L'identité provient de la fiche du membre. Aucun e-mail transmis par le navigateur ne fait foi.
function droitsPreparer_(key,member,mode,session){
  if((mode==='profil'||mode==='jeunesse')&&(!session||session.personal!==true||session.test===true||session.administrator!==true))
    throw new Error('Enregistrez les droits depuis votre compte administrateur personnel.');
  const sheet=droitsTable_(), count=sheet.getLastRow(), id=accessHash_('droits-v1:'+key);
  const rows=count>1?sheet.getRange(2,1,count-1,4).getValues():[];
  const hits=rows.map((r,i)=>({r:r,i:i})).filter(o=>o.r[0]===id);
  if(hits.length>1)throw new Error('Profil en double dans le registre des accès.');
  const prev=hits.length?hits[0].r:null;
  if((mode==='retrait'||mode==='sortieJeunes')&&!prev)return function(){};
  const addr=member?bureauNormalizeEmail_(member.Email):'';
  const email=mode==='retrait'||mode==='sortieJeunes'?prev[1]:addr;
  if(!email){
    if(mode==='retrait'||mode==='sortieJeunes')return function(){};
    throw new Error('Renseignez l’adresse Google de la personne avant de donner des droits.');
  }
  if(mode==='profil'||mode==='jeunesse'){
    const unique=bureauUniqueEmailMember_(email);
    if(!addr || !unique || memberKey_(unique)!==key || /^[=+@-]/.test(email))
      throw new Error('Vérifiez que l’adresse Google du membre est valide et unique dans Présences.');
    if(rows.some(r=>r[0]!==id && r[1]===email))
      throw new Error('Cette adresse correspond déjà à un autre profil. Vérifiez le registre.');
    if(prev&&prev[1]!==email)throw new Error('L’adresse Google a changé. Faites vérifier l’ancien compte avant de lui substituer le nouveau.');
  }
  const line=prev?hits[0].i+2:count+1;
  return function(){
    let rights=droitsListe_(bureauProfileGrant_(key),youthGrant_(key));
    if(mode==='retrait')Object.keys(rights).forEach(k=>rights[k]=false);
    if(mode==='jeunesse'||mode==='sortieJeunes'){
      const subset=prev?JSON.parse(prev[2]):{};
      if(mode==='sortieJeunes' && !Object.prototype.hasOwnProperty.call(subset,'caisse_jeunes'))return;
      subset.caisse_jeunes=rights.caisse_jeunes;
      rights=subset;
    }
    const target=sheet.getRange(line,1,1,4);
    const values=[id,email,JSON.stringify(rights),new Date().toISOString()];
    try{
      target.setValues([values]);SpreadsheetApp.flush();
      if(target.getValues()[0].slice(0,3).join('|')!==values.slice(0,3).join('|'))throw new Error('Échec du contrôle.');
    }catch(error){
      try{if(prev)target.setValues([prev]);else target.clearContent();SpreadsheetApp.flush();}catch(e){throw new Error('Synchronisation incertaine. Contrôlez le registre privé avant de poursuivre.');}
      throw new Error('Les droits des applications n’ont pas été enregistrés. Vérifiez le registre privé.');
    }
  };
}

function droitsEnregistrer_(key,member,mode,session,action){
  const commit=droitsPreparer_(key,member,mode,session);
  const props=PropertiesService.getScriptProperties();
  const before=[bureauProfileProperty_(key),youthGrantKey_(key)].map(k=>[k,props.getProperty(k)]);
  try{
    const result=action();
    commit();
    return result;
  }catch(error){
    before.forEach(([k,v])=>{if(v===null)props.deleteProperty(k);else props.setProperty(k,v);});
    throw error;
  }
}
function droitsRetirer_(key){droitsPreparer_(key,null,'retrait',null)();}

function passageReservations_(session,verification){
  if(session.personal!==true || session.test || !session.key)return '';
  return accessLocked_(function(){
    const table=droitsTable_(), count=table.getLastRow(), id=accessHash_('droits-v1:'+session.key);
    if(count<2)return '';
    const records=table.getRange(2,1,count-1,4).getValues().filter(r=>r[0]===id);
    if(!records.length)return '';
    if(records.length!==1)throw Error('Profil à vérifier.');
    const row=records[0],flags=JSON.parse(row[2]);
    if(!Object.prototype.hasOwnProperty.call(flags,'reservations'))return '';
    if(flags.reservations!==true || bureauNormalizeEmail_(bureauFindMember_(session.key).Email)!==row[1])
      throw Error('Accès aux réservations non autorisé.');
    if(verification===true)return true;
    const log=table.getParent().getSheetByName('PASSAGES_BUREAU');
    if(!log||log.getSheetId()!==1648287352||log.getRange(1,1,1,5).getValues()[0].join('|')!=='Empreinte du passage|Application|Profil|Expiration (ms)|Version des droits')throw Error('Registre des passages indisponible.');
    const now=Date.now(), n=log.getLastRow()-1;
    const free=n?log.getRange(2,4,n,1).getValues().findIndex(r=>Number(r[0])<=now):-1;
    const target=2+(free<0?n:free);
    if(target>301)throw Error('Trop de demandes simultanées. Réessayez dans une minute.');
    const ticket=(Utilities.getUuid()+Utilities.getUuid()).replace(/-/g,'');
    const version=accessHash_(JSON.stringify(row));
    log.getRange(target,1,1,5).setValues([[accessHash_(ticket),'reservations',id,now+90000,version]]);
    SpreadsheetApp.flush();
    return ticket;
  });
}
