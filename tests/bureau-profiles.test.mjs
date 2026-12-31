import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';

const read=file=>readFileSync(new URL('../src/'+file,import.meta.url),'utf8');
function fixture(){
  const props=new Map(),cache=new Map(),sent=[];
  const members=[
    {ID_Membre:'MEM-ADMIN',Nom:'Exemple',Prenom:'Alex',Statut:'Compagnon',Cayenne:'Paris',Email:'alex@example.test',Actif:'Oui'},
    {ID_Membre:'MEM-OP',Nom:'Opérateur',Prenom:'Camille',Statut:'Compagnon',Cayenne:'Paris',Email:'camille@example.test',Actif:'Oui'},
    {ID_Membre:'MEM-YOUNG',Nom:'Jeune',Prenom:'Lou',Statut:'Aspirant',Cayenne:'Paris',Email:'lou@example.test',Actif:'Oui'},
    {ID_Membre:'MEM-INACTIVE',Nom:'Ancien',Prenom:'Sam',Statut:'Sociétaire',Cayenne:'Paris',Email:'sam@example.test',Actif:'Non'}
  ];
  let locked=false;
  const ctx=vm.createContext({Date,Set,JSON,Object,
    UC_APP:{sheets:{membres:'MEMBRES'},defaults:{}},
    clean_:value=>String(value??'').trim(),
    personKey_:(_nom,_prenom,email)=>email,
    isActive_:value=>value!=='Non'&&value!==false,
    ensureAuditSchema_:()=>{},
    getRowsAsObjects_:()=>members,
    sortMemberObjects_:rows=>rows,
    PropertiesService:{getScriptProperties:()=>({getProperties:()=>Object.fromEntries(props),getProperty:key=>props.get(key)??null,setProperty:(key,value)=>props.set(key,value),setProperties:values=>{Object.entries(values).forEach(([key,value])=>props.set(key,String(value)));},deleteProperty:key=>props.delete(key)})},
    CacheService:{getScriptCache:()=>({get:key=>cache.get(key)??null,put:(key,value)=>cache.set(key,value),remove:key=>cache.delete(key)})},
    LockService:{getScriptLock:()=>({waitLock:()=>{assert.equal(locked,false);locked=true;},releaseLock:()=>{locked=false;}})},
    Utilities:{getUuid:randomUUID,DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},computeDigest:(_type,text)=>Array.from(createHash('sha256').update(text).digest())},
    MailApp:{sendEmail:message=>sent.push(message)},
    bureauSecretCheck_:(kind,code)=>String(code)===({bureau:'COMMON-BUREAU-TEST',jeunes:'COMMON-YOUTH-TEST'})[kind]?'shared-'+kind:'',
    bureauSecretVersion_:kind=>'shared-'+kind
  });
  vm.runInContext(read('Access.gs')+'\n'+read('BureauProfiles.gs')+'\n'+read('BureauInvitations.gs'),ctx);
  ctx.memberAliases_=member=>[member.ID_Membre,member.Email].filter(Boolean);
  ctx.memberCodeHash_=member=>ctx.memberAliases_(member).map(key=>props.get(ctx.memberAccessKey_(key))).find(Boolean)||'';
  ctx.assertAdmin_=token=>{
    const session=ctx.assertBureauSession_(token);
    if(!session.administrator)throw Error('Accès réservé à un administrateur.');
    return session;
  };
  const shared=ctx.loginBureau('COMMON-BUREAU-TEST').token;
  function memberPassword(key,password='phrase-de-test-personnelle-'+key){
    const member=members.find(member=>member.ID_Membre===key),old=ctx.memberCodeHash_(member);
    if(old)props.delete('uc.code.'+old);
    const hash=ctx.passwordHash_(password);
    props.set('uc.code.'+hash,key);props.set(ctx.memberAccessKey_(key),hash);props.set(ctx.memberCredentialKindKey_(key),'password');
    return password;
  }
  function profile(key){return ctx.bureauProfileView_(members.find(member=>member.ID_Membre===key));}
  function save(key,bureau={},youth={enabled:false,rights:[]},token=shared){
    const current=profile(key);
    return ctx.saveBureauAccessProfile({key,version:current.version,bureau:{enabled:true,administrator:false,modules:{},...bureau},youth},token).profile;
  }
  function issue(key,token=shared){return ctx.issueBureauPersonalCode(key,profile(key).version,token);}
  function admin(){save('MEM-ADMIN',{administrator:true});const issued=issue('MEM-ADMIN');return {code:issued.code,token:ctx.loginBureau(issued.code).token};}
  return {ctx,props,cache,members,sent,shared,memberPassword,profile,save,issue,admin};
}

test('un mot de passe membre seul ne donne aucun droit Bureau et ne permet pas de créer un administrateur',()=>{
  const f=fixture(),password=f.memberPassword('MEM-OP');
  assert.throws(()=>f.ctx.loginBureau(password),/incorrect|non autorisé/);
  assert.throws(()=>f.ctx.loginYouthBureau(password),/incorrect|non autorisé/);
  const memberSession=f.ctx.loginMember(password).token;
  assert.throws(()=>f.ctx.listBureauAccessProfiles(memberSession),/SESSION_EXPIRED/);
  assert.throws(()=>f.save('MEM-OP',{administrator:true},undefined,memberSession),/SESSION_EXPIRED/);
  assert.throws(()=>f.ctx.issueBureauPersonalCode('MEM-OP',f.profile('MEM-OP').version,f.shared),/Activez/);
  assert.equal(f.profile('MEM-OP').bureau.enabled,false);
});

test('le premier administrateur est créé sous session autorisée et reçoit un code privé sans mail ni remplacement du mot de passe membre',()=>{
  const f=fixture(),password=f.memberPassword('MEM-ADMIN');
  f.save('MEM-ADMIN',{administrator:true});
  const issued=f.issue('MEM-ADMIN');
  assert.match(issued.code,/^[A-F0-9]{8}(?:-[A-F0-9]{8}){4}$/);
  assert.equal(f.sent.length,0);
  assert.ok(!JSON.stringify([...f.props]).includes(issued.code));
  assert.ok(!JSON.stringify([...f.props]).includes(issued.code.replaceAll('-','')));
  assert.equal(f.ctx.loginMember(password).profile.prenom,'Alex');
  const login=f.ctx.loginBureau(issued.code.toLowerCase().replaceAll('-',' '));
  assert.equal(login.personal,true);assert.equal(login.administrator,true);assert.equal(login.actor,'Alex Exemple');
  assert.equal(login.key,'MEM-ADMIN');assert.equal(login.modules.agapes,'manage');
  const list=f.ctx.listBureauAccessProfiles(login.token);
  assert.equal(list.profiles.length,4);assert.equal(list.session.personal,true);
  assert.equal(list.profiles.find(row=>row.key==='MEM-ADMIN').hasBureauCode,true);
  assert.ok(!JSON.stringify(list).includes(issued.code));
  assert.ok(!JSON.stringify(list).includes(f.ctx.bureauPersonalCodeHash_(issued.code)));
  assert.equal(f.ctx.assertAdmin_(login.token).key,'MEM-ADMIN');
});

test('un opérateur limité ne peut ni écrire ni ouvrir les données ou réglages hors de ses droits',()=>{
  const f=fixture(),password=f.memberPassword('MEM-OP');
  f.save('MEM-OP',{modules:{agapes:'read',contacts:'read'}});
  const login=f.ctx.loginBureau(password),token=login.token;
  assert.equal(login.administrator,false);assert.equal(login.personal,true);
  assert.equal(f.ctx.assertBureauAccess_(token,'agapes','read').key,'MEM-OP');
  assert.throws(()=>f.ctx.assertBureauAccess_(token,'agapes','manage'),/non autorisé/);
  assert.throws(()=>f.ctx.assertBureauAccess_(token,'presences','read'),/non autorisé/);
  assert.throws(()=>f.ctx.listBureauAccessProfiles(token),/administrateur/);
  assert.throws(()=>f.save('MEM-OP',{administrator:true},undefined,token),/administrateur/);
  assert.throws(()=>f.issue('MEM-OP',token),/administrateur/);
  assert.throws(()=>f.ctx.getBureauLaunchTarget('comptabilite',token),/non autorisé/);
  assert.throws(()=>f.ctx.manageMemberCode('MEM-ADMIN','revoke',token),/administrateur/);
  assert.throws(()=>f.ctx.createBureauTestAccess(token),/administrateur/);
  assert.throws(()=>f.ctx.changeYouthBureauCode('different-secret',token),/administrateur/);
});

test('le retrait des droits est appliqué à une session déjà ouverte et la désactivation la ferme',()=>{
  const f=fixture();f.save('MEM-OP',{modules:{agapes:'manage'}});const token=f.ctx.loginBureau(f.issue('MEM-OP').code).token;
  f.ctx.assertBureauAccess_(token,'agapes','manage');
  f.save('MEM-OP',{modules:{agapes:'read'}});
  assert.throws(()=>f.ctx.assertBureauAccess_(token,'agapes','manage'),/non autorisé/);
  f.ctx.assertBureauAccess_(token,'agapes','read');
  f.save('MEM-OP',{enabled:false});
  assert.throws(()=>f.ctx.getBureauSessionInfo(token),/SESSION_EXPIRED/);
});

test('validation stricte et conflit de version empêchent une écriture partielle ou concurrente',()=>{
  const f=fixture(),before=JSON.stringify([...f.props]),old=f.profile('MEM-OP');
  assert.throws(()=>f.save('MEM-OP',{modules:{contacts:'manage'}}),/inconnu|invalide/);
  assert.throws(()=>f.save('MEM-OP',{modules:{unknown:'read'}}),/inconnu|invalide/);
  assert.throws(()=>f.save('MEM-OP',{}, {enabled:true,rights:['unknown']}),/inconnu/);
  assert.equal(JSON.stringify([...f.props]),before);
  f.save('MEM-OP',{modules:{agapes:'read'}});
  assert.throws(()=>f.ctx.saveBureauAccessProfile({key:old.key,version:old.version,bureau:{enabled:true,administrator:true,modules:{}},youth:{enabled:false,rights:[]}},f.shared),/changé/);
  assert.equal(f.profile('MEM-OP').bureau.administrator,false);
  assert.throws(()=>f.save('MEM-INACTIVE',{administrator:true}),/Réactivez/);
  assert.throws(()=>f.ctx.issueBureauPersonalCode('MEM-INACTIVE',f.profile('MEM-INACTIVE').version,f.shared),/désactivé/);
});

test('les deux Bureaux ont des sessions séparées et un Compagnon opérateur Youth ne change pas le filtre des jeunes',()=>{
  const f=fixture();f.save('MEM-OP',{modules:{agapes:'read'}},{enabled:true,rights:['attendance']});
  const code=f.issue('MEM-OP').code,bureau=f.ctx.loginBureau(code),youth=f.ctx.loginYouthBureau(code);
  assert.deepEqual(Array.from(youth.rights),['attendance']);
  assert.equal(f.ctx.youthMemberAllowed_(f.members[1]),false);
  assert.equal(f.ctx.assertYouthRight_(youth.token,'attendance').key,'MEM-OP');
  assert.throws(()=>f.ctx.assertYouthRight_(youth.token,'members'),/insuffisant/);
  assert.throws(()=>f.ctx.assertYouthAdmin_(bureau.token),/SESSION_EXPIRED/);
  assert.throws(()=>f.ctx.assertBureauAccess_(youth.token,'agapes','read'),/SESSION_EXPIRED/);
  f.save('MEM-OP',{modules:{agapes:'read'}},{enabled:false,rights:[]});
  assert.throws(()=>f.ctx.assertYouthAdmin_(youth.token),/SESSION_EXPIRED/);
  f.ctx.assertBureauAccess_(bureau.token,'agapes','read');
});

test('la rotation du code dédié invalide immédiatement les deux sessions et conserve le mot de passe membre',()=>{
  const f=fixture(),password=f.memberPassword('MEM-OP');
  f.save('MEM-OP',{modules:{agapes:'read'}},{enabled:true,rights:['attendance']});
  const original=f.issue('MEM-OP').code,bureau=f.ctx.loginBureau(original).token,youth=f.ctx.loginYouthBureau(original).token;
  const replacement=f.issue('MEM-OP');
  assert.notEqual(replacement.code,original);
  assert.throws(()=>f.ctx.loginBureau(original),/incorrect/);
  assert.throws(()=>f.ctx.assertBureauSession_(bureau),/SESSION_EXPIRED/);
  assert.throws(()=>f.ctx.assertYouthAdmin_(youth),/SESSION_EXPIRED/);
  assert.equal(f.ctx.loginBureau(replacement.code).personal,true);
  assert.equal(f.ctx.loginBureau(password).personal,true);
  assert.equal(f.ctx.loginMember(password).profile.prenom,'Camille');
});

test('les changements de mot de passe membre, désactivation et expiration invalident leurs sessions personnelles',()=>{
  const f=fixture(),password=f.memberPassword('MEM-OP');f.save('MEM-OP',{modules:{agapes:'read'}});
  const token=f.ctx.loginBureau(password).token;
  f.memberPassword('MEM-OP','nouveau-mot-de-passe-de-test');
  assert.throws(()=>f.ctx.getBureauSessionInfo(token),/SESSION_EXPIRED/);
  const dedicated=f.issue('MEM-OP'),newToken=f.ctx.loginBureau(dedicated.code).token;
  f.members[1].Actif='Non';assert.throws(()=>f.ctx.getBureauSessionInfo(newToken),/SESSION_EXPIRED/);
  f.members[1].Actif='Oui';const active=f.ctx.loginBureau(dedicated.code).token;
  const cacheKey='uc.session.'+f.ctx.accessHash_(active),record=JSON.parse(f.cache.get(cacheKey));
  f.cache.set(cacheKey,JSON.stringify({...record,expires:Date.now()-1}));
  assert.throws(()=>f.ctx.getBureauSessionInfo(active),/SESSION_EXPIRED/);
});

test('passer aux accès nominatifs exige un administrateur personnel et révoque aussi les sessions communes et test existantes',()=>{
  const f=fixture(),commonYouth=f.ctx.loginYouthBureau('COMMON-YOUTH-TEST').token;
  f.props.set('uc.bureau.test.hash',f.ctx.accessHash_('TEST-ADMIN-CODE'));
  const testToken=f.ctx.loginBureau('TEST-ADMIN-CODE').token;
  const policy=f.ctx.listBureauAccessProfiles(f.shared).policy;
  assert.throws(()=>f.ctx.setBureauAccessPolicy({...policy,sharedBureau:false,sharedYouth:false},f.shared),/personnel/);
  const personal=f.admin();
  const result=f.ctx.setBureauAccessPolicy({...policy,sharedBureau:false,sharedYouth:false},personal.token);
  assert.equal(result.policy.sharedBureau,false);assert.equal(result.policy.sharedYouth,false);
  assert.throws(()=>f.ctx.loginBureau('COMMON-BUREAU-TEST'),/incorrect/);
  assert.throws(()=>f.ctx.loginYouthBureau('COMMON-YOUTH-TEST'),/incorrect/);
  assert.throws(()=>f.ctx.getBureauSessionInfo(f.shared),/SESSION_EXPIRED/);
  assert.throws(()=>f.ctx.getBureauSessionInfo(testToken),/SESSION_EXPIRED/);
  assert.throws(()=>f.ctx.assertYouthAdmin_(commonYouth),/SESSION_EXPIRED/);
  assert.equal(f.ctx.getBureauSessionInfo(personal.token).administrator,true);
  assert.throws(()=>f.ctx.createBureauTestAccess(personal.token),/accès sont personnels/);
  assert.equal(f.ctx.getBureauTestStatus(personal.token).enabled,false);
  assert.throws(()=>f.ctx.setBureauAccessPolicy({...policy,sharedBureau:true,sharedYouth:true},personal.token),/changé/);
});

test('un code personnel limité au Bureau des jeunes ne donne pas accès au Bureau principal',()=>{
  const f=fixture();f.save('MEM-YOUNG',{enabled:false},{enabled:true,rights:['events','attendance']});
  const code=f.issue('MEM-YOUNG').code,login=f.ctx.loginYouthBureau(code);
  assert.equal(login.profile.prenom,'Lou');
  assert.deepEqual(Array.from(login.rights),['events','attendance']);
  assert.throws(()=>f.ctx.loginBureau(code),/incorrect|non autorisé/);
  assert.throws(()=>f.ctx.listBureauAccessProfiles(login.token),/SESSION_EXPIRED/);
  f.ctx.assertYouthRight_(login.token,'events');
});

test('le dernier administrateur utilisable est préservé sur tous les chemins de retrait',()=>{
  const f=fixture(),admin=f.admin();
  for(const action of ['remove','deactivate','demote','revoke-bureau'])
    assert.throws(()=>f.ctx.assertBureauAdministratorRetained_('MEM-ADMIN',action),/au moins un/);
  assert.throws(()=>f.save('MEM-ADMIN',{administrator:false},undefined,admin.token),/au moins un/);
  assert.throws(()=>f.ctx.revokeBureauPersonalCode('MEM-ADMIN',f.profile('MEM-ADMIN').version,admin.token),/au moins un/);
  // Un rôle sans identifiant de connexion ne constitue pas un administrateur de secours.
  f.save('MEM-OP',{administrator:true},undefined,admin.token);
  assert.throws(()=>f.ctx.assertBureauAdministratorRetained_('MEM-ADMIN','remove'),/au moins un/);
  f.issue('MEM-OP',admin.token);
  f.ctx.assertBureauAdministratorRetained_('MEM-ADMIN','remove');
  f.ctx.revokeBureauPersonalCode('MEM-ADMIN',f.profile('MEM-ADMIN').version,admin.token);
  assert.throws(()=>f.ctx.getBureauSessionInfo(admin.token),/SESSION_EXPIRED/);
});

test('la révocation du dernier accès membre est refusée sauf si un code Bureau dédié reste utilisable',()=>{
  const f=fixture(),password=f.memberPassword('MEM-ADMIN');f.save('MEM-ADMIN',{administrator:true});
  assert.throws(()=>f.ctx.manageMemberCode('MEM-ADMIN','revoke',f.shared),/au moins un/);
  f.issue('MEM-ADMIN');
  f.ctx.manageMemberCode('MEM-ADMIN','revoke',f.shared);
  assert.equal(f.profile('MEM-ADMIN').hasMemberAccess,false);
  assert.throws(()=>f.ctx.loginMember(password),/incorrect|désactivé/);
});

test('les droits Youth historiques restent utilisables et font changer la version de la fiche centrale',()=>{
  const f=fixture(),password=f.memberPassword('MEM-YOUNG'),old=f.profile('MEM-YOUNG').version;
  f.ctx.saveYouthProfile({key:'MEM-YOUNG',enabled:true,rights:['attendance']},f.shared);
  assert.notEqual(f.profile('MEM-YOUNG').version,old);
  const login=f.ctx.loginYouthBureau(password);
  assert.equal(login.shared,false);assert.deepEqual(Array.from(login.rights),['attendance']);
  assert.throws(()=>f.ctx.loginBureau(password),/incorrect/);
});

test('la suppression des accès personnels ne laisse aucun ancien code réutilisable après réactivation',()=>{
  const f=fixture();f.save('MEM-OP',{modules:{agapes:'read'}},{enabled:true,rights:['members']});
  const code=f.issue('MEM-OP').code,token=f.ctx.loginBureau(code).token;
  assert.equal(f.ctx.bureauMemberHasPrivilegedAccess_('MEM-OP'),true);
  f.ctx.deleteBureauAccessForMember_('MEM-OP');
  assert.equal(f.ctx.bureauMemberHasPrivilegedAccess_('MEM-OP'),false);
  assert.equal(f.profile('MEM-OP').hasBureauCode,false);
  assert.throws(()=>f.ctx.getBureauSessionInfo(token),/SESSION_EXPIRED/);
  assert.throws(()=>f.ctx.loginBureau(code),/incorrect/);
});

test('le lancement externe contrôle le droit mais indique explicitement les autorisations indépendantes',()=>{
  const f=fixture();f.save('MEM-OP',{modules:{comptabilite:'open'}});const token=f.ctx.loginBureau(f.issue('MEM-OP').code).token;
  const result=f.ctx.getBureauLaunchTarget('comptabilite',token);
  const links=f.ctx.getBureauSessionInfo(token).launchTargets;
  assert.deepEqual(Object.keys(links),['comptabilite']);
  assert.equal(links.comptabilite,result.url);
  assert.match(result.url,/^https:\/\/script\.google\.com\/macros\/s\//);
  assert.equal(result.external,true);assert.match(result.notice,/propres autorisations/);
  assert.throws(()=>f.ctx.getBureauLaunchTarget('quittances',token),/non autorisé/);
  assert.throws(()=>f.ctx.getBureauLaunchTarget('__proto__',token),/invalide/);
  f.save('MEM-OP',{modules:{}});
  assert.throws(()=>f.ctx.getBureauLaunchTarget('comptabilite',token),/non autorisé/);
});

test('le registre de caisse est lu seulement pour un profil autorisé, la gestion reste réservée aux administrateurs',()=>{
  const f=fixture(),base='https://script.google.com/macros/s/TARGET/exec';
  let reads=0;
  f.ctx.integrationRegistry_=()=>{reads++;return {getLastRow:()=>2,getRange:()=>({getDisplayValues:()=>[['Caisse / Jour J','',base+'?page=jourj']]})};};
  f.save('MEM-OP',{modules:{contacts:'read'}});
  const session=f.ctx.loginBureau(f.issue('MEM-OP').code);
  assert.equal(reads,0);
  assert.deepEqual(Object.keys(session.launchTargets),[]);
  assert.equal(f.ctx.bureauCashDeployment_(),'','Une cible non reconnue doit être refusée');
  f.ctx.bureauCashDeployment_=()=>base;
  f.save('MEM-OP',{modules:{caisse_jourj:'open'}});
  const cashier=f.ctx.loginBureau(f.issue('MEM-OP').code);
  assert.equal(cashier.launchTargets.caisse_express,base+'?page=caisse');
  assert.equal(cashier.launchTargets.caisse_jourj,base+'?page=jourj');
  assert.equal(cashier.launchTargets.acces_caisse,undefined);
  assert.throws(()=>f.ctx.getBureauLaunchTarget('acces_caisse',cashier.token),/invalide/);
  assert.equal(f.ctx.loginBureau('COMMON-BUREAU-TEST').launchTargets.acces_caisse,base+'?page=acces');
});

test('Caisse jeunes — droit personnel indépendant du Bureau principal et du code commun',()=>{
  const f=fixture(),admin=f.admin();
  const common=f.ctx.loginYouthBureau('COMMON-YOUTH-TEST');
  assert.equal(common.rights.includes('caisse_jeunes'),false);
  assert.equal(f.ctx.getYouthSessionInfo(common.token).rights.includes('caisse_jeunes'),false);
  assert.throws(()=>f.ctx.assertYouthRight_(common.token,'caisse_jeunes'),/insuffisant/);
  f.ctx.assertYouthRight_(common.token,'import');
  f.save('MEM-YOUNG',{enabled:false},{enabled:true,rights:['caisse_jeunes']},admin.token);
  const code=f.issue('MEM-YOUNG',admin.token).code;
  const login=f.ctx.loginYouthBureau(code);
  assert.deepEqual(Array.from(login.rights),['caisse_jeunes']);
  assert.equal(f.ctx.assertYouthRight_(login.token,'caisse_jeunes').key,'MEM-YOUNG');
  assert.throws(()=>f.ctx.assertYouthRight_(login.token,'members'),/insuffisant/);
  assert.throws(()=>f.ctx.assertYouthRight_(login.token,'events'),/insuffisant/);
  assert.throws(()=>f.ctx.loginBureau(code),/incorrect|non autorisé/);
  assert.throws(()=>f.ctx.listBureauAccessProfiles(login.token),/SESSION_EXPIRED/);
  f.save('MEM-YOUNG',{enabled:false},{enabled:true,rights:['attendance']},admin.token);
  assert.throws(()=>f.ctx.assertYouthRight_(login.token,'caisse_jeunes'),/insuffisant/);
  assert.equal(f.sent.length,0);
});

test('Caisse jeunes — le lien de gestion Google exige un administrateur du Bureau principal',()=>{
  const f=fixture(),admin=f.admin();
  const targets=f.ctx.getBureauSessionInfo(admin.token).launchTargets;
  assert.ok(targets.acces_caisse_jeunes.endsWith('/exec?page=acces'));
  assert.equal(targets.acces_caisse_jeunes,targets.caisse_jeunes.replace('?page=mouvements','?page=acces'));
  f.save('MEM-OP',{modules:{caisse_jeunes:'open'}});
  const session=f.ctx.loginBureau(f.issue('MEM-OP').code);
  assert.deepEqual(Object.keys(session.launchTargets),['caisse_jeunes']);
  assert.equal(session.launchTargets.caisse_jeunes,targets.caisse_jeunes);
  assert.throws(()=>f.ctx.getBureauLaunchTarget('acces_caisse_jeunes',session.token),/invalide/);
});

test('fusion nominative · la consultation suffit, le retrait s’applique immédiatement sans autre changement',()=>{
  const f=fixture(),admin=f.admin(),key='MEM-OP',merge={fusion_registre:'manage'};
  const list=f.ctx.listBureauAccessProfiles(admin.token),item=list.catalog.find(row=>row.id==='fusion_registre');
  assert.equal(item.label,'Fusionner les doublons');assert.equal(item.group,'Répertoires');
  assert.deepEqual(Array.from(item.modes),['manage']);
  const before=JSON.stringify([...f.props]);
  assert.throws(()=>f.save(key,{modules:merge},undefined,admin.token),/Registre des membres/);
  assert.throws(()=>f.save(key,{modules:{registre:'read',fusion_registre:'read'}},undefined,admin.token),/invalide/);
  assert.equal(JSON.stringify([...f.props]),before);
  f.save(key,{modules:{registre:'read',...merge}},undefined,admin.token);
  const token=f.ctx.loginBureau(f.issue(key,admin.token).code).token;
  const session=f.ctx.assertBureauAccess_(token,'fusion_registre','manage');
  assert.equal(session.administrator,false);assert.equal(session.personal,true);
  assert.equal(session.modules.registre,'read');assert.equal(session.modules.contacts,undefined);
  assert.throws(()=>f.ctx.assertBureauAccess_(token,'registre','manage'),/non autorisé/);
  assert.throws(()=>f.ctx.assertBureauAccess_(f.shared,'fusion_registre','manage'),/non autorisé/);
  assert.equal(f.ctx.assertBureauSession_(f.shared).modules.fusion_registre,undefined);
  assert.equal(f.ctx.assertBureauAccess_(admin.token,'fusion_registre','manage').administrator,true);
  f.save(key,{modules:{registre:'manage'}},undefined,admin.token);
  assert.throws(()=>f.ctx.assertBureauAccess_(token,'fusion_registre','manage'),/non autorisé/);
  f.ctx.assertBureauAccess_(token,'registre','manage');
  f.save(key,{modules:{registre:'manage',...merge}},undefined,admin.token);
  f.ctx.assertBureauAccess_(token,'fusion_registre','manage');
  f.save(key,{modules:{}},undefined,admin.token);
  assert.throws(()=>f.ctx.assertBureauAccess_(token,'fusion_registre','manage'),/non autorisé/);
  assert.equal(f.sent.length,0);
});

function fixtureDroits(){
  const f=fixture(),admin=f.admin(),rows=[["Identifiant membre (empreinte)","Compte Google","Autorisations des applications","Enregistré le (UTC)"]];
  const pairs=[["Identifiant membre (empreinte)","Adresse de la fiche","Autre compte Google","Choix initial"]];
  const identites={getLastRow:()=>pairs.length,getSheetId:()=>1850326711,getRange:()=>({getValues:()=>pairs.slice()})};
  let broken=false;
  const sh={getLastRow:()=>rows.length,getSheetId:()=>724318922,getRange:(line,col,n,w)=>({
    getValues:()=>rows.slice(line-1,line-1+n).map(v=>v.slice()),
    clearContent:()=>{rows.splice(line-1,n);},
    setValues:values=>{if(broken){broken=false;throw Error('Échec simulé');}values.forEach((v,i)=>{rows[line-1+i]=v.slice();});}
  })};
  f.ctx.getSpreadsheet_=()=>({getId:()=>'source'});
  f.ctx.integrationRegistry_=()=>({getParent:()=>({getId:()=>'prive',getSheetByName:n=>n==='ACCES_APPLICATIONS'?sh:n==='IDENTITES_APPLICATIONS'?identites:null})});
  f.ctx.SpreadsheetApp={flush:()=>{}};
  f.ctx.mailAddressValid_=s=>s.includes('@');
  vm.runInContext(read('DroitsApplications.gs'),f.ctx);
  const grant=(modules={},youth=[])=>f.save('MEM-OP',{modules},{enabled:!!youth.length,rights:youth},admin.token);
  return {...f,adminInfo:admin,sh,grant,rows,pairs,flags:()=>JSON.parse(rows[1][2]),breakNext:()=>{broken=true;}};
}
test('registre privé · application nominative au prochain enregistrement uniquement',()=>{
  const f=fixtureDroits();
  assert.equal(f.rows.length,1);
  f.grant({premier_en_ville:'open',inventaire:'open'});
  assert.equal(f.flags().premier_en_ville,true);
  assert.equal(f.flags().inventaire,true);
  assert.equal(f.flags().comptabilite,false);
  assert.equal(f.rows[1][1],'camille@example.test');
  f.grant({});
  assert.equal(f.rows.length,2);
  assert.equal(f.flags().premier_en_ville,false);
  assert.equal(f.sent.length,0);
});
test('registre privé · cumul des deux Bureaux et retrait de la personne',()=>{
  const f=fixtureDroits();
  f.grant({caisse_jeunes:'open'},['caisse_jeunes']);assert.ok(f.flags().caisse_jeunes);
  f.grant({},['caisse_jeunes']);assert.ok(f.flags().caisse_jeunes);
  f.grant({caisse_jeunes:'open'});assert.ok(f.flags().caisse_jeunes);
  f.ctx.deleteBureauAccessForMember_('MEM-OP');
  assert.equal(f.flags().caisse_jeunes,false);
});
test('registre privé · compte commun, adresse dupliquée et indisponibilité du registre',()=>{
  const f=fixtureDroits();
  assert.throws(()=>f.save('MEM-OP'),/personnel/);
  f.grant({quittances:'open'});
  f.breakNext();
  assert.throws(()=>f.grant({comptabilite:'open'}),/enregistrés/);
  assert.ok(f.flags().quittances);
  assert.ok(f.profile('MEM-OP').bureau.modules.quittances);
  f.members.push({...f.members[1],ID_Membre:'nouveau-test'});
  assert.throws(()=>f.grant({comptabilite:'open'}),/unique/);
  assert.equal(f.flags().comptabilite,false);
});

test('Bureau · passage privé pour les réservations limité au profil enregistré',()=>{
  const f=fixtureDroits(),base=f.ctx.bureauLaunchTargets_().reservations;
  const journal=[['Empreinte du passage','Application','Profil','Expiration (ms)','Version des droits']];
  const log={getSheetId:()=>1648287352,getLastRow:()=>journal.length,getRange:(line,col,n,w)=>({
    getValues:()=>journal.slice(line-1,line-1+n).map(r=>r.slice(col-1,col-1+w)),
    setValues:rows=>{journal[line-1]=Array.from(rows[0]);}
  })};
  f.sh.getParent=()=>({getSheetByName:n=>n==='PASSAGES_BUREAU'?log:null});
  const launch=t=>f.ctx.getBureauLaunchTarget('reservations',t).url;
  assert.equal(launch(f.adminInfo.token),base);
  assert.equal(launch(f.shared),base);
  f.grant({reservations:'open'});
  const token=f.ctx.loginBureau(f.issue('MEM-OP',f.adminInfo.token).code).token;
  assert.equal(f.ctx.getBureauSessionInfo(token).passageReservations,true);assert.equal(journal.length,1);
  const flush=f.ctx.SpreadsheetApp.flush,uuid=f.ctx.Utilities.getUuid;
  f.ctx.SpreadsheetApp.flush=()=>{throw Error('refus Google');};
  assert.throws(()=>launch(token),/CHAMBRES_JOURNAL_INDISPONIBLE/);
  journal.length=1;
  f.ctx.SpreadsheetApp.flush=()=>{journal[1][1]='autre';};
  assert.throws(()=>launch(token),/CHAMBRES_JOURNAL_INDISPONIBLE/);
  journal.length=1;
  f.ctx.SpreadsheetApp.flush=flush;
  f.ctx.Utilities.getUuid=()=>uuid().toUpperCase();
  const url=launch(token);assert.ok(url.startsWith(base+'#bureau='));
  const ticket=url.split('#bureau=')[1];assert.match(ticket,/^[a-f0-9]{64}$/);
  assert.equal(journal[1][0],f.ctx.accessHash_(ticket));assert.equal(journal[1][1],'reservations');
  assert.equal(journal[1][2],f.rows[1][0]);assert.equal(journal[1][4],f.ctx.accessHash_(JSON.stringify(f.rows[1])));
  assert.ok(journal[1][3]>Date.now());assert.ok(!JSON.stringify(journal).includes(ticket));
  journal[1][3]=Date.now()-1;assert.notEqual(launch(token),url);assert.equal(journal.length,2);
  f.grant({});assert.throws(()=>launch(token),/non autorisé/);
});

test('Mouvements · accès distinct de la caisse et de Jour J sur le service commun',()=>{
  const f=fixtureDroits(),base='https://script.google.com/macros/s/TEST_SALES/exec';
  f.ctx.bureauCashDeployment_=()=>base;
  f.grant({mouvements:'open'});
  const token=f.ctx.loginBureau(f.issue('MEM-OP',f.adminInfo.token).code).token;
  const links=f.ctx.getBureauSessionInfo(token).launchTargets;
  assert.equal(links.mouvements,base+'?page=mouvements');
  assert.equal(links.caisse_jourj,undefined);assert.equal(links.caisse_express,undefined);
  assert.equal(f.flags().mouvements,true);assert.equal(f.flags().caisse_jourj,false);
  assert.equal(f.ctx.getBureauLaunchTarget('mouvements',token).url,links.mouvements);
  f.grant({caisse_jourj:'open'});
  assert.equal(f.ctx.getBureauSessionInfo(token).launchTargets.mouvements,undefined);
  assert.throws(()=>f.ctx.getBureauLaunchTarget('mouvements',token),/non autorisé/);
  assert.equal(f.flags().mouvements,false);assert.equal(f.flags().caisse_jourj,true);
});

test('Deux adresses · aucun droit avant le choix, une seule identité après enregistrement et retrait',()=>{
  const f=fixtureDroits(),key='MEM-OP',mail=f.members[1].Email,autre='google@example.test';
  f.pairs.push([f.ctx.accessHash_('droits-v1:'+key),mail,autre,'']);
  const save=choice=>f.ctx.saveBureauAccessProfile({key,version:f.profile(key).version,compteApplications:choice,
    bureau:{enabled:true,administrator:false,modules:{premier_en_ville:'open'}},youth:{enabled:false,rights:[]}},f.adminInfo.token);
  assert.throws(()=>save(''),/Choisissez/);assert.throws(()=>save('inconnu@example.test'),/incorrect/);
  assert.equal(f.rows.length,1);save('autre');
  assert.equal(f.rows[1][1],autre);assert.equal(f.rows[2][1],mail);
  assert.ok(f.flags().premier_en_ville);assert.ok(Object.values(JSON.parse(f.rows[2][2])).every(x=>x===false));
  assert.equal(f.profile(key).email,mail);assert.equal(f.profile(key).comptesGoogle.choix,'autre');
  f.breakNext();assert.throws(()=>save('fiche'),/enregistrés/);assert.equal(f.rows[1][1],autre);
  save('fiche');assert.equal(f.rows[1][1],mail);assert.equal(f.rows[2][1],autre);assert.equal(f.rows.length,3);
  f.ctx.deleteBureauAccessForMember_(key);assert.equal(f.flags().premier_en_ville,false);assert.equal(f.sent.length,0);
});
