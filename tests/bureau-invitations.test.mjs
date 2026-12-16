import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {createHash,randomUUID,pbkdf2Sync,timingSafeEqual} from 'node:crypto';

const source=name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8');
const base='https://script.google.com/macros/s/AKfyTESTBUREAU123/exec';
const password='Une longue phrase personnelle 42 !';
function fixture(realCrypto=false){
  const props=new Map(),cache=new Map(),mail=[];
  const members=[
    {ID_Membre:'MEM-A',Nom:'Exemple',Prenom:'Alex',Statut:'Compagnon',Cayenne:'Paris',Email:'alex@example.test',Actif:'Oui'},
    {ID_Membre:'MEM-U',Nom:'Jeune',Prenom:'Lou',Statut:'Aspirant',Cayenne:'Paris',Email:'lou@example.test',Actif:'Oui'},
    {ID_Membre:'MEM-O',Nom:'Autre',Prenom:'Camille',Statut:'Compagnon',Cayenne:'Paris',Email:'camille@example.test',Actif:'Oui'}
  ];
  let now=Date.now(),locked=false,quota=100,sendError=false,onSend=null,onDerive=null,reads=0,derivations=0;
  class Clock extends Date{constructor(...args){super(...(args.length?args:[now]));}static now(){return now;}}
  const properties={getProperties:()=>Object.fromEntries(props),getProperty:key=>props.get(key)??null,setProperty:(key,value)=>props.set(key,value),deleteProperty:key=>props.delete(key),setProperties:values=>{Object.entries(values).forEach(([key,value])=>props.set(key,value));}};
  const ctx=vm.createContext({Date:Clock,Set,JSON,Object,
    UC_APP:{sheets:{membres:'MEMBRES'},defaults:{webAppUrl:base}},
    clean_:value=>String(value??'').trim(),personKey_:(_a,_b,email)=>email,isActive_:value=>value!=='Non'&&value!==false,
    ensureAuditSchema_:()=>{},getRowsAsObjects_:()=>{reads++;return members;},sortMemberObjects_:rows=>rows,
    mailAddressValid_:value=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),getAppUrls_:()=>({publicUrl:base}),
    PropertiesService:{getScriptProperties:()=>properties},
    CacheService:{getScriptCache:()=>({get:key=>cache.get(key)??null,put:(key,value)=>cache.set(key,value),remove:key=>cache.delete(key)})},
    LockService:{getScriptLock:()=>({waitLock:()=>{assert.equal(locked,false,'No nested lock');locked=true;},releaseLock:()=>{locked=false;}})},
    Utilities:{getUuid:randomUUID,DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},computeDigest:(_type,text)=>Array.from(createHash('sha256').update(text).digest()),newBlob:value=>({getBytes:()=>Array.from(Buffer.from(String(value),'utf8'),byte=>byte>127?byte-256:byte)})},
    MailApp:{getRemainingDailyQuota:()=>quota,sendEmail:message=>{assert.equal(locked,false,'Mail must be sent outside lock');if(onSend){const callback=onSend;onSend=null;callback(message);}if(sendError)throw Error('provider failure');mail.push(message);}},
    bureauSecretCheck_:(kind,code)=>String(code)===({bureau:'COMMON-BUREAU-TEST',jeunes:'COMMON-YOUTH-TEST'})[kind]?'shared-'+kind:'',
    bureauSecretVersion_:kind=>'shared-'+kind,
    // Crypto vectors/cost are tested independently; this fixture tests orchestration and races.
    bureauPasswordDerive_:(value,salt,iterations)=>{assert.equal(locked,false,'KDF must be outside lock');assert.equal(iterations,600000);derivations++;if(onDerive){const callback=onDerive;onDerive=null;callback();}return pbkdf2Sync(value,Buffer.from(salt,'hex'),3,32,'sha256').toString('hex');},
    bureauPasswordEqual_:(a,b)=>a.length===b.length&&timingSafeEqual(Buffer.from(a,'hex'),Buffer.from(b,'hex'))
  });
  vm.runInContext(['Access.gs','BureauProfiles.gs','BureauInvitations.gs'].map(source).join('\n'),ctx);
  if(realCrypto){
    vm.runInContext(source('BureauPasswordCrypto.gs'),ctx);
    const derive=ctx.bureauPasswordDerive_;
    ctx.bureauPasswordDerive_=(value,salt,iterations)=>{assert.equal(locked,false,'Real KDF must also run outside lock');derivations++;return derive(value,salt,iterations);};
  }
  ctx.memberAliases_=member=>[member.ID_Membre,member.Email].filter(Boolean);
  ctx.memberCodeHash_=member=>ctx.memberAliases_(member).map(key=>props.get(ctx.memberAccessKey_(key))).find(Boolean)||'';
  ctx.assertAdmin_=token=>{const session=ctx.assertBureauSession_(token);if(!session.administrator)throw Error('Accès réservé à un administrateur.');return session;};
  let shared=ctx.loginBureau('COMMON-BUREAU-TEST').token;
  function memberPassword(key,secret='Ancien mot de passe membre '+key){const member=members.find(member=>member.ID_Membre===key),old=ctx.memberCodeHash_(member);if(old)props.delete('uc.code.'+old);const hash=ctx.passwordHash_(secret);props.set('uc.code.'+hash,key);props.set(ctx.memberAccessKey_(key),hash);props.set(ctx.memberCredentialKindKey_(key),'password');return secret;}
  function profile(key='MEM-U'){return ctx.bureauProfileView_(members.find(member=>member.ID_Membre===key));}
  function save(key='MEM-U',bureau={enabled:true,administrator:false,modules:{agapes:'read'}},youth={enabled:true,rights:['attendance']},sendInvitation=false){
    return ctx.saveBureauAccessProfile({key,version:profile(key).version,bureau,youth,sendInvitation},shared);
  }
  function invite(key='MEM-U'){return ctx.sendBureauAccessInvitation(key,profile(key).version,shared);}
  function token(index=mail.length-1){const value=mail[index]?.body.match(/#invite=([a-f0-9]{64})/);assert.ok(value,'Mail contains the activation fragment');return value[1];}
  function activate(key='MEM-U',newPassword=password){const member=members.find(member=>member.ID_Membre===key);return ctx.completeBureauInvitation(token(),member.Email,newPassword,newPassword);}
  return {ctx,props,cache,mail,members,get shared(){return shared;},profile,save,invite,token,activate,memberPassword,refresh:()=>{shared=ctx.loginBureau('COMMON-BUREAU-TEST').token;},
    advance:ms=>{now+=ms;},setQuota:value=>{quota=value;},setSendError:value=>{sendError=value;},duringSend:callback=>{onSend=callback;},duringDerive:callback=>{onDerive=callback;},
    resetReads:()=>{reads=0;},get reads(){return reads;},get derivations(){return derivations;}};
}

test('enregistrer des droits avec invitation envoie hors verrou un lien personnel sans retourner ni stocker son secret',()=>{
  const f=fixture(),result=f.save('MEM-U',undefined,undefined,true),raw=f.token();
  assert.equal(result.ok,true);assert.equal(result.invitation.state,'sent');assert.equal(result.profile.invitation.state,'sent');
  assert.equal(f.mail[0].to,'lou@example.test');assert.match(f.mail[0].htmlBody,/Créer mon accès personnel/);
  assert.match(f.mail[0].body,new RegExp('activation-bureau#invite='+raw));
  assert.equal(f.profile().hasBureauPassword,false);
  assert.ok(!JSON.stringify(result).includes(raw));assert.ok(!JSON.stringify([...f.props]).includes(raw));
  assert.equal(f.ctx.getBureauInvitationInfo(raw).prenom,'Lou');
  assert.equal(f.ctx.getBureauInvitationInfo(raw).emailHint,'lo***@example.test');
  assert.equal(f.profile().invitation.state,'sent','A preview of an invitation must not consume it');
  assert.equal(new Date(f.profile().invitation.expiresAt)-new Date(f.profile().invitation.at),72*60*60*1000);
});

test('invitation au registre seul • activation, gestion, consultation et retrait sur la même session personnelle',()=>{
  const f=fixture(),key='MEM-O',youth={enabled:false,rights:[]};
  vm.runInContext(source('Registry.gs'),f.ctx);
  const assign=(mode,invite=false)=>f.save(key,{enabled:true,administrator:false,modules:mode?{registre:mode}:{}},youth,invite);
  assert.throws(()=>assign('open'),/invalide/);
  assert.equal(assign('read',true).invitation.state,'sent');
  assert.equal(f.activate(key).ok,true);
  const token=f.ctx.loginBureauWithPassword('camille@example.test',password).token;
  assert.equal(f.ctx.regAuth_(token,'read').key,key);
  assert.throws(()=>f.ctx.regAuth_(token,'manage'),/non autorisé/);
  assign('manage');
  assert.equal(f.ctx.regAuth_(token,'manage').administrator,false);
  assert.equal(f.ctx.getBureauSessionInfo(token).modules.registre,'manage');
  assert.throws(()=>f.ctx.listBureauAccessProfiles(token),/administrateur/);
  assert.throws(()=>f.ctx.assertBureauAccess_(token,'contacts','read'),/non autorisé/);
  assert.throws(()=>f.ctx.getBureauLaunchTarget('premier_en_ville',token),/non autorisé/);
  assert.throws(()=>f.ctx.getBureauLaunchTarget('mouvements',token),/non autorisé/);
  assert.throws(()=>f.ctx.regAuth_(f.shared,'read'),/personnel/);
  assign('read');
  assert.throws(()=>f.ctx.regAuth_(token,'manage'),/non autorisé/);
  assign('');
  assert.throws(()=>f.ctx.regAuth_(token,'read'),/non autorisé/);
  assert.equal(f.mail.length,1);
});

test('activation unique crée le mot de passe salé, remplace le code Bureau et retire définitivement le repli membre',()=>{
  const f=fixture(),legacy=f.memberPassword('MEM-U');f.save();
  const issued=f.ctx.issueBureauPersonalCode('MEM-U',f.profile().version,f.shared),oldSession=f.ctx.loginBureau(issued.code).token;
  const legacySession=f.ctx.loginYouthBureau(legacy).token;
  f.invite();const raw=f.token(),result=f.activate();
  assert.equal(result.ok,true);assert.equal(result.adminUrl,base+'?page=admin');assert.equal(result.youthUrl,base+'?page=jeunes');
  assert.ok(!('token' in result),'No automatic login session');
  const record=f.ctx.bureauPasswordRecord_('MEM-U');assert.equal(record.iterations,600000);assert.equal(record.algo,'PBKDF2-SHA256');
  assert.match(record.salt,/^[a-f0-9]{64}$/);assert.match(record.hash,/^[a-f0-9]{64}$/);assert.ok(!JSON.stringify([...f.props]).includes(password));
  assert.equal(f.profile().hasBureauPassword,true);assert.equal(f.profile().hasBureauCode,false);assert.equal(f.profile().memberAccessForBureau,false);assert.equal(f.profile().invitation.state,'used');
  assert.throws(()=>f.ctx.completeBureauInvitation(raw,'lou@example.test',password,password),/invalide ou expirée/);
  assert.throws(()=>f.ctx.getBureauInvitationInfo(raw),/invalide ou expirée/);
  assert.throws(()=>f.ctx.getBureauSessionInfo(oldSession),/SESSION_EXPIRED/);
  assert.throws(()=>f.ctx.assertYouthAdmin_(legacySession),/SESSION_EXPIRED/);
  assert.throws(()=>f.ctx.loginBureau(issued.code),/incorrect/);assert.throws(()=>f.ctx.loginBureau(legacy),/incorrect/);
  assert.equal(f.ctx.loginMember(legacy).profile.prenom,'Lou');
  const bureau=f.ctx.loginBureauWithPassword(' LOU@EXAMPLE.TEST ',password),youth=f.ctx.loginYouthBureauWithPassword('lou@example.test',password);
  assert.equal(bureau.key,'MEM-U');assert.equal(bureau.administrator,false);assert.deepEqual(Array.from(youth.rights),['attendance']);
  assert.throws(()=>f.ctx.assertAdmin_(bureau.token),/administrateur/);
});

test('expiration, annulation et nouvel envoi invalident les liens précédents sans créer de mot de passe',()=>{
  const f=fixture();f.save('MEM-U',undefined,undefined,true);const first=f.token();
  f.advance(72*60*60*1000+1);assert.equal(f.profile().invitation.state,'expired');
  assert.throws(()=>f.ctx.completeBureauInvitation(first,'lou@example.test',password,password),/invalide ou expirée/);
  f.refresh();
  f.invite();const second=f.token();assert.notEqual(first,second);
  f.ctx.cancelBureauAccessInvitation('MEM-U',f.profile().version,f.shared);
  assert.equal(f.profile().invitation.state,'cancelled');assert.throws(()=>f.ctx.getBureauInvitationInfo(second),/invalide ou expirée/);
  f.advance(60001);f.invite();const third=f.token();f.advance(60001);f.invite();
  assert.throws(()=>f.ctx.getBureauInvitationInfo(third),/invalide ou expirée/);
  assert.equal(f.profile().hasBureauPassword,false);
});

test('adresse liée, unicité et activation du membre sont revérifiées et les messages publics restent génériques',()=>{
  for(const mutation of [f=>{f.members[1].Email='nouveau@example.test';},f=>{f.members[1].Actif='Non';},f=>{f.members[2].Email='lou@example.test';}]){
    const f=fixture();f.save('MEM-U',undefined,undefined,true);const raw=f.token();mutation(f);
    assert.throws(()=>f.ctx.getBureauInvitationInfo(raw),/Invitation invalide ou expirée/);
    assert.throws(()=>f.ctx.completeBureauInvitation(raw,'lou@example.test',password,password),/Invitation invalide ou expirée/);
    assert.equal(f.ctx.bureauPasswordRecord_('MEM-U'),null);
  }
  const f=fixture();f.save('MEM-U',undefined,undefined,true);
  assert.throws(()=>f.ctx.completeBureauInvitation(f.token(),'camille@example.test',password,password),/Invitation invalide ou expirée/);
  assert.throws(()=>f.ctx.getBureauInvitationInfo('<script>alert(1)</script>'),/Invitation invalide ou expirée/);
});

test('changer les droits annule un ancien lien, même si les mêmes droits sont remis ensuite',()=>{
  const f=fixture();f.save('MEM-U',undefined,undefined,true);const old=f.token();
  f.save('MEM-U',{enabled:true,administrator:false,modules:{agapes:'manage'}});
  assert.equal(f.profile().invitation.state,'cancelled');
  f.save();assert.throws(()=>f.ctx.getBureauInvitationInfo(old),/invalide ou expirée/);
  f.advance(60001);f.invite();const raw=f.token();
  f.ctx.saveYouthProfile({key:'MEM-U',enabled:true,rights:['events']},f.shared);
  assert.throws(()=>f.ctx.getBureauInvitationInfo(raw),/invalide ou expirée/);
});

test('l’activation revérifie droits et coordonnées après le KDF hors verrou',()=>{
  for(const change of [f=>{f.members[1].Email='autre@example.test';},f=>f.save('MEM-U',{enabled:false,administrator:false,modules:{}},{enabled:false,rights:[]}),f=>f.ctx.cancelBureauAccessInvitation('MEM-U',f.profile().version,f.shared)]){
    const f=fixture();f.save('MEM-U',undefined,undefined,true);const raw=f.token();f.duringDerive(()=>change(f));
    assert.throws(()=>f.ctx.completeBureauInvitation(raw,'lou@example.test',password,password),/invalide ou expirée/);
    assert.equal(f.ctx.bureauPasswordRecord_('MEM-U'),null);
  }
});

test('échec ou quota d’envoi conserve les droits enregistrés et les identifiants déjà utilisables',()=>{
  for(const failure of [f=>f.setSendError(true),f=>f.setQuota(0)]){
    const f=fixture();f.save();const code=f.ctx.issueBureauPersonalCode('MEM-U',f.profile().version,f.shared).code;
    failure(f);const result=f.save('MEM-U',{enabled:true,administrator:false,modules:{agapes:'manage'}},undefined,true);
    assert.equal(result.ok,true);assert.equal(result.invitation.state,'failed');assert.equal(result.profile.invitation.state,'failed');
    assert.equal(f.profile().bureau.modules.agapes,'manage');assert.equal(f.ctx.loginBureau(code).key,'MEM-U');assert.equal(f.mail.length,0);
  }
  const f=fixture();f.save('MEM-U',undefined,undefined,true);f.activate();const before=f.ctx.bureauPasswordRecord_('MEM-U');
  f.advance(60001);f.setSendError(true);const result=f.invite();assert.equal(result.invitation.state,'failed');
  assert.equal(f.ctx.bureauPasswordRecord_('MEM-U').revision,before.revision);assert.equal(f.ctx.loginBureauWithPassword('lou@example.test',password).key,'MEM-U');
});

test('aucune invitation n’est envoyée par défaut, sans adresse unique, ni à nouveau avant une minute',()=>{
  const f=fixture();assert.equal(f.save().invitation.state,'skipped');assert.equal(f.mail.length,0);
  f.members[1].Email='invalid';assert.equal(f.invite().invitation.state,'failed');assert.equal(f.mail.length,0);
  f.advance(60001);f.members[1].Email='lou@example.test';f.invite();const before=f.mail.length;
  const again=f.invite();assert.equal(again.invitation.state,'skipped');assert.equal(f.mail.length,before);
  f.advance(60001);f.invite();assert.equal(f.mail.length,before+1);
});

test('un changement survenant pendant l’envoi annule le lien envoyé sans modifier les identifiants existants',()=>{
  const f=fixture();f.save();const code=f.ctx.issueBureauPersonalCode('MEM-U',f.profile().version,f.shared).code;
  f.duringSend(()=>f.save('MEM-U',{enabled:true,administrator:false,modules:{contacts:'read'}}));
  const result=f.invite();assert.equal(result.invitation.state,'failed');assert.equal(f.profile().invitation.state,'cancelled');
  assert.throws(()=>f.ctx.getBureauInvitationInfo(f.token()),/invalide ou expirée/);assert.equal(f.ctx.loginBureau(code).key,'MEM-U');
});

test('réinvitation conserve le mot de passe actuel jusqu’à activation et invalide ses sessions ensuite',()=>{
  const f=fixture();f.save('MEM-U',undefined,undefined,true);f.activate();
  const old=f.ctx.loginBureauWithPassword('lou@example.test',password).token;f.advance(60001);f.invite();
  assert.equal(f.ctx.loginBureauWithPassword('lou@example.test',password).key,'MEM-U');
  const replacement='Une autre phrase personnelle 87 !';f.activate('MEM-U',replacement);
  assert.throws(()=>f.ctx.getBureauSessionInfo(old),/SESSION_EXPIRED/);
  assert.throws(()=>f.ctx.loginBureauWithPassword('lou@example.test',password),/incorrect/);
  assert.equal(f.ctx.loginBureauWithPassword('lou@example.test',replacement).key,'MEM-U');
});

test('révocation du password Bureau annule le lien et ne réactive pas le repli faible du mot de passe membre',()=>{
  const f=fixture(),legacy=f.memberPassword('MEM-U');f.save('MEM-U',undefined,undefined,true);f.activate();
  const active=f.ctx.loginYouthBureauWithPassword('lou@example.test',password).token;f.advance(60001);f.invite();const raw=f.token();
  f.ctx.revokeBureauPersonalCode('MEM-U',f.profile().version,f.shared);
  assert.equal(f.profile().hasBureauPassword,false);assert.equal(f.profile().memberAccessForBureau,false);assert.equal(f.ctx.bureauIsEnrolled_('MEM-U'),true);
  assert.throws(()=>f.ctx.getBureauInvitationInfo(raw),/invalide ou expirée/);
  assert.throws(()=>f.ctx.assertYouthAdmin_(active),/SESSION_EXPIRED/);
  assert.throws(()=>f.ctx.loginYouthBureau(legacy),/incorrect/);assert.equal(f.ctx.loginMember(legacy).profile.prenom,'Lou');
  f.ctx.deleteBureauAccessForMember_('MEM-U');f.save();assert.throws(()=>f.ctx.loginBureau(legacy),/incorrect/);
});

test('le dernier administrateur créé par invitation est protégé, y compris au changement d’adresse',()=>{
  const f=fixture();f.save('MEM-A',{enabled:true,administrator:true,modules:{}},{enabled:false,rights:[]},true);f.activate('MEM-A');
  const admin=f.ctx.loginBureauWithPassword('alex@example.test',password).token;
  assert.throws(()=>f.ctx.revokeBureauPersonalCode('MEM-A',f.profile('MEM-A').version,admin),/au moins un/);
  for(const action of ['change-email','remove','deactivate','demote'])assert.throws(()=>f.ctx.assertBureauAdministratorRetained_('MEM-A',action),/au moins un/);
  f.memberPassword('MEM-A','Ancien mot de passe faible membre');
  assert.throws(()=>f.ctx.assertBureauAdministratorRetained_('MEM-A','change-email'),/au moins un/,'Legacy member password is not a Bureau fallback after enrollment');
  f.ctx.issueBureauPersonalCode('MEM-A',f.profile('MEM-A').version,admin);f.ctx.assertBureauAdministratorRetained_('MEM-A','change-email');
});

test('le password personnel ne contourne ni les droits Youth ni une révocation pendant le KDF',()=>{
  const f=fixture();f.save('MEM-U',{enabled:false,administrator:false,modules:{}},{enabled:true,rights:['attendance']},true);f.activate();
  assert.throws(()=>f.ctx.loginBureauWithPassword('lou@example.test',password),/incorrect/);
  assert.equal(f.ctx.loginYouthBureauWithPassword('lou@example.test',password).profile.prenom,'Lou');
  f.duringDerive(()=>f.save('MEM-U',{enabled:false,administrator:false,modules:{}},{enabled:false,rights:[]}));
  assert.throws(()=>f.ctx.loginYouthBureauWithPassword('lou@example.test',password),/incorrect/);
});

test('l’échec de connexion est uniforme et le budget compte les essais avant de lancer le KDF',()=>{
  const f=fixture();f.save('MEM-U',undefined,undefined,true);f.activate();
  const messages=[];
  for(const [email,value] of [['unknown@example.test',password],['lou@example.test','wrong'],['lou@example.test','x'.repeat(129)]]){
    try{f.ctx.loginBureauWithPassword(email,value);}catch(error){messages.push(error.message);}
  }
  assert.equal(new Set(messages).size,1);
  for(let i=0;i<6;i++)assert.throws(()=>f.ctx.loginBureauWithPassword('lou@example.test','wrong'),/incorrect/);
  const before=f.derivations;assert.throws(()=>f.ctx.loginBureauWithPassword('lou@example.test',password),/limitée/);assert.equal(f.derivations,before);
  f.advance(600001);assert.equal(f.ctx.loginBureauWithPassword('lou@example.test',password).key,'MEM-U');
});

test('politique de mot de passe refuse chaînes prévisibles, contrôle la confirmation et conserve les espaces intérieurs',()=>{
  const f=fixture();f.save('MEM-U',undefined,undefined,true);const raw=f.token();
  for(const weak of ['court','aaaaaaaaaaaaaaaa','azertyuiop123456789','bonjourbonjourbonjour',' phrase personnelle assez longue'])
    assert.throws(()=>f.ctx.completeBureauInvitation(raw,'lou@example.test',weak,weak),/mot de passe|prévisible/);
  assert.throws(()=>f.ctx.completeBureauInvitation(raw,'lou@example.test',password,password+'x'),/correspondent/);
  const chosen='Une phrase  avec deux espaces !';f.activate('MEM-U',chosen);
  assert.equal(f.ctx.loginBureauWithPassword('lou@example.test',chosen).key,'MEM-U');
  assert.throws(()=>f.ctx.loginBureauWithPassword('lou@example.test',chosen.replace('  ',' ')),/incorrect/);
});

test('le listing des profils partage une lecture des membres et ne contient aucune empreinte secrète',()=>{
  const f=fixture();f.save('MEM-U',undefined,undefined,true);f.activate();f.save('MEM-O',undefined,undefined,true);
  const hash=f.ctx.bureauPasswordRecord_('MEM-U').hash,salt=f.ctx.bureauPasswordRecord_('MEM-U').salt,invite=f.token();
  f.resetReads();const result=f.ctx.listBureauAccessProfiles(f.shared);assert.equal(f.reads,1);
  const json=JSON.stringify(result);assert.ok(!json.includes(hash));assert.ok(!json.includes(salt));assert.ok(!json.includes(invite));
});

test('budget global, privilège administrateur et lien officiel bornent les demandes',()=>{
  const f=fixture();f.save();const limited=f.ctx.loginBureau(f.ctx.issueBureauPersonalCode('MEM-U',f.profile().version,f.shared).code).token;
  assert.throws(()=>f.ctx.sendBureauAccessInvitation('MEM-U',f.profile().version,limited),/administrateur/);
  assert.throws(()=>f.ctx.cancelBureauAccessInvitation('MEM-U',f.profile().version,limited),/administrateur/);
  f.ctx.getAppUrls_=()=>({publicUrl:'https://example.test/collect'});assert.equal(f.invite().invitation.state,'failed');assert.equal(f.mail.length,0);
  for(let i=0;i<100;i++)assert.throws(()=>f.ctx.loginBureauWithPassword('unknown'+i+'@example.test',password),/incorrect/);
  const before=f.derivations;assert.throws(()=>f.ctx.loginBureauWithPassword('last@example.test',password),/limitée/);assert.equal(f.derivations,before);
});

test('parcours invitation → activation → connexion utilise réellement PBKDF2 à 600000 itérations',()=>{
  const f=fixture(true);f.save('MEM-U',undefined,undefined,true);const activation=f.activate();
  assert.equal(activation.ok,true);
  const stored=f.ctx.bureauPasswordRecord_('MEM-U');
  assert.equal(stored.hash,pbkdf2Sync(password,Buffer.from(stored.salt,'hex'),600000,32,'sha256').toString('hex'));
  const login=f.ctx.loginBureauWithPassword('lou@example.test',password);
  assert.equal(login.personal,true);assert.equal(login.key,'MEM-U');assert.equal(login.modules.agapes,'read');
  assert.equal(f.derivations,2);
});
