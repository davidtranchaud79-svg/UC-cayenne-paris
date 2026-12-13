import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {createHash,randomUUID,pbkdf2Sync,timingSafeEqual} from 'node:crypto';

const source=name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8');
const base='https://script.google.com/macros/s/AKfyTESTBUREAU123/exec';
const password='Une longue phrase personnelle 42 !';
const replacement='Le nouveau secret des Bureaux 87 !';
const neutral='Demande prise en compte. Si cette adresse correspond à un accès Bureau actif et qu’un envoi est possible, vous recevrez un lien de récupération. Vérifiez votre boîte de réception et vos courriers indésirables.';
const expected={ok:true,message:neutral};
const plain=value=>JSON.parse(JSON.stringify(value));

function fixture(){
  const props=new Map(),cache=new Map(),mail=[],attempted=[],sleeps=[],mailLocks=[];
  const members=[
    {ID_Membre:'MEM-A',Nom:'Exemple',Prenom:'Alex',Statut:'Compagnon',Cayenne:'Paris',Email:'alex@example.test',Actif:'Oui'},
    {ID_Membre:'MEM-U',Nom:'Jeune',Prenom:'Lou',Statut:'Aspirant',Cayenne:'Paris',Email:'lou@example.test',Actif:'Oui'},
    {ID_Membre:'MEM-O',Nom:'Autre',Prenom:'Camille',Statut:'Compagnon',Cayenne:'Paris',Email:'camille@example.test',Actif:'Oui'}
  ];
  let now=Date.now(),locked=false,quota=100,sendError=false,quotaError=false,onSend=null,onDerive=null,derivations=0;
  class Clock extends Date{constructor(...args){super(...(args.length?args:[now]));}static now(){return now;}}
  const properties={getProperties:()=>Object.fromEntries(props),getProperty:key=>props.get(key)??null,setProperty:(key,value)=>props.set(key,value),deleteProperty:key=>props.delete(key),setProperties:values=>{Object.entries(values).forEach(([key,value])=>props.set(key,value));}};
  const ctx=vm.createContext({Date:Clock,Set,JSON,Object,
    UC_APP:{sheets:{membres:'MEMBRES'},defaults:{webAppUrl:base}},
    clean_:value=>String(value??'').trim(),personKey_:(_a,_b,email)=>email,isActive_:value=>value!=='Non'&&value!==false,
    ensureAuditSchema_:()=>{},getRowsAsObjects_:()=>members,sortMemberObjects_:rows=>rows,
    mailAddressValid_:value=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),getAppUrls_:()=>({publicUrl:base}),
    PropertiesService:{getScriptProperties:()=>properties},
    CacheService:{getScriptCache:()=>({get:key=>cache.get(key)??null,put:(key,value)=>cache.set(key,value),remove:key=>cache.delete(key)})},
    LockService:{getScriptLock:()=>({waitLock:()=>{assert.equal(locked,false,'No nested lock');locked=true;},releaseLock:()=>{locked=false;}})},
    Utilities:{getUuid:randomUUID,DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},computeDigest:(_type,text)=>Array.from(createHash('sha256').update(text).digest()),
      sleep:ms=>{sleeps.push({ms,locked});now+=ms;}},
    MailApp:{getRemainingDailyQuota:()=>{if(quotaError)throw Error('quota provider failed');return quota;},sendEmail:message=>{
      attempted.push(message);mailLocks.push(locked);assert.equal(locked,false,'Mail must be sent outside lock');
      if(onSend){const callback=onSend;onSend=null;callback(message);}
      if(sendError)throw Error('provider failure must not leak '+message.body);mail.push(message);
    }},
    bureauSecretCheck_:(kind,code)=>String(code)===({bureau:'COMMON-BUREAU-TEST',jeunes:'COMMON-YOUTH-TEST'})[kind]?'shared-'+kind:'',
    bureauSecretVersion_:kind=>'shared-'+kind,
    // The real PBKDF2 implementation is independently covered by crypto and invitation integration tests.
    bureauPasswordDerive_:(value,salt,iterations)=>{
      assert.equal(locked,false,'KDF must be outside lock');assert.equal(iterations,600000);assert.match(salt,/^[a-f0-9]{64}$/);derivations++;
      if(onDerive){const callback=onDerive;onDerive=null;callback();}
      return pbkdf2Sync(value,Buffer.from(salt,'hex'),3,32,'sha256').toString('hex');
    },
    bureauPasswordEqual_:(a,b)=>a.length===b.length&&timingSafeEqual(Buffer.from(a,'hex'),Buffer.from(b,'hex'))
  });
  vm.runInContext(['Access.gs','BureauProfiles.gs','BureauInvitations.gs'].map(source).join('\n'),ctx);
  ctx.memberAliases_=member=>[member.ID_Membre,member.Email].filter(Boolean);
  ctx.memberCodeHash_=member=>ctx.memberAliases_(member).map(key=>props.get(ctx.memberAccessKey_(key))).find(Boolean)||'';
  ctx.assertAdmin_=token=>{const session=ctx.assertBureauSession_(token);if(!session.administrator)throw Error('Accès réservé à un administrateur.');return session;};
  const shared=ctx.loginBureau('COMMON-BUREAU-TEST').token;
  function memberPassword(key,secret='Ancien mot de passe membre '+key){
    const member=members.find(member=>member.ID_Membre===key),old=ctx.memberCodeHash_(member);
    if(old)props.delete('uc.code.'+old);
    const hash=ctx.passwordHash_(secret);props.set('uc.code.'+hash,key);props.set(ctx.memberAccessKey_(key),hash);props.set(ctx.memberCredentialKindKey_(key),'password');return secret;
  }
  function profile(key='MEM-U'){return ctx.bureauProfileView_(members.find(member=>member.ID_Membre===key));}
  function save(key='MEM-U',bureau={enabled:true,administrator:false,modules:{agapes:'read'}},youth={enabled:true,rights:['attendance']},sendInvitation=false){
    return ctx.saveBureauAccessProfile({key,version:profile(key).version,bureau,youth,sendInvitation},shared);
  }
  function token(kind='reset',index){
    const messages=mail.filter(message=>message.body.includes('#'+kind+'=')),message=messages[index??messages.length-1];
    const found=message?.body.match(new RegExp('#'+kind+'=([a-f0-9]{64})'));assert.ok(found,'Mail contains the '+kind+' fragment');return found[1];
  }
  function invite(key='MEM-U'){return ctx.sendBureauAccessInvitation(key,profile(key).version,shared);}
  function enroll(key='MEM-U',bureau,youth){
    save(key,bureau,youth,true);
    const member=members.find(member=>member.ID_Membre===key);
    ctx.completeBureauInvitation(token('invite'),member.Email,password,password);
  }
  function request(email='lou@example.test'){return ctx.requestBureauPasswordReset(email);}
  function complete(raw=token(),email='lou@example.test',chosen=replacement){return ctx.completeBureauPasswordReset(raw,email,chosen,chosen);}
  return {ctx,props,cache,mail,attempted,sleeps,mailLocks,members,shared,profile,save,token,invite,enroll,request,complete,memberPassword,
    advance:ms=>{now+=ms;},setQuota:value=>{quota=value;},setSendError:value=>{sendError=value;},setQuotaError:value=>{quotaError=value;},
    duringSend:callback=>{onSend=callback;},duringDerive:callback=>{onDerive=callback;},clearMail:()=>{mail.length=0;attempted.length=0;mailLocks.length=0;},
    get derivations(){return derivations;},get now(){return now;}};
}

test('demande privée : même réponse, lien haché de 30 minutes, envoi et plancher hors verrou',()=>{
  const f=fixture();f.enroll();f.clearMail();
  const before=f.ctx.bureauPasswordRecord_('MEM-U'),version=f.profile().version,result=f.request(' LOU@EXAMPLE.TEST '),raw=f.token();
  assert.deepEqual(plain(result),expected);assert.equal(f.mail.length,1);assert.equal(f.mail[0].to,'lou@example.test');
  assert.match(f.mail[0].subject,/récupérer votre mot de passe Bureau/);assert.match(f.mail[0].body,new RegExp('mot-de-passe-bureau#reset='+raw));
  assert.match(f.mail[0].htmlBody,/30 minutes/);assert.ok(!f.mail[0].htmlBody.includes('#invite='));
  const stored=f.ctx.bureauPasswordResetRecord_('MEM-U');assert.equal(stored.expiresAt-stored.at,30*60*1000);assert.equal(stored.state,'sent');
  assert.equal(f.ctx.bureauPasswordRecord_('MEM-U').revision,before.revision);assert.equal(f.profile().version,version,'A public request must not conflict with admin profile editing');
  assert.ok(!JSON.stringify([...f.props]).includes(raw));assert.ok(!JSON.stringify(result).includes(raw));
  assert.deepEqual(f.mailLocks,[false]);assert.deepEqual(f.sleeps,[{ms:750,locked:false}]);
  const info=f.ctx.getBureauPasswordResetInfo(raw);assert.equal(info.prenom,'Lou');assert.equal(info.emailHint,'lo***@example.test');
  assert.deepEqual(Object.keys(info).sort(),['bureauEnabled','emailHint','expiresAt','ok','prenom','youthEnabled']);
  assert.equal(f.ctx.bureauPasswordResetRecord_('MEM-U').state,'sent','A preview must not consume the link');
  assert.equal(f.ctx.loginBureauWithPassword('lou@example.test',password).key,'MEM-U');
});

test('réponse identique et aucun mail pour une adresse inconnue, invalide ou un accès non récupérable',()=>{
  const scenarios=[
    f=>({email:'unknown@example.test'}),f=>({email:'invalid'}),f=>({email:'x'.repeat(10000)}),f=>({email:null}),f=>({email:{toString:0}}),
    f=>{f.save();return {};},
    f=>{f.memberPassword('MEM-U');f.save();f.ctx.issueBureauPersonalCode('MEM-U',f.profile().version,f.shared);return {};},
    f=>{f.enroll();f.members[1].Actif='Non';return {};},
    f=>{f.enroll();f.members[2].Email='lou@example.test';return {};},
    f=>{f.enroll();f.members[1].Email='new@example.test';return {email:'new@example.test'};},
    f=>{f.enroll();f.save('MEM-U',{enabled:false,administrator:false,modules:{}},{enabled:false,rights:[]});return {};},
    f=>{f.enroll();f.ctx.revokeBureauPersonalCode('MEM-U',f.profile().version,f.shared);return {};},
    f=>{f.enroll();f.props.set(f.ctx.bureauPasswordProperty_('MEM-U'),'broken');return {};}
  ];
  for(const scenario of scenarios){
    const f=fixture(),options=scenario(f);f.clearMail();
    const result=f.request(Object.hasOwn(options,'email')?options.email:'lou@example.test');
    assert.deepEqual(plain(result),expected);assert.equal(f.mail.length,0);assert.equal(f.ctx.bureauPasswordResetRecord_('MEM-U'),null);
    assert.deepEqual(f.sleeps,[{ms:750,locked:false}]);
  }
});

test('seuls les droits Bureau actifs accordés permettent la récupération, y compris Youth seul',()=>{
  const f=fixture();f.enroll('MEM-U',{enabled:false,administrator:false,modules:{}},{enabled:true,rights:['attendance']});f.clearMail();
  assert.deepEqual(plain(f.request()),expected);const info=f.ctx.getBureauPasswordResetInfo(f.token());
  assert.equal(info.bureauEnabled,false);assert.equal(info.youthEnabled,true);
  const result=f.complete();assert.equal(result.bureauEnabled,false);assert.equal(result.youthEnabled,true);
  assert.equal(f.ctx.loginYouthBureauWithPassword('lou@example.test',replacement).profile.prenom,'Lou');
  assert.throws(()=>f.ctx.loginBureauWithPassword('lou@example.test',replacement),/incorrect/);
});

test('la récupération est indépendante des invitations administrateur et refuse les jetons d’un autre usage',()=>{
  const f=fixture();f.enroll();f.advance(60001);f.invite();const invitation=f.token('invite');
  const invitationBefore=f.props.get(f.ctx.bureauInvitationProperty_('MEM-U'));
  f.request();const reset=f.token();assert.equal(f.props.get(f.ctx.bureauInvitationProperty_('MEM-U')),invitationBefore);
  assert.equal(f.ctx.getBureauInvitationInfo(invitation).ok,true);assert.equal(f.ctx.getBureauPasswordResetInfo(reset).ok,true);
  assert.notEqual(f.ctx.bureauInvitationHash_(reset),f.ctx.bureauPasswordResetHash_(reset));
  assert.throws(()=>f.ctx.getBureauPasswordResetInfo(invitation),/récupération invalide ou expiré/);
  assert.throws(()=>f.ctx.completeBureauPasswordReset(invitation,'lou@example.test',replacement,replacement),/récupération invalide ou expiré/);
  assert.throws(()=>f.ctx.getBureauInvitationInfo(reset),/Invitation invalide ou expirée/);
  assert.throws(()=>f.ctx.completeBureauInvitation(reset,'lou@example.test',replacement,replacement),/Invitation invalide ou expirée/);
  f.complete(reset);
  assert.equal(f.profile().invitation.state,'cancelled');assert.throws(()=>f.ctx.getBureauInvitationInfo(invitation),/invalide ou expirée/);
});

test('rotation atomique du password, code et sessions sans modification des droits ni du mot de passe membre',()=>{
  const f=fixture(),legacy=f.memberPassword('MEM-U');f.enroll();
  const code=f.ctx.issueBureauPersonalCode('MEM-U',f.profile().version,f.shared).code;
  const main=f.ctx.loginBureauWithPassword('lou@example.test',password).token,youth=f.ctx.loginYouthBureauWithPassword('lou@example.test',password).token,codeSession=f.ctx.loginBureau(code).token;
  const memberHash=f.ctx.memberCodeHash_(f.members[1]),grant=f.props.get(f.ctx.bureauProfileProperty_('MEM-U')),youthGrant=f.props.get(f.ctx.youthGrantKey_('MEM-U'));
  const old=f.ctx.bureauPasswordRecord_('MEM-U');f.clearMail();f.request();const raw=f.token();
  assert.equal(f.ctx.getBureauSessionInfo(main).key,'MEM-U');assert.equal(f.ctx.getBureauSessionInfo(codeSession).key,'MEM-U');
  const result=f.complete(raw),current=f.ctx.bureauPasswordRecord_('MEM-U');
  assert.equal(result.ok,true);assert.equal(result.adminUrl,base+'?page=admin');assert.equal(result.youthUrl,base+'?page=jeunes');assert.ok(!('token' in result));
  assert.notEqual(current.salt,old.salt);assert.notEqual(current.revision,old.revision);assert.notEqual(current.hash,old.hash);assert.equal(current.iterations,600000);
  assert.equal(current.hash,pbkdf2Sync(replacement,Buffer.from(current.salt,'hex'),3,32,'sha256').toString('hex'));
  assert.equal(f.ctx.bureauPasswordResetRecord_('MEM-U').state,'used');assert.equal(f.ctx.bureauIsEnrolled_('MEM-U'),true);
  assert.equal(f.ctx.bureauPersonalCodeRecord_('MEM-U'),null);assert.equal(f.ctx.memberCodeHash_(f.members[1]),memberHash);
  assert.equal(f.props.get(f.ctx.bureauProfileProperty_('MEM-U')),grant);assert.equal(f.props.get(f.ctx.youthGrantKey_('MEM-U')),youthGrant);
  for(const session of [main,codeSession])assert.throws(()=>f.ctx.getBureauSessionInfo(session),/SESSION_EXPIRED/);
  assert.throws(()=>f.ctx.assertYouthAdmin_(youth),/SESSION_EXPIRED/);assert.throws(()=>f.ctx.loginBureau(code),/incorrect/);
  assert.throws(()=>f.ctx.loginBureauWithPassword('lou@example.test',password),/incorrect/);
  assert.equal(f.ctx.loginBureauWithPassword('lou@example.test',replacement).key,'MEM-U');assert.equal(f.ctx.loginMember(legacy).profile.prenom,'Lou');
  assert.throws(()=>f.ctx.loginBureau(legacy),/incorrect/);
  assert.throws(()=>f.complete(raw),/récupération invalide ou expiré/);assert.throws(()=>f.ctx.getBureauPasswordResetInfo(raw),/récupération invalide ou expiré/);
  const notification=f.mail.find(message=>message.subject.includes('a été modifié'));assert.ok(notification);assert.equal(notification.to,'lou@example.test');
  for(const secret of [raw,password,replacement,current.salt,current.hash])assert.ok(!notification.body.includes(secret));
  assert.ok(!JSON.stringify(result).includes(current.hash));assert.ok(!JSON.stringify([...f.props]).includes(replacement));
});

test('expiration à 30 minutes, mauvais email et jetons malformés ne consomment ni ne modifient de mot de passe',()=>{
  const f=fixture();f.enroll();f.request();const raw=f.token(),before=f.ctx.bureauPasswordRecord_('MEM-U');
  assert.throws(()=>f.complete(raw,'camille@example.test'),/récupération invalide ou expiré/);
  for(const invalid of ['',null,{},'x'.repeat(64),'<script>alert(1)</script>',raw+'a'])assert.throws(()=>f.ctx.getBureauPasswordResetInfo(invalid),/récupération invalide ou expiré/);
  assert.equal(f.ctx.getBureauPasswordResetInfo(raw).ok,true);
  f.advance(30*60*1000);
  assert.throws(()=>f.ctx.getBureauPasswordResetInfo(raw),/récupération invalide ou expiré/);assert.throws(()=>f.complete(raw),/récupération invalide ou expiré/);
  assert.equal(f.ctx.bureauPasswordRecord_('MEM-U').revision,before.revision);assert.equal(f.ctx.loginBureauWithPassword('lou@example.test',password).key,'MEM-U');
});

test('cooldown et trois demandes par heure ne remplacent pas le lien déjà envoyé',()=>{
  const f=fixture();f.enroll();f.clearMail();f.request();const first=f.token(),record=f.props.get(f.ctx.bureauPasswordResetProperty_('MEM-U'));
  assert.deepEqual(plain(f.request(' LOU@EXAMPLE.TEST ')),expected);assert.equal(f.mail.length,1);assert.equal(f.props.get(f.ctx.bureauPasswordResetProperty_('MEM-U')),record);
  assert.equal(f.ctx.getBureauPasswordResetInfo(first).ok,true);
  f.advance(60001);f.request();assert.equal(f.mail.length,2);assert.throws(()=>f.ctx.getBureauPasswordResetInfo(first),/récupération invalide ou expiré/);
  f.advance(60001);f.request();const third=f.token(),thirdRecord=f.props.get(f.ctx.bureauPasswordResetProperty_('MEM-U'));
  f.advance(60001);assert.deepEqual(plain(f.request()),expected);assert.equal(f.mail.length,3);assert.equal(f.props.get(f.ctx.bureauPasswordResetProperty_('MEM-U')),thirdRecord);
  assert.equal(f.ctx.getBureauPasswordResetInfo(third).ok,true);
  f.advance(3600001);f.request();assert.equal(f.mail.length,4);
});

test('budget global de 30 demandes par heure couvre aussi les adresses inconnues et les propriétés expirent',()=>{
  const f=fixture();f.enroll();f.clearMail();
  for(let i=0;i<30;i++)assert.deepEqual(plain(f.request('unknown'+i+'@example.test')),expected);
  assert.deepEqual(plain(f.request()),expected);assert.equal(f.mail.length,0);assert.equal(f.ctx.bureauPasswordResetRecord_('MEM-U'),null);
  const rateKeys=()=>[...f.props.keys()].filter(key=>key.startsWith('uc.bureau.password-reset.rate.'));
  assert.equal(rateKeys().length,31);assert.ok(!rateKeys().some(key=>key.includes('@')));
  f.advance(3600001);f.request();assert.equal(f.mail.length,1);assert.equal(rateKeys().length,2);
  const attempts=JSON.parse(f.props.get('uc.bureau.password-reset.rate.global'));assert.equal(attempts.times.length,1);
});

test('quota nul ou erreur fournisseur donnent la même réponse et conservent le password et l’invitation admin',()=>{
  for(const fail of [f=>f.setQuota(0),f=>f.setQuotaError(true),f=>f.setSendError(true)]){
    const f=fixture();f.enroll();f.advance(60001);f.invite();const adminToken=f.token('invite'),adminRecord=f.props.get(f.ctx.bureauInvitationProperty_('MEM-U'));
    f.clearMail();const credential=f.ctx.bureauPasswordRecord_('MEM-U');fail(f);
    assert.deepEqual(plain(f.request()),expected);assert.equal(f.mail.length,0);assert.equal(f.ctx.bureauPasswordResetRecord_('MEM-U').state,'failed');
    assert.equal(f.props.get(f.ctx.bureauInvitationProperty_('MEM-U')),adminRecord);assert.equal(f.ctx.getBureauInvitationInfo(adminToken).ok,true);
    assert.equal(f.ctx.bureauPasswordRecord_('MEM-U').revision,credential.revision);assert.equal(f.ctx.loginBureauWithPassword('lou@example.test',password).key,'MEM-U');
    const raw=f.attempted[0]?.body.match(/#reset=([a-f0-9]{64})/)?.[1];if(raw)assert.throws(()=>f.ctx.getBureauPasswordResetInfo(raw),/récupération invalide ou expiré/);
  }
});

test('le lien est inutilisable pendant l’envoi et toute révocation pendant le callback annule le mail',()=>{
  const f=fixture();f.enroll();f.clearMail();
  let pendingRejected=false;
  f.duringSend(message=>{
    const raw=message.body.match(/#reset=([a-f0-9]{64})/)[1];
    try{f.ctx.getBureauPasswordResetInfo(raw);}catch(error){pendingRejected=/récupération invalide ou expiré/.test(error.message);}
    f.save('MEM-U',{enabled:true,administrator:false,modules:{contacts:'read'}});
  });
  assert.deepEqual(plain(f.request()),expected);assert.equal(pendingRejected,true);assert.equal(f.mail.length,1);
  assert.throws(()=>f.ctx.getBureauPasswordResetInfo(f.token()),/récupération invalide ou expiré/);
  assert.equal(f.ctx.bureauPasswordResetRecord_('MEM-U').state,'cancelled');assert.equal(f.ctx.loginBureauWithPassword('lou@example.test',password).key,'MEM-U');
});

test('l’annulation centrale couvre une invitation absente ou déjà utilisée et ne permet pas de faire revivre un lien',()=>{
  for(const invitationAbsent of [false,true]){
    const f=fixture();f.enroll();if(invitationAbsent)f.props.delete(f.ctx.bureauInvitationProperty_('MEM-U'));
    f.request();const raw=f.token();
    f.save('MEM-U',{enabled:true,administrator:false,modules:{contacts:'read'}});f.save();
    assert.equal(f.ctx.bureauPasswordResetRecord_('MEM-U').state,'cancelled');assert.throws(()=>f.ctx.getBureauPasswordResetInfo(raw),/récupération invalide ou expiré/);
  }
  const f=fixture();f.enroll();f.request();const raw=f.token();
  f.ctx.saveYouthProfile({key:'MEM-U',enabled:true,rights:['events']},f.shared);
  f.ctx.saveYouthProfile({key:'MEM-U',enabled:true,rights:['attendance']},f.shared);
  assert.throws(()=>f.ctx.getBureauPasswordResetInfo(raw),/récupération invalide ou expiré/);
});

test('changement email, inactivité, collision, code, suppression et révocation Bureau invalident le reset',()=>{
  const actions=[
    f=>{f.ctx.bureauCancelInvitationForMember_('MEM-U');f.members[1].Email='new@example.test';},
    f=>{f.members[1].Actif='Non';},f=>{f.members[2].Email='lou@example.test';},
    f=>f.ctx.issueBureauPersonalCode('MEM-U',f.profile().version,f.shared),
    f=>f.ctx.deleteBureauAccessForMember_('MEM-U'),
    f=>f.ctx.revokeBureauPersonalCode('MEM-U',f.profile().version,f.shared)
  ];
  for(const action of actions){
    const f=fixture();f.enroll();f.request();const raw=f.token();action(f);
    assert.throws(()=>f.ctx.getBureauPasswordResetInfo(raw),/récupération invalide ou expiré/);assert.throws(()=>f.complete(raw),/récupération invalide ou expiré/);
    if(!f.ctx.bureauPasswordRecord_('MEM-U')){f.clearMail();f.advance(60001);assert.deepEqual(plain(f.request()),expected);assert.equal(f.mail.length,0);}
  }
});

test('activation d’une invitation administrateur annule un reset existant lors du changement de password',()=>{
  const f=fixture();f.enroll();f.advance(60001);f.invite();const invitation=f.token('invite');f.request();const raw=f.token();
  f.ctx.completeBureauInvitation(invitation,'lou@example.test',replacement,replacement);
  assert.equal(f.ctx.bureauPasswordResetRecord_('MEM-U').state,'cancelled');assert.throws(()=>f.complete(raw),/récupération invalide ou expiré/);
  assert.equal(f.ctx.loginBureauWithPassword('lou@example.test',replacement).key,'MEM-U');
});

test('droits, email, credentials, expiration et remplacement de lien sont revérifiés après le KDF hors verrou',()=>{
  const races=[
    f=>f.save('MEM-U',{enabled:false,administrator:false,modules:{}},{enabled:false,rights:[]}),
    f=>{f.members[1].Email='other@example.test';},
    f=>f.ctx.revokeBureauPersonalCode('MEM-U',f.profile().version,f.shared),
    f=>f.memberPassword('MEM-U','Une autre phrase membre à conserver'),
    f=>f.advance(30*60*1000),
    f=>{f.advance(60001);f.request();}
  ];
  for(const race of races){
    const f=fixture();f.enroll();f.request();const raw=f.token(),before=f.ctx.bureauPasswordRecord_('MEM-U');f.duringDerive(()=>race(f));
    assert.throws(()=>f.complete(raw),/récupération invalide ou expiré/);
    const current=f.ctx.bureauPasswordRecord_('MEM-U');if(current)assert.equal(current.revision,before.revision);
    assert.ok(!f.mail.some(message=>message.subject.includes('a été modifié')));
  }
});

test('validation du nouveau password ne consomme pas le lien, et le budget KDF est réservé avant calcul',()=>{
  const f=fixture();f.enroll();f.request();const raw=f.token(),before=f.derivations;
  for(const weak of ['court','aaaaaaaaaaaaaaaa','azertyuiop123456789','x'.repeat(129)])assert.throws(()=>f.ctx.completeBureauPasswordReset(raw,'lou@example.test',weak,weak),/mot de passe|prévisible/);
  assert.throws(()=>f.ctx.completeBureauPasswordReset(raw,'lou@example.test',replacement,replacement+'x'),/correspondent/);
  assert.equal(f.derivations,before);assert.equal(f.ctx.getBureauPasswordResetInfo(raw).ok,true);
  f.ctx.bureauPasswordDerive_=()=>{throw Error('KDF temporarily unavailable');};
  for(let i=0;i<8;i++)assert.throws(()=>f.complete(raw),/KDF temporarily unavailable/);
  assert.throws(()=>f.complete(raw),/Connexion momentanément limitée/);
  assert.equal(f.ctx.bureauPasswordResetRecord_('MEM-U').state,'sent');assert.equal(f.ctx.bureauPasswordRecord_('MEM-U').revision.length>0,true);
});

test('notification de modification après commit : échec ou quota ne remet jamais le jeton en service',()=>{
  for(const fail of [f=>f.setQuota(0),f=>f.setSendError(true),f=>f.setQuotaError(true)]){
    const f=fixture();f.enroll();f.clearMail();f.request();const raw=f.token();fail(f);
    assert.equal(f.complete(raw).ok,true);assert.equal(f.ctx.bureauPasswordResetRecord_('MEM-U').state,'used');
    assert.throws(()=>f.complete(raw),/récupération invalide ou expiré/);
    assert.equal(f.ctx.loginBureauWithPassword('lou@example.test',replacement).key,'MEM-U');
  }
  const f=fixture();f.enroll();f.request();const raw=f.token();let consumedBeforeNotification=false;
  f.duringSend(message=>{consumedBeforeNotification=message.subject.includes('a été modifié')&&f.ctx.bureauPasswordResetRecord_('MEM-U').state==='used';});
  f.complete(raw);assert.equal(consumedBeforeNotification,true);assert.ok(f.mailLocks.every(value=>value===false));
});

test('le dernier administrateur garde son accès utilisable et l’URL officielle ne peut pas être remplacée',()=>{
  const f=fixture();f.enroll('MEM-A',{enabled:true,administrator:true,modules:{}},{enabled:false,rights:[]});f.clearMail();
  f.request('alex@example.test');const raw=f.token();f.complete(raw,'alex@example.test');
  assert.equal(f.ctx.bureauUsableAdministrators_().length,1);assert.equal(f.ctx.loginBureauWithPassword('alex@example.test',replacement).administrator,true);
  const g=fixture();g.enroll();g.clearMail();g.ctx.getAppUrls_=()=>({publicUrl:'https://example.test/collect'});
  assert.deepEqual(plain(g.request()),expected);assert.equal(g.mail.length,0);assert.equal(g.ctx.bureauPasswordResetRecord_('MEM-U'),null);
});
