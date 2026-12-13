/** Invitations privées à usage unique et mots de passe personnels des Bureaux. */
function bureauInvitationProperty_(key){return 'uc.bureau.invitation.'+accessHash_(clean_(key));}
function bureauInvitationIndex_(hash){return 'uc.bureau.invitation.token.'+hash;}
function bureauPasswordProperty_(key){return 'uc.bureau.password.'+accessHash_(clean_(key));}
function bureauEnrollmentProperty_(key){return 'uc.bureau.enrolled.'+accessHash_(clean_(key));}
function bureauNormalizeEmail_(value){return String(value==null?'':value).trim().toLowerCase();}
function bureauIsEnrolled_(key){
  const props=PropertiesService.getScriptProperties();
  return props.getProperty(bureauEnrollmentProperty_(key))==='1'||!!props.getProperty(bureauPasswordProperty_(key));
}
function bureauPasswordRecord_(key){
  const raw=PropertiesService.getScriptProperties().getProperty(bureauPasswordProperty_(key));
  if(!raw)return null;
  try{
    const record=JSON.parse(raw);
    if(record&&record.v===1&&record.algo==='PBKDF2-SHA256'&&record.iterations===600000&&
      /^[a-f0-9]{64}$/.test(record.salt||'')&&/^[a-f0-9]{64}$/.test(record.hash||'')&&
      typeof record.revision==='string'&&record.revision&&typeof record.email==='string'&&
      record.email===bureauNormalizeEmail_(record.email))return record;
  }catch(_){}
  return null;
}
function bureauUniqueEmailMember_(email,members){
  const address=bureauNormalizeEmail_(email);
  if(!address||address.length>254||!mailAddressValid_(address))return null;
  const matches=(members||getRowsAsObjects_(UC_APP.sheets.membres)).filter(function(member){
    return member.Nom&&member.Prenom&&isActive_(member.Actif)&&bureauNormalizeEmail_(member.Email)===address;
  });
  return matches.length===1?matches[0]:null;
}
function bureauPasswordUsable_(member,members){
  const key=memberKey_(member),record=bureauPasswordRecord_(key);
  if(!record||!isActive_(member.Actif)||record.email!==bureauNormalizeEmail_(member.Email))return false;
  const unique=bureauUniqueEmailMember_(member.Email,members);
  return !!unique&&memberKey_(unique)===key;
}
function bureauMemberAccessForBureau_(member){return !bureauIsEnrolled_(memberKey_(member))&&bureauMemberCredentialAvailable_(member);}
function bureauValidatePassword_(value){
  const password=String(value==null?'':value),length=Array.from(password).length;
  if(length<15||length>128)throw new Error('Choisissez un mot de passe de 15 à 128 caractères, par exemple une phrase personnelle.');
  if(/^\s|\s$/.test(password)||/\p{Cc}/u.test(password))throw new Error('Le mot de passe ne doit pas contenir de caractère de contrôle ni commencer ou finir par un espace.');
  if(/^(.)\1+$/u.test(password)||/^(.{1,8})\1{2,}$/u.test(password)||
     /^(?:0123456789|1234567890|abcdefghij|azertyuiop|qwertyuiop)/i.test(password)||
     /^(?:motdepasse|password|bienvenue|cayenne|compagnon)(?:[\W_\d]*)$/i.test(password))
    throw new Error('Ce mot de passe est trop prévisible. Choisissez une phrase personnelle.');
  return password;
}
function bureauInvitationError_(){return new Error('Invitation invalide ou expirée. Demandez un nouveau lien à un administrateur.');}
function bureauInvitationHash_(raw){
  const value=String(raw==null?'':raw).trim().toLowerCase();
  return /^[a-f0-9]{64}$/.test(value)?accessHash_('UC_BUREAU_INVITATION_V1:'+value):'';
}
function bureauInvitationRecord_(key){
  const raw=PropertiesService.getScriptProperties().getProperty(bureauInvitationProperty_(key));
  if(!raw)return null;
  try{
    const record=JSON.parse(raw);
    if(record&&record.v===1&&record.key===key&&typeof record.id==='string'&&typeof record.revision==='string'&&
       ['pending','sending','sent','failed','cancelled','used'].includes(record.state)&&typeof record.at==='number'&&typeof record.expiresAt==='number'&&
       typeof record.address==='string'&&typeof record.hash==='string')return record;
  }catch(_){}
  return null;
}
function bureauGrantFingerprint_(key){
  const bureau=bureauProfileGrant_(key),youth=youthGrant_(key),modules={};
  Object.keys(bureau.modules).sort().forEach(function(id){modules[id]=bureau.modules[id];});
  return accessHash_(JSON.stringify([bureau.enabled,bureau.administrator,modules,youth.enabled,youth.rights.slice().sort()]));
}
function bureauCredentialFingerprint_(member){
  const key=memberKey_(member),password=bureauPasswordRecord_(key),code=bureauPersonalCodeRecord_(key);
  return accessHash_(JSON.stringify([password?password.revision:'',code?code.revision:'',memberCodeHash_(member),bureauIsEnrolled_(key)]));
}
function bureauInvitationMatchesMember_(record,member,members){
  if(!record||!member||!isActive_(member.Actif)||record.key!==memberKey_(member))return false;
  const address=bureauNormalizeEmail_(member.Email),unique=bureauUniqueEmailMember_(address,members);
  return !!unique&&memberKey_(unique)===record.key&&address===record.address&&bureauMemberHasPrivilegedAccess_(record.key)&&
    record.grants===bureauGrantFingerprint_(record.key)&&record.credentials===bureauCredentialFingerprint_(member);
}
function bureauInvitationView_(member,members){
  const record=bureauInvitationRecord_(memberKey_(member));
  if(!record)return {state:'none',at:'',expiresAt:'',address:''};
  let state=record.state;
  if(['pending','sending','sent'].includes(state)){
    if(record.expiresAt<=Date.now())state='expired';
    else if(!bureauInvitationMatchesMember_(record,member,members))state='cancelled';
  }
  return {state:state,at:new Date(record.at).toISOString(),expiresAt:record.expiresAt?new Date(record.expiresAt).toISOString():'',address:record.address};
}
function bureauCancelInvitationForMember_(key,state){
  const props=PropertiesService.getScriptProperties(),record=bureauInvitationRecord_(key);
  if(!record)return;
  if(record.hash){try{props.deleteProperty(bureauInvitationIndex_(record.hash));}catch(_){}}
  if(record.state==='used')return;
  record.state=state==='failed'?'failed':'cancelled';record.revision=Utilities.getUuid();
  props.setProperty(bureauInvitationProperty_(key),JSON.stringify(record));
}
function bureauInvitationUrls_(){
  const urls=getAppUrls_(),base=clean_(urls&&urls.publicUrl).split(/[?#]/)[0],expected=clean_(UC_APP.defaults.webAppUrl).split(/[?#]/)[0];
  if(!/^https:\/\/script\.google\.com\/macros\/s\/AKfy[A-Za-z0-9_-]+\/exec$/.test(base)||base!==expected)
    throw new Error('Le lien officiel de l’application doit être vérifié avant d’envoyer une invitation.');
  return {base:base,adminUrl:base+'?page=admin',youthUrl:base+'?page=jeunes',activationUrl:base+'?page=activation-bureau'};
}
function bureauInvitationFailure_(key,address,message){
  bureauCancelInvitationForMember_(key,'failed');
  const props=PropertiesService.getScriptProperties(),now=Date.now();
  props.setProperty(bureauInvitationProperty_(key),JSON.stringify({v:1,key:key,id:Utilities.getUuid(),revision:Utilities.getUuid(),state:'failed',at:now,expiresAt:0,address:address||'',hash:''}));
  return {state:'failed',message:message};
}
function bureauPrepareInvitation_(member){
  const key=memberKey_(member),address=bureauNormalizeEmail_(member.Email),old=bureauInvitationRecord_(key),now=Date.now();
  if(old&&now-old.at<60000)return {outcome:{state:'skipped',message:'Attendez une minute entre deux demandes d’invitation pour cette personne.'}};
  if(!isActive_(member.Actif)||!bureauMemberHasPrivilegedAccess_(key))return {outcome:{state:'skipped',message:'Aucun accès Bureau actif : aucune invitation n’a été envoyée.'}};
  const unique=bureauUniqueEmailMember_(address);
  if(!unique||memberKey_(unique)!==key)return {outcome:bureauInvitationFailure_(key,address,'Invitation non envoyée : vérifiez une adresse e-mail valide, unique et appartenant à ce membre actif.')};
  let urls;
  try{urls=bureauInvitationUrls_();}catch(_){return {outcome:bureauInvitationFailure_(key,address,'Invitation non envoyée : le lien officiel de l’application doit être vérifié.')};}
  const props=PropertiesService.getScriptProperties();let raw,hash;
  do{raw=(Utilities.getUuid().replace(/-/g,'')+Utilities.getUuid().replace(/-/g,'')).toLowerCase();hash=bureauInvitationHash_(raw);}while(props.getProperty(bureauInvitationIndex_(hash)));
  const record={v:1,key:key,id:Utilities.getUuid(),revision:Utilities.getUuid(),hash:hash,state:'pending',address:address,
    grants:bureauGrantFingerprint_(key),credentials:bureauCredentialFingerprint_(member),at:now,expiresAt:now+72*60*60*1000};
  props.setProperty(bureauInvitationIndex_(hash),key);
  props.setProperty(bureauInvitationProperty_(key),JSON.stringify(record));
  if(old&&old.hash){try{props.deleteProperty(bureauInvitationIndex_(old.hash));}catch(_){}}
  return {key:key,id:record.id,raw:raw,urls:urls};
}
function bureauInvitationEscape_(value){return String(value==null?'':value).replace(/[&<>"']/g,function(char){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char];});}
function bureauDeliverInvitation_(prepared){
  if(!prepared)return {state:'skipped',message:'Aucune invitation demandée.'};
  if(prepared.outcome)return prepared.outcome;
  let mail;
  const ready=accessLocked_(function(){
    const record=bureauInvitationRecord_(prepared.key);let member;
    try{member=bureauFindMember_(prepared.key);}catch(_){return false;}
    if(!record||record.id!==prepared.id||record.state!=='pending'||record.expiresAt<=Date.now()||!bureauInvitationMatchesMember_(record,member))return false;
    record.state='sending';record.revision=Utilities.getUuid();
    PropertiesService.getScriptProperties().setProperty(bureauInvitationProperty_(prepared.key),JSON.stringify(record));
    const link=prepared.urls.activationUrl+'#invite='+prepared.raw,name=clean_(member.Prenom);
    const body=['Bonjour '+name+',','','Un administrateur de la Cayenne de Paris vous a attribué un accès personnel aux Bureaux.',
      'Choisissez votre mot de passe personnel en ouvrant ce lien :',link,'',
      'Ce lien est personnel, utilisable une seule fois et valable pendant 72 heures.',
      'Si vous avez déjà un mot de passe Bureau, il reste utilisable jusqu’à la validation du nouveau.',
      'Votre mot de passe de l’espace membres reste inchangé.','',
      'Si vous n’attendiez pas cette invitation, contactez le Bureau de la Cayenne.','','Cayenne de Paris — Union Compagnonnique'].join('\n');
    mail={to:record.address,subject:'Cayenne de Paris : créer votre accès personnel aux Bureaux',name:'Cayenne de Paris',body:body,
      htmlBody:'<p>Bonjour '+bureauInvitationEscape_(name)+',</p><p>Un administrateur de la Cayenne de Paris vous a attribué un accès personnel aux Bureaux.</p><p><a href="'+bureauInvitationEscape_(link)+'" style="display:inline-block;background:#7a1f2b;color:#fff;padding:14px 20px;text-decoration:none;border-radius:8px">Créer mon accès personnel</a></p><p>Ce lien est personnel, utilisable une seule fois et valable <strong>72 heures</strong>.</p><p>Votre mot de passe Bureau actuel reste utilisable jusqu’à la validation du nouveau. Votre mot de passe de l’espace membres reste inchangé.</p><p>Si vous n’attendiez pas cette invitation, contactez le Bureau de la Cayenne.</p><p>Cayenne de Paris — Union Compagnonnique</p>'};
    return true;
  });
  if(!ready)return {state:'skipped',message:'L’accès a changé avant l’envoi. Actualisez le profil puis renvoyez une invitation si nécessaire.'};
  let accepted=false,quota=false;
  try{
    quota=MailApp.getRemainingDailyQuota()<1;
    if(!quota){MailApp.sendEmail(mail);accepted=true;}
  }catch(_){accepted=false;}
  // Ne jamais inclure l'objet mail ou une erreur du fournisseur dans un retour/journal.
  return accessLocked_(function(){
    const props=PropertiesService.getScriptProperties(),record=bureauInvitationRecord_(prepared.key);let member;
    try{member=bureauFindMember_(prepared.key);}catch(_){}
    if(!record||record.id!==prepared.id||record.state==='used')return {state:accepted?'sent':'failed',message:accepted?'Invitation acceptée par le service de messagerie.':'L’envoi n’a pas pu être confirmé. Actualisez le profil.'};
    if(record.state!=='sending'||!bureauInvitationMatchesMember_(record,member)){
      bureauCancelInvitationForMember_(prepared.key);
      return {state:'failed',message:'Les droits ou les coordonnées ont changé pendant l’envoi. Le lien a été annulé.'};
    }
    record.state=accepted?'sent':'failed';record.revision=Utilities.getUuid();
    props.setProperty(bureauInvitationProperty_(prepared.key),JSON.stringify(record));
    if(!accepted&&record.hash){try{props.deleteProperty(bureauInvitationIndex_(record.hash));}catch(_){}}
    return {state:accepted?'sent':'failed',message:accepted?'Invitation acceptée par le service de messagerie. Sa réception reste à vérifier par le destinataire.':quota?'Invitation non envoyée : le quota de messagerie Google est atteint. Réessayez plus tard.':'L’envoi n’a pas pu être confirmé. Le lien est annulé ; les accès existants sont conservés.'};
  });
}
function sendBureauAccessInvitation(key,version,token){
  const work=accessLocked_(function(){assertAdmin_(token);ensureAuditSchema_();const member=bureauFindMember_(clean_(key));bureauRequireProfileVersion_(member,version);return bureauPrepareInvitation_(member);});
  const invitation=bureauDeliverInvitation_(work);
  return accessLocked_(function(){const member=bureauFindMember_(clean_(key));return {ok:true,profile:bureauProfileView_(member),message:invitation.message,invitation:invitation};});
}
function cancelBureauAccessInvitation(key,version,token){
  return accessLocked_(function(){assertAdmin_(token);ensureAuditSchema_();key=clean_(key);const member=bureauFindMember_(key);bureauRequireProfileVersion_(member,version);bureauCancelInvitationForMember_(key);
    return {ok:true,profile:bureauProfileView_(member),message:'Invitation annulée. Les accès personnels déjà créés restent inchangés.',invitation:{state:'skipped',message:'Invitation annulée.'}};
  });
}
function bureauRequireInvitation_(raw,email){
  const hash=bureauInvitationHash_(raw),props=PropertiesService.getScriptProperties();
  if(!hash)throw bureauInvitationError_();
  const key=props.getProperty(bureauInvitationIndex_(hash)),record=key?bureauInvitationRecord_(key):null;
  if(!record||record.hash!==hash||!['sending','sent'].includes(record.state)||record.expiresAt<=Date.now())throw bureauInvitationError_();
  let member;try{member=bureauFindMember_(key);}catch(_){throw bureauInvitationError_();}
  if(!bureauInvitationMatchesMember_(record,member)||(email!=null&&bureauNormalizeEmail_(email)!==record.address))throw bureauInvitationError_();
  return {member:member,record:record,key:key,hash:hash};
}
function getBureauInvitationInfo(rawToken){
  const invitation=bureauRequireInvitation_(rawToken),record=invitation.record,member=invitation.member;
  const address=record.address,at=address.indexOf('@'),local=address.slice(0,at),hint=local.slice(0,Math.min(2,local.length))+'***'+address.slice(at);
  return {ok:true,prenom:clean_(member.Prenom),expiresAt:new Date(record.expiresAt).toISOString(),bureauEnabled:bureauProfileGrant_(invitation.key).enabled,youthEnabled:youthGrant_(invitation.key).enabled,emailHint:hint};
}
function bureauReservePasswordAttempt_(purpose,identifier){
  const props=PropertiesService.getScriptProperties(),now=Date.now(),prefix='uc.bureau.password.rate.';
  const entries=props.getProperties();
  Object.keys(entries).filter(function(key){return key.indexOf(prefix)===0;}).forEach(function(key){
    try{const item=JSON.parse(entries[key]);if(!item||item.until<=now)props.deleteProperty(key);}catch(_){props.deleteProperty(key);}
  });
  const keys=[prefix+purpose+'.global',prefix+purpose+'.'+accessHash_(String(identifier))],limits=[100,8],updates={};
  keys.forEach(function(key,index){
    let budget;try{budget=JSON.parse(props.getProperty(key)||'null');}catch(_){}
    if(!budget||budget.until<=now)budget={until:now+600000,attempts:0};
    if(budget.attempts>=limits[index])throw new Error('Connexion momentanément limitée. Réessayez dans quelques minutes.');
    budget.attempts++;updates[key]=JSON.stringify(budget);
  });
  props.setProperties(updates);
}
function completeBureauInvitation(rawToken,email,newPassword,confirmation){
  const password=bureauValidatePassword_(newPassword);
  if(password!==String(confirmation==null?'':confirmation))throw new Error('Les deux mots de passe ne correspondent pas.');
  const snapshot=accessLocked_(function(){
    const invitation=bureauRequireInvitation_(rawToken,email);bureauReservePasswordAttempt_('activation',invitation.hash);
    return {key:invitation.key,id:invitation.record.id};
  });
  const salt=(Utilities.getUuid().replace(/-/g,'')+Utilities.getUuid().replace(/-/g,'')).toLowerCase();
  const hash=bureauPasswordDerive_(password,salt,600000);
  return accessLocked_(function(){
    const current=bureauRequireInvitation_(rawToken,email);
    if(current.key!==snapshot.key||current.record.id!==snapshot.id)throw bureauInvitationError_();
    const urls=bureauInvitationUrls_(),props=PropertiesService.getScriptProperties(),key=current.key,oldCode=bureauPersonalCodeRecord_(key);
    const passwordRecord={v:1,algo:'PBKDF2-SHA256',iterations:600000,salt:salt,hash:hash,revision:Utilities.getUuid(),email:current.record.address};
    const used=Object.assign({},current.record,{state:'used',revision:Utilities.getUuid()}),updates={};
    updates[bureauPasswordProperty_(key)]=JSON.stringify(passwordRecord);
    updates[bureauEnrollmentProperty_(key)]='1';
    updates[bureauInvitationProperty_(key)]=JSON.stringify(used);
    updates[bureauInvitationIndex_(current.hash)]='';
    updates[bureauPersonalCodeProperty_(key)]='';
    if(oldCode)updates[bureauPersonalCodeIndex_(oldCode.h)]='';
    // Une seule écriture de propriétés sous verrou lie activation et consommation du lien.
    props.setProperties(updates);
    return {ok:true,message:'Votre mot de passe personnel Bureau est enregistré. Connectez-vous avec votre adresse e-mail et ce mot de passe.',
      bureauEnabled:bureauProfileGrant_(key).enabled,youthEnabled:youthGrant_(key).enabled,adminUrl:urls.adminUrl,youthUrl:urls.youthUrl};
  });
}
function bureauPasswordLogin_(role,email,password){
  const invalid='Adresse e-mail ou mot de passe incorrect, ou accès Bureau non autorisé.';
  const address=bureauNormalizeEmail_(email),value=String(password==null?'':password);
  const snapshot=accessLocked_(function(){
    bureauReservePasswordAttempt_('login-'+role,address.length<=254?address:'invalid');
    const member=bureauUniqueEmailMember_(address),record=member?bureauPasswordRecord_(memberKey_(member)):null;
    return member&&record&&record.email===address?{key:memberKey_(member),record:record}:null;
  });
  if(!value||Array.from(value).length>128)throw new Error(invalid);
  let actual;
  try{actual=bureauPasswordDerive_(value,snapshot?snapshot.record.salt:'0000000000000000000000000000000000000000000000000000000000000000',600000);}catch(_){throw new Error(invalid);}
  const matches=bureauPasswordEqual_(actual,snapshot?snapshot.record.hash:'0000000000000000000000000000000000000000000000000000000000000000');
  return accessLocked_(function(){
    if(!snapshot||!matches)throw new Error(invalid);
    const member=bureauUniqueEmailMember_(address),key=member?memberKey_(member):'',record=key?bureauPasswordRecord_(key):null;
    if(!member||key!==snapshot.key||!record||record.revision!==snapshot.record.revision||record.email!==address)throw new Error(invalid);
    const grant=role==='bureau'?bureauProfileGrant_(key):youthGrant_(key);
    if(!grant.enabled)throw new Error(invalid);
    const session={role:role,key:key,version:record.revision,credentialKind:'bureau-password',personal:true,test:false,shared:false};
    const token=createAccessSession_(session);
    return role==='bureau'?Object.assign({token:token},getBureauSessionInfo(token)):
      {token:token,shared:false,actor:clean_(member.Prenom+' '+member.Nom),rights:grant.rights,profile:memberProfile_(member)};
  });
}
function loginBureauWithPassword(email,password){return bureauPasswordLogin_('bureau',email,password);}
function loginYouthBureauWithPassword(email,password){return bureauPasswordLogin_('youth',email,password);}
