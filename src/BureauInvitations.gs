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
  // Les changements de droits/coordonnées doivent aussi annuler un lien de récupération,
  // même quand aucune invitation administrateur n'existe (ou qu'elle a déjà été utilisée).
  bureauCancelPasswordResetForMember_(key);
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
    Object.assign(updates,bureauPasswordResetCancellationUpdates_(key));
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

/** Récupération libre-service : distincte d'une invitation créée par un administrateur. */
function bureauPasswordResetProperty_(key){return 'uc.bureau.password-reset.member.'+accessHash_(clean_(key));}
function bureauPasswordResetIndex_(hash){return 'uc.bureau.password-reset.token.'+hash;}
function bureauPasswordResetHash_(raw){
  const value=typeof raw==='string'?raw.trim().toLowerCase():'';
  return /^[a-f0-9]{64}$/.test(value)?accessHash_('UC_BUREAU_PASSWORD_RESET_V1:'+value):'';
}
function bureauPasswordResetError_(){return new Error('Lien de récupération invalide ou expiré. Demandez un nouveau lien depuis « Mot de passe oublié ? ».');}
function bureauPasswordResetRecord_(key){
  const raw=PropertiesService.getScriptProperties().getProperty(bureauPasswordResetProperty_(key));
  if(!raw)return null;
  try{
    const record=JSON.parse(raw);
    if(record&&record.v===1&&record.key===key&&typeof record.id==='string'&&record.id&&typeof record.revision==='string'&&record.revision&&
      ['pending','sending','sent','failed','cancelled','used'].includes(record.state)&&
      Number.isFinite(record.at)&&Number.isFinite(record.expiresAt)&&record.expiresAt>record.at&&
      typeof record.address==='string'&&record.address===bureauNormalizeEmail_(record.address)&&
      /^[a-f0-9]{64}$/.test(record.hash||'')&&/^[a-f0-9]{64}$/.test(record.grants||'')&&/^[a-f0-9]{64}$/.test(record.credentials||''))return record;
  }catch(_){}
  return null;
}
function bureauPasswordResetCancellationUpdates_(key,state){
  const record=bureauPasswordResetRecord_(key),updates={};
  if(!record)return updates;
  updates[bureauPasswordResetIndex_(record.hash)]='';
  if(record.state!=='used'){
    record.state=state==='failed'?'failed':'cancelled';record.revision=Utilities.getUuid();
    updates[bureauPasswordResetProperty_(key)]=JSON.stringify(record);
  }
  return updates;
}
function bureauCancelPasswordResetForMember_(key,state){
  const updates=bureauPasswordResetCancellationUpdates_(key,state);
  if(Object.keys(updates).length)PropertiesService.getScriptProperties().setProperties(updates);
}
function bureauPasswordResetMatchesMember_(record,member,members){
  return !!member&&bureauIsEnrolled_(memberKey_(member))&&bureauPasswordUsable_(member,members)&&
    bureauInvitationMatchesMember_(record,member,members);
}
function bureauReservePasswordResetRequest_(address){
  const props=PropertiesService.getScriptProperties(),now=Date.now(),prefix='uc.bureau.password-reset.rate.',entries=props.getProperties();
  Object.keys(entries).filter(function(key){return key.indexOf(prefix)===0;}).forEach(function(key){
    try{const item=JSON.parse(entries[key]);if(!item||!Number.isFinite(item.until)||item.until<=now)props.deleteProperty(key);}catch(_){props.deleteProperty(key);}
  });
  function recent(key){
    try{
      const item=JSON.parse(props.getProperty(key)||'null');
      return item&&Array.isArray(item.times)?item.times.filter(function(at){return Number.isFinite(at)&&at>now-3600000&&at<=now;}):[];
    }catch(_){return [];}
  }
  const globalKey=prefix+'global',accountKey=prefix+accessHash_(address||'invalid'),global=recent(globalKey);
  if(global.length>=30)return false;
  global.push(now);
  // Chaque demande, connue ou inconnue, consomme le même budget public avant la recherche.
  props.setProperty(globalKey,JSON.stringify({until:now+3600000,times:global}));
  const account=recent(accountKey);
  if(account.length>=3||(account.length&&now-account[account.length-1]<60000))return false;
  account.push(now);
  props.setProperty(accountKey,JSON.stringify({until:now+3600000,times:account}));
  return true;
}
function bureauPreparePasswordReset_(address){
  if(!bureauReservePasswordResetRequest_(address))return null;
  const members=getRowsAsObjects_(UC_APP.sheets.membres),member=bureauUniqueEmailMember_(address,members);
  if(!member)return null;
  const key=memberKey_(member);
  if(members.filter(function(item){return item.Nom&&item.Prenom&&memberKey_(item)===key;}).length!==1||
    !bureauIsEnrolled_(key)||!bureauPasswordUsable_(member,members)||!bureauMemberHasPrivilegedAccess_(key))return null;
  const urls=bureauInvitationUrls_(),props=PropertiesService.getScriptProperties(),old=bureauPasswordResetRecord_(key);let raw,hash;
  do{raw=(Utilities.getUuid().replace(/-/g,'')+Utilities.getUuid().replace(/-/g,'')).toLowerCase();hash=bureauPasswordResetHash_(raw);}while(props.getProperty(bureauPasswordResetIndex_(hash)));
  const now=Date.now(),record={v:1,key:key,id:Utilities.getUuid(),revision:Utilities.getUuid(),hash:hash,state:'pending',address:address,
    grants:bureauGrantFingerprint_(key),credentials:bureauCredentialFingerprint_(member),at:now,expiresAt:now+30*60*1000},updates={};
  updates[bureauPasswordResetIndex_(hash)]=key;
  updates[bureauPasswordResetProperty_(key)]=JSON.stringify(record);
  props.setProperties(updates);
  if(old&&old.hash){try{props.deleteProperty(bureauPasswordResetIndex_(old.hash));}catch(_){}}
  return {key:key,id:record.id,raw:raw,urls:urls};
}
function bureauDeliverPasswordReset_(prepared){
  if(!prepared)return;
  let mail;
  const ready=accessLocked_(function(){
    const props=PropertiesService.getScriptProperties(),record=bureauPasswordResetRecord_(prepared.key),members=getRowsAsObjects_(UC_APP.sheets.membres);
    const matches=members.filter(function(member){return member.Nom&&member.Prenom&&memberKey_(member)===prepared.key;}),member=matches.length===1?matches[0]:null;
    if(!record||record.id!==prepared.id||record.state!=='pending')return false;
    if(record.expiresAt<=Date.now()||!bureauPasswordResetMatchesMember_(record,member,members)){
      bureauCancelPasswordResetForMember_(prepared.key);return false;
    }
    record.state='sending';record.revision=Utilities.getUuid();
    props.setProperty(bureauPasswordResetProperty_(prepared.key),JSON.stringify(record));
    const link=prepared.urls.base+'?page=mot-de-passe-bureau#reset='+prepared.raw,name=clean_(member.Prenom);
    mail={to:record.address,name:'Cayenne de Paris',subject:'Cayenne de Paris : récupérer votre mot de passe Bureau',
      body:['Bonjour '+name+',','','Une demande de récupération de votre mot de passe Bureau a été effectuée.',
        'Pour choisir un nouveau mot de passe, ouvrez ce lien personnel :',link,'',
        'Ce lien est utilisable une seule fois et valable pendant 30 minutes.',
        'Votre mot de passe Bureau actuel reste utilisable jusqu’à la validation du nouveau. Votre mot de passe de l’espace membres reste inchangé.',
        'Si vous n’êtes pas à l’origine de cette demande, ignorez ce message.','','Cayenne de Paris — Union Compagnonnique'].join('\n'),
      htmlBody:'<p>Bonjour '+bureauInvitationEscape_(name)+',</p><p>Une demande de récupération de votre mot de passe Bureau a été effectuée.</p><p><a href="'+bureauInvitationEscape_(link)+'" style="display:inline-block;background:#7a1f2b;color:#fff;padding:14px 20px;text-decoration:none;border-radius:8px">Choisir un nouveau mot de passe Bureau</a></p><p>Ce lien est personnel, utilisable une seule fois et valable <strong>30 minutes</strong>.</p><p>Votre mot de passe Bureau actuel reste utilisable jusqu’à la validation du nouveau. Votre mot de passe de l’espace membres reste inchangé.</p><p>Si vous n’êtes pas à l’origine de cette demande, ignorez ce message.</p><p>Cayenne de Paris — Union Compagnonnique</p>'};
    return true;
  });
  if(!ready)return;
  let accepted=false;
  try{if(MailApp.getRemainingDailyQuota()>0){MailApp.sendEmail(mail);accepted=true;}}catch(_){}
  // Ni les erreurs du fournisseur ni l'objet contenant le lien ne sont exposés ou journalisés.
  accessLocked_(function(){
    const props=PropertiesService.getScriptProperties(),record=bureauPasswordResetRecord_(prepared.key);
    if(!record||record.id!==prepared.id||record.state==='used')return;
    const members=getRowsAsObjects_(UC_APP.sheets.membres),matches=members.filter(function(member){return member.Nom&&member.Prenom&&memberKey_(member)===prepared.key;});
    const member=matches.length===1?matches[0]:null;
    if(record.state!=='sending'||record.expiresAt<=Date.now()||!bureauPasswordResetMatchesMember_(record,member,members)){
      bureauCancelPasswordResetForMember_(prepared.key);return;
    }
    if(!accepted){bureauCancelPasswordResetForMember_(prepared.key,'failed');return;}
    record.state='sent';record.revision=Utilities.getUuid();
    props.setProperty(bureauPasswordResetProperty_(prepared.key),JSON.stringify(record));
  });
}
function requestBureauPasswordReset(email){
  const started=Date.now();
  try{
    const address=typeof email==='string'&&email.length<=320?bureauNormalizeEmail_(email):'';
    const prepared=accessLocked_(function(){return bureauPreparePasswordReset_(address.length<=254?address:'');});
    bureauDeliverPasswordReset_(prepared);
  }catch(_){}
  // Petit plancher hors verrou ; l'envoi synchrone ne permet pas de promettre un temps constant.
  try{const remaining=750-(Date.now()-started);if(remaining>0)Utilities.sleep(remaining);}catch(_){}
  return {ok:true,message:'Demande prise en compte. Si cette adresse correspond à un accès Bureau actif et qu’un envoi est possible, vous recevrez un lien de récupération. Vérifiez votre boîte de réception et vos courriers indésirables.'};
}
function bureauRequirePasswordReset_(raw,email){
  const hash=bureauPasswordResetHash_(raw),props=PropertiesService.getScriptProperties();
  if(!hash)throw bureauPasswordResetError_();
  const key=props.getProperty(bureauPasswordResetIndex_(hash)),record=key?bureauPasswordResetRecord_(key):null;
  // Un lien ne devient utilisable qu'après le retour accepté du service de messagerie.
  if(!record||record.hash!==hash||record.state!=='sent'||record.expiresAt<=Date.now())throw bureauPasswordResetError_();
  const members=getRowsAsObjects_(UC_APP.sheets.membres),matches=members.filter(function(member){return member.Nom&&member.Prenom&&memberKey_(member)===key;});
  const member=matches.length===1?matches[0]:null;
  if(!bureauPasswordResetMatchesMember_(record,member,members)||(email!=null&&bureauNormalizeEmail_(email)!==record.address))throw bureauPasswordResetError_();
  return {member:member,record:record,key:key,hash:hash};
}
function getBureauPasswordResetInfo(rawToken){
  const reset=bureauRequirePasswordReset_(rawToken),address=reset.record.address,at=address.indexOf('@'),local=address.slice(0,at);
  return {ok:true,prenom:clean_(reset.member.Prenom),expiresAt:new Date(reset.record.expiresAt).toISOString(),
    bureauEnabled:bureauProfileGrant_(reset.key).enabled,youthEnabled:youthGrant_(reset.key).enabled,
    emailHint:local.slice(0,Math.min(2,local.length))+'***'+address.slice(at)};
}
function bureauNotifyPasswordReset_(address,name){
  try{
    if(MailApp.getRemainingDailyQuota()<1)return;
    MailApp.sendEmail({to:address,name:'Cayenne de Paris',subject:'Cayenne de Paris : votre mot de passe Bureau a été modifié',
      body:['Bonjour '+name+',','','Votre mot de passe personnel Bureau vient d’être modifié.',
        'Vos anciennes sessions Bureau et votre ancien code personnel Bureau ont été révoqués. Vos droits et votre mot de passe de l’espace membres restent inchangés.',
        'Si vous n’êtes pas à l’origine de cette modification, contactez sans attendre un administrateur du Bureau de la Cayenne.',
        '','','Cayenne de Paris — Union Compagnonnique'].join('\n')});
  }catch(_){}
}
function completeBureauPasswordReset(rawToken,email,newPassword,confirmation){
  const password=bureauValidatePassword_(newPassword);
  if(password!==String(confirmation==null?'':confirmation))throw new Error('Les deux mots de passe ne correspondent pas.');
  const snapshot=accessLocked_(function(){
    const reset=bureauRequirePasswordReset_(rawToken,email);bureauReservePasswordAttempt_('reset',reset.hash);
    return {key:reset.key,id:reset.record.id};
  });
  const salt=(Utilities.getUuid().replace(/-/g,'')+Utilities.getUuid().replace(/-/g,'')).toLowerCase();
  const hash=bureauPasswordDerive_(password,salt,600000);
  const completed=accessLocked_(function(){
    const current=bureauRequirePasswordReset_(rawToken,email);
    if(current.key!==snapshot.key||current.record.id!==snapshot.id)throw bureauPasswordResetError_();
    const urls=bureauInvitationUrls_(),props=PropertiesService.getScriptProperties(),key=current.key,oldCode=bureauPersonalCodeRecord_(key),updates={};
    updates[bureauPasswordProperty_(key)]=JSON.stringify({v:1,algo:'PBKDF2-SHA256',iterations:600000,salt:salt,hash:hash,revision:Utilities.getUuid(),email:current.record.address});
    updates[bureauEnrollmentProperty_(key)]='1';
    updates[bureauPasswordResetProperty_(key)]=JSON.stringify(Object.assign({},current.record,{state:'used',revision:Utilities.getUuid()}));
    updates[bureauPasswordResetIndex_(current.hash)]='';
    updates[bureauPersonalCodeProperty_(key)]='';
    if(oldCode)updates[bureauPersonalCodeIndex_(oldCode.h)]='';
    const invitation=bureauInvitationRecord_(key);
    if(invitation){
      if(invitation.hash)updates[bureauInvitationIndex_(invitation.hash)]='';
      if(invitation.state!=='used')updates[bureauInvitationProperty_(key)]=JSON.stringify(Object.assign({},invitation,{state:'cancelled',revision:Utilities.getUuid()}));
    }
    // Mot de passe, rotation des sessions et consommation du lien sont écrits ensemble sous verrou.
    props.setProperties(updates);
    return {address:current.record.address,name:clean_(current.member.Prenom),result:{ok:true,
      message:'Votre nouveau mot de passe Bureau est enregistré. Connectez-vous avec votre adresse e-mail et ce mot de passe.',
      bureauEnabled:bureauProfileGrant_(key).enabled,youthEnabled:youthGrant_(key).enabled,adminUrl:urls.adminUrl,youthUrl:urls.youthUrl}};
  });
  // Notification indépendante après la réussite : un échec ne remet jamais le jeton en service.
  bureauNotifyPasswordReset_(completed.address,completed.name);
  return completed.result;
}
