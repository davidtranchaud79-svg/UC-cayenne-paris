// Access records contain hashes only. Member identity always comes from MEMBRES.
function accessHash_(value) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(value), Utilities.Charset.UTF_8)
    .map(function(byte) { return ('0' + ((byte + 256) % 256).toString(16)).slice(-2); }).join('');
}

let ucAccessLockHeld_ = false;
function accessLocked_(action) {
  if (ucAccessLockHeld_) return action();
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  ucAccessLockHeld_ = true;
  try { return action(); } finally { ucAccessLockHeld_ = false; lock.releaseLock(); }
}

function memberKey_(member) { return clean_(member.ID_Membre) || personKey_(member.Nom, member.Prenom, member.Email); }
function memberAccessKey_(key) { return 'uc.member.' + accessHash_(key); }
function memberCredentialKindKey_(key) { return 'uc.member.kind.' + accessHash_(key); }
function passwordHash_(value) { return accessHash_('PWD:' + String(value)); }
function memberCredentialKind_(member) {
  const props = PropertiesService.getScriptProperties();
  const kinds = memberAliases_(member).map(function(key) { return props.getProperty(memberCredentialKindKey_(key)); }).filter(Boolean);
  return kinds.indexOf('password') >= 0 ? 'password' : memberCodeHash_(member) ? 'temporary' : '';
}

function accessDeliveryPropertyKey_(key) { return 'uc.access.delivery.' + accessHash_(clean_(key)); }
function accessDeliveryInfo_(key) {
  const raw=PropertiesService.getScriptProperties().getProperty(accessDeliveryPropertyKey_(key));
  if(!raw)return null;
  try {
    const info=JSON.parse(raw);
    return info&&clean_(info.state)?{state:clean_(info.state),at:clean_(info.at),address:clean_(info.address),detail:clean_(info.detail)}:null;
  } catch (_) { return null; }
}
function rememberAccessDelivery_(key, delivery) {
  delivery=delivery||{};
  const info={state:clean_(delivery.state)||'unknown',at:new Date().toISOString(),address:clean_(delivery.address),detail:clean_(delivery.detail).slice(0,250)};
  PropertiesService.getScriptProperties().setProperty(accessDeliveryPropertyKey_(key),JSON.stringify(info));
  return info;
}
function credentialCandidates_(value) {
  const raw = String(value == null ? '' : value).trim();
  if (!raw || raw.length > 80) return [];
  const candidates = [passwordHash_(raw)];
  const legacy = raw.toUpperCase().replace(/[\s-]/g, '');
  if (/^[A-F0-9]{16}$/.test(legacy)) candidates.push(accessHash_(legacy));
  return Array.from(new Set(candidates));
}
function validateMemberPassword_(value) {
  const password = String(value == null ? '' : value);
  if (password.length < 12 || password.length > 80) throw new Error('Le nouveau mot de passe doit contenir entre 12 et 80 caractères.');
  if (/^\s|\s$/.test(password)) throw new Error('Le mot de passe ne doit pas commencer ou finir par un espace.');
  if (/\p{Cc}/u.test(password)) throw new Error('Le mot de passe contient un caractère interdit.');
  if (/^(.)\1{11,}$/u.test(password) || /^(?:0123456789|1234567890|abcdefghij|azertyuiop|qwertyuiop)/i.test(password) ||
      /^(?:motdepasse|password|password123|bienvenue|cayenne|compagnon)(?:[\W_\d]*)$/i.test(password)) {
    throw new Error('Ce mot de passe est trop prévisible. Choisissez une phrase personnelle d’au moins 12 caractères.');
  }
  return password;
}
function memberProfile_(member) {
  return {nom: clean_(member.Nom), prenom: clean_(member.Prenom), statut: clean_(member.Statut),
    cayenne: clean_(member.Cayenne), email: clean_(member.Email), telephone: clean_(member.Telephone)};
}

function youthRightsCatalog_() {
  return [
    {id:'events',label:'Créer et modifier les événements'},
    {id:'delete',label:'Supprimer des événements'},
    {id:'attendance',label:'Faire le pointage réel'},
    {id:'members',label:'Gérer les Sociétaires et Aspirants'},
    {id:'documents',label:'Gérer les ordres du jour et comptes rendus PDF'},
    {id:'import',label:'Importer des événements en masse'},
    {id:'caisse_jeunes',label:'Caisse des jeunes · entrées, sorties et comptage',personalOnly:true}
  ];
}
function youthRightIds_() { return youthRightsCatalog_().map(function(item){ return item.id; }); }
function youthSharedRightIds_() {
  return youthRightsCatalog_().filter(function(item){return !item.personalOnly;}).map(function(item){return item.id;});
}
function youthGrantKey_(memberKey) { return 'uc.youth.profile.' + accessHash_(clean_(memberKey)); }
function youthGrant_(memberKey) {
  const raw = PropertiesService.getScriptProperties().getProperty(youthGrantKey_(memberKey));
  if (!raw) return {enabled:false,rights:[]};
  try {
    const grant = JSON.parse(raw), allowed = youthRightIds_();
    return {enabled:grant && grant.enabled === true, rights:Array.from(new Set((grant && grant.rights || []).map(clean_).filter(function(right){ return allowed.includes(right); })))};
  } catch (_) { return {enabled:false,rights:[]}; }
}
function saveYouthGrant_(memberKey, enabled, rights) {
  const allowed = youthRightIds_(), normalized = Array.from(new Set((rights || []).map(clean_).filter(function(right){ return allowed.includes(right); })));
  const props = PropertiesService.getScriptProperties(), key = youthGrantKey_(memberKey);
  if (!enabled) { props.deleteProperty(key); return {enabled:false,rights:[]}; }
  const grant = {enabled:true,rights:normalized,updatedAt:new Date().toISOString()};
  props.setProperty(key, JSON.stringify(grant));
  return grant;
}
function youthSessionInfo_(session) {
  if (session.shared) return {shared:true,actor:'Code commun du Bureau des jeunes',profile:null,rights:youthSharedRightIds_()};
  const member = memberByKey_(session.key), grant = youthGrant_(session.key);
  return {shared:false,actor:clean_(member.Prenom + ' ' + member.Nom),profile:memberProfile_(member),rights:grant.rights};
}
function assertYouthRight_(token, right) {
  const session = assertYouthAdmin_(token);
  const info = youthSessionInfo_(session);
  if (!info.rights.includes(clean_(right))) throw new Error('Droit insuffisant pour cette action. Le Bureau principal doit ajuster votre profil.');
  return Object.assign({},session,{info:info});
}
function bureauTestHash_() { return clean_(PropertiesService.getScriptProperties().getProperty('uc.bureau.test.hash')); }

function passwordResetMessage_() {
  return 'Si cette adresse correspond à un membre actif, un code de récupération a été envoyé. Vérifiez aussi vos courriers indésirables.';
}
function normalizePasswordResetEmail_(value) { return clean_(value).toLowerCase(); }
function normalizePasswordResetCode_(value) {
  const code = String(value == null ? '' : value).toUpperCase().replace(/[\s-]/g, '');
  // Maintien temporaire des anciens codes de 12 caractères jusqu’à leur expiration.
  return /^(?:[A-F0-9]{12}|[A-F0-9]{16})$/.test(code) ? code : '';
}
function passwordResetTokenKey_(hash) { return 'uc.password.reset.token.' + hash; }
function passwordResetRateKey_(key) { return 'uc.password.reset.rate.' + accessHash_(clean_(key)); }
function prunePasswordResetTokens_(memberKey) {
  const props = PropertiesService.getScriptProperties(), values = props.getProperties(), now = Date.now();
  Object.keys(values).filter(function(key) { return key.indexOf('uc.password.reset.token.') === 0; }).forEach(function(key) {
    try {
      const token = JSON.parse(values[key]);
      if (!token || token.expires <= now || (memberKey && token.key === memberKey)) props.deleteProperty(key);
    } catch (_) { props.deleteProperty(key); }
  });
}
function sendMemberPasswordResetEmail_(prepared) {
  const address = clean_(prepared && prepared.address), url = UC_APP.defaults.landingPageUrl;
  if (!mailAddressValid_(address)) return false;
  const body = [
    'Cher membre de la Cayenne de Paris,',
    '',
    'Une demande de réinitialisation de votre mot de passe a été effectuée depuis l’espace membre.',
    '',
    'Votre code de récupération : ' + prepared.code,
    '',
    'Ce code est valable pendant 30 minutes.',
    'Retournez sur l’espace membre, choisissez « Mot de passe oublié ? », puis saisissez ce code et votre nouveau mot de passe.',
    '',
    'Lien officiel vers votre espace membre :',
    url,
    '',
    'Votre mot de passe actuel reste valable tant que vous n’avez pas terminé la réinitialisation.',
    'Si vous n’êtes pas à l’origine de cette demande, ignorez simplement ce message.',
    '',
    'Cayenne de Paris — Union Compagnonnique'
  ].join('\n');
  MailApp.sendEmail({to:address, subject:'Réinitialisation de votre mot de passe — Cayenne de Paris', body:body, name:'Cayenne de Paris'});
  return true;
}
function requestMemberPasswordReset(email) {
  const address = normalizePasswordResetEmail_(email), generic = {ok:true, message:passwordResetMessage_()};
  if (!mailAddressValid_(address)) return generic;
  const prepared = accessLocked_(function() {
    prunePasswordResetTokens_('');
    const matches = getRowsAsObjects_(UC_APP.sheets.membres).filter(function(member) {
      return member.Nom && member.Prenom && isActive_(member.Actif) && normalizePasswordResetEmail_(member.Email) === address;
    });
    if (matches.length !== 1) return null;
    const member = matches[0], key = memberKey_(member), props = PropertiesService.getScriptProperties();
    const rateKey = passwordResetRateKey_(key), now = Date.now();
    let rate = null;
    try { rate = JSON.parse(props.getProperty(rateKey) || 'null'); } catch (_) {}
    if (!rate || !rate.windowStart || now - rate.windowStart >= 86400000) rate = {windowStart:now, count:0, lastAt:0};
    if ((rate.lastAt && now - rate.lastAt < 15 * 60 * 1000) || rate.count >= 5) return {throttled:true};
    if (MailApp.getRemainingDailyQuota && MailApp.getRemainingDailyQuota() < 1) return {unavailable:true};
    prunePasswordResetTokens_(key);
    const raw = Utilities.getUuid().replace(/-/g, '').slice(0, 16).toUpperCase();
    const hash = accessHash_('RESET:' + raw), tokenKey = passwordResetTokenKey_(hash);
    props.setProperty(tokenKey, JSON.stringify({key:key, address:address, expires:now + 30 * 60 * 1000}));
    return {key:key, address:address, code:raw.match(/.{4}/g).join('-'), tokenKey:tokenKey, rateKey:rateKey, rate:rate};
  });
  if (!prepared || prepared.throttled || prepared.unavailable) return generic;
  try {
    sendMemberPasswordResetEmail_(prepared);
    accessLocked_(function() {
      const props = PropertiesService.getScriptProperties(), now = Date.now(), rate = prepared.rate || {windowStart:now,count:0,lastAt:0};
      rate.lastAt = now; rate.count = Number(rate.count || 0) + 1;
      props.setProperty(prepared.rateKey, JSON.stringify(rate));
      rememberAccessDelivery_(prepared.key, {state:'reset_sent', address:prepared.address, detail:'Réinitialisation autonome'});
    });
  } catch (_) {
    accessLocked_(function() { PropertiesService.getScriptProperties().deleteProperty(prepared.tokenKey); });
  }
  return generic;
}
function confirmMemberPasswordReset(email, recoveryCode, newPassword, confirmation, remember) {
  return checkLogin_('reset', function() {
    const address = normalizePasswordResetEmail_(email), code = normalizePasswordResetCode_(recoveryCode);
    if (!mailAddressValid_(address) || !code) return null;
    const props = PropertiesService.getScriptProperties(), tokenKey = passwordResetTokenKey_(accessHash_('RESET:' + code));
    const raw = props.getProperty(tokenKey);
    if (!raw) return null;
    let reset;
    try { reset = JSON.parse(raw); } catch (_) { props.deleteProperty(tokenKey); return null; }
    if (!reset || reset.expires <= Date.now() || normalizePasswordResetEmail_(reset.address) !== address) {
      props.deleteProperty(tokenKey); return null;
    }
    let member;
    try { member = memberByKey_(reset.key); } catch (_) { props.deleteProperty(tokenKey); return null; }
    if (normalizePasswordResetEmail_(member.Email) !== address) { props.deleteProperty(tokenKey); return null; }
    const password = validateMemberPassword_(newPassword);
    if (password !== String(confirmation == null ? '' : confirmation)) throw new Error('Les deux mots de passe ne correspondent pas.');
    const key = memberKey_(member), hash = passwordHash_(password), usedBy = props.getProperty('uc.code.' + hash);
    if (usedBy && usedBy !== key) throw new Error('Choisissez un autre mot de passe.');
    const old = memberCodeHash_(member);
    memberAliases_(member).forEach(function(alias) {
      props.deleteProperty(memberAccessKey_(alias));
      props.deleteProperty(memberCredentialKindKey_(alias));
      pruneRememberedSessions_(alias, true);
    });
    if (old) props.deleteProperty('uc.code.' + old);
    props.setProperty('uc.code.' + hash, key);
    props.setProperty(memberAccessKey_(key), hash);
    props.setProperty(memberCredentialKindKey_(key), 'password');
    prunePasswordResetTokens_(key);
    const token = createAccessSession_({role:'member', key:key, version:hash}, remember === true);
    return {ok:true, token:token, remembered:remember === true, profile:memberProfile_(member), message:'Votre nouveau mot de passe est enregistré. Vous êtes connecté.'};
  }, 'Code de récupération invalide ou expiré.');
}

function memberByKey_(key) {
  ensureAuditSchema_();
  const matches = getRowsAsObjects_(UC_APP.sheets.membres).filter(function(member) {
    return member.Nom && member.Prenom && memberAliases_(member).includes(key);
  });
  if (matches.length !== 1 || !isActive_(matches[0].Actif)) throw new Error('SESSION_EXPIRED: Accès indisponible. Contactez le bureau.');
  return matches[0];
}

// Remembered member sessions survive cache eviction; the personal code is never stored on the device.
function pruneRememberedSessions_(memberKey, revokeAll) {
  const props = PropertiesService.getScriptProperties();
  const values = props.getProperties(), remaining = [];
  Object.keys(values).filter(function(key) { return key.indexOf('uc.remembered.') === 0; }).forEach(function(key) {
    const session = JSON.parse(values[key]);
    if (session.expires <= Date.now() || (revokeAll && session.key === memberKey)) props.deleteProperty(key);
    else if (session.key === memberKey) remaining.push({key: key, expires: session.expires});
  });
  // Keep at most five remembered devices per member, including the one being added.
  remaining.sort(function(a, b) { return b.expires - a.expires; }).slice(4).forEach(function(session) { props.deleteProperty(session.key); });
}

function createAccessSession_(data, remember) {
  const token = Utilities.getUuid() + Utilities.getUuid();
  if (data.role === 'member' && remember === true) {
    pruneRememberedSessions_(data.key, false);
    data.expires = Date.now() + 90 * 24 * 60 * 60 * 1000;
    PropertiesService.getScriptProperties().setProperty('uc.remembered.' + accessHash_(token), JSON.stringify(data));
    return token;
  }
  data.expires = Date.now() + 4 * 60 * 60 * 1000;
  CacheService.getScriptCache().put('uc.session.' + accessHash_(token), JSON.stringify(data), 14400);
  return token;
}

function accessSession_(token, role) {
  if (typeof token !== 'string' || !token || token.length >= 200) throw new Error('SESSION_EXPIRED: Reconnectez-vous à votre espace.');
  const digest = accessHash_(token);
  const raw = CacheService.getScriptCache().get('uc.session.' + digest) ||
    (role === 'member' && PropertiesService.getScriptProperties().getProperty('uc.remembered.' + digest));
  const session = raw ? JSON.parse(raw) : null;
  if (!session || session.role !== role || session.expires <= Date.now()) throw new Error('SESSION_EXPIRED: Reconnectez-vous à votre espace.');
  return session;
}

function logoutAccess(token) {
  if (typeof token === 'string' && token.length < 200) {
    CacheService.getScriptCache().remove('uc.session.' + accessHash_(token));
    PropertiesService.getScriptProperties().deleteProperty('uc.remembered.' + accessHash_(token));
  }
  return {ok: true};
}

// Apps Script does not expose a reliable visitor IP. A bounded shared window limits guesses.
function checkLogin_(role, verify, invalidMessage) {
  return accessLocked_(function() {
    const props = PropertiesService.getScriptProperties();
    const slot = 'uc.attempts.' + role;
    let budget = JSON.parse(props.getProperty(slot) || 'null');
    if (!budget || budget.until <= Date.now()) budget = {until: Date.now() + 600000, failures: 0};
    if (budget.failures >= 100) throw new Error('Trop de tentatives. Réessayez dans dix minutes.');
    const result = verify();
    if (!result) {
      budget.failures++;
      props.setProperty(slot, JSON.stringify(budget));
      throw new Error(invalidMessage || 'Mot de passe ou code temporaire incorrect, ou accès désactivé. Contactez le bureau si nécessaire.');
    }
    return result;
  });
}

function loginMember(code, remember) {
  return checkLogin_('member', function() {
    const props = PropertiesService.getScriptProperties();
    const candidates = credentialCandidates_(code);
    for (let i = 0; i < candidates.length; i++) {
      const hash = candidates[i], key = props.getProperty('uc.code.' + hash);
      if (!key) continue;
      let member;
      try { member = memberByKey_(key); } catch (_) { continue; }
      if (memberCodeHash_(member) !== hash) continue;
      return {token:createAccessSession_({role:'member',key:memberKey_(member),version:hash},remember), remembered:remember === true,
        mustChoosePassword:memberCredentialKind_(member) !== 'password', profile:memberProfile_(member)};
    }
    return null;
  });
}

function loginBureau(code) {
  return checkLogin_('bureau', function() {
    const personal=bureauResolvePersonalCredential_(code);
    if(personal){
      const grant=bureauProfileGrant_(personal.key);
      if(grant.enabled){
        const token=createAccessSession_({role:'bureau',key:personal.key,version:personal.version,credentialKind:personal.credentialKind,personal:true,test:false});
        return Object.assign({token:token},getBureauSessionInfo(token));
      }
    }
    if(bureauAccessPolicy_().sharedBureau){
      const version=bureauSecretCheck_('bureau',code),hash=accessHash_(clean_(code)),testHash=bureauTestHash_();
      if(version){const token=createAccessSession_({role:'bureau',version:version,test:false});return Object.assign({token:token},getBureauSessionInfo(token));}
      if(testHash&&hash===testHash){const token=createAccessSession_({role:'bureau',version:hash,test:true});return Object.assign({token:token},getBureauSessionInfo(token));}
    }
    return null;
  }, 'Code du bureau incorrect ou profil personnel non autorisé.');
}
function loginYouthBureau(code) {
  return checkLogin_('youth', function() {
    const personal=bureauResolvePersonalCredential_(code);
    if(personal){
      const member=personal.member,grant=youthGrant_(personal.key);
      if(grant.enabled){
        const token=createAccessSession_({role:'youth',key:personal.key,version:personal.version,credentialKind:personal.credentialKind,shared:false});
        return {token:token,shared:false,actor:clean_(member.Prenom+' '+member.Nom),rights:grant.rights,profile:memberProfile_(member)};
      }
    }
    if(bureauAccessPolicy_().sharedYouth){
      const sharedHash=bureauSecretCheck_('jeunes',code);
      if(sharedHash){
        const token=createAccessSession_({role:'youth',version:sharedHash,shared:true});
        return {token:token,shared:true,actor:'Code commun du Bureau des jeunes',rights:youthSharedRightIds_(),profile:null};
      }
    }
    return null;
  }, 'Code Bureau des jeunes ou accès personnel incorrect, ou profil non autorisé.');
}
function assertYouthAdmin_(token) {
  const session=accessSession_(token,'youth');
  if(session.shared){
    if(!bureauAccessPolicy_().sharedYouth)throw new Error('SESSION_EXPIRED: Les accès au Bureau des jeunes sont désormais personnels.');
    const expected=bureauSecretVersion_('jeunes');
    if(!expected||session.version!==expected)throw new Error('SESSION_EXPIRED: Reconnectez-vous au Bureau des jeunes.');
    return session;
  }
  const member=bureauValidatePersonalCredential_(session),grant=youthGrant_(memberKey_(member));
  if(!grant.enabled)throw new Error('SESSION_EXPIRED: Votre profil Bureau des jeunes a changé. Reconnectez-vous.');
  return session;
}
function getYouthSessionInfo(token) {
  const session=assertYouthAdmin_(token),info=youthSessionInfo_(session);
  return {shared:info.shared,actor:info.actor,profile:info.profile,rights:info.rights,catalog:youthRightsCatalog_()};
}
function youthMemberAllowed_(member){return ['Sociétaire','Aspirant'].includes(clean_(member.Statut));}

function assertMember_(token) {
  const session = accessSession_(token, 'member');
  const member = memberByKey_(session.key);
  const hash = memberCodeHash_(member);
  if (!hash || hash !== session.version) throw new Error('SESSION_EXPIRED: Votre code a changé. Reconnectez-vous.');
  return member;
}

function memberResponses_(member, year) {
  const key = memberKey_(member);
  const latest = {};
  const events = indexBy_(calendarRows_().filter(function(e) { return eventYear_(e) === Number(year) && eventForMember_(e, member); }), 'ID_Evenement');
  responseRows_().forEach(function(row) {
    if (row.Cle_Personne !== key || !events[row.ID_Evenement]) return;
    const current = latest[row.ID_Evenement];
    if (!current || asDate_(row.Horodatage) >= asDate_(current.Horodatage)) latest[row.ID_Evenement] = row;
  });
  return Object.keys(latest).map(function(id) {
    const row = latest[id], event = events[id], timestamp = asDate_(row.Horodatage);
    return {eventId: id, date: formatDate_(event.Date), title: clean_(event.Titre), cancelled: !isActive_(event.Actif),
      savedAt: timestamp ? timestamp.toISOString() : '', eventVersion: eventVersion_(event),
      response: row.Aide_Disponible === 'Oui' ? 'Disponible pour aider' : clean_(row.Reponse),
      causes: clean_(row.Causes).split(' ; ').filter(Boolean), precision: clean_(row.Precision),
      start: clean_(row.Heure_Debut_Aide), end: clean_(row.Heure_Fin_Aide), comment: clean_(row.Commentaire),
      participation: clean_(row.Participation), creneaux: clean_(row.Creneaux).split(' ; ').filter(Boolean)};
  });
}

function setMemberPassword(newPassword, confirmation, token) {
  return accessLocked_(function() {
    const member = assertMember_(token), key = memberKey_(member);
    const password = validateMemberPassword_(newPassword);
    if (password !== String(confirmation == null ? '' : confirmation)) throw new Error('Les deux mots de passe ne correspondent pas.');
    const props = PropertiesService.getScriptProperties(), hash = passwordHash_(password);
    const usedBy = props.getProperty('uc.code.' + hash);
    if (usedBy && usedBy !== key) throw new Error('Choisissez un autre mot de passe.');
    const old = memberCodeHash_(member);
    const remembered = !!props.getProperty('uc.remembered.' + accessHash_(token));
    memberAliases_(member).forEach(function(alias) {
      props.deleteProperty(memberAccessKey_(alias));
      props.deleteProperty(memberCredentialKindKey_(alias));
      pruneRememberedSessions_(alias, true);
    });
    CacheService.getScriptCache().remove('uc.session.' + accessHash_(token));
    props.deleteProperty('uc.remembered.' + accessHash_(token));
    if (old) props.deleteProperty('uc.code.' + old);
    props.setProperty('uc.code.' + hash, key);
    props.setProperty(memberAccessKey_(key), hash);
    props.setProperty(memberCredentialKindKey_(key), 'password');
    const newToken = createAccessSession_({role:'member',key:key,version:hash}, remembered);
    return {ok:true,token:newToken,remembered:remembered,message:'Votre mot de passe personnel est enregistré.'};
  });
}

function listMemberAccess(token) {
  assertAdmin_(token);
  ensureAuditSchema_();
  return sortMemberObjects_(getRowsAsObjects_(UC_APP.sheets.membres).filter(function(m) { return m.Nom && m.Prenom; })).map(function(m) {
    const key = memberKey_(m);
    const kind = memberCredentialKind_(m);
    return Object.assign(memberProfile_(m), {key:key,active:isActive_(m.Actif),hasCode:!!memberCodeHash_(m),accessType:kind,hasPassword:kind === 'password',delivery:accessDeliveryInfo_(key)});
  });
}

function listYouthMemberAccess(token) {
  assertYouthRight_(token, 'members');ensureAuditSchema_();
  return sortMemberObjects_(getRowsAsObjects_(UC_APP.sheets.membres).filter(function(m){return m.Nom&&m.Prenom&&isActive_(m.Actif)&&youthMemberAllowed_(m);}))
    .map(function(m){return Object.assign(memberProfile_(m),{key:memberKey_(m)});});
}

function listYouthProfiles(token) {
  assertAdmin_(token);ensureAuditSchema_();
  const members=getRowsAsObjects_(UC_APP.sheets.membres);
  return sortMemberObjects_(members.filter(function(m){return m.Nom&&m.Prenom&&isActive_(m.Actif)&&youthMemberAllowed_(m);}))
    .map(function(m){
      const key=memberKey_(m),grant=youthGrant_(key),dedicated=!!bureauPersonalCodeRecord_(key),password=bureauPasswordUsable_(m,members),legacy=bureauMemberAccessForBureau_(m);
      return Object.assign(memberProfile_(m),{key:key,enabled:grant.enabled,rights:grant.rights,hasAccess:dedicated||password||legacy,
        accessType:password?'bureau-password':dedicated?'bureau':legacy?memberCredentialKind_(m):''});
    });
}
function saveYouthProfile(payload, token) {
  return accessLocked_(function(){
    const actor=assertAdmin_(token);ensureAuditSchema_();payload=payload||{};
    const key=clean_(payload.key),member=getRowsAsObjects_(UC_APP.sheets.membres).find(function(m){return memberKey_(m)===key;});
    if(!member||!isActive_(member.Actif)||!youthMemberAllowed_(member))throw new Error('Profil jeune introuvable ou non éligible.');
    const previousGrants=bureauGrantFingerprint_(key),saveYouth=()=>saveYouthGrant_(key,payload.enabled===true,Array.isArray(payload.rights)?payload.rights:[]);
    const grant=typeof droitsEnregistrer_==='function'?droitsEnregistrer_(key,member,'jeunesse',actor,saveYouth):saveYouth();
    if(previousGrants!==bureauGrantFingerprint_(key))bureauCancelInvitationForMember_(key);
    return {ok:true,profile:Object.assign(memberProfile_(member),{key:key,enabled:grant.enabled,rights:grant.rights,hasAccess:bureauMemberAccessForBureau_(member)||!!bureauPersonalCodeRecord_(key)||bureauPasswordUsable_(member)}),
      message:grant.enabled?'Profil Bureau des jeunes activé pour '+clean_(member.Prenom+' '+member.Nom)+'.':'Profil Bureau des jeunes désactivé.'};
  });
}
function createBureauTestAccess(token) {
  assertAdmin_(token);
  if(!bureauAccessPolicy_().sharedBureau)throw new Error('Les accès sont personnels. Créez un profil dans Administration des accès.');
  const raw=(Utilities.getUuid().replace(/-/g,'')+Utilities.getUuid().replace(/-/g,'')).slice(0,16).toUpperCase();
  const code=raw.match(/.{4}/g).join('-'),hash=accessHash_(code);
  PropertiesService.getScriptProperties().setProperty('uc.bureau.test.hash',hash);
  return {ok:true,code:code,message:'Profil de test administrateur créé. Ce code dispose des mêmes droits que le Bureau principal.'};
}
function revokeBureauTestAccess(token) {
  assertAdmin_(token);PropertiesService.getScriptProperties().deleteProperty('uc.bureau.test.hash');
  return {ok:true,message:'Profil de test administrateur révoqué.'};
}
function getBureauTestStatus(token) {
  assertAdmin_(token);const sharedEnabled=bureauAccessPolicy_().sharedBureau;
  return {enabled:sharedEnabled&&!!bureauTestHash_(),sharedEnabled:sharedEnabled};
}

function prepareMemberCode_(member) {
  const key = memberKey_(member), props = PropertiesService.getScriptProperties();
  let raw, hash;
  do {
    raw = (Utilities.getUuid().slice(0, 8) + Utilities.getUuid().slice(0, 8)).toUpperCase();
    hash = accessHash_(raw);
  } while (props.getProperty('uc.code.' + hash));
  return {key:key, profile:memberProfile_(member), code:raw.match(/.{4}/g).join('-'), hash:hash, oldHash:memberCodeHash_(member)};
}

function assertMemberCodeAddress_(member, profile) {
  if (!profile || typeof profile.email !== 'string' ||
      normalizePasswordResetEmail_(member.Email) !== normalizePasswordResetEmail_(profile.email)) {
    throw new Error('L’adresse e-mail a changé. Aucun nouveau code activé. Vérifiez la fiche avant de relancer l’envoi.');
  }
}

function activatePreparedMemberCode_(prepared, allowPasswordReplace) {
  return accessLocked_(function() {
    const props = PropertiesService.getScriptProperties();
    const member = getRowsAsObjects_(UC_APP.sheets.membres).find(function(m) { return memberKey_(m) === prepared.key; });
    if (!member || !isActive_(member.Actif)) throw new Error('Membre introuvable ou inactif.');
    // Un envoi différé quitte le verrou. Revérifier le destinataire avant toute rotation.
    assertMemberCodeAddress_(member, prepared.profile);
    if (!allowPasswordReplace && memberCredentialKind_(member) === 'password') throw new Error('Le membre a choisi un mot de passe entre-temps : il a été conservé.');
    const current = memberCodeHash_(member);
    if (clean_(current) !== clean_(prepared.oldHash)) throw new Error('Accès modifié entre-temps : aucun ancien code n’a été supprimé.');
    memberAliases_(member).forEach(function(alias) {
      props.deleteProperty(memberAccessKey_(alias));
      props.deleteProperty(memberCredentialKindKey_(alias));
      pruneRememberedSessions_(alias, true);
    });
    props.setProperty('uc.code.' + prepared.hash, prepared.key);
    props.setProperty(memberAccessKey_(prepared.key), prepared.hash);
    props.setProperty(memberCredentialKindKey_(prepared.key), 'temporary');
    if (current && current !== prepared.hash) props.deleteProperty('uc.code.' + current);
    pruneRememberedSessions_(prepared.key, true);
    return {key:prepared.key, profile:memberProfile_(member), code:prepared.code};
  });
}

function issueMemberCode_(key, replace) {
  const member = memberByKey_(key);
  const old = memberCodeHash_(member);
  if (old && !replace) throw new Error('Ce membre dispose déjà d’un code. Utilisez Remplacer le code.');
  return activatePreparedMemberCode_(prepareMemberCode_(member), replace === true);
}

function sendMemberAccessEmail_(issued) {
  const profile = issued && issued.profile || {}, address = clean_(profile.email);
  if (!mailAddressValid_(address)) return {state:'no_email', address:address};
  const url = UC_APP.defaults.landingPageUrl;
  const body = [
    'Cher membre de la Cayenne de Paris,',
    '',
    'Le bureau de la Cayenne de Paris vient de créer un espace en ligne afin de faciliter la gestion des présences aux différents rendez-vous de la Cayenne : réunions, cours, agapes et autres événements.',
    '',
    'Depuis cet espace, vous pourrez indiquer pour chaque rendez-vous si vous serez présent, absent ou absent excusé.',
    'Selon l’événement, vous pourrez également préciser votre participation au repas, vos créneaux ou votre disponibilité pour aider.',
    '',
    'IMPORTANT — Règle concernant les excuses :',
    'Pour tous les membres, jeunes et compagnons inclus, une excuse ne sera prise en compte que si elle est enregistrée directement dans ce formulaire.',
    'Les excuses transmises par une voie intermédiaire ne seront plus considérées comme valables ni acceptées : message oral transmis par un autre compagnon ou membre, email adressé à la messagerie Gmail de l’UC, au président ou à un autre responsable, SMS, WhatsApp ou tout autre canal parallèle.',
    'Exception : les membres âgés de 80 ans et plus pourront continuer à transmettre leurs excuses par la voie traditionnelle.',
    'Pour tous les autres membres, seul l’enregistrement dans le formulaire fera foi.',
    '',
    'Vos réponses restent modifiables : vous pourrez revenir dans votre espace à tout moment pour corriger ou compléter une réponse déjà enregistrée.',
    '',
    'Ces informations permettent au bureau d’organiser plus facilement les réunions, les cours, les agapes, les repas, les équipes d’aide et le suivi des présences.',
    '',
    'Votre code temporaire de première connexion : ' + issued.code,
    '',
    'IMPORTANT — UTILISEZ UNIQUEMENT LE LIEN CI-DESSOUS POUR VOUS CONNECTER.',
    'Merci de ne plus utiliser les anciens liens qui ont pu vous être transmis auparavant.',
    '',
    'Lien officiel vers votre espace membre :',
    url,
    '',
    'Lors de votre première connexion, l’application vous demandera de choisir votre propre mot de passe personnel.',
    'Une fois ce mot de passe choisi, le code temporaire ci-dessus ne fonctionnera plus.',
    'Votre téléphone pourra alors vous proposer d’enregistrer votre nouveau mot de passe dans son gestionnaire de mots de passe.',
    'Sur votre appareil personnel, vous pouvez également cocher « Garder ma session ouverte sur cet appareil pendant 90 jours ».',
    '',
    'Ce code temporaire est personnel. Ne le transmettez pas à une autre personne.',
    '',
    'Cayenne de Paris — Union Compagnonnique'
  ].join('\n');
  try {
    MailApp.sendEmail({to:address, subject:'important : excuse et présence', body:body, name:'Cayenne de Paris'});
    return {state:'sent', address:address};
  } catch (error) {
    return {state:'error', address:address, detail:clean_(error && error.message).slice(0,250)};
  }
}

function sendMemberLinkEmail_(profile) {
  profile = profile || {};
  const address = clean_(profile.email);
  if (!mailAddressValid_(address)) return {state:'no_email', address:address};
  const url = UC_APP.defaults.landingPageUrl;
  const body = [
    'Cher membre de la Cayenne de Paris,',
    '',
    'Le lien officiel de l’espace membres de la Cayenne de Paris a été mis à jour.',
    '',
    'IMPORTANT — UTILISEZ UNIQUEMENT LE LIEN CI-DESSOUS POUR VOUS CONNECTER.',
    'Merci de ne plus utiliser les anciens liens qui ont pu vous être transmis auparavant.',
    '',
    'Lien officiel vers votre espace membre :',
    url,
    '',
    'Vous avez déjà choisi votre mot de passe personnel : il est conservé et n’a pas été réinitialisé.',
    'Connectez-vous simplement avec ce même mot de passe.',
    '',
    'Sur votre appareil personnel, vous pouvez cocher « Garder ma session ouverte sur cet appareil pendant 90 jours ».',
    '',
    'Cayenne de Paris — Union Compagnonnique'
  ].join('\n');
  try {
    MailApp.sendEmail({to:address, subject:'important : nouveau lien d’accès Cayenne de Paris', body:body, name:'Cayenne de Paris'});
    return {state:'link_sent', address:address};
  } catch (error) {
    return {state:'error', address:address, detail:clean_(error && error.message).slice(0,250)};
  }
}

function manageYouthMemberCode(key, action, token) {
  assertYouthAdmin_(token);
  throw new Error('La gestion des codes et des accès est réservée au bureau principal.');
}

function manageMemberCode(key, action, token) {
  const result = accessLocked_(function() {
    assertAdmin_(token);
    ensureAuditSchema_();
    if (action === 'issue' || action === 'reset') return issueMemberCode_(String(key), action === 'reset');
    if (action !== 'revoke') throw new Error('Action invalide.');
    const props = PropertiesService.getScriptProperties();
    const member = getRowsAsObjects_(UC_APP.sheets.membres).find(function(m) { return memberAliases_(m).includes(String(key)); });
    if (!member) throw new Error('Membre introuvable.');
    assertBureauAdministratorRetained_(memberKey_(member),'revoke-member');
    bureauCancelInvitationForMember_(memberKey_(member));
    const old = memberCodeHash_(member);
    memberAliases_(member).forEach(function(alias) { props.deleteProperty(memberAccessKey_(alias)); props.deleteProperty(memberCredentialKindKey_(alias)); pruneRememberedSessions_(alias, true); });
    if (old) props.deleteProperty('uc.code.' + old);
    pruneRememberedSessions_(String(key), true);
    return {ok:true,key:memberKey_(member)};
  });
  if (result && result.code) {
    result.delivery=sendMemberAccessEmail_(result);
    rememberAccessDelivery_(result.key,result.delivery);
  } else if(result&&result.ok&&result.key) {
    rememberAccessDelivery_(result.key,{state:'revoked'});
  }
  return result;
}

function sendAllMemberAccessCodes(token) {
  const campaign = 'landing-v1|' + UC_APP.defaults.landingPageUrl;
  const prepared=accessLocked_(function() {
    assertAdmin_(token);ensureAuditSchema_();
    return sortMemberObjects_(getRowsAsObjects_(UC_APP.sheets.membres).filter(function(m){return m.Nom&&m.Prenom;})).map(function(member){
      const key=memberKey_(member),profile=memberProfile_(member),kind=memberCredentialKind_(member),previous=accessDeliveryInfo_(key);
      if(!isActive_(member.Actif))return {key:key,profile:profile,state:'inactive'};
      if(!mailAddressValid_(clean_(profile.email)))return {key:key,profile:profile,state:'no_email'};
      if(previous && ['sent','link_sent'].includes(previous.state) && clean_(previous.detail)===campaign)
        return {key:key,profile:profile,state:'already_sent',previous:previous};
      if(kind==='password')return {key:key,profile:profile,state:'password_ready'};
      return {key:key,profile:profile,state:'ready'};
    });
  });
  const results=[];
  for (let i=0;i<prepared.length;i++) {
    const item=prepared[i];
    let delivery={state:item.state,address:clean_(item.profile.email)};
    if(item.state==='already_sent') {
      delivery={state:'already_sent',address:clean_(item.profile.email),detail:campaign};
    } else if(item.state==='ready'||item.state==='password_ready') {
      try {
        if(MailApp.getRemainingDailyQuota()<1) {
          delivery={state:'quota',address:clean_(item.profile.email),detail:'Quota Google atteint. Reprise automatique au prochain lancement ; accès conservé.'};
        } else {
          const action=accessLocked_(function(){
            assertAdmin_(token);
            const member=getRowsAsObjects_(UC_APP.sheets.membres).find(function(m){return memberKey_(m)===item.key;});
            if(!member||!isActive_(member.Actif))return {type:'inactive'};
            if(!mailAddressValid_(clean_(member.Email)))return {type:'no_email'};
            assertMemberCodeAddress_(member,item.profile);
            if(memberCredentialKind_(member)==='password')return {type:'password',profile:memberProfile_(member)};
            return {type:'temporary',prepared:prepareMemberCode_(member)};
          });
          if(action.type==='inactive') delivery={state:'inactive',address:clean_(item.profile.email)};
          else if(action.type==='no_email') delivery={state:'no_email',address:''};
          else if(action.type==='password') {
            delivery=sendMemberLinkEmail_(action.profile);
            if(delivery.state==='link_sent') delivery.detail=campaign;
          } else {
            delivery=sendMemberAccessEmail_(action.prepared);
            if(delivery.state==='sent') {
              try {
                activatePreparedMemberCode_(action.prepared,false);
                delivery.detail=campaign;
              } catch(error) {
                delivery={state:'error',address:clean_(action.prepared.profile.email),detail:'Mail accepté par Google mais activation du code non confirmée : '+clean_(error.message).slice(0,160)};
              }
            }
          }
        }
      } catch(error) {
        delivery={state:'error',address:clean_(item.profile.email),detail:clean_(error.message).slice(0,250)};
      }
    }
    const saved=rememberAccessDelivery_(item.key,delivery);
    results.push({key:item.key,nom:item.profile.nom,prenom:item.profile.prenom,state:saved.state,at:saved.at,address:saved.address,detail:saved.detail});
  }
  const summary={sent:0,link_sent:0,already_sent:0,no_email:0,error:0,inactive:0,quota:0,total:results.length};
  results.forEach(function(row){if(Object.prototype.hasOwnProperty.call(summary,row.state))summary[row.state]++;else summary.error++;});
  const delivered=summary.sent+summary.link_sent+summary.already_sent;
  return {ok:true,results:results,summary:summary,message:delivered+' membre(s) déjà traité(s) pour le lien d’accueil permanent ; '+summary.quota+' en attente du quota Google, '+summary.no_email+' sans email valide, '+summary.error+' erreur(s). Relancez ce bouton après renouvellement du quota : l’envoi reprendra uniquement sur les membres restant à traiter.'};
}

function createYouthMemberProfile(payload, token) {
  assertYouthRight_(token, 'members');
  return accessLocked_(function(){
    assertYouthRight_(token, 'members');ensureAuditSchema_();payload=payload||{};
    const member={Nom:clean_(payload.nom),Prenom:clean_(payload.prenom),Statut:clean_(payload.statut),Cayenne:clean_(payload.cayenne),Email:clean_(payload.email),Telephone:clean_(payload.telephone),Actif:'Oui'};
    if(!member.Nom||!member.Prenom)throw new Error('Nom et prénom obligatoires.');
    if(!['Sociétaire','Aspirant'].includes(member.Statut))throw new Error('Le Bureau des jeunes peut créer uniquement des Sociétaires ou Aspirants.');
    if(!getOptionList_('E',UC_APP.defaults.cayennes).includes(member.Cayenne))throw new Error('Choisissez une Cayenne dans la liste.');
    if(member.Email&&!mailAddressValid_(member.Email))throw new Error('Adresse mail invalide.');
    if(getRowsAsObjects_(UC_APP.sheets.membres).some(function(m){return legacyMemberKey_(m)===legacyMemberKey_(member);}))throw new Error('Ce membre existe déjà.');
    member.ID_Membre='MEM-'+Utilities.getUuid();member.Cle_Historique='';queueFollowup_(calendarRows_().map(function(e){return e.ID_Evenement;}));upsertMember_(member);
    return {ok:true,profile:memberProfile_(member),message:'Membre ajouté. La gestion de son accès reste réservée au bureau principal.'};
  });
}
function createYouthMemberAccess(payload, token) {
  assertYouthAdmin_(token);
  throw new Error('La création des codes d’accès est réservée au bureau principal.');
}

function createMemberAccess(payload, token) {
  const result = accessLocked_(function() {
    assertAdmin_(token);
    ensureAuditSchema_();
    payload = payload || {};
    const member = {Nom: clean_(payload.nom), Prenom: clean_(payload.prenom), Statut: clean_(payload.statut),
      Cayenne: clean_(payload.cayenne), Email: clean_(payload.email), Telephone: clean_(payload.telephone), Actif: 'Oui'};
    if (!member.Nom || !member.Prenom) throw new Error('Nom et prénom obligatoires.');
    if (!getOptionList_('D', UC_APP.defaults.statuses).includes(member.Statut) || !getOptionList_('E', UC_APP.defaults.cayennes).includes(member.Cayenne)) throw new Error('Choisissez un statut et une Cayenne dans les listes.');
    if (Object.keys(member).filter(function(k) { return k !== 'Telephone'; }).some(function(k) { return member[k].length > 200 || /^[=+@]/.test(member[k]); })) throw new Error('Un champ est invalide ou trop long.');
    assertMemberTelephone_(member.Telephone);
    if (getRowsAsObjects_(UC_APP.sheets.membres).some(function(m) { return legacyMemberKey_(m) === legacyMemberKey_(member); })) throw new Error('Ce membre existe déjà. Créez son code depuis la liste.');
    if (member.Email && !mailAddressValid_(member.Email)) throw new Error('Adresse mail invalide.');
    member.ID_Membre = 'MEM-' + Utilities.getUuid();
    member.Cle_Historique = '';
    const key = memberKey_(member);
    queueFollowup_(calendarRows_().map(function(e) { return e.ID_Evenement; }));
    upsertMember_(member);
    return issueMemberCode_(key, false);
  });
  if (result && result.code) {
    result.delivery=sendMemberAccessEmail_(result);
    rememberAccessDelivery_(result.key,result.delivery);
  }
  return result;
}

function changeYouthBureauCode(newCode, token) {
  return accessLocked_(function() {
    assertAdmin_(token);
    bureauSecretSet_('jeunes',newCode);
    return {ok:true};
  });
}

function changeBureauCode(newCode, token) {
  return accessLocked_(function() {
    assertAdmin_(token);
    bureauSecretSet_('bureau',newCode);
    return {ok:true};
  });
}
