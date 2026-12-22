/**
 * Profils personnels des Bureaux. Données privées liées à ID_Membre.
 * Aucun code en clair n'est conservé, envoyé par mail ou écrit dans un journal.
 * Le premier administrateur est nommé depuis une session Bureau déjà autorisée.
 */
function bureauModuleCatalog_() {
  return [
    {id:'presences',label:'Présences, événements et pointage',group:'Vie de la Cayenne',modes:['read','manage'],external:false},
    {id:'agapes',label:'Organisation des agapes',group:'Vie de la Cayenne',modes:['read','manage'],external:false},
    {id:'registre',label:'Registre des membres',group:'Répertoires',modes:['read','manage'],external:false},
    {id:'fusion_registre',label:'Fusionner les doublons',group:'Répertoires',modes:['manage'],external:false},
    {id:'contacts',label:'Contacts du publipostage',group:'Répertoires',modes:['read'],external:false},
    {id:'listing_dg',label:'Listing DG',group:'Répertoires',modes:['read'],external:false},
    {id:'integrations',label:'Pilotage des applications',group:'Contrôle',modes:['read'],external:false},
    {id:'mouvements',label:'Gestion des mouvements',group:'Applications séparées',modes:['open'],external:true},
    {id:'comptabilite',label:'Comptabilité générale',group:'Applications séparées',modes:['open'],external:true},
    {id:'sumup',label:'Import SumUp',group:'Applications séparées',modes:['open'],external:true},
    {id:'caisse_compagnons',label:'Caisse des compagnons',group:'Applications séparées',modes:['open'],external:true},
    {id:'inventaire',label:'Inventaire des boissons',group:'Applications séparées',modes:['open'],external:true},
    {id:'premier_en_ville',label:'1er en ville, progressions et entretiens',group:'Applications séparées',modes:['open'],external:true},
    {id:'quittances',label:'Quittances de loyer',group:'Applications séparées',modes:['open'],external:true},
    {id:'baux',label:'Baux et contrats',group:'Applications séparées',modes:['open'],external:true},
    {id:'reservations',label:'Réservations de chambres',group:'Applications séparées',modes:['open'],external:true},
    {id:'caisse_jeunes',label:'Caisse des jeunes',group:'Applications séparées',modes:['open'],external:true},
    {id:'caisse_jourj',label:'Caisse Express et Jour J',group:'Applications séparées',modes:['open'],external:true}
  ].map(function(item) {
    return Object.assign({},item,{description:item.external ?
      'L’application vérifie ses propres autorisations à chaque opération en tenant compte du profil enregistré.' :
      'Autorisation vérifiée par le serveur pour les données et les actions de ce module.'});
  });
}
function bureauAllModules_() {
  const result={};
  bureauModuleCatalog_().forEach(function(item){result[item.id]=item.modes[item.modes.length-1];});
  return result;
}
function bureauProfileProperty_(key){return 'uc.bureau.profile.'+accessHash_(clean_(key));}
function bureauPersonalCodeProperty_(key){return 'uc.bureau.personal.'+accessHash_(clean_(key));}
function bureauPersonalCodeIndex_(hash){return 'uc.bureau.personal.index.'+hash;}
function bureauNormalizeModules_(modules) {
  if(!modules||typeof modules!=='object'||Array.isArray(modules))throw new Error('Droits des applications invalides.');
  const catalog=bureauModuleCatalog_(),result={};
  Object.keys(modules).forEach(function(id){
    const item=catalog.find(function(entry){return entry.id===id;});
    if(!item||!item.modes.includes(modules[id]))throw new Error('Droit d’application inconnu ou invalide.');
    result[id]=modules[id];
  });
  return result;
}
function bureauProfileGrant_(key) {
  const raw=PropertiesService.getScriptProperties().getProperty(bureauProfileProperty_(key));
  if(!raw)return {enabled:false,administrator:false,modules:{},revision:''};
  try{
    const record=JSON.parse(raw);
    if(!record||record.v!==1||typeof record.enabled!=='boolean'||typeof record.administrator!=='boolean'||typeof record.revision!=='string')throw new Error();
    const modules=bureauNormalizeModules_(record.modules);
    if(!['read','manage'].includes(modules.registre))delete modules.fusion_registre;
    return {enabled:record.enabled,administrator:record.enabled&&record.administrator,modules:record.enabled?modules:{},revision:record.revision};
  }catch(_){return {enabled:false,administrator:false,modules:{},revision:'invalid'};}
}
function bureauPersonalCodeRecord_(key) {
  const props=PropertiesService.getScriptProperties(),raw=props.getProperty(bureauPersonalCodeProperty_(key));
  if(!raw)return null;
  try{
    const record=JSON.parse(raw);
    if(record&&record.v===1&&/^[a-f0-9]{64}$/.test(record.h||'')&&typeof record.revision==='string'&&
       props.getProperty(bureauPersonalCodeIndex_(record.h))===key)return record;
  }catch(_){}
  return null;
}
function bureauPersonalCodeHash_(value) {
  const normalized=String(value==null?'':value).trim().toUpperCase().replace(/[\s-]/g,'');
  return /^[A-F0-9]{40}$/.test(normalized)?accessHash_('UC_BUREAU_PERSONAL_V1:'+normalized):'';
}
function bureauAccessPolicy_() {
  const raw=PropertiesService.getScriptProperties().getProperty('uc.bureau.policy.v1');
  if(!raw)return {sharedBureau:true,sharedYouth:true,version:'initial'};
  let record;
  try{record=JSON.parse(raw);}catch(_){throw new Error('Configuration des accès Bureaux illisible.');}
  if(!record||record.v!==1||typeof record.sharedBureau!=='boolean'||typeof record.sharedYouth!=='boolean'||typeof record.version!=='string')
    throw new Error('Configuration des accès Bureaux invalide.');
  return {sharedBureau:record.sharedBureau,sharedYouth:record.sharedYouth,version:record.version};
}
function bureauMemberCredentialAvailable_(member) {
  const hash=memberCodeHash_(member);
  return !!hash&&memberAliases_(member).includes(PropertiesService.getScriptProperties().getProperty('uc.code.'+hash));
}
function bureauResolvePersonalCredential_(code) {
  const props=PropertiesService.getScriptProperties(),dedicatedHash=bureauPersonalCodeHash_(code);
  const candidates=[];
  if(dedicatedHash)candidates.push({key:props.getProperty(bureauPersonalCodeIndex_(dedicatedHash)),hash:dedicatedHash,kind:'bureau'});
  credentialCandidates_(code).forEach(function(hash){candidates.push({key:props.getProperty('uc.code.'+hash),hash:hash,kind:'member'});});
  for(let i=0;i<candidates.length;i++){
    const candidate=candidates[i];if(!candidate.key)continue;
    let member;try{member=memberByKey_(candidate.key);}catch(_){continue;}
    const key=memberKey_(member),record=candidate.kind==='bureau'?bureauPersonalCodeRecord_(key):null;
    if(candidate.kind==='member'&&bureauIsEnrolled_(key))continue;
    if(candidate.kind==='bureau' ? !record||record.h!==candidate.hash : memberCodeHash_(member)!==candidate.hash)continue;
    return {member:member,key:key,version:candidate.hash,credentialKind:candidate.kind};
  }
  return null;
}
function bureauValidatePersonalCredential_(session) {
  const member=memberByKey_(session.key),key=memberKey_(member);
  if(session.credentialKind==='bureau-password'){
    const password=bureauPasswordRecord_(key);
    if(!password||!bureauPasswordUsable_(member)||password.revision!==session.version)throw new Error('SESSION_EXPIRED: Votre accès personnel a changé. Reconnectez-vous.');
    return member;
  }
  if(session.credentialKind!=='bureau'&&bureauIsEnrolled_(key))throw new Error('SESSION_EXPIRED: Utilisez votre adresse e-mail et votre mot de passe personnel Bureau.');
  const record=session.credentialKind==='bureau'?bureauPersonalCodeRecord_(key):null;
  const current=session.credentialKind==='bureau'?(record&&record.h):memberCodeHash_(member);
  if(!current||current!==session.version)throw new Error('SESSION_EXPIRED: Votre accès personnel a changé. Reconnectez-vous.');
  return member;
}
function bureauPublicSession_(session) {
  return {personal:session.personal===true,administrator:session.administrator===true,actor:session.actor||'Bureau principal',
    key:session.personal===true?session.key:'',test:session.test===true,
    youthEnabled:session.personal===true?youthGrant_(session.key).enabled:true,modules:Object.assign({},session.modules||{})};
}
function assertBureauSession_(token) {
  const session=accessSession_(token,'bureau');
  if(session.personal===true){
    const member=bureauValidatePersonalCredential_(session),grant=bureauProfileGrant_(memberKey_(member));
    if(!grant.enabled)throw new Error('SESSION_EXPIRED: Votre accès au Bureau principal a été désactivé.');
    return Object.assign({},session,{administrator:grant.administrator,actor:clean_(member.Prenom+' '+member.Nom),
      key:memberKey_(member),modules:grant.administrator?bureauAllModules_():grant.modules});
  }
  if(!bureauAccessPolicy_().sharedBureau)throw new Error('SESSION_EXPIRED: Les accès au Bureau principal sont désormais personnels.');
  const expected=bureauSecretVersion_('bureau'),testHash=bureauTestHash_();
  const mainOk=session.test!==true&&expected&&session.version===expected;
  const testOk=session.test===true&&testHash&&session.version===testHash;
  if(!mainOk&&!testOk)throw new Error('SESSION_EXPIRED: Reconnectez-vous avec le code du bureau.');
  const modules=bureauAllModules_();
  delete modules.fusion_registre;
  return Object.assign({},session,{personal:false,administrator:true,actor:session.test===true?'Profil test administrateur':'Code commun du Bureau principal',modules:modules});
}
function assertBureauAccess_(token,module,mode) {
  const session=assertBureauSession_(token),required=mode||'read';
  const item=bureauModuleCatalog_().find(function(entry){return entry.id===module;});
  if(!item||!item.modes.includes(required))throw new Error('Autorisation demandée invalide.');
  if(module==='fusion_registre'&&(session.personal!==true||session.test||!session.key||
      !session.administrator&&!['read','manage'].includes(session.modules.registre)))
    throw new Error('Accès non autorisé. La fusion exige un accès personnel au registre.');
  if(session.administrator)return session;
  const granted=session.modules[module];
  if(granted!==required&&!(required==='read'&&granted==='manage'))throw new Error('Accès non autorisé à cette fonction. Contactez un administrateur.');
  return session;
}
function getBureauSessionInfo(token){
  const session=assertBureauSession_(token),info=bureauPublicSession_(session);
  const targets=bureauLaunchTargets_();
  info.launchTargets={};
  if(session.personal && !session.test && (session.administrator||session.modules.reservations==='open') && typeof passageReservations_==='function'){
    try{info.passageReservations=passageReservations_(session,true)===true;}
    catch(_){info.passageReservations=true;} // Contrôle lors du clic si la lecture a échoué.
  }
  Object.keys(targets).forEach(function(id){
    if(session.administrator||session.modules[id]==='open')info.launchTargets[id]=targets[id];
  });
  // L’application de caisse vérifie elle-même le compte Google de son propriétaire.
  if(session.administrator && !session.test) {
    info.launchTargets.acces_caisse_jeunes=targets.caisse_jeunes.replace('?page=mouvements','?page=acces');
  }
  if(session.administrator||session.modules.mouvements==='open'||session.modules.caisse_jourj==='open'){
    const base=bureauCashDeployment_();
    if(base&&(session.administrator||session.modules.mouvements==='open'))info.launchTargets.mouvements=base+'?page=mouvements';
    if(base&&(session.administrator||session.modules.caisse_jourj==='open')){
      info.launchTargets.caisse_jourj=base+'?page=jourj';
      info.launchTargets.caisse_express=base+'?page=caisse';
      if(session.administrator)info.launchTargets.acces_caisse=base+'?page=acces';
    }
  }
  return info;
}
function bureauProfileVersion_(member) {
  const key=memberKey_(member),props=PropertiesService.getScriptProperties(),grant=bureauProfileGrant_(key),code=bureauPersonalCodeRecord_(key),password=bureauPasswordRecord_(key),invitation=bureauInvitationRecord_(key);
  return accessHash_(JSON.stringify([key,grant.revision,props.getProperty(youthGrantKey_(key))||'',code?code.revision:'',
    isActive_(member.Actif),bureauMemberCredentialAvailable_(member),memberCredentialKind_(member),bureauNormalizeEmail_(member.Email),
    password?password.revision:'',invitation?invitation.revision:'',bureauIsEnrolled_(key)]));
}
function bureauProfileView_(member,members) {
  const key=memberKey_(member),grant=bureauProfileGrant_(key),youth=youthGrant_(key);
  return Object.assign(memberProfile_(member),{key:key,comptesGoogle:typeof droitsIdentite_==='function'?droitsIdentite_(key,member):null,active:isActive_(member.Actif),hasBureauCode:!!bureauPersonalCodeRecord_(key),
    hasMemberAccess:bureauMemberCredentialAvailable_(member),memberAccessForBureau:bureauMemberAccessForBureau_(member),memberAccessType:memberCredentialKind_(member),
    hasBureauPassword:bureauPasswordUsable_(member,members),invitation:bureauInvitationView_(member,members),
    bureau:{enabled:grant.enabled,administrator:grant.administrator,modules:grant.modules},
    youth:{enabled:youth.enabled,rights:youth.rights},version:bureauProfileVersion_(member)});
}
function bureauFindMember_(key) {
  const members=getRowsAsObjects_(UC_APP.sheets.membres).filter(function(member){return member.Nom&&member.Prenom&&memberKey_(member)===key;});
  if(members.length!==1)throw new Error('Membre introuvable ou identité ambiguë.');
  return members[0];
}
function bureauRequireProfileVersion_(member,version) {
  if(typeof version!=='string'||version!==bureauProfileVersion_(member))throw new Error('Ce profil a changé. Actualisez la liste avant de réessayer.');
}
function bureauUsableAdministrators_() {
  const members=getRowsAsObjects_(UC_APP.sheets.membres);
  return members.filter(function(member){
    if(!member.Nom||!member.Prenom||!isActive_(member.Actif))return false;
    const key=memberKey_(member),grant=bureauProfileGrant_(key);
    return grant.enabled&&grant.administrator&&(!!bureauPersonalCodeRecord_(key)||bureauPasswordUsable_(member,members)||bureauMemberAccessForBureau_(member));
  });
}
function assertBureauAdministratorRetained_(key,action) {
  if(!['remove','deactivate','revoke-member','revoke-bureau','demote','change-email'].includes(action))throw new Error('Action de contrôle administrateur invalide.');
  const admins=bureauUsableAdministrators_(),member=admins.find(function(item){return memberKey_(item)===key;});
  if(!member)return;
  if(action==='revoke-member'&&(bureauPersonalCodeRecord_(key)||bureauPasswordUsable_(member)))return;
  if(action==='revoke-bureau'&&bureauMemberAccessForBureau_(member))return;
  if(action==='change-email'&&(bureauPersonalCodeRecord_(key)||bureauMemberAccessForBureau_(member)))return;
  if(admins.length<2)throw new Error('Conservez au moins un administrateur personnel actif disposant d’un code utilisable.');
}
function bureauMemberHasPrivilegedAccess_(key) {
  return bureauProfileGrant_(key).enabled||youthGrant_(key).enabled;
}
function deleteBureauAccessForMember_(key) {
  if(typeof droitsRetirer_==='function')droitsRetirer_(key);
  const props=PropertiesService.getScriptProperties(),code=bureauPersonalCodeRecord_(key);
  if(bureauIsEnrolled_(key))props.setProperty(bureauEnrollmentProperty_(key),'1');
  bureauCancelInvitationForMember_(key);
  props.deleteProperty(bureauPasswordProperty_(key));
  if(code)props.deleteProperty(bureauPersonalCodeIndex_(code.h));
  props.deleteProperty(bureauPersonalCodeProperty_(key));
  props.deleteProperty(bureauProfileProperty_(key));
  props.deleteProperty(youthGrantKey_(key));
}
function clearBureauPersonalAccess_(key){deleteBureauAccessForMember_(key);}
function listBureauAccessProfiles(token) {
  const session=assertAdmin_(token);ensureAuditSchema_();
  const members=getRowsAsObjects_(UC_APP.sheets.membres);
  return {profiles:sortMemberObjects_(members.filter(function(member){return member.Nom&&member.Prenom;})).map(function(member){return bureauProfileView_(member,members);}),
    catalog:bureauModuleCatalog_(),policy:bureauAccessPolicy_(),session:bureauPublicSession_(session)};
}
function saveBureauAccessProfile(payload,token) {
  const work=accessLocked_(function(){
    const actor=assertAdmin_(token);ensureAuditSchema_();payload=payload||{};
    const key=clean_(payload.key),member=bureauFindMember_(key);bureauRequireProfileVersion_(member,payload.version);
    if(payload.sendInvitation!=null&&typeof payload.sendInvitation!=='boolean')throw new Error('Choix d’invitation invalide.');
    const previousGrants=bureauGrantFingerprint_(key);
    const bureau=payload.bureau,youth=payload.youth;
    if(!bureau||typeof bureau.enabled!=='boolean'||typeof bureau.administrator!=='boolean'||!youth||typeof youth.enabled!=='boolean'||!Array.isArray(youth.rights))
      throw new Error('Profil d’accès invalide.');
    const modules=bureauNormalizeModules_(bureau.modules||{}),knownYouth=youthRightIds_();
    if(bureau.enabled&&!bureau.administrator&&modules.fusion_registre&&!['read','manage'].includes(modules.registre))
      throw new Error('Pour autoriser la fusion, choisissez « Consulter » ou « Gérer » dans Registre des membres.');
    if(youth.rights.some(function(right){return !knownYouth.includes(right);}))throw new Error('Droit du Bureau des jeunes inconnu.');
    if(!isActive_(member.Actif)&&(bureau.enabled||youth.enabled))throw new Error('Réactivez d’abord le membre avant de lui attribuer un accès Bureau.');
    if(!bureau.enabled||!bureau.administrator)assertBureauAdministratorRetained_(key,'demote');
    const record={v:1,enabled:bureau.enabled,administrator:bureau.enabled&&bureau.administrator,
      modules:bureau.enabled?modules:{},revision:Utilities.getUuid()};
    if(typeof droitsIdentite_==='function'){
      const pair=droitsIdentite_(key,member);
      const choix=payload.compteApplications||(pair&&pair.choix)||'';
      if(choix&&(!pair||!['fiche','autre'].includes(choix)))throw Error('Choix du compte Google incorrect.');
      if(pair)record.compteApplications=choix;
    }
    const saveProfile=function(){
      PropertiesService.getScriptProperties().setProperty(bureauProfileProperty_(key),JSON.stringify(record));
      saveYouthGrant_(key,youth.enabled,youth.enabled?youth.rights:[]);
    };
    if(typeof droitsEnregistrer_==='function')droitsEnregistrer_(key,member,'profil',actor,saveProfile,record.compteApplications);
    else saveProfile();
    if(previousGrants!==bureauGrantFingerprint_(key))bureauCancelInvitationForMember_(key);
    let prepared=null;
    if(payload.sendInvitation===true){
      try{prepared=bureauPrepareInvitation_(member);}catch(_){prepared={outcome:{state:'failed',message:'Les droits sont enregistrés, mais l’invitation n’a pas pu être préparée. Actualisez le profil puis réessayez.'}};}
    }
    return {key:key,prepared:prepared,message:'Les droits de '+clean_(member.Prenom+' '+member.Nom)+' sont enregistrés.'};
  });
  let invitation;
  try{invitation=bureauDeliverInvitation_(work.prepared);}catch(_){invitation={state:'failed',message:'Les droits sont enregistrés, mais l’envoi n’a pas pu être confirmé. Actualisez le profil avant de réessayer.'};}
  return accessLocked_(function(){return {ok:true,profile:bureauProfileView_(bureauFindMember_(work.key)),message:work.message,invitation:invitation};});
}
function issueBureauPersonalCode(key,version,token) {
  return accessLocked_(function(){
    assertAdmin_(token);ensureAuditSchema_();key=clean_(key);
    const member=bureauFindMember_(key);bureauRequireProfileVersion_(member,version);
    if(!isActive_(member.Actif))throw new Error('Ce membre est désactivé.');
    const grant=bureauProfileGrant_(key),youth=youthGrant_(key);
    if(!grant.enabled&&!youth.enabled)throw new Error('Activez d’abord au moins un accès Bureau pour cette personne.');
    const props=PropertiesService.getScriptProperties(),previous=bureauPersonalCodeRecord_(key);
    let raw,hash;
    do {
      // 40 hex issus de deux UUID : plus de 128 bits aléatoires malgré les bits fixes UUID.
      raw=(Utilities.getUuid().replace(/-/g,'')+Utilities.getUuid().replace(/-/g,'')).slice(0,40).toUpperCase();
      hash=bureauPersonalCodeHash_(raw);
    }while(props.getProperty(bureauPersonalCodeIndex_(hash)));
    const record={v:1,h:hash,revision:Utilities.getUuid()};
    // Publier le nouvel index avant le code ; les anciennes sessions sont invalidées par h.
    props.setProperty(bureauPersonalCodeIndex_(hash),key);
    props.setProperty(bureauPersonalCodeProperty_(key),JSON.stringify(record));
    bureauCancelInvitationForMember_(key);
    // Un ancien index seul ne permet plus aucune connexion (le code courant a changé).
    // Son nettoyage ne doit pas faire perdre le nouveau code à l'administrateur.
    if(previous){try{props.deleteProperty(bureauPersonalCodeIndex_(previous.h));}catch(_){}}
    return {ok:true,code:raw.match(/.{8}/g).join('-'),profile:bureauProfileView_(member),
      message:'Code personnel créé. Il ne sera affiché qu’une fois et aucun email n’a été envoyé.'};
  });
}
function revokeBureauPersonalCode(key,version,token) {
  return accessLocked_(function(){
    assertAdmin_(token);ensureAuditSchema_();key=clean_(key);
    const member=bureauFindMember_(key);bureauRequireProfileVersion_(member,version);
    assertBureauAdministratorRetained_(key,'revoke-bureau');
    const props=PropertiesService.getScriptProperties(),record=bureauPersonalCodeRecord_(key);
    if(bureauIsEnrolled_(key))props.setProperty(bureauEnrollmentProperty_(key),'1');
    bureauCancelInvitationForMember_(key);
    if(record)props.deleteProperty(bureauPersonalCodeIndex_(record.h));
    props.deleteProperty(bureauPersonalCodeProperty_(key));
    props.deleteProperty(bureauPasswordProperty_(key));
    return {ok:true,profile:bureauProfileView_(member),message:'Code et mot de passe personnels Bureau révoqués. Les droits et le mot de passe de l’espace membres restent inchangés.'};
  });
}
function setBureauAccessPolicy(payload,token) {
  return accessLocked_(function(){
    const session=assertAdmin_(token);payload=payload||{};
    if(session.personal!==true)throw new Error('Connectez-vous avec votre accès administrateur personnel pour modifier les codes communs.');
    const current=bureauAccessPolicy_();
    if(payload.version!==current.version)throw new Error('La configuration a changé. Actualisez la page.');
    if(typeof payload.sharedBureau!=='boolean'||typeof payload.sharedYouth!=='boolean')throw new Error('Configuration des accès invalide.');
    if(!bureauUsableAdministrators_().length)throw new Error('Un administrateur personnel utilisable est nécessaire.');
    const record={v:1,sharedBureau:payload.sharedBureau,sharedYouth:payload.sharedYouth,version:Utilities.getUuid()};
    PropertiesService.getScriptProperties().setProperty('uc.bureau.policy.v1',JSON.stringify(record));
    return {ok:true,policy:bureauAccessPolicy_(),message:'Mode de connexion des Bureaux enregistré.'};
  });
}
function getBureauLaunchTarget(id,token) {
  const actor=assertBureauAccess_(token,clean_(id),'open');
  if(id==='reservations'&&actor.personal&&!actor.test){
    const ticket=passageReservations_(actor);
    return {url:bureauLaunchTargets_().reservations+(ticket?'#bureau='+ticket:''),external:true};
  }
  if(id==='mouvements'){
    const base=bureauCashDeployment_();
    if(base)return {url:base+'?page=mouvements',external:true};
  }
  if(id==='caisse_jourj'){
    const base=bureauCashDeployment_();
    if(!base)throw new Error('Adresse de la caisse indisponible dans le registre privé.');
    return {url:base+'?page=jourj',external:true};
  }
  const targets=bureauLaunchTargets_();
  if(!Object.prototype.hasOwnProperty.call(targets,id))throw new Error('Application introuvable.');
  return {url:targets[id],external:true,notice:'Les applications vérifient leurs propres autorisations à partir des profils enregistrés dans le registre privé.'};
}
function bureauLaunchTargets_(){
  return {
    mouvements:'https://script.google.com/macros/s/AKfycbzizmUyykmBOBCxqFS2a2DHduPYVp44oeudXclyTrE-Zny0o5A0MXec5kbw20JfsXwo/exec',
    comptabilite:'https://script.google.com/macros/s/AKfycbzTS0RWNH3Ll1eLxMFjhZMk6Yh6L9E7hc5CteleoSzptLvojRG0u0k7vkbdLYOUv3Dk/exec',
    sumup:'https://script.google.com/macros/s/AKfycbzTS0RWNH3Ll1eLxMFjhZMk6Yh6L9E7hc5CteleoSzptLvojRG0u0k7vkbdLYOUv3Dk/exec?module=sumup',
    caisse_compagnons:'https://script.google.com/macros/s/AKfycbzTS0RWNH3Ll1eLxMFjhZMk6Yh6L9E7hc5CteleoSzptLvojRG0u0k7vkbdLYOUv3Dk/exec?page=compagnons',
    inventaire:'https://script.google.com/macros/s/AKfycbzTS0RWNH3Ll1eLxMFjhZMk6Yh6L9E7hc5CteleoSzptLvojRG0u0k7vkbdLYOUv3Dk/exec?page=inventaire',
    premier_en_ville:'https://script.google.com/macros/s/AKfycbye9uOg4jvz2krAct8z6jwXbw3sBYPccwAvoKR00R0iPcVPGVp9SBwPBme5X2U_DCzuWw/exec',
    quittances:'https://script.google.com/macros/s/AKfycbzVb4kWAjBTGmeYbHpZbSHn53sGkZZuMjMOrivvOTKhrJQx0iGGXngAd22o_Z0jJqX-Ow/exec',
    baux:'https://script.google.com/macros/s/AKfycbzFHGtJ9-kFnptRCby9fmDUs7f3vl9sKK3wStaUQmqydotV2AvJEv0Si5qSlkkE4TTE/exec',
    reservations:'https://script.google.com/macros/s/AKfycbz1X6pjRUH3d5xoOtYN6AE__eYkAC5VFjbmogWcYaiUS6A4tHonv8C32ygqPrJSaWOTkw/exec?view=admin',
    caisse_jeunes:'https://script.google.com/macros/s/AKfycbxURmn9zYxQbBV5P1GiQCvhYrBTgS3MgSJYm1tLuH9Jay1XZIgu2oREPyP1ZuWVnX4/exec?page=mouvements'

  };
}

// Le registre privé contient l'adresse Jour J. Aucun accès à la caisse
// n'est déduit de l'URL. Seul le déploiement vérifié est accepté.
function bureauCashDeployment_(){
  try{
    const cache=CacheService.getScriptCache(),key='uc.bureau.jourj.20261216';
    let url=cache.get(key);
    if(!url){
      const sheet=integrationRegistry_();
      const count=Math.min(30,sheet.getLastRow()-1);
      if(count<1)return '';
      const row=sheet.getRange(2,1,count,3).getDisplayValues().find(r=>r[0]==='Caisse / Jour J');
      url=row&&String(row[2]||'').trim();
    }
    if(!url||accessHash_(url)!=='7a40a22043c1c332fa14e3b2e4f92d2758dee2674b5227d1096b80908ba4d6d4')return '';
    try{cache.put(key,url,180);}catch(_){}
    return url.split('?')[0];
  }catch(_){return '';}
}
