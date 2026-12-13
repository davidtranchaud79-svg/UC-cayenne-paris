import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM,VirtualConsole} from 'jsdom';

const src=new URL('../src/',import.meta.url);
const read=name=>readFileSync(new URL(name,src),'utf8');
function render(file){return read(file).replace(/<\?!= include\('([A-Za-z]+)'\); \?>/g,(_,name)=>read(name+'.html')).replaceAll('<?= appVersion ?>','LOCAL_TEST').replaceAll('<?= publicUrl ?>','https://script.google.com/macros/s/TEST/exec').replaceAll('<?= adminUrl ?>','https://script.google.com/macros/s/TEST/exec?page=admin').replaceAll('<?= youthUrl ?>','https://script.google.com/macros/s/TEST/exec?page=jeunes').replaceAll('<?= homeUrl ?>','https://example.test/');}
const profile=(key='MEM-ONE',prenom='Camille')=>({key,prenom,nom:'Exemple',statut:'Compagnon',cayenne:'Paris',email:key.toLowerCase()+'@example.test',active:true,hasBureauCode:false,hasBureauPassword:false,hasMemberAccess:true,memberAccessType:'password',memberAccessForBureau:true,bureau:{enabled:false,administrator:false,modules:{}},youth:{enabled:false,rights:[]},version:'v1',invitation:{state:'none',at:'',expiresAt:'',address:''}});
const invitation=(state='sent',address='mem-one@example.test')=>({state,address,at:'2030-01-01T10:00:00.000Z',expiresAt:'2030-01-04T10:00:00.000Z'});
const enabledProfile=overrides=>({...profile(),bureau:{enabled:true,administrator:false,modules:{contacts:'read'}},...overrides});

function fixture(options={}){
  const file=options.file||'Admin.html',calls=[],queue=[],errors=[],confirmations=[];
  let profiles=structuredClone(options.profiles||[profile(),profile('MEM-TWO','Alex')]),version=1,mailFailure=options.mailFailure===true,confirmation=true;
  const info={token:'TEST-ADMIN-SESSION',personal:false,administrator:true,actor:'Bureau principal',key:'',modules:{}};
  const config={activeYear:2026,statuses:['Compagnon','Aspirant','Sociétaire'],cayennes:['Paris'],eventTypes:['JEP'],eventTemplates:[],urls:{}};
  const dashboard={year:2026,kpis:{},events:[],calendar:[],members:[],monthly:[],causes:[],followUps:[],cayennes:['Paris'],eventTypes:[]};
  const catalog=[{id:'presences',label:'Présences',modes:['read','manage']},{id:'contacts',label:'Contacts',modes:['read']}];
  const virtual=new VirtualConsole();virtual.on('jsdomError',error=>errors.push(error));
  const saved=(key,patch)=>{const index=profiles.findIndex(p=>p.key===key);profiles[index]={...profiles[index],...patch,version:'v'+(++version)};return structuredClone(profiles[index]);};
  function response(method,args){
    if(options[method])return options[method](...args);
    if(method==='getBootstrapConfig')return structuredClone(config);
    if(method==='loginBureau'||method==='loginBureauWithPassword')return structuredClone(info);
    if(method==='loginYouthBureau'||method==='loginYouthBureauWithPassword')return {token:'TEST-YOUTH-SESSION',shared:false,actor:'Camille Exemple',rights:[]};
    if(method==='getDashboardData'||method==='getYouthDashboardData')return structuredClone(dashboard);
    if(method==='listMemberAccess')return structuredClone(profiles.map(p=>({...p,hasCode:false})));
    if(method==='listYouthProfiles'||method==='listYouthMemberAccess')return [];
    if(method==='getBureauCredentialSecurityStatus')return {codes:{compagnons:{safe:true},jeunes:{safe:true}}};
    if(method==='getBureauTestStatus')return {enabled:false};
    if(method==='logoutAccess')return {ok:true};
    if(method==='listBureauAccessProfiles')return {profiles:structuredClone(profiles),catalog:structuredClone(catalog),policy:{sharedBureau:true,sharedYouth:true,version:'policy1'},session:structuredClone(info)};
    if(method==='saveBureauAccessProfile'){
      const payload=args[0],previous=profiles.find(p=>p.key===payload.key),changed=JSON.stringify(previous.bureau)!==JSON.stringify(payload.bureau)||JSON.stringify(previous.youth)!==JSON.stringify(payload.youth);
      const outcome=payload.sendInvitation?(options.skipInvitation?'skipped':mailFailure?'failed':'sent'):'skipped';
      const state=payload.sendInvitation&&outcome!=='skipped'?invitation(outcome,previous.email):changed&&previous.invitation.state==='sent'?{...previous.invitation,state:'cancelled'}:previous.invitation;
      return {ok:true,profile:saved(payload.key,{bureau:payload.bureau,youth:payload.youth,invitation:state}),message:outcome==='sent'?'Droits enregistrés et invitation envoyée.':'Droits enregistrés.',invitation:{state:outcome,message:options.skipInvitation?'Attendez une minute entre deux demandes d’invitation pour cette personne.':mailFailure?'L’envoi n’a pas pu être confirmé. Le lien est annulé ; les accès existants sont conservés.':'Invitation acceptée par le service de messagerie. Sa réception reste à vérifier par le destinataire.'},token:'NEVER_SHOW_ACTIVATION_SECRET'};
    }
    if(method==='sendBureauAccessInvitation'){
      const p=profiles.find(p=>p.key===args[0]),outcome=mailFailure?'failed':'sent';
      return {ok:true,profile:saved(p.key,{invitation:invitation(outcome,p.email)}),message:'Invitation envoyée.',invitation:{state:outcome,message:mailFailure?'Service d’envoi indisponible.':'Invitation envoyée.'},code:'NEVER_SHOW_ACTIVATION_SECRET'};
    }
    if(method==='cancelBureauAccessInvitation')return {ok:true,profile:saved(args[0],{invitation:invitation('cancelled')}),message:'Invitation annulée. Les droits restent enregistrés.'};
    if(method==='revokeBureauPersonalCode')return {ok:true,profile:saved(args[0],{hasBureauCode:false,hasBureauPassword:false,memberAccessForBureau:false,invitation:invitation('cancelled')}),message:'Accès personnel Bureau révoqué.'};
    throw Error('Unexpected API '+method);
  }
  const dom=new JSDOM(render(file),{url:'https://preview.invalid/',runScripts:'dangerously',virtualConsole:virtual,beforeParse(window){
    window.HTMLElement.prototype.scrollIntoView=function(){};
    window.confirm=message=>{confirmations.push(message);return confirmation;};
    window.google={script:{get run(){let success=()=>{},failure=()=>{};const runner=new Proxy({}, {get(_,method){
      if(method==='withSuccessHandler')return callback=>{success=callback;return runner;};
      if(method==='withFailureHandler')return callback=>{failure=callback;return runner;};
      return (...args)=>{calls.push({method,args});queue.push({method,run(){let result;try{result=response(method,args);}catch(error){failure(error);return;}success(result);}});};
    }});return runner;}}};
  }});
  const doc=dom.window.document;
  function flush(){while(queue.length)queue.shift().run();assert.equal(errors.length,0,errors.map(e=>e.message).join('\n'));}
  function flushMethod(method){const i=queue.findIndex(q=>q.method===method);assert.ok(i>=0,'pending '+method);queue.splice(i,1)[0].run();assert.equal(errors.length,0,errors.map(e=>e.message).join('\n'));}
  function fill(id,value){doc.getElementById(id).value=value;doc.getElementById(id).dispatchEvent(new dom.window.Event('input',{bubbles:true}));}
  function change(id,value){const input=doc.getElementById(id);if(input.type==='checkbox')input.checked=value;else input.value=value;input.dispatchEvent(new dom.window.Event('change',{bubbles:true}));}
  function submit(id){doc.getElementById(id).dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true}));assert.equal(errors.length,0,errors.map(e=>e.message).join('\n'));}
  function login(){fill('adminPin','TEST-CODE');submit('accessForm');flush();}
  function openAdmin(){doc.querySelector('[data-screen="access-admin"]').click();flush();}
  function select(key='MEM-ONE'){doc.querySelector('[data-access-person="'+key+'"]').click();}
  flush();return {dom,doc,calls,queue,flush,flushMethod,fill,change,submit,login,openAdmin,select,confirmations,setConfirmation(value){confirmation=value;},setMailFailure(value){mailFailure=value;}};
}
function assertNoSecret(a){assert.doesNotMatch(a.doc.body.textContent,/NEVER_SHOW_ACTIVATION_SECRET/);assert.equal(Array.from(a.doc.querySelectorAll('input'),input=>input.value).some(value=>value.includes('NEVER_SHOW_ACTIVATION_SECRET')),false);assert.equal(a.dom.window.localStorage.length,0);assert.equal(a.dom.window.sessionStorage.length,0);}

test('première attribution : invitation explicite au destinataire affiché, puis aucun renvoi implicite',()=>{
  const a=fixture();a.login();a.openAdmin();a.select();
  assert.equal(a.doc.getElementById('bureauAccessSendInvitation').checked,false);
  a.change('bureauAccessEnabled',true);a.change('access-module-contacts','read');
  assert.equal(a.doc.getElementById('bureauAccessSendInvitation').checked,true);assert.match(a.doc.getElementById('bureauAccessSave').textContent,/Enregistrer les droits et inviter/);
  assert.equal(a.doc.getElementById('bureauAccessInvitationAddress').textContent,'mem-one@example.test');
  assert.equal(a.calls.some(c=>/saveBureauAccessProfile|sendBureauAccessInvitation/.test(c.method)),false);
  a.submit('bureauAccessEditor');a.flush();
  const first=a.calls.find(c=>c.method==='saveBureauAccessProfile');assert.equal(first.args[0].sendInvitation,true);assert.equal(first.args[0].key,'MEM-ONE');assert.equal(first.args[0].version,'v1');assert.equal(first.args[0].bureau.modules.contacts,'read');
  assert.match(a.doc.getElementById('bureauAccessInvitationStatus').textContent,/Invitation envoyée — en attente/);assert.equal(a.doc.getElementById('bureauAccessSendInvitation').checked,false);
  a.select('MEM-TWO');a.select();assert.equal(a.doc.getElementById('bureauAccessSendInvitation').checked,false);
  a.submit('bureauAccessEditor');a.flush();assert.equal(a.calls.filter(c=>c.method==='saveBureauAccessProfile')[1].args[0].sendInvitation,false);assert.equal(a.calls.some(c=>c.method==='sendBureauAccessInvitation'),false);
  assert.match(a.doc.getElementById('bureauAccessEditor').textContent,/ne garantit|n’en garantit/);assertNoSecret(a);a.dom.window.close();
});

test('mot de passe existant : enregistrement sans invitation, remplacement confirmé et révocation Bureau',()=>{
  const a=fixture({profiles:[enabledProfile({hasBureauPassword:true,memberAccessForBureau:false,invitation:invitation('used')})]});a.login();a.openAdmin();a.select();
  assert.equal(a.doc.getElementById('bureauAccessSendInvitation').checked,false);assert.equal(a.doc.getElementById('bureauAccessInvitationStatus').textContent,'Accès créé');assert.match(a.doc.getElementById('bureauAccessCredentialStatus').textContent,/ne permet pas de se connecter aux Bureaux/);assert.equal(a.doc.getElementById('bureauAccessRevokeCode').hidden,false);
  a.submit('bureauAccessEditor');a.flush();assert.equal(a.calls.find(c=>c.method==='saveBureauAccessProfile').args[0].sendInvitation,false);
  a.setConfirmation(false);a.change('bureauAccessSendInvitation',true);a.submit('bureauAccessEditor');assert.equal(a.calls.filter(c=>c.method==='saveBureauAccessProfile').length,1);
  a.doc.getElementById('bureauAccessResendInvitation').click();assert.equal(a.calls.some(c=>c.method==='sendBureauAccessInvitation'),false);
  a.setConfirmation(true);a.doc.getElementById('bureauAccessResendInvitation').click();a.flush();const sent=a.calls.find(c=>c.method==='sendBureauAccessInvitation');assert.deepEqual(sent.args,['MEM-ONE','v2','TEST-ADMIN-SESSION']);assert.match(a.confirmations.at(-1),/mem-one@example.test.*Camille Exemple.*restera utilisable/);
  assert.equal(a.doc.getElementById('bureauAccessInvitationStatus').textContent,'Accès créé');assert.match(a.doc.getElementById('bureauAccessInvitationDetail').textContent,/Invitation envoyée — en attente.*remplacement/);
  a.doc.getElementById('bureauAccessCodeOptions').open=true;a.doc.getElementById('bureauAccessRevokeCode').click();a.flush();assert.match(a.confirmations.at(-1),/code personnel et son mot de passe Bureau.*droits attribués/);assert.equal(a.doc.getElementById('bureauAccessRevokeCode').hidden,true);assertNoSecret(a);a.dom.window.close();
});

test('échec du mail : les droits et la nouvelle version restent enregistrés, une relance est explicite',()=>{
  const a=fixture({mailFailure:true});a.login();a.openAdmin();a.select();a.change('bureauAccessYouthEnabled',true);a.doc.querySelector('[data-access-youth-right="attendance"]').checked=true;a.submit('bureauAccessEditor');a.flush();
  assert.match(a.doc.getElementById('bureauAccessNotice').textContent,/Droits enregistrés.*n’a pas pu être confirmé/);assert.equal(a.doc.getElementById('bureauAccessNotice').classList.contains('warning'),true);assert.match(a.doc.getElementById('bureauAccessInvitationStatus').textContent,/non confirmé/);assert.equal(a.doc.getElementById('bureauAccessSendInvitation').checked,false);
  a.select('MEM-TWO');a.select();assert.equal(a.doc.getElementById('bureauAccessYouthEnabled').checked,true);assert.equal(a.doc.querySelector('[data-access-youth-right="attendance"]').checked,true);assert.equal(a.doc.getElementById('bureauAccessSendInvitation').checked,false);
  assert.equal(a.calls.some(c=>c.method==='sendBureauAccessInvitation'),false);a.setMailFailure(false);a.doc.getElementById('bureauAccessResendInvitation').click();a.flush();assert.deepEqual(a.calls.find(c=>c.method==='sendBureauAccessInvitation').args,['MEM-ONE','v2','TEST-ADMIN-SESSION']);assert.match(a.doc.getElementById('bureauAccessInvitationStatus').textContent,/envoyée/);assertNoSecret(a);a.dom.window.close();
});

test('invitation en attente : changements réels de droits proposent un nouveau lien, décochage avertit de l’annulation',()=>{
  const a=fixture({profiles:[enabledProfile({invitation:invitation()})]});a.login();a.openAdmin();a.select();
  assert.equal(a.doc.getElementById('bureauAccessSendInvitation').checked,false);
  a.change('access-module-presences','read');assert.equal(a.doc.getElementById('bureauAccessSendInvitation').checked,true);assert.match(a.doc.getElementById('bureauAccessInvitationHint').textContent,/annulera l’ancien lien.*nouvelle invitation/);assert.equal(a.doc.getElementById('bureauAccessResendInvitation').disabled,true);
  a.change('access-module-presences','');assert.equal(a.doc.getElementById('bureauAccessSendInvitation').checked,false);
  a.change('access-module-presences','read');a.change('bureauAccessSendInvitation',false);a.change('access-module-presences','manage');assert.equal(a.doc.getElementById('bureauAccessSendInvitation').checked,false);assert.match(a.doc.getElementById('bureauAccessInvitationHint').textContent,/ancien lien.*annulé/);
  a.submit('bureauAccessEditor');a.flush();assert.equal(a.calls.find(c=>c.method==='saveBureauAccessProfile').args[0].sendInvitation,false);assert.equal(a.doc.getElementById('bureauAccessInvitationStatus').textContent,'Invitation annulée');assert.equal(a.doc.getElementById('access-module-presences').value,'manage');a.dom.window.close();
});

test('délai entre invitations : les nouveaux droits et la version sont conservés, le mail non envoyé est signalé',()=>{
  const a=fixture({profiles:[enabledProfile({invitation:invitation()})],skipInvitation:true});a.login();a.openAdmin();a.select();a.change('access-module-presences','read');a.submit('bureauAccessEditor');a.flush();
  assert.equal(a.calls.find(c=>c.method==='saveBureauAccessProfile').args[0].sendInvitation,true);assert.equal(a.doc.getElementById('access-module-presences').value,'read');assert.equal(a.doc.getElementById('bureauAccessInvitationStatus').textContent,'Invitation annulée');
  const notice=a.doc.getElementById('bureauAccessNotice');assert.equal(notice.classList.contains('warning'),true);assert.match(notice.textContent,/Droits enregistrés.*Attendez une minute entre deux demandes/);assert.doesNotMatch(notice.textContent,/invitation envoyée|Invitation envoyée|acceptée par le service/);assert.equal(a.doc.getElementById('bureauAccessSendInvitation').checked,false);
  a.doc.getElementById('bureauAccessResendInvitation').click();a.flush();assert.deepEqual(a.calls.find(c=>c.method==='sendBureauAccessInvitation').args,['MEM-ONE','v2','TEST-ADMIN-SESSION']);assertNoSecret(a);a.dom.window.close();
});

test('adresse absente : les droits se sauvegardent seuls et la correction cible la fiche membre',()=>{
  const a=fixture({profiles:[enabledProfile({email:''})]});a.login();a.openAdmin();a.select();assert.equal(a.doc.getElementById('bureauAccessSendInvitation').disabled,true);assert.equal(a.doc.getElementById('bureauAccessResendInvitation').disabled,true);assert.match(a.doc.getElementById('bureauAccessInvitationAddress').textContent,/Aucune adresse/);
  a.submit('bureauAccessEditor');a.flush();assert.equal(a.calls.find(c=>c.method==='saveBureauAccessProfile').args[0].sendInvitation,false);
  a.doc.getElementById('bureauAccessCorrectEmail').click();assert.equal(a.doc.getElementById('memberEmailForm').hidden,false);assert.match(a.doc.getElementById('memberEmailTitle').textContent,/Camille Exemple/);assert.equal(a.doc.activeElement.id,'memberEmailValue');assert.equal(a.calls.some(c=>c.method==='sendBureauAccessInvitation'),false);a.dom.window.close();
});

test('annulation ciblée et affichage d’une expiration ne provoquent aucun envoi',()=>{
  const a=fixture({profiles:[enabledProfile({invitation:invitation()}),enabledProfile({key:'MEM-OLD',prenom:'Ancien',invitation:{...invitation(),expiresAt:'2020-01-01T00:00:00Z'}})]});a.login();a.openAdmin();a.select();a.doc.getElementById('bureauAccessCancelInvitation').click();a.flush();assert.deepEqual(a.calls.find(c=>c.method==='cancelBureauAccessInvitation').args,['MEM-ONE','v1','TEST-ADMIN-SESSION']);assert.match(a.confirmations.at(-1),/Camille Exemple.*mem-one@example.test/);assert.equal(a.doc.getElementById('bureauAccessInvitationStatus').textContent,'Invitation annulée');
  a.select('MEM-OLD');assert.equal(a.doc.getElementById('bureauAccessInvitationStatus').textContent,'Invitation expirée');assert.equal(a.doc.getElementById('bureauAccessCancelInvitation').hidden,true);assert.equal(a.calls.some(c=>c.method==='sendBureauAccessInvitation'),false);a.dom.window.close();
});

test('les réponses tardives d’envoi et d’annulation ne repeuplent pas l’écran quitté ou verrouillé',()=>{
  const a=fixture({profiles:[enabledProfile()]});a.login();a.openAdmin();a.select();a.doc.getElementById('bureauAccessResendInvitation').click();a.doc.querySelector('[data-screen="applications"]').click();a.flushMethod('sendBureauAccessInvitation');assert.equal(a.doc.getElementById('bureauAccessInvitationAddress').textContent,'');assert.equal(a.doc.getElementById('bureauAccessInvitationStatus').textContent,'');assert.equal(a.doc.getElementById('bureauAccessEditor').hidden,true);
  a.openAdmin();a.select();a.doc.getElementById('bureauAccessCancelInvitation').click();a.doc.getElementById('lockSession').click();a.flush();assert.equal(a.doc.getElementById('bureauAccessInvitationAddress').textContent,'');assert.equal(a.doc.getElementById('bureauAccessPeople').textContent,'');assert.equal(a.doc.getElementById('bureauAccessNotice').textContent,'');assertNoSecret(a);a.dom.window.close();
});

for(const spec of [{file:'Admin.html',email:'adminEmail',password:'adminPin',form:'accessForm',method:'loginBureau',lock:'lockSession',notice:'adminNotice',space:'bureauModuleHub'},{file:'Youth.html',email:'youthEmail',password:'youthPin',form:'youthAccessForm',method:'loginYouthBureau',lock:'youthLogout',notice:'youthNotice',space:'youthSpace'}]){
  test(spec.file+' : connexion par e-mail ou code historique, sans conservation des identifiants',()=>{
    const a=fixture({file:spec.file}),secret=' Mot de passe local de test ';assert.equal(a.doc.getElementById(spec.email).required,false);assert.equal(a.doc.getElementById(spec.email).getAttribute('autocomplete'),'username');assert.equal(a.doc.getElementById(spec.password).getAttribute('autocomplete'),'current-password');
    a.fill(spec.email,' camille@example.test ');a.fill(spec.password,secret);a.submit(spec.form);a.flush();assert.deepEqual(a.calls.find(c=>c.method===spec.method+'WithPassword').args,['camille@example.test',secret]);assert.equal(a.calls.some(c=>c.method===spec.method),false);assert.equal(a.doc.getElementById(spec.email).value,'');assert.equal(a.doc.getElementById(spec.password).value,'');assertNoSecret(a);
    a.doc.getElementById(spec.lock).click();a.flush();a.fill(spec.password,'HISTORICAL-CODE');a.submit(spec.form);a.flush();assert.deepEqual(a.calls.find(c=>c.method===spec.method).args,['HISTORICAL-CODE']);assert.equal(a.doc.getElementById(spec.password).value,'');assert.equal(a.dom.window.localStorage.length,0);assert.equal(a.dom.window.sessionStorage.length,0);a.dom.window.close();
  });
  test(spec.file+' : erreur de connexion générique sans repli sur le code et réponse tardive ignorée',()=>{
    const rejected=fixture({file:spec.file,[spec.method+'WithPassword']:()=>{throw Error('Adresse e-mail ou mot de passe incorrect.');}});rejected.fill(spec.email,'inconnu@example.test');rejected.fill(spec.password,'mot-de-passe-de-test');rejected.submit(spec.form);rejected.flush();assert.match(rejected.doc.getElementById(spec.notice).textContent,/Adresse e-mail ou mot de passe incorrect/);assert.equal(rejected.calls.some(c=>c.method===spec.method),false);rejected.doc.getElementById(spec.lock).click();rejected.flush();assert.equal(rejected.doc.getElementById(spec.email).value,'');assert.equal(rejected.doc.getElementById(spec.password).value,'');rejected.dom.window.close();
    const late=fixture({file:spec.file});late.fill(spec.email,'camille@example.test');late.fill(spec.password,'mot-de-passe-de-test');late.submit(spec.form);late.doc.getElementById(spec.lock).click();late.flush();assert.equal(late.doc.getElementById(spec.space).hidden,true);assert.equal(late.doc.getElementById(spec.email).value,'');assert.equal(late.doc.getElementById(spec.password).value,'');assert.equal(late.calls.some(c=>['getDashboardData','getYouthDashboardData','listMemberAccess','listYouthMemberAccess'].includes(c.method)),false);late.dom.window.close();
  });
}
