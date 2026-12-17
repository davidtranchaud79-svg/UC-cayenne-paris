import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createHash,randomUUID} from 'node:crypto';

const code=readFileSync(new URL('../src/Code.gs',import.meta.url),'utf8');
const access=readFileSync(new URL('../src/Access.gs',import.meta.url),'utf8');
function fixture(){
  const props=new Map(),cache=new Map(),sent=[];let locked=false;
  const db={MEMBRES:[{Nom:'Exemple',Prenom:'Camille',Email:'camille@example.test',Statut:'Compagnon',Cayenne:'Paris',Actif:'Oui'},
    {Nom:'Autre',Prenom:'Alex',Email:'alex@example.test',Statut:'Aspirant',Cayenne:'Paris',Actif:'Oui'}],
    REPONSES:[], CALENDRIER:[{ID_Evenement:'evt1',Annee:2026,Date:new Date('2026-09-19'),Titre:'JEP',Type_Evenement:'JEP',Actif:'Oui'}]};
  const settings={admin_pin:'bureau-test-code',jeunes_pin:'jeunes-test-code',annee_active:2026};
  const context=vm.createContext({console,Date,Set,JSON,
    PropertiesService:{getScriptProperties:()=>({getProperties:()=>Object.fromEntries(props),getProperty:k=>props.get(k)||null,setProperty:(k,v)=>props.set(k,v),setProperties:values=>{Object.entries(values).forEach(([k,v])=>props.set(k,String(v)));},deleteProperty:k=>props.delete(k)})},
    CacheService:{getScriptCache:()=>({get:k=>cache.get(k)||null,put:(k,v)=>cache.set(k,v),remove:k=>cache.delete(k)})},
    LockService:{getScriptLock:()=>({waitLock:()=>{assert.ok(!locked,'No nested lock');locked=true;},releaseLock:()=>{locked=false;}})},
    Utilities:{getUuid:randomUUID,computeDigest:(_,text)=>Array.from(createHash('sha256').update(text).digest()),DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},formatDate:d=>d.toISOString().slice(0,10)},
    Session:{getScriptTimeZone:()=> 'Europe/Paris'},
    ScriptApp:{getService:()=>({getUrl:()=> 'https://script.google.com/macros/s/TEST/exec'})},
    MailApp:{getRemainingDailyQuota:()=>100,sendEmail:message=>sent.push(message)}
  });
  vm.runInContext(code+'\n'+access+'\n'+['Notifications.gs','Reliability.gs','Background.gs','BureauProfiles.gs','BureauInvitations.gs'].map(f=>readFileSync(new URL('../src/'+f,import.meta.url),'utf8')).join('\n'),context);
  context.eventClockMs_=()=>Date.parse('2026-09-10T12:00:00Z'); // Ces scénarios ont lieu avant les réunions de septembre.
  const headers=vm.runInContext('UC_APP.headers.reponses',context);
  context.getSettings_=()=>settings;
  // Cette suite teste les autres flux métier ; la migration salée est testée séparément.
  context.bureauSecretCheck_=(kind,entered)=>{
    const value=kind==='bureau'?settings.admin_pin:settings.jeunes_pin;
    return value&&String(entered).trim()===value?context.accessHash_('fixture:'+kind+':'+value):'';
  };
  context.bureauSecretVersion_=kind=>{
    const value=kind==='bureau'?settings.admin_pin:settings.jeunes_pin;
    return value?context.accessHash_('fixture:'+kind+':'+value):'';
  };
  context.bureauSecretSet_=(kind,value)=>{
    const v=String(value||'').trim();
    if(v.length<8||v.length>80||/^[=+@-]/.test(v))throw new Error('Le code doit contenir 8 à 80 caractères.');
    if(v===(kind==='bureau'?settings.jeunes_pin:settings.admin_pin))throw new Error('Les codes doivent être différents.');
    settings[kind==='bureau'?'admin_pin':'jeunes_pin']=v;
    return context.bureauSecretVersion_(kind);
  };
  context.bureauSecretRecord_=()=>null;

  context.getRowsAsObjects_=name=>db[name]||[];
  context.getOptionList_=(_,fallback)=>fallback;
  context.setupSystemIfMissing_=()=>{};context.ensureAuditSchema_=()=>{};context.SpreadsheetApp={flush(){}};
  context.refreshDashboardSheet_=()=>{};
  context.generateEventSheet_=()=>{};
  context.getSpreadsheet_=()=>({getSheetByName:()=>({getLastRow:()=>db.REPONSES.length+1,getRange:()=>({setValues:rows=>rows.forEach(row=>db.REPONSES.push(Object.fromEntries(headers.map((h,i)=>[h,row[i]]))))})})});
  context.upsertMember_=member=>db.MEMBRES.push(member);
  const bureau=context.loginBureau(settings.admin_pin).token;
  function issue(key='camille@example.test'){return context.manageMemberCode(key,'issue',bureau).code;}
  function member(key){return context.loginMember(issue(key)).token;}
  return {c:context,db,settings,props,cache,bureau,issue,member,headers,sent};
}

test('attendance is bureau-only, validates a whole batch, preserves announcements and detects conflicting corrections',()=>{
  const {c,db,bureau,member}=fixture();
  db.CALENDRIER[0].Date=new Date('2020-09-19');db.CALENDRIER[0].Annee=2020;
  db.POINTAGES=[];
  const headers=['ID_Pointage','Horodatage','ID_Evenement','Cle_Personne','Presence_Reelle'];
  const sheet={getLastRow:()=>db.POINTAGES.length+1,getRange:()=>({setValues:rows=>rows.forEach(r=>db.POINTAGES.push(Object.fromEntries(headers.map((h,i)=>[h,r[i]]))))})};
  c.getSpreadsheet_=()=>({getSheetByName:()=>sheet});c.getTableData_=()=>({rows:db.POINTAGES});
  const token=member();
  assert.throws(()=>c.getAttendance('evt1',token),/SESSION_EXPIRED/);
  assert.throws(()=>c.saveAttendance({},token),/SESSION_EXPIRED/);
  const change={key:'camille@example.test',actual:'Présent',version:''};
  assert.throws(()=>c.saveAttendance({eventId:'evt1',changes:[change,{key:'unknown',actual:'Absent',version:''}]},bureau),/introuvable/);
  assert.equal(db.POINTAGES.length,0);
  c.saveAttendance({eventId:'evt1',changes:[change]},bureau);
  assert.equal(db.REPONSES.length,0);
  assert.equal(c.getAttendance('evt1',bureau).members[0].actual,'Présent');
  c.saveAttendance({eventId:'evt1',changes:[change]},bureau);
  assert.equal(db.POINTAGES.length,1,'retry does not append duplicate');
  assert.throws(()=>c.saveAttendance({eventId:'evt1',changes:[{...change,actual:'Absent'}]},bureau),/modifié/);
  const version=db.POINTAGES[0].ID_Pointage;
  c.saveAttendance({eventId:'evt1',changes:[{...change,actual:'Excusé',version}]},bureau);
  assert.equal(db.POINTAGES.length,2);
  const summary=c.computeDashboard_(2020).attendance;
  assert.equal(summary.total.excused,1);assert.equal(summary.total.unmarked,1);assert.equal(summary.total.absent,0);
  assert.equal(summary.monthly[0].month,9);assert.equal(summary.members[0].excused,1);
  db.CALENDRIER[0].Date=new Date('2099-09-19');
  assert.throws(()=>c.saveAttendance({eventId:'evt1',changes:[change]},bureau),/jour de/);
  assert.equal(c.attendanceSummary_(db.CALENDRIER,db.MEMBRES).total.unmarked,0);
});

test('a member code opens only that identity; bureau and member sessions are not interchangeable',()=>{
  const {c,member,bureau}=fixture();const token=member();
  assert.equal(c.assertMember_(token).Prenom,'Camille');
  assert.equal(c.getPublicConfig(token,null).activeYear,2026);
  assert.throws(()=>c.assertMember_(bureau),/SESSION_EXPIRED/);
  assert.throws(()=>c.assertAdmin_(token),/SESSION_EXPIRED/);
  assert.throws(()=>c.getPublicConfig(),/SESSION_EXPIRED/);
  assert.throws(()=>c.submitResponses({}),/SESSION_EXPIRED/);
  assert.throws(()=>c.manageMemberCode('camille@example.test','reset',token),/SESSION_EXPIRED/);
});

test('remembered members survive cache eviction for 90 days, without storing the code or raw token on the server',()=>{
  const {c,issue,props,cache,bureau}=fixture();const code=issue();
  const login=c.loginMember(code,true);assert.equal(login.remembered,true);
  const key='uc.remembered.'+c.accessHash_(login.token),session=JSON.parse(props.get(key));
  assert.ok(session.expires>Date.now()+89*24*60*60*1000);
  assert.ok(session.expires<=Date.now()+90*24*60*60*1000);
  cache.clear();assert.equal(c.assertMember_(login.token).Email,'camille@example.test');
  assert.throws(()=>c.assertAdmin_(login.token),/SESSION_EXPIRED/);
  assert.throws(()=>c.assertAdmin_(bureau),/SESSION_EXPIRED/);
  assert.ok(!JSON.stringify([...props]).includes(code.replaceAll('-','')));
  assert.ok(!JSON.stringify([...props]).includes(login.token));
  props.set(key,JSON.stringify({...session,expires:Date.now()-1}));
  assert.throws(()=>c.assertMember_(login.token),/SESSION_EXPIRED/);
});

test('remembered access ends on logout, code replacement, revocation and member deactivation',()=>{
  const {c,issue,props,bureau,db}=fixture();let code=issue();
  const first=c.loginMember(code,true).token;c.logoutAccess(first);
  assert.equal(props.has('uc.remembered.'+c.accessHash_(first)),false);
  assert.throws(()=>c.assertMember_(first),/SESSION_EXPIRED/);
  const second=c.loginMember(code,true).token;
  code=c.manageMemberCode('camille@example.test','reset',bureau).code;
  assert.throws(()=>c.assertMember_(second),/SESSION_EXPIRED/);
  assert.equal(props.has('uc.remembered.'+c.accessHash_(second)),false);
  const third=c.loginMember(code,true).token;db.MEMBRES[0].Actif='Non';
  assert.throws(()=>c.assertMember_(third),/SESSION_EXPIRED/);
  db.MEMBRES[0].Actif='Oui';c.manageMemberCode('camille@example.test','revoke',bureau);
  assert.throws(()=>c.assertMember_(third),/SESSION_EXPIRED/);
});

test('remembered storage expires old records and limits devices without affecting another member',()=>{
  const {c,issue,props}=fixture();const code=issue(),otherCode=issue('alex@example.test');
  const other=c.loginMember(otherCode,true).token,first=c.loginMember(code,true).token;
  props.set('uc.remembered.expired',JSON.stringify({role:'member',key:'expired',expires:0}));
  for(let i=0;i<5;i++)c.loginMember(code,true);
  assert.equal(props.has('uc.remembered.expired'),false);
  assert.equal([...props.keys()].filter(k=>k.startsWith('uc.remembered.')).length,6);
  assert.equal(c.assertMember_(other).Prenom,'Alex');
  const sessions=[...props.entries()].filter(([k,v])=>k.startsWith('uc.remembered.')&&JSON.parse(v).key==='camille@example.test');
  assert.equal(sessions.length,5);
  const ordinary=c.loginMember(code,false);assert.equal(ordinary.remembered,false);
  assert.equal(props.has('uc.remembered.'+c.accessHash_(ordinary.token)),false);
});

test('public email guidance receives only activation status and the authenticated member profile',()=>{
  const {c,props,member}=fixture();const token=member();
  assert.equal(c.getPublicConfig(token).notifications.enabled,false);
  props.set('uc.mail.enabled','true');props.set('uc.mail.error','private diagnostic');
  const config=c.getPublicConfig(token);assert.equal(config.notifications.enabled,true);
  assert.ok(!JSON.stringify(config).includes('private diagnostic'));
});

test('creating or replacing a member code emails the code and direct member link when an email is valid',()=>{
  const {c,bureau,sent}=fixture();
  const first=c.manageMemberCode('camille@example.test','issue',bureau);
  assert.equal(first.delivery.state,'sent');assert.equal(first.delivery.address,'camille@example.test');
  assert.equal(sent.length,1);assert.ok(sent[0].body.includes(first.code));
  assert.ok(sent[0].body.includes('https://davidtranchaud79-svg.github.io/UC-cayenne-paris/'));
  assert.match(sent[0].body,/gestionnaire de mots de passe/);
  assert.match(sent[0].body,/réunions, cours, agapes/);
  assert.match(sent[0].body,/présent, absent ou absent excusé/);
  assert.match(sent[0].body,/jeunes et compagnons inclus/);
  assert.match(sent[0].body,/message oral transmis par un autre compagnon ou membre/);
  assert.match(sent[0].body,/Gmail de l’UC/);
  assert.match(sent[0].body,/SMS/);
  assert.match(sent[0].body,/WhatsApp/);
  assert.match(sent[0].body,/80 ans et plus/);
  assert.match(sent[0].body,/seul l’enregistrement dans le formulaire fera foi/);
  assert.match(sent[0].body,/réponses restent modifiables/);
  assert.match(sent[0].body,/UTILISEZ UNIQUEMENT LE LIEN CI-DESSOUS/);
  assert.match(sent[0].body,/ne plus utiliser les anciens liens/);
  assert.match(sent[0].body,/Lien officiel vers votre espace membre/);
  assert.match(sent[0].body,/Cher membre de la Cayenne de Paris/);
  assert.equal(sent[0].subject,'important : excuse et présence');
  const replacement=c.manageMemberCode('camille@example.test','reset',bureau);
  assert.equal(replacement.delivery.state,'sent');assert.equal(sent.length,2);
});
test('forgotten password recovery is email-based, rate-limited and changes the password only after code confirmation',()=>{
  const {c,issue,sent}=fixture();
  const temporary=issue('camille@example.test'),first=c.loginMember(temporary).token;
  c.setMemberPassword('AncienMotDePasse2026','AncienMotDePasse2026',first);
  sent.length=0;
  const requested=c.requestMemberPasswordReset('camille@example.test');
  assert.match(requested.message,/Si cette adresse correspond/);
  assert.equal(sent.length,1);
  assert.equal(sent[0].subject,'Réinitialisation de votre mot de passe — Cayenne de Paris');
  assert.match(sent[0].body,/mot de passe actuel reste valable/);
  const recovery=(sent[0].body.match(/(?:[A-F0-9]{4}-){3}[A-F0-9]{4}/)||[])[0];
  assert.ok(recovery);assert.equal(recovery.replace(/-/g,'').length,16,'new recovery codes have 64 bits of randomness');
  assert.equal(c.loginMember('AncienMotDePasse2026').profile.prenom,'Camille','request alone must not invalidate the current password');
  const again=c.requestMemberPasswordReset('camille@example.test');
  assert.equal(again.message,requested.message);
  assert.equal(sent.length,1,'repeated request inside the cooldown must not resend');
  const unknown=c.requestMemberPasswordReset('personne-inconnue@example.test');
  assert.equal(unknown.message,requested.message);
  assert.equal(sent.length,1,'unknown addresses must not receive mail or reveal account existence');
  assert.throws(()=>c.confirmMemberPasswordReset('camille@example.test','AAAA-BBBB-CCCC','NouveauMotDePasse2026','NouveauMotDePasse2026',false),/invalide ou expiré/);
  const reset=c.confirmMemberPasswordReset('camille@example.test',recovery,'NouveauMotDePasse2026','NouveauMotDePasse2026',true);
  assert.equal(reset.ok,true);assert.equal(reset.remembered,true);
  assert.throws(()=>c.loginMember('AncienMotDePasse2026'),/incorrect|désactivé/);
  assert.equal(c.loginMember('NouveauMotDePasse2026').profile.prenom,'Camille');
  assert.throws(()=>c.confirmMemberPasswordReset('camille@example.test',recovery,'EncoreUnMotDePasse2026','EncoreUnMotDePasse2026',false),/invalide ou expiré/,'recovery code is one-time');
});

test('bulk access delivery sends fresh temporary codes and the official link while preserving personal passwords',()=>{
  const {c,db,bureau,issue,sent}=fixture();
  const oldCamille=issue('camille@example.test');
  const alexTemp=issue('alex@example.test'),alexLogin=c.loginMember(alexTemp).token;
  c.setMemberPassword('MotDePasseAlex2026','MotDePasseAlex2026',alexLogin);
  db.MEMBRES.push({Nom:'Sansmail',Prenom:'Bruno',Email:'',Statut:'Sociétaire',Cayenne:'Paris',Actif:'Oui'});
  db.MEMBRES.push({Nom:'Inactif',Prenom:'Iris',Email:'iris@example.test',Statut:'Compagnon',Cayenne:'Paris',Actif:'Non'});
  sent.length=0;
  const result=c.sendAllMemberAccessCodes(bureau);
  assert.deepEqual({...result.summary},{sent:1,link_sent:1,already_sent:0,no_email:1,error:0,inactive:1,quota:0,total:4});
  assert.equal(sent.length,2);
  const tempMail=sent.find(m=>m.to==='camille@example.test');
  const linkMail=sent.find(m=>m.to==='alex@example.test');
  assert.ok(tempMail);assert.ok(linkMail);
  assert.match(tempMail.body,/UTILISEZ UNIQUEMENT LE LIEN CI-DESSOUS/);
  assert.match(linkMail.body,/nouveau lien d’accès|lien officiel/i);
  assert.match(linkMail.body,/mot de passe personnel : il est conservé/i);
  assert.ok(!linkMail.body.includes('MotDePasseAlex2026'));
  assert.equal(Object.prototype.hasOwnProperty.call(result.results[0],'code'),false);
  assert.throws(()=>c.loginMember(oldCamille),/incorrect/);
  assert.equal(c.loginMember('MotDePasseAlex2026').profile.prenom,'Alex');
  const statuses=Object.fromEntries(c.listMemberAccess(bureau).map(m=>[m.prenom,m.delivery&&m.delivery.state]));
  assert.equal(statuses.Camille,'sent');assert.equal(statuses.Alex,'link_sent');assert.equal(statuses.Bruno,'no_email');assert.equal(statuses.Iris,'inactive');
});

test('bulk mail failure preserves the previously valid temporary code',()=>{
  const {c,db,bureau,issue}=fixture();
  const old=issue('camille@example.test');
  db.MEMBRES[1].Actif='Non';
  c.MailApp.sendEmail=()=>{throw Error('mail indisponible');};
  const result=c.sendAllMemberAccessCodes(bureau);
  assert.equal(result.summary.error,1);
  assert.equal(result.summary.inactive,1);
  assert.equal(c.loginMember(old).profile.prenom,'Camille');
});

test('personal codes are stored as hashes, can be rotated and revoked, and inactive members cannot sign in',()=>{
  const {c,issue,bureau,props,db}=fixture();const code=issue();const token=c.loginMember(code.toLowerCase()).token;
  assert.ok(!JSON.stringify([...props]).includes(code.replaceAll('-','')));
  const replacement=c.manageMemberCode('camille@example.test','reset',bureau).code;
  assert.throws(()=>c.loginMember(code),/incorrect/);
  assert.throws(()=>c.assertMember_(token),/SESSION_EXPIRED/);
  const renewed=c.loginMember(replacement).token;
  db.MEMBRES[0].Actif='Non';assert.throws(()=>c.assertMember_(renewed),/SESSION_EXPIRED/);
  assert.throws(()=>c.loginMember(replacement),/incorrect/);
  db.MEMBRES[0].Actif='Oui';c.manageMemberCode('camille@example.test','revoke',bureau);
  assert.throws(()=>c.assertMember_(renewed),/SESSION_EXPIRED/);
});

test('submissions use server identity, reject inactive events and are safe to retry',()=>{
  const {c,member,db}=fixture();const token=member();
  const payload={requestId:randomUUID(),eventIds:['evt1','evt1'],reponse:'Présent',nom:'Autre',prenom:'Alex',email:'alex@example.test',statut:'Aspirant'};
  assert.equal(c.submitResponses(payload,token).saved,1);
  assert.equal(db.REPONSES[0].Cle_Personne,'camille@example.test');
  assert.equal(db.REPONSES[0].Statut,'Compagnon');
  assert.equal(c.submitResponses(payload,token).saved,1);assert.equal(db.REPONSES.length,1);
  db.CALENDRIER[0].Actif='Non';assert.throws(()=>c.submitResponses({...payload,requestId:randomUUID()},token),/plus disponible/);
});

test('member history never returns another member, and the latest response replaces the prior display',()=>{
  const {c,db,member}=fixture();const a=member();const b=member('alex@example.test');
  c.submitResponses({requestId:randomUUID(),eventIds:['evt1'],reponse:'Absent excusé',causes:['Travail']},a);
  c.submitResponses({requestId:randomUUID(),eventIds:['evt1'],reponse:'Présent'},b);
  const aData=c.getPublicConfig(a,2026),bData=c.getPublicConfig(b,2026);
  assert.equal(aData.responses.length,1);assert.equal(aData.responses[0].response,'Absent excusé');
  assert.equal(bData.responses[0].response,'Présent');assert.equal(aData.profile.prenom,'Camille');
  assert.ok(!JSON.stringify(aData).includes('alex@example.test'));
  c.submitResponses({requestId:randomUUID(),eventIds:['evt1'],reponse:'Disponible pour aider'},a);
  assert.equal(c.getPublicConfig(a,2026).responses[0].response,'Disponible pour aider');assert.equal(db.REPONSES.length,3);
});

test('saving is independent of reports, and a failed immediate event report remains queued for retry',()=>{
  const {c,member,db}=fixture();const token=member();c.generateEventSheet_=()=>{throw Error('M3 validation');};
  const result=c.submitResponses({requestId:randomUUID(),eventIds:['evt1'],reponse:'Présent'},token);
  assert.equal(result.ok,true);assert.equal(result.warning,'');assert.equal(db.REPONSES.length,1);
  assert.equal(c.backgroundStatus_().pending,1);assert.match(c.backgroundStatus_().error,/M3 validation/);
  c.generateEventSheet_=()=>{};c.processFollowups_();assert.equal(c.backgroundStatus_().pending,0);
});

test('bureau code changes, expired sessions and logout invalidate previous access',()=>{
  const {c,member,bureau,settings,cache}=fixture();const token=member();c.logoutAccess(token);assert.throws(()=>c.assertMember_(token),/SESSION_EXPIRED/);
  settings.admin_pin='new-bureau-code';assert.throws(()=>c.assertAdmin_(bureau),/SESSION_EXPIRED/);
  const updated=c.loginBureau(settings.admin_pin).token;
  const key='uc.session.'+c.accessHash_(updated);cache.set(key,JSON.stringify({role:'bureau',expires:Date.now()-1}));
  assert.throws(()=>c.assertAdmin_(updated),/SESSION_EXPIRED/);
});

test('failed code guessing is bounded and creating access requires a bureau session',()=>{
  const {c,member,bureau}=fixture();const token=member();
  assert.throws(()=>c.createMemberAccess({nom:'Test',prenom:'Test'},token),/SESSION_EXPIRED/);
  const result=c.createMemberAccess({nom:'Nouveau',prenom:'Sam',statut:'Sociétaire',cayenne:'Paris'},bureau);
  assert.equal(c.assertMember_(c.loginMember(result.code).token).Prenom,'Sam');
  for(let i=0;i<100;i++)assert.throws(()=>c.loginMember('0000-0000-0000-0000'),/incorrect/);
  assert.throws(()=>c.loginMember('0000-0000-0000-0000'),/Trop de tentatives/);
});

test('report linking respects a row-three header and never rewrites validated M3',()=>{
  const {c,headers}=fixture();const writes=[];
  const row=headers.map(()=> '');row[4]='evt1';row[12]='Compagnon';
  const grid=[['ID_Reponse'],[],Array.from(headers),row];
  c.getSpreadsheet_=()=>({getSheetByName:()=>({getLastRow:()=>4,getLastColumn:()=>25,getRange:(r,col,n)=>({getValues:()=>grid.slice(r-1,r-1+n),setValue:value=>{writes.push({r,col,value});}})})});
  c.markResponseReportSheet_('evt1','CR_JEP');
  assert.deepEqual(writes,[{r:4,col:25,value:'CR_JEP'}]);
  assert.equal(grid[2][12],'Statut');
});

test('maintenance functions cannot be called remotely from a member page',()=>{
  const {c}=fixture();
  for(const name of ['setupSystem','refreshDashboardSheet','generateAllEventSheetsForActiveYear','exportActiveSheetPdf','verifierConnexionSheet'])assert.equal(c[name],undefined);
});

test('a new deployment keeps bureau and member links on the same live app',()=>{
  const {c}=fixture();
  const current='https://script.google.com/macros/s/AKfy-current-deployment/exec';
  const fallback=vm.runInContext('UC_APP.defaults.webAppUrl',c);
  assert.equal(fallback,'https://script.google.com/macros/s/AKfycbwRbj-nFZWsktiKDQoc_l1dey_IKIe_QVi1ptfQtnHKlCZ3DxuF3EMTNdZbntT_3lTH2w/exec');
  c.ScriptApp={getService:()=>({getUrl:()=>current})};
  c.getSettings_=()=>{throw Error('Login page must not read private Sheet settings');};
  const urls=c.getAppUrls_({web_app_url:'https://script.google.com/macros/s/AKfy-obsolete/exec'});
  assert.equal(urls.publicUrl,current);
  assert.equal(urls.adminUrl,current+'?page=admin');
  for(const unpublished of [null,current.replace('/exec','/dev')]) {
    c.ScriptApp.getService=()=>({getUrl:()=>unpublished});
    assert.equal(c.getAppUrls_().publicUrl,fallback);
  }
});

test('mixed event answers are atomic, retry-safe, and classified separately',()=>{
 const {c,db,member}=fixture(),token=member();db.CALENDRIER.push({...db.CALENDRIER[0],ID_Evenement:'evt2'});
 const payload={requestId:randomUUID(),answers:[{eventId:'evt1',reponse:'Absent'},{eventId:'evt2',reponse:'Absent excusé',causes:['Autres'],precision:'Déplacement personnel'}]};
 c.submitResponses(payload,token);c.submitResponses(payload,token);assert.equal(db.REPONSES.length,2);
 let d=c.computeDashboard_(2026);assert.equal(d.kpis.presents,0);assert.equal(d.kpis.undecided,0);assert.equal(d.kpis.absent,1);assert.equal(d.kpis.excused,1);assert.equal(d.kpis.noResponse,2);assert.equal(d.monthly[0].undecided,0);
 c.submitResponses({requestId:randomUUID(),answers:[{eventId:'evt1',reponse:'Présent'}]},token);
 db.REPONSES[2].Horodatage=db.REPONSES[0].Horodatage;d=c.computeDashboard_(2026);assert.equal(d.kpis.undecided,0);assert.equal(d.kpis.presents,1);assert.equal(d.kpis.responses,2);assert.equal(d.members[0].presenceRate,.5);
 const rows=[];const sheet={clear(){},setHiddenGridlines(){},setFrozenRows(){},autoResizeColumns(){},getRange(){const r={merge:()=>r,setValue:()=>r,setFontWeight:()=>r,setFontColor:()=>r,setBackground:()=>r,setNumberFormat:()=>r,setValues:v=>{rows.push(v);return r;}};return r;}};
 c.setupSuiviSheet_(sheet,d);assert.equal(rows[1][0][5],1);assert.equal(rows[1][0][8],0);
});
test('one invalid event or missing other reason rejects the whole batch',()=>{
 const {c,db,member}=fixture(),token=member();
 for(const answer of [{eventId:'missing',reponse:'Présent'},{eventId:'evt1',reponse:'Absent excusé',causes:['Autres']},{eventId:'evt1',reponse:'peut-être'},{eventId:'evt1',reponse:'Je ne sais pas encore'}]){
  assert.throws(()=>c.submitResponses({requestId:randomUUID(),answers:[answer]},token));assert.equal(db.REPONSES.length,0);
 }
 db.CALENDRIER.push({...db.CALENDRIER[0],ID_Evenement:'evt2',Actif:'Non'});
 assert.throws(()=>c.submitResponses({requestId:randomUUID(),answers:[{eventId:'evt1',reponse:'Présent'},{eventId:'evt2',reponse:'Présent'}]},token));assert.equal(db.REPONSES.length,0);
});
test('youth and companion meetings require an agape yes/no answer and dashboard counts it',()=>{
 const {c,db,member}=fixture(),token=member();
 db.CALENDRIER[0].Type_Evenement='Réunion des jeunes';db.CALENDRIER[0].Titre='Réunion des jeunes';db.CALENDRIER[0].Modalites='Standard';
 const submit=participation=>c.submitResponses({requestId:randomUUID(),answers:[{eventId:'evt1',reponse:'Présent',participation}]},token);
 assert.throws(()=>submit(''),/agapes/);
 submit('Agapes : Oui');assert.equal(db.REPONSES.at(-1).Participation,'Agapes : Oui');
 let stats=c.computeDashboard_(2026).events.find(e=>e.id==='evt1');assert.equal(stats.agapeYes,1);assert.equal(stats.agapeNo,0);assert.equal(stats.meals,1);
 submit('Agapes : Non');stats=c.computeDashboard_(2026).events.find(e=>e.id==='evt1');assert.equal(stats.agapeYes,0);assert.equal(stats.agapeNo,1);assert.equal(stats.meals,0);
 db.CALENDRIER[0].Type_Evenement='Réunion compagnon';assert.throws(()=>submit('Repas seulement'),/agapes/);
});
test('meal-only, help-only, reception slots and absent sanitize conflicting details',()=>{
 const {c,db,member}=fixture(),token=member();db.CALENDRIER[0].Modalites='Repas et aide';
 const submit=a=>c.submitResponses({requestId:randomUUID(),answers:[{eventId:'evt1',reponse:'Présent',...a}]},token);
 submit({participation:'Repas seulement',aideDisponible:true});assert.equal(db.REPONSES.at(-1).Aide_Disponible,'Non');
 submit({participation:'Aide seulement (sans repas)'});assert.equal(db.REPONSES.at(-1).Aide_Disponible,'Oui');assert.equal(c.buildEventRows_('evt1')[0].participation,'Aide seulement (sans repas)');
 db.CALENDRIER[0].Modalites='Réception';assert.throws(()=>submit({creneaux:['Après-midi']}),/matin/);submit({creneaux:['Matin','Soir']});assert.equal(db.REPONSES.at(-1).Creneaux,'Matin ; Soir');
 submit({reponse:'Absent',participation:'Repas et aide',creneaux:['Matin'],aideDisponible:true,heureDebutAide:'19:00'});const r=db.REPONSES.at(-1);assert.equal(r.Aide_Disponible,'Non');assert.equal(r.Creneaux,'');assert.equal(r.Participation,'');assert.equal(r.Heure_Debut_Aide,'');assert.equal(c.computeDashboard_(2026).kpis.absent,1);
});
test('schema extension finds row-three headers and never rewrites M3 or response data',()=>{
 const {c,props}=fixture();const writes=[],validations=[];
 const headers=vm.runInContext('UC_APP.headers',c),names={reponses:'REPONSES',calendrier:'CALENDRIER',eventBase:'BASE_EVENEMENTS'};
 const sheets={};for(const [key,n] of Object.entries({reponses:25,calendrier:12,eventBase:11})){
  const grid=[['Title'],[],Array.from(headers[key]).slice(0,n),Array(n).fill('')];grid[3][0]='existing-id';
  let cols=n;
  sheets[names[key]]={grid,getLastRow:()=>4,getLastColumn:()=>cols,getMaxRows:()=>100,getMaxColumns:()=>cols,insertColumnsAfter:(_,count)=>{cols+=count;},getRange:(row,col,h,w)=>({getValues:()=>Array.from({length:h},(_,i)=>Array.from({length:w},(_,j)=>grid[row-1+i]?.[col-1+j]||'')),setValues:v=>{writes.push({key,row,col});v.forEach((line,i)=>line.forEach((val,j)=>grid[row-1+i][col-1+j]=val));}})};
 }
 c.getSpreadsheet_=()=>({getSheetByName:n=>sheets[n]});c.setListValidation_=(range,values)=>validations.push(values);
 c.ensureParticipationSchema_();c.ensureParticipationSchema_();assert.equal(writes.length,3);assert.equal(writes[0].row,3);assert.equal(writes[0].col,26);assert.equal(sheets.REPONSES.grid[2][12],'Statut');assert.equal(sheets.REPONSES.grid[3][0],'existing-id');assert.ok(validations[0].includes('Je ne sais pas encore'));assert.equal(props.get('uc.participation.schema'),'2');
});

test('member can replace a temporary code with a personal password while legacy codes stay compatible',()=>{
  const {c,issue}=fixture();const temporary=issue();
  const first=c.loginMember(temporary,false);assert.equal(first.mustChoosePassword,true);
  const changed=c.setMemberPassword('MonMotDePasse2026','MonMotDePasse2026',first.token);
  assert.equal(changed.ok,true);
  assert.throws(()=>c.loginMember(temporary),/incorrect|désactivé/);
  const login=c.loginMember('MonMotDePasse2026',false);assert.equal(login.mustChoosePassword,false);
  assert.equal(c.assertMember_(login.token).Prenom,'Camille');
  assert.throws(()=>c.setMemberPassword('court','court',login.token),/entre 12 et 80/);
  assert.throws(()=>c.setMemberPassword('AutreMotDePasse','different',login.token),/correspondent pas/);
});

test('Youth Bureau has a separate session, sees only youth profiles and cannot manage member access',()=>{
  const {c,db,bureau}=fixture();
  db.MEMBRES.push({Nom:'Jeune',Prenom:'Zoé',Email:'zoe@example.test',Statut:'Sociétaire',Cayenne:'Paris',Actif:'Oui'});
  const youth=c.loginYouthBureau('jeunes-test-code').token;
  assert.throws(()=>c.assertAdmin_(youth),/SESSION_EXPIRED/);
  assert.throws(()=>c.assertYouthAdmin_(bureau),/SESSION_EXPIRED/);
  const rows=c.listYouthMemberAccess(youth);
  assert.deepEqual(rows.map(r=>r.statut),['Aspirant','Sociétaire']);
  assert.equal(rows.some(r=>r.statut==='Compagnon'),false);
  assert.ok(rows.every(r=>!('hasCode' in r)&&!('hasPassword' in r)&&!('accessType' in r)));
  assert.throws(()=>c.manageYouthMemberCode('alex@example.test','issue',youth),/réservée au bureau principal/);
  assert.throws(()=>c.manageYouthMemberCode('alex@example.test','reset',youth),/réservée au bureau principal/);
  assert.throws(()=>c.manageYouthMemberCode('alex@example.test','revoke',youth),/réservée au bureau principal/);
  assert.throws(()=>c.createYouthMemberAccess({nom:'Test',prenom:'Alex',statut:'Aspirant',cayenne:'Paris'},youth),/réservée au bureau principal/);
  const created=c.createYouthMemberProfile({nom:'Jeune2',prenom:'Lina',statut:'Sociétaire',cayenne:'Paris',email:'lina@example.test'},youth);
  assert.equal(created.profile.statut,'Sociétaire');
  assert.equal(db.MEMBRES.find(m=>m.Email==='lina@example.test').Statut,'Sociétaire');
  assert.throws(()=>c.createYouthMemberProfile({nom:'Test',prenom:'Comp',statut:'Compagnon',cayenne:'Paris'},youth),/uniquement/);
});

test('Youth Bureau login accepts either shared or authorized personal access and reports invalid credentials clearly',()=>{
  const {c,settings}=fixture();
  assert.throws(()=>c.loginYouthBureau('mauvais-code'),/accès personnel incorrect|profil non autorisé/);
  settings.jeunes_pin='';
  assert.throws(()=>c.loginYouthBureau('nimporte-quoi'),/accès personnel incorrect|profil non autorisé/);
});

 test('bulk quota does not rotate existing credentials and reports every member',()=>{
 const {c,bureau,issue}=fixture();const code=issue();c.MailApp.getRemainingDailyQuota=()=>0;
 const r=c.sendAllMemberAccessCodes(bureau);assert.equal(r.summary.quota,2);assert.equal(r.summary.sent,0);
 assert.equal(c.loginMember(code).profile.prenom,'Camille');assert.match(r.message,/quota Google/);
 });


test('bulk access delivery resumes without resending members already completed in the current landing campaign',()=>{
  const {c,bureau,sent}=fixture();
  const first=c.sendAllMemberAccessCodes(bureau);assert.equal(first.summary.sent+first.summary.link_sent,2);assert.equal(sent.length,2);
  const second=c.sendAllMemberAccessCodes(bureau);assert.equal(second.summary.already_sent,2);assert.equal(second.summary.sent+second.summary.link_sent,0);assert.equal(sent.length,2);
});

test('Un code préparé pour une adresse modifiée ou retirée ne remplace ni le code actif ni les sessions',()=>{
  const {c,db,issue,props}=fixture(),member=db.MEMBRES[0];
  member.ID_Membre='MEM-1';
  const original=issue(member.ID_Membre),session=c.loginMember(original,true);
  const prepared=c.prepareMemberCode_(member),snapshot=Array.from(props);
  for(const address of ['nouvelle@example.test','']){
    member.Email=address;
    for(const force of [false,true])assert.throws(()=>c.activatePreparedMemberCode_(prepared,force),/adresse e-mail a changé/);
    assert.deepEqual(Array.from(props),snapshot);
  }
  assert.equal(c.assertMember_(session.token).ID_Membre,member.ID_Membre);
  assert.equal(c.loginMember(original).profile.prenom,member.Prenom);
  member.Email=' CAMILLE@EXAMPLE.TEST ';
  c.activatePreparedMemberCode_(prepared,false);
  assert.equal(c.loginMember(prepared.code).profile.prenom,member.Prenom);
});

test('Une adresse modifiée en file d’attente bloque l’envoi à la nouvelle adresse jusqu’à la relance',()=>{
  const {c,db,bureau,sent}=fixture(),member=db.MEMBRES[0];
  db.MEMBRES.length=1;
  member.ID_Membre='MEM-1';
  c.MailApp.getRemainingDailyQuota=()=>{member.Email='nouvelle@example.test';return 100;};
  const batch=c.sendAllMemberAccessCodes(bureau);
  assert.equal(batch.summary.error,1);assert.equal(sent.length,0);
  assert.match(batch.results[0].detail,/adresse e-mail a changé/);
  assert.equal(c.memberCodeHash_(member),'');
  assert.equal(c.sendAllMemberAccessCodes(bureau).summary.sent,1);
  assert.equal(sent[0].to,member.Email);
});

test('Une adresse modifiée pendant l’envoi groupé invalide le code déjà envoyé et préserve le précédent',()=>{
  const {c,db,bureau,issue}=fixture(),member=db.MEMBRES[0];
  db.MEMBRES.length=1;
  member.ID_Membre='MEM-1';
  const original=issue(member.ID_Membre),initialHash=c.memberCodeHash_(member);
  let message;
  c.MailApp.sendEmail=mail=>{message=mail;member.Email='nouvelle@example.test';};
  const batch=c.sendAllMemberAccessCodes(bureau);
  assert.equal(message.to,'camille@example.test');
  assert.equal(batch.summary.error,1);assert.equal(batch.summary.sent,0);
  assert.match(batch.results[0].detail,/adresse e-mail a changé/);
  assert.equal(c.memberCodeHash_(member),initialHash);
  const sentCode=message.body.match(/[0-9A-F]{4}(?:-[0-9A-F]{4}){3}/)[0];
  assert.throws(()=>c.loginMember(sentCode));
  assert.equal(c.loginMember(original).profile.email,member.Email);
});

test('new members accept international telephone numbers while keeping French and historical input',()=>{
  for(const telephone of ['+33 6 12 34 56 78','0612345678','06.12.34.56.78','+44 (0)20 1234 5678','+33\u202f6\u00a012 34 56 78','à demander','']){
    const {c,db,bureau,sent}=fixture();
    const result=c.createMemberAccess({nom:'Nouveau',prenom:'Sam',statut:'Sociétaire',cayenne:'Paris',telephone},bureau);
    assert.equal(db.MEMBRES.length,3);
    assert.equal(db.MEMBRES[2].Telephone,telephone);
    assert.equal(result.profile.telephone,telephone);
    assert.ok(result.code);
    assert.equal(result.delivery.state,'no_email');
    assert.equal(sent.length,0);
  }
});

test('member creation still rejects formula-like inputs, invalid fields and duplicates before creating access',()=>{
  const base={nom:'Nouveau',prenom:'Sam',statut:'Sociétaire',cayenne:'Paris',telephone:'+33 6 12 34 56 78'};
  const invalid=[...['=1+1','+SUM(1,2)','@SUM(1,2)','+1+2','+33\n6 12','+texte','+','+()','1'.repeat(201)].map(telephone=>({telephone})),
    {nom:'+Injected'},{prenom:'@Injected'},{nom:''},{statut:'Inconnu'},{cayenne:'Inconnue'},{email:'invalide'},
    {nom:'Exemple',prenom:'Camille',email:'camille@example.test'}];
  for(const changes of invalid){
    const {c,db,bureau,sent,props}=fixture(),before=structuredClone(db.MEMBRES),beforeProps=[...props];
    assert.throws(()=>c.createMemberAccess({...base,...changes},bureau));
    assert.deepEqual(db.MEMBRES,before);
    assert.deepEqual([...props],beforeProps);
    assert.equal(sent.length,0);
  }
});

test('nouveaux mots de passe : douze caractères minimum, rejet des valeurs banales et compatibilité des anciens accès',()=>{
  const {c,issue}=fixture();
  const temp=issue(),token=c.loginMember(temp).token;
  assert.throws(()=>c.setMemberPassword('Court2026','Court2026',token),/entre 12 et 80/);
  assert.throws(()=>c.setMemberPassword('123456789012','123456789012',token),/prévisible/);
  assert.throws(()=>c.setMemberPassword('motdepasse1234','motdepasse1234',token),/prévisible/);

  const ok=c.setMemberPassword('Phrase Secret 2027','Phrase Secret 2027',token);
  assert.equal(ok.ok,true);
  assert.equal(c.loginMember('Phrase Secret 2027').profile.prenom,'Camille');
});

test('la normalisation des codes accepte les demandes précédentes non expirées, mais rejette les formats inattendus',()=>{
  const {c}=fixture();
  assert.equal(c.normalizePasswordResetCode_('AAAA-BBBB-CCCC'),'AAAABBBBCCCC');
  assert.equal(c.normalizePasswordResetCode_('AAAA-BBBB-CCCC-DDDD'),'AAAABBBBCCCCDDDD');
  assert.equal(c.normalizePasswordResetCode_('AAAA-BBBB-CCCC-DDD'),'');
});
