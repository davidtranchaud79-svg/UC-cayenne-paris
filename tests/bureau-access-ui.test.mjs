import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM,VirtualConsole} from 'jsdom';

const src=new URL('../src/',import.meta.url);
const read=name=>readFileSync(new URL(name,src),'utf8');
function render(){return read('Admin.html').replace(/<\?!= include\('([A-Za-z]+)'\); \?>/g,(_,name)=>read(name+'.html')).replaceAll('<?= appVersion ?>','2026.12.13.1').replaceAll('<?= publicUrl ?>','https://script.google.com/macros/s/TEST/exec').replaceAll('<?= adminUrl ?>','https://script.google.com/macros/s/TEST/exec?page=admin').replaceAll('<?= youthUrl ?>','https://script.google.com/macros/s/TEST/exec?page=jeunes').replaceAll('<?= homeUrl ?>','https://example.test/');}
const profile=(key,prenom)=>({key,prenom,nom:'Exemple',statut:'Compagnon',cayenne:'Paris',email:key+'@example.test',active:true,hasBureauCode:false,hasMemberAccess:true,memberAccessType:'password',bureau:{enabled:false,administrator:false,modules:{}},youth:{enabled:false,rights:[]},version:'v1'});
const catalog=[{id:'presences',label:'Présences',modes:['read','manage']},{id:'contacts',label:'Contacts',modes:['read']},{id:'comptabilite',label:'Comptabilité',modes:['open'],external:true}];
function fixture(options={}){
 const calls=[],queue=[],errors=[],popups=[];let profiles=[profile('MEM-ONE','Camille'),profile('MEM-TWO','Alex')];
 if(options.profiles)profiles=structuredClone(options.profiles);
 const policy={sharedBureau:true,sharedYouth:true,version:'policy1'};
 const virtual=new VirtualConsole();virtual.on('jsdomError',e=>errors.push(e));
 const info=options.login||{token:'BUREAU_SESSION',personal:false,administrator:true,actor:'Bureau principal',key:'',modules:{}};
 const config={activeYear:2026,statuses:['Compagnon','Aspirant','Sociétaire'],cayennes:['Paris','Autre'],eventTypes:['JEP'],eventTemplates:[],urls:{}};
 const dashboard={year:2026,kpis:{},events:[{id:'event-one',title:'Rendez-vous',date:'13/12/2026',type:'JEP',agenda:{eligible:true,available:true}}],calendar:[{id:'event-one',title:'Rendez-vous',date:'13/12/2026',type:'JEP',agenda:{eligible:true,available:true}}],members:[],monthly:[],causes:[]};
 const dom=new JSDOM(render().replace('<?= bureauInitialTab ?>',options.initialTab||''),{url:'https://preview.invalid/',runScripts:'dangerously',virtualConsole:virtual,beforeParse(window){
   window.HTMLElement.prototype.scrollIntoView=function(){};window.confirm=()=>true;
   window.open=()=>{const popup={opener:null,location:{href:''},closed:false,close(){this.closed=true;}};popups.push(popup);return popup;};
   window.google={script:{get run(){let success=()=>{},failure=()=>{};const runner=new Proxy({}, {get(_,method){
     if(method==='withSuccessHandler')return callback=>{success=callback;return runner;};
     if(method==='withFailureHandler')return callback=>{failure=callback;return runner;};
     return (...args)=>{calls.push({method,args});queue.push({method,run(){try{
       let result;
       if(options[method])result=options[method](...args);
       else if(method==='getBootstrapConfig')result=structuredClone(config);
       else if(method==='loginBureau')result=structuredClone(info);
       else if(method==='getDashboardData')result=structuredClone(dashboard);
       else if(method==='listMemberAccess'||method==='listYouthProfiles')result=[];
       else if(method==='getBureauCredentialSecurityStatus')result={codes:{compagnons:{safe:true},jeunes:{safe:true}}};
       else if(method==='getBureauTestStatus')result={enabled:false};
       else if(method==='logoutAccess')result={ok:true};
       else if(method==='listBureauAccessProfiles')result={profiles:structuredClone(profiles),catalog:structuredClone(catalog),policy:structuredClone(policy),session:structuredClone(info)};
       else if(method==='saveBureauAccessProfile'){
         const index=profiles.findIndex(p=>p.key===args[0].key);profiles[index]={...profiles[index],...args[0],version:'v2'};result={ok:true,profile:structuredClone(profiles[index]),message:'Droits enregistrés.'};
       }else if(method==='issueBureauPersonalCode'){
         const index=profiles.findIndex(p=>p.key===args[0]);profiles[index]={...profiles[index],hasBureauCode:true,version:'v3'};result={ok:true,code:'LOCAL-TEST-SECRET-ONCE',profile:structuredClone(profiles[index])};
       }else if(method==='revokeBureauPersonalCode'){
         const index=profiles.findIndex(p=>p.key===args[0]);profiles[index]={...profiles[index],hasBureauCode:false,version:'v4'};result={ok:true,profile:structuredClone(profiles[index]),message:'Code révoqué.'};
       }else if(method==='getMemberRegistry')result={members:[],history:[],canWrite:false};
       else if(method==='getBureauDirectory')result={rows:[],hasMore:false};
       else if(method==='getBureauLaunchTarget')result={url:'https://script.google.com/macros/s/EXTERNAL/exec',external:true};
       else if(method==='getAttendance')result={canEdit:false,members:[{name:'Personne',statut:'Aspirant',actual:'Non pointé'}],counts:{},groups:{},groupMembers:{}};
       else if(method==='setBureauAccessPolicy')result={ok:true,policy:{...args[0],version:'policy2'}};
       else throw Error('Unexpected API '+method);
       success(result);
     }catch(error){failure(error);}}});};
   }});return runner;}}};
 }});
 const doc=dom.window.document;
 function flush(n=Infinity){let i=0;while(queue.length&&i++<n)queue.shift().run();assert.equal(errors.length,0,errors.map(e=>e.message).join('\n'));}
 function flushMethod(method){const i=queue.findIndex(q=>q.method===method);assert.ok(i>=0,'pending '+method);queue.splice(i,1)[0].run();assert.equal(errors.length,0,errors.map(e=>e.message).join('\n'));}
 function fill(id,value){doc.getElementById(id).value=value;doc.getElementById(id).dispatchEvent(new dom.window.Event('input',{bubbles:true}));}
 function change(id,checked){doc.getElementById(id).checked=checked;doc.getElementById(id).dispatchEvent(new dom.window.Event('change',{bubbles:true}));}
 function submit(id){doc.getElementById(id).dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true}));}
 function login(){fill('adminPin','LOCAL-CODE');submit('accessForm');flush();}
 function openAdmin(){doc.querySelector('[data-screen="access-admin"]').click();flush();}
 function select(key){doc.querySelector('[data-access-person="'+key+'"]').click();}
 flush();return {dom,doc,calls,queue,flush,flushMethod,fill,change,submit,login,openAdmin,select,popups};
}

test('profil limité : aucun chargement admin ou présences, navigation et recherche restent dans les droits',()=>{
 const a=fixture({login:{token:'LIMITED',personal:true,administrator:false,actor:'Camille',key:'MEM-ONE',modules:{contacts:'read'}}});
 a.login();assert.equal(a.doc.getElementById('accessPanel').hidden,true);assert.equal(a.doc.getElementById('bureauModuleHub').hidden,false);
 for(const method of ['getDashboardData','listMemberAccess','getBureauCredentialSecurityStatus','listYouthProfiles','listBureauAccessProfiles'])assert.equal(a.calls.some(c=>c.method===method),false,method);
 assert.equal(a.doc.querySelector('[data-screen="access-admin"]').hidden,true);assert.equal(a.doc.querySelector('[data-screen="settings"]').hidden,true);
 a.doc.querySelector('[data-screen="settings"]').click();a.doc.querySelector('[data-screen="access-admin"]').click();a.flush();
 assert.equal(a.doc.getElementById('screen-applications').classList.contains('active'),true);
 a.fill('bureauModuleSearch','comptabilité');assert.equal(a.doc.getElementById('bureauAccountingLink').hidden,true);
 a.fill('bureauModuleSearch','');a.doc.querySelector('[data-go="listing-publipostage"]').click();a.flush();
 assert.equal(a.calls.filter(c=>c.method==='getBureauDirectory').length,1);assert.equal(a.calls.some(c=>c.method==='getDashboardData'),false);
 a.doc.getElementById('lockSession').click();a.flush();assert.equal(a.doc.getElementById('bureauContactsRows').textContent,'');a.dom.window.close();
});

test('présences en consultation : données autorisées, aucun formulaire de mutation ni accès confidentiel',()=>{
 const a=fixture({login:{token:'READ',personal:true,administrator:false,actor:'Camille',key:'MEM-ONE',modules:{presences:'read'}}});a.login();
 assert.equal(a.calls.filter(c=>c.method==='getDashboardData').length,1);
 assert.equal(a.calls.some(c=>c.method==='listMemberAccess'),false);
 a.doc.querySelector('[data-screen="events"]').click();assert.equal(a.doc.getElementById('eventForm').hidden,true);
 assert.equal(a.doc.querySelector('[data-edit-calendar]').hidden,true);assert.equal(a.doc.querySelector('[data-agenda-upload]').hidden,true);
 a.doc.querySelector('[data-screen="reports"]').click();assert.equal(a.doc.getElementById('generateAll').hidden,true);assert.equal(a.doc.querySelector('[data-confidential-event]').hidden,true);
 a.doc.querySelector('[data-confidential-event]').click();a.doc.querySelector('[data-event-id]').click();a.submit('eventForm');a.flush();
 assert.equal(a.calls.some(c=>['getEventConfidentialDetails','createEventFromTemplate','generateEventSheet'].includes(c.method)),false);
 a.doc.getElementById('attendanceEvent').value='event-one';a.doc.getElementById('loadAttendance').click();a.flush();assert.match(a.doc.getElementById('attendanceNotice').textContent,/consultation.*sans modification/);assert.equal(a.doc.getElementById('saveAttendance').hidden,true);a.dom.window.close();
});

test('administrateur : sélection, droits optimistes, code affiché une fois et révocation sans e-mail',()=>{
 const a=fixture();a.login();a.openAdmin();a.select('MEM-ONE');
 a.change('bureauAccessEnabled',true);a.change('bureauAccessAdministrator',true);a.change('bureauAccessYouthEnabled',true);
 a.doc.querySelector('[data-access-youth-right="attendance"]').checked=true;a.submit('bureauAccessEditor');a.flush();
 const saved=a.calls.find(c=>c.method==='saveBureauAccessProfile');assert.equal(saved.args[0].key,'MEM-ONE');assert.equal(saved.args[0].version,'v1');assert.equal(saved.args[0].bureau.administrator,true);assert.deepEqual(Array.from(saved.args[0].youth.rights),['attendance']);
 a.doc.getElementById('bureauAccessIssueCode').click();a.flush();assert.equal(a.doc.getElementById('bureauAccessCode').value,'LOCAL-TEST-SECRET-ONCE');assert.equal(a.doc.getElementById('bureauAccessCodePanel').hidden,false);
 assert.equal(a.doc.getElementById('bureauAccessNotice').textContent.includes('LOCAL-TEST-SECRET-ONCE'),false);assert.equal(a.dom.window.localStorage.length,0);assert.equal(a.dom.window.sessionStorage.length,0);
 const issued=a.calls.find(c=>c.method==='issueBureauPersonalCode');assert.equal(issued.args[1],'v2');
 a.select('MEM-TWO');assert.equal(a.doc.getElementById('bureauAccessCode').value,'');a.select('MEM-ONE');a.doc.getElementById('bureauAccessRevokeCode').click();a.flush();
 assert.equal(a.calls.find(c=>c.method==='revokeBureauPersonalCode').args[1],'v3');assert.equal(a.doc.getElementById('bureauAccessRevokeCode').hidden,true);
 assert.equal(a.calls.some(c=>/mail|manageMemberCode|createMemberAccess/i.test(c.method)),false);a.dom.window.close();
});

test('sortie et verrouillage effacent les codes, une réponse tardive ne les réaffiche pas',()=>{
 const own={...profile('MEM-ONE','Camille'),bureau:{enabled:true,administrator:true,modules:{}}};
 const a=fixture({profiles:[own,profile('MEM-TWO','Alex')]});a.login();a.openAdmin();a.select('MEM-ONE');a.doc.getElementById('bureauAccessIssueCode').click();
 a.doc.querySelector('[data-screen="applications"]').click();a.flushMethod('issueBureauPersonalCode');assert.equal(a.doc.getElementById('bureauAccessCode').value,'');assert.equal(a.doc.getElementById('bureauAccessCodePanel').hidden,true);
 a.openAdmin();a.select('MEM-ONE');a.doc.getElementById('bureauAccessIssueCode').click();a.flush();assert.ok(a.doc.getElementById('bureauAccessCode').value);
 a.doc.getElementById('lockSession').click();a.flush();assert.equal(a.doc.getElementById('bureauAccessCode').value,'');assert.equal(a.doc.getElementById('bureauAccessPeople').textContent,'');a.dom.window.close();
});

test('la désactivation des codes communs exige une session personnelle administrateur',()=>{
 const shared=fixture();shared.login();shared.openAdmin();assert.equal(shared.doc.getElementById('bureauAccessPolicySave').disabled,true);shared.submit('bureauAccessPolicyForm');shared.flush();assert.equal(shared.calls.some(c=>c.method==='setBureauAccessPolicy'),false);shared.dom.window.close();
 const personal=fixture({login:{token:'ADMIN-PERSONAL',personal:true,administrator:true,actor:'Camille',key:'MEM-ONE',modules:{}}});personal.login();personal.openAdmin();assert.equal(personal.doc.getElementById('bureauAccessPolicySave').disabled,false);personal.change('bureauAccessSharedBureau',false);personal.submit('bureauAccessPolicyForm');personal.flush();
 const saved=personal.calls.find(c=>c.method==='setBureauAccessPolicy');assert.equal(saved.args[0].sharedBureau,false);assert.equal(saved.args[0].version,'policy1');personal.dom.window.close();
});

test('administrateur : les HTML s’ouvrent avec le lien natif sans onglet vide ni session transmise',()=>{
 const a=fixture({login:{token:'ADMIN-PERSONAL',personal:true,administrator:true,actor:'Camille',key:'MEM-ONE',modules:{}}});a.login();
 const link=a.doc.getElementById('bureauAccountingLink');
 const click=new a.dom.window.MouseEvent('click',{bubbles:true,cancelable:true});
 const ok=link.dispatchEvent(click);a.flush();
 assert.equal(ok,true,'le navigateur ne doit pas voir son clic annulé');
 assert.equal(click.defaultPrevented,false);
 assert.equal(link.target,'_blank');
 assert.equal(link.rel,'noopener noreferrer');
 assert.ok(link.href.startsWith('https://script.google.com/macros/s/'));
 assert.equal(link.href.includes('ADMIN-PERSONAL'),false);
 assert.equal(a.popups.length,0);
 assert.equal(a.calls.some(c=>c.method==='getBureauLaunchTarget'),false);
 a.dom.window.close();
});

test('profil limité : les liens accordés par le serveur ouvrent directement les HTML',()=>{
 const launchTargets={comptabilite:'https://script.google.com/macros/s/EXTERNAL/exec',caisse_jeunes:'https://script.google.com/macros/s/CASH/exec?page=mouvements'};
 const a=fixture({login:{token:'PERSONAL-SESSION',personal:true,administrator:false,actor:'Camille',key:'MEM-ONE',modules:{comptabilite:'open',caisse_jeunes:'open'},launchTargets}});a.login();
 for(const id of Object.keys(launchTargets)){
   const link=a.doc.querySelector('a[data-hub-card][data-bureau-launch="'+id+'"]');
   assert.ok(link);
   const event=new a.dom.window.MouseEvent('click',{bubbles:true,cancelable:true});
   link.dispatchEvent(event);a.flush();
   assert.equal(event.defaultPrevented,false);
   assert.equal(link.href,launchTargets[id]);
   assert.equal(link.target,'_blank');
   assert.equal(link.rel,'noopener noreferrer');
 }
 assert.equal(a.calls.some(c=>c.method==='getBureauLaunchTarget'),false);
 assert.equal(a.popups.length,0);
 assert.equal(a.doc.querySelector('#adminNotice a'),null);
 assert.equal(a.calls.some(c=>c.method==='getDashboardData'),false);
 a.dom.window.close();
});

test('profil sans droit : le lien HTML est bloqué avant la navigation',()=>{
 const a=fixture({login:{token:'NO-RIGHT',personal:true,administrator:false,actor:'Camille',key:'MEM-ONE',modules:{contacts:'read'}}});a.login();
 const link=a.doc.getElementById('bureauAccountingLink');
 const event=new a.dom.window.MouseEvent('click',{bubbles:true,cancelable:true});
 link.dispatchEvent(event);a.flush();
 assert.equal(event.defaultPrevented,true);
 assert.equal(a.popups.length,0);
 assert.equal(a.calls.some(c=>c.method==='getBureauLaunchTarget'),false);
 a.dom.window.close();
});

test('toutes les cartes ouvrent leur écran ou leur lien final et les liens privés sont effacés au verrouillage',()=>{
 const base='https://script.google.com/macros/s/SALES/exec';
 const launchTargets={caisse_express:base+'?page=caisse',caisse_jourj:base+'?page=jourj',acces_caisse:base+'?page=acces',mouvements:base+'?page=mouvements'};
 const a=fixture({login:{token:'ADMIN-TEST',personal:true,administrator:true,youthEnabled:true,modules:{},launchTargets}});
 const q=s=>a.doc.querySelector(s);
 assert.equal(q('.bureau-nav').hidden,true);
 a.login();
 const cards=Array.from(a.doc.querySelectorAll('[data-hub-card]'));
 assert.equal(cards.length,24);
 const urls=new Set();
 for(const card of cards){
   assert.equal(card.hidden,false,card.textContent);
   if(card.dataset.go){
     card.click();a.flush();
     assert.equal(q('.screen.active').id,'screen-'+card.dataset.go);
     q('[data-screen="applications"]').click();a.flush();
     continue;
   }
   assert.equal(card.tagName,'A');
   assert.match(card.href,/^https:\/\//);
   assert.equal(urls.has(card.href),false,card.textContent);
   urls.add(card.href);
   if(card.dataset.destination)assert.equal(card.href,launchTargets[card.dataset.destination]);
   const event=new a.dom.window.MouseEvent('click',{bubbles:true,cancelable:true});
   card.dispatchEvent(event);a.flush();
   assert.equal(event.defaultPrevented,false,card.textContent);
 }
 for(const button of a.doc.querySelectorAll('[data-screen]')){
   button.click();a.flush();assert.equal(q('.screen.active').id,'screen-'+button.dataset.screen);
 }
 q('#lockSession').click();a.flush();
 assert.equal(q('[data-destination][href]'),null);
 assert.equal(q('.bureau-nav').hidden,true);
 a.dom.window.close();
});

test('la caisse ne donne pas les accès administrateur et une cible modifiée est bloquée',()=>{
 const base='https://script.google.com/macros/s/SALES/exec';
 const a=fixture({login:{token:'CASH-TEST',personal:true,administrator:false,modules:{caisse_jourj:'open'},launchTargets:{caisse_express:base+'?page=caisse',caisse_jourj:base+'?page=jourj'}}});
 a.login();
 const links=Array.from(a.doc.querySelectorAll('[data-hub-card]:not([hidden])'));
 assert.deepEqual(links.map(l=>l.dataset.destination),['caisse_express','caisse_jourj']);
 assert.equal(a.doc.querySelector('[data-destination="acces_caisse"]').hasAttribute('href'),false);
 links[0].href='https://example.test';
 assert.equal(links[0].dispatchEvent(new a.dom.window.MouseEvent('click',{bubbles:true,cancelable:true})),false);
 a.dom.window.close();
});

test('agenda, rapports et PDF restent utilisables au premier clic sur mobile',()=>{
 const a=fixture({getEventConfidentialDetails:()=>[],getAgendaPdfAdmin:()=>({data:'JVBERg=='})});
 const q=s=>a.doc.querySelector(s);
 a.login();
 q('[data-screen="dashboard"]').click();a.fill('adminEventSearch','introuvable');
 q('[data-focus="bureauCalendar"]').click();
 assert.equal(a.doc.activeElement.id,'bureauCalendar');assert.equal(q('#adminEventSearch').value,'');
 const freed=[];a.dom.window.open=()=>null;
 a.dom.window.URL.createObjectURL=()=> 'blob:test';
 a.dom.window.URL.revokeObjectURL=url=>freed.push(url);
 q('[data-agenda-open]').click();a.flush();assert.ok(q('a[href="blob:test"]'));
 q('[data-screen="reports"]').click();q('[data-confidential-event]').click();a.flush();
 assert.equal(a.calls.filter(c=>c.method==='getEventConfidentialDetails').length,1);
 assert.equal(q('[data-event-details]').hidden,false);
 q('[data-confidential-event]').click();assert.equal(q('[data-event-details]').hidden,true);
 q('#lockSession').click();assert.deepEqual(freed,['blob:test']);a.dom.window.close();
});

const youthCashAccess='https://script.google.com/macros/s/YOUTH-CASH/exec?page=acces';
const cashAdminLogin={token:'TEST-ADMIN',personal:true,administrator:true,key:'MEM-ADMIN',modules:{},launchTargets:{acces_caisse_jeunes:youthCashAccess}};

test('Caisse des jeunes — droit distinct et lien Google conservé après retrait du raccourci',t=>{
 const a=fixture({login:cashAdminLogin});t.after(()=>a.dom.window.close());
 a.login();a.openAdmin();a.select('MEM-ONE');
 const help=a.doc.getElementById('bureauYouthCashHelp');
 const checkbox=a.doc.querySelector('[data-access-youth-right="caisse_jeunes"]');
 assert.equal(checkbox.disabled,true);
 a.change('bureauAccessYouthEnabled',true);checkbox.click();
 a.change('bureauAccessSendInvitation',false);
 a.submit('bureauAccessEditor');a.flush();
 const saved=a.calls.find(c=>c.method==='saveBureauAccessProfile').args[0];
 assert.deepEqual(Array.from(saved.youth.rights),['caisse_jeunes']);
 assert.equal(saved.bureau.enabled,false);
 assert.equal(saved.sendInvitation,false);
 assert.equal(checkbox.checked,true);
 checkbox.click();a.submit('bureauAccessEditor');a.flush();
 assert.deepEqual(Array.from(a.calls.filter(c=>c.method==='saveBureauAccessProfile').at(-1).args[0].youth.rights),[]);
 assert.match(help.textContent,/MEM-ONE@example.test/);
 assert.match(help.textContent,/propriétaire/);
 assert.match(help.textContent,/éditeur/);
 const link=help.querySelector('a');
 assert.equal(help.querySelectorAll('a').length,1);
 assert.equal(link.href,youthCashAccess);
 assert.equal(link.target,'_blank');assert.equal(link.rel,'noopener noreferrer');
 const count=a.calls.length;
 assert.equal(link.dispatchEvent(new a.dom.window.MouseEvent('click',{bubbles:true,cancelable:true})),true);
 assert.equal(a.calls.length,count);
 a.select('MEM-TWO');assert.doesNotMatch(help.textContent,/MEM-ONE/);
 assert.match(help.textContent,/MEM-TWO@example.test/);
 a.doc.getElementById('lockSession').click();a.flush();
 assert.equal(help.textContent,'');assert.equal(help.querySelector('a'),null);
});

test('Caisse des jeunes — Réglages préserve les droits et permet de retirer aussi le raccourci',t=>{
 const young={key:'MEM-TWO',prenom:'Alex',nom:'Exemple',statut:'Aspirant',cayenne:'Paris',email:'alex@example.test',hasAccess:true,enabled:true,rights:['attendance','caisse_jeunes']};
 const a=fixture({login:cashAdminLogin,listYouthProfiles:()=>[young],saveYouthProfile:payload=>{young.rights=[...payload.rights];return {message:'Droits enregistrés.'};}});
 t.after(()=>a.dom.window.close());
 a.login();a.doc.querySelector('[data-screen="settings"]').click();a.flush();
 const q=selector=>a.doc.querySelector('#youthProfilesList '+selector);
 assert.equal(q('[data-youth-right="caisse_jeunes"]').checked,true);
 q('[data-youth-right="events"]').click();q('[data-save-youth-profile]').click();a.flush();
 assert.deepEqual(young.rights,['events','attendance','caisse_jeunes']);
 q('[data-youth-right="caisse_jeunes"]').click();q('[data-save-youth-profile]').click();a.flush();
 assert.deepEqual(young.rights,['events','attendance']);
 assert.equal(q('[data-youth-cash-access]').href,youthCashAccess);
 assert.match(q('[data-youth-cash-help]').textContent,/alex@example.test/);
 a.doc.getElementById('lockSession').click();a.flush();
 assert.equal(q('[data-youth-cash-access]'),null);
});

test('Caisse des jeunes — aucun autre lien de caisse utilisé et aucune adresse personnelle transmise',t=>{
 for(const target of [undefined,youthCashAccess+'&email=test',youthCashAccess.replace('script.google.com','example.test')]){
   const launchTargets={acces_caisse:'https://script.google.com/macros/s/OTHER/exec?page=acces',acces_caisse_jeunes:target};
   const a=fixture({login:{...cashAdminLogin,launchTargets}});t.after(()=>a.dom.window.close());
   a.login();a.openAdmin();a.select('MEM-ONE');
   assert.equal(a.doc.querySelector('#bureauYouthCashHelp a'),null);
   assert.match(a.doc.getElementById('bureauYouthCashHelp').textContent,/indisponible/);
 }
 const limited=fixture({login:{...cashAdminLogin,administrator:false,modules:{caisse_jeunes:'open'}}});
 t.after(()=>limited.dom.window.close());
 limited.login();limited.openAdmin();
 assert.equal(limited.doc.querySelector('[data-youth-cash-access]'),null);
});

test('Lien direct de gestion — la fiche des droits reste réservée aux administrateurs après connexion',t=>{
 const admin=fixture({login:cashAdminLogin,initialTab:'access-admin'});
 t.after(()=>admin.dom.window.close());
 assert.equal(admin.calls.some(c=>c.method==='listBureauAccessProfiles'),false);
 admin.login();
 assert.equal(admin.calls.some(c=>c.method==='listBureauAccessProfiles'),true);
 assert.equal(admin.doc.getElementById('screen-access-admin').hidden,false);
 admin.select('MEM-ONE');
 assert.equal(admin.doc.querySelector('#bureauYouthCashHelp a').href,youthCashAccess);
 const limited=fixture({login:{...cashAdminLogin,administrator:false,modules:{caisse_jeunes:'open'}},initialTab:'access-admin'});
 t.after(()=>limited.dom.window.close());limited.login();
 assert.equal(limited.calls.some(c=>c.method==='listBureauAccessProfiles'),false);
 assert.equal(limited.doc.querySelector('#bureauYouthCashHelp a'),null);
});

function archiveDashboard(options={}){
 const events=[
   {id:'old',date:'2026-03-12',finished:true,endsAt:null,title:'Réunion terminée',type:'JEP',agenda:{available:true,eligible:true}},
   {id:'live',date:'2026-11-12',finished:false,endsAt:null,title:'Réunion en cours',type:'JEP'}
 ];
 return {year:2026,kpis:{events:2,presents:27},events,calendar:events,members:[],monthly:[],causes:[],
   followUps:events.map(e=>({eventId:e.id,title:e.title,date:e.date,noResponse:1})),
   archiveFolderUrl:'https://drive.google.com/drive/folders/ARCHIVES',...options};
}

test('Bureau • les rendez-vous terminés restent dans les statistiques et les archives, hors agenda et relances',()=>{
 const a=fixture({getDashboardData:()=>archiveDashboard()});
 try{
   const q=s=>a.doc.querySelector(s);
   a.login();
   assert.match(q('#kpiRoot').textContent,/27/);
   for(const id of ['dashboardEvents','dashboardFollowUps','eventsRoot','reportsRoot','attendanceEvent']){
     assert.doesNotMatch(q('#'+id).textContent,/Réunion terminée/);
     assert.match(q('#'+id).textContent,/Réunion en cours/);
   }
   q('[data-archives="yes"]').click();
   assert.equal(q('#calendarPeriod a').href,archiveDashboard().archiveFolderUrl);
   assert.ok(q('[data-agenda-open="old"]'));assert.equal(q('[data-edit-calendar="live"]'),null);
   q('[data-edit-calendar="old"]').click();a.fill('eventTitle','Projet de correction');
   q('#calendarPeriod [data-period="current"]').click();
   assert.equal(q('#eventTitle').value,'Projet de correction');
   q('[data-screen="reports"]').click();q('#reportsPeriod [data-period="archives"]').click();
   assert.ok(q('[data-report-event="old"]'));assert.equal(q('[data-report-event="live"]'),null);
   q('#attendanceEvent').value='old';q('#loadAttendance').click();a.flush();
   assert.ok(a.calls.some(c=>c.method==='getAttendance'&&c.args[0]==='old'));
   q('#lockSession').click();a.flush();assert.equal(q('#calendarPeriod a, #reportsPeriod a'),null);
   assert.equal(q('#calendarPeriod').hidden,true);
 }finally{a.dom.window.close();}
});

test('Bureau • le dossier reste privé et les archives gardent les restrictions de consultation',()=>{
 const a=fixture({getDashboardData:()=>archiveDashboard(),login:{token:'READ',personal:true,administrator:false,modules:{presences:'read'}}});
 try{
   a.login();
   const q=s=>a.doc.querySelector(s);
   q('#calendarPeriod [data-period="archives"]').click();
   q('#reportsPeriod [data-period="archives"]').click();
   assert.equal(q('#calendarPeriod a, #reportsPeriod a'),null);
   assert.equal(q('[data-edit-calendar="old"]').hidden,true);
   assert.equal(q('[data-agenda-upload="old"]').hidden,true);
   assert.equal(q('[data-event-id="old"]').hidden,true);
   assert.equal(q('[data-confidential-event="old"]').hidden,true);
 }finally{a.dom.window.close();}
});

test('Bureau • le dossier est accessible même sans événement et les avertissements sont affichés en texte',()=>{
 for(const data of [{},{archiveFolderUrl:'https://drive.google.com.example/drive/folders/FAUX',archiveError:'<b>Vérifier Drive</b>'},{archiveFolderUrl:''}]){
   const a=fixture({getDashboardData:()=>archiveDashboard({events:[],calendar:[],followUps:[],...data})});
   try{
     a.login();
     const q=s=>a.doc.querySelector(s);
     q('#calendarPeriod [data-period="archives"]').click();
     if(!Object.keys(data).length)assert.equal(q('#calendarPeriod a').href,archiveDashboard().archiveFolderUrl);
     else{
       assert.equal(q('#calendarPeriod a, #calendarPeriod b'),null);
       assert.ok(q('#calendarPeriod').textContent.includes(data.archiveError||'premier archivage'));
     }
   }finally{a.dom.window.close();}
 }
});

test('Bureau • le passage aux archives ne perd ni le pointage ni le menu en cours de rédaction',()=>{
 const clock=Date.now(),events=[{id:'live',type:'JEP',date:'2026-11-12',title:'Atelier',finished:false,endsAt:clock+60000}];
 const a=fixture({getDashboardData:()=>archiveDashboard({events,calendar:events,followUps:[]}),getAgapesBureauData:()=>({events}),
   getAttendance:id=>({eventId:id,canEdit:true,members:[{name:'Camille',actual:'Non pointé'}]})});
 try{
   const q=s=>a.doc.querySelector(s);
   a.login();
   q('#attendanceEvent').value='live';q('#loadAttendance').click();a.flush();
   q('[data-attendance-index]').value='Présent';
   q('[data-screen="agapes"]').click();a.flush();
   a.fill('agapesPlat','Potage de saison');
   a.dom.window.Date.now=()=>clock+61000;
   a.doc.dispatchEvent(new a.dom.window.Event('visibilitychange'));a.flush();
   assert.doesNotMatch(q('#eventsRoot').textContent,/Atelier/);
   assert.doesNotMatch(q('#dashboardEvents').textContent,/Atelier/);
   assert.equal(q('#attendanceEvent').value,'live');assert.equal(q('[data-attendance-index]').value,'Présent');
   assert.equal(q('#agapesPlat').value,'Potage de saison');
   assert.equal(q('#agapesBureauEvent').value,'live');
   for(const id of ['reportsPeriod','agapesPeriod'])assert.equal(q('#'+id+' [data-period="archives"]').getAttribute('aria-pressed'),'true');
   q('#calendarPeriod [data-period="archives"]').click();assert.match(q('#eventsRoot').textContent,/Atelier/);
 }finally{a.dom.window.close();}
});

import vm from 'node:vm';

// Cas de navigation. Le serveur réel compose les URL de session. Seuls le profil
// et la base privée de la caisse sont simulés, sans requête vers Google.
function navigationSession(modules,administrator=false,personal=true) {
  const app=vm.createContext({});
  vm.runInContext(read('BureauProfiles.gs'),app);
  app.assertBureauSession_=()=>({personal,administrator,modules,actor:'Test'});
  app.youthGrant_=()=>({enabled:administrator});
  app.bureauCashDeployment_=()=> 'https://script.google.com/macros/s/TEST_SALES/exec';
  return {token:'TEST-NAVIGATION',...app.getBureauSessionInfo('TEST-NAVIGATION')};
}
function followNative(a,link,expected){
  const before=a.calls.length;
  assert.ok(link&&!link.closest('[hidden]'),link?.textContent);
  assert.equal(link.href,expected,link.textContent);
  assert.equal(link.target,'_blank');
  assert.match(link.rel,/noopener/);
  assert.match(link.rel,/noreferrer/);
  assert.ok(!link.href.includes('TEST-NAVIGATION'));
  const child=link.querySelector('strong')||link;
  const event=new a.dom.window.MouseEvent('click',{bubbles:true,cancelable:true});
  child.dispatchEvent(event);
  assert.equal(event.defaultPrevented,false,link.textContent);
  assert.equal(a.calls.length,before,'Aucun appel serveur pour le lancement');
  assert.equal(a.popups.length,0);
  assert.equal(a.doc.querySelector('#adminNotice a'),null);
}

for(const variant of [
  {width:390,personal:true,administrator:true},
  {width:1366,personal:false,administrator:true},
  {width:390,personal:true,administrator:false}
])test('Accès HTML — cartes et raccourcis du Bureau à '+variant.width+' px, '+(variant.personal?'personnel':'commun')+(variant.administrator?' administrateur':' habilité'),t=>{
  const catalog=vm.runInNewContext(read('BureauProfiles.gs')+'\nbureauAllModules_()');
  const login=navigationSession(catalog,variant.administrator,variant.personal);
  const a=fixture({login,getIntegrationsAudit:()=>({modules:[]})});
  t.after(()=>a.dom.window.close());
  Object.defineProperty(a.dom.window,'innerWidth',{value:variant.width});
  a.login();
  const q=selector=>a.doc.querySelector(selector);
  const all=selector=>Array.from(a.doc.querySelectorAll(selector));
  const allow=variant.administrator;
  const labels=variant.width<=700?'.nav-short':'.nav-full';
  const launch=login.launchTargets;
  assert.equal(new URL(launch.sumup).search,'?module=sumup');
  assert.equal(new URL(launch.caisse_compagnons).search,'?page=compagnons');
  assert.equal(new URL(launch.caisse_jeunes).search,'?page=mouvements');
  assert.equal(new URL(launch.inventaire).search,'?page=inventaire');
  assert.equal(new URL(launch.reservations).search,'?view=admin');
  const external=all('[data-hub-card][data-bureau-launch]:not([hidden])');
  assert.equal(external.length,allow?13:12);
  for(const link of external){
    const key=link.dataset.destination||link.dataset.bureauLaunch;
    const url=launch[key];
    assert.match(url,/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec(?:\?|$)/);
    if(link.dataset.defaultHref)assert.equal(link.dataset.defaultHref,url,'Les cibles de secours et de session doivent correspondre');
    followNative(a,link,url);
  }
  followNative(a,q('.hub-hero-link'),launch.comptabilite);
  if(allow){
    followNative(a,q('[data-bureau-youth]'),'https://script.google.com/macros/s/TEST/exec?page=jeunes');
    followNative(a,q('[data-hub-card][href*="outils-compagnons"]'),'https://davidtranchaud79-svg.github.io/UC-cayenne-paris/outils-compagnons.html');
  }
  const go=button=>{
    const target=button.dataset.go||button.dataset.screen;
    const child=button.querySelector(labels)||button.querySelector('strong')||button;
    child.click();
    assert.equal(q('.screen.active').id,'screen-'+target);
    a.flush();
    assert.equal(q('.screen.active').id,'screen-'+target);
  };
  const nav=all('button[data-screen]:not([hidden])');
  assert.equal(nav.length,allow?11:8);
  for(const button of nav)go(button);
  go(q('[data-screen="applications"]'));
  for(const card of all('[data-hub-card][data-go]:not([hidden])')){
    go(card);
    if(card.dataset.go==='listing-publipostage')followNative(a,q('.directory-bottom a'),launch.mouvements);
    if(card.dataset.go==='integrations')followNative(a,q('#integrationOpenAccounting'),launch.comptabilite);
    go(q('[data-screen="applications"]'));
  }
  assert.equal(a.calls.some(c=>c.method==='getBureauLaunchTarget'),false);
  assert.equal(a.popups.length,0);
  q('#lockSession').click();a.flush();
  assert.equal(q('[data-bureau-launch][href]'),null);
});

test('Pilotage — répertoires et présences dans la session, autres modules via liens HTML directs',t=>{
  const login=navigationSession({},true);
  const internals=[['Listing et publipostage','listing-publipostage'],['Listing DG 2027','listing-dg'],['Présences et excuses','events'],['Bureau des compagnons','applications']];
  const links=Object.entries(login.launchTargets);
  const modules=internals.map(([name,screen])=>({name,appUrl:'https://script.google.com/macros/s/TEST/exec?page=admin#'+screen}))
    .concat(links.map(([name,appUrl])=>({name,appUrl})));
  const a=fixture({login,getIntegrationsAudit:()=>({modules})});
  t.after(()=>a.dom.window.close());
  const q=selector=>a.doc.querySelector(selector);
  a.login();
  for(let i=0;i<internals.length;i++){
    q('[data-screen="integrations"]').click();a.flush();
    const card=q('#integrationGrid').children[i];
    assert.equal(card.querySelector('a'),null);
    card.querySelector('button').click();
    assert.equal(q('.screen.active').id,'screen-'+internals[i][1]);
    a.flush();
  }
  q('[data-screen="integrations"]').click();a.flush();
  const external=q('#integrationGrid').querySelectorAll('a');
  assert.equal(external.length,links.length);
  links.forEach(([,url],i)=>followNative(a,external[i],url));
  q('#lockSession').click();a.flush();
  assert.equal(q('#integrationGrid a'),null);
});

test('Les liens directs des agapes et du pilotage ouvrent la bonne vue après authentification et respectent les habilitations',t=>{
  for(const initialTab of ['agapes','integrations']){
    for(const enabled of [true,false]){
      const login=navigationSession(enabled?{[initialTab]:'read'}:{contacts:'read'});
      const a=fixture({initialTab,login,getIntegrationsAudit:()=>({modules:[]})});
      t.after(()=>a.dom.window.close());
      assert.equal(a.doc.getElementById('accessPanel').hidden,false);
      assert.equal(a.doc.getElementById('bureauModuleHub').hidden,true);
      a.login();
      assert.equal(a.doc.querySelector('.screen.active').id,'screen-'+(enabled?initialTab:'applications'));
      assert.equal(a.popups.length,0);
    }
  }
});

test('Administration des accès · attribuer, modifier puis retirer le droit Registre des membres seul',t=>{
  const profiles=[profile('MEM-ONE','Camille')];
  const catalog=vm.runInNewContext(read('BureauProfiles.gs')+'\nbureauModuleCatalog_()');
  const a=fixture({login:{token:'ADMIN-PERSONAL',personal:true,administrator:true,key:'MEM-ADMIN',modules:{}},
    profiles,listBureauAccessProfiles:()=>({profiles,catalog})});
  t.after(()=>a.dom.window.close());
  a.login();a.openAdmin();a.select('MEM-ONE');
  const select=()=>a.doc.querySelector('[data-access-module-choice="registre"]');
  assert.equal(select().labels[0].textContent,'Registre des membres');
  assert.deepEqual(Array.from(select().options,o=>o.textContent),['Aucun accès','Consulter','Gérer']);
  assert.equal(select().value,'');
  assert.equal(select().disabled,true);
  assert.match(a.doc.getElementById(select().getAttribute('aria-describedby')).textContent,/1er en ville/);
  a.change('bureauAccessEnabled',true);
  assert.equal(select().disabled,false);
  a.change('bureauAccessSendInvitation',false);
  for(const mode of ['read','manage','']){
    select().value=mode;
    select().dispatchEvent(new a.dom.window.Event('change',{bubbles:true}));
    a.submit('bureauAccessEditor');a.flush();
    const [payload]=a.calls.filter(c=>c.method==='saveBureauAccessProfile').at(-1).args;
    assert.equal(payload.key,'MEM-ONE');
    assert.deepEqual(structuredClone(payload.bureau),{enabled:true,administrator:false,modules:mode?{registre:mode}:{}});
    assert.equal(payload.youth.enabled,false);
    assert.equal(payload.sendInvitation,false);
    assert.equal(select().value,mode);
  }
});

test('Administration des accès · la fusion se choisit séparément de la gestion et suit le retrait du registre',t=>{
  const profiles=[{...profile('MEM-ONE','Camille'),hasBureauPassword:true}];
  const catalog=vm.runInNewContext(read('BureauProfiles.gs')+'\nbureauModuleCatalog_()');
  const a=fixture({login:{token:'ADMIN-PERSONAL',personal:true,administrator:true,key:'MEM-ADMIN',modules:{}},
    profiles,listBureauAccessProfiles:()=>({profiles,catalog})});
  t.after(()=>a.dom.window.close());
  a.login();a.openAdmin();a.select('MEM-ONE');
  const field=id=>a.doc.getElementById('access-module-'+id),fusion=()=>field('fusion_registre');
  const select=(id,value)=>{
    const el=field(id);el.value=value;el.dispatchEvent(new a.dom.window.Event('change',{bubbles:true}));
  };
  const save=()=>{
    a.submit('bureauAccessEditor');a.flush();
    const [payload]=a.calls.filter(c=>c.method==='saveBureauAccessProfile').at(-1).args;
    assert.equal(payload.sendInvitation,false);
    return structuredClone(payload.bureau.modules);
  };
  assert.equal(fusion().labels[0].textContent,'Fusionner les doublons');
  assert.deepEqual(Array.from(fusion().options,o=>o.textContent),['Aucun accès','Autoriser']);
  assert.match(a.doc.getElementById(fusion().getAttribute('aria-describedby')).textContent,/compte personnel/);
  a.change('bureauAccessEnabled',true);
  assert.equal(fusion().disabled,true);
  select('registre','read');assert.equal(fusion().disabled,false);assert.equal(fusion().value,'');
  select('fusion_registre','manage');
  assert.deepEqual(save(),{registre:'read',fusion_registre:'manage'});
  assert.equal(fusion().value,'manage');select('fusion_registre','');
  assert.deepEqual(save(),{registre:'read'});
  select('registre','manage');assert.equal(fusion().value,'');
  select('fusion_registre','manage');select('registre','');
  assert.equal(fusion().disabled,true);assert.equal(fusion().value,'');
  assert.deepEqual(save(),{});
  select('registre','manage');assert.equal(fusion().value,'');
  a.change('bureauAccessAdministrator',true);assert.equal(fusion().disabled,true);
  assert.match(a.doc.getElementById('bureauMergeHelp').textContent,/administrateur personnel/);
});

const roomsBase='https://script.google.com/macros/s/CHAMBRES/exec?view=admin';
const roomsTarget=roomsBase+'#bureau='+'a'.repeat(64);
function roomFixture(t,getBureauLaunchTarget=()=>({url:roomsTarget}),administrator=false){
  const login={token:'TEST-MEMBRE',personal:true,passageReservations:true,administrator,key:'MEM-ONE',
    modules:administrator?{}:{reservations:'open'},launchTargets:{reservations:roomsBase}};
  const a=fixture({login,getBureauLaunchTarget});
  t.after(()=>a.dom.window.close());
  a.login();
  a.card=a.doc.querySelector('[data-bureau-launch="reservations"]');
  a.panel=()=>a.doc.querySelector('dialog.room-launch[open]');
  return a;
}
for(const administrator of [true,false])test('Chambres · lien natif après vérification, sans fenêtre vide · '+(administrator?'administrateur':'habilité'),t=>{
  const a=roomFixture(t,undefined,administrator);
  const event=new a.dom.window.MouseEvent('click',{bubbles:true,cancelable:true});
  a.card.querySelector('strong').dispatchEvent(event);
  assert.equal(event.defaultPrevented,true);
  a.card.click();
  assert.ok(a.panel().querySelector('a').hidden);
  assert.equal(a.panel().querySelector('a').hasAttribute('href'),false);
  a.flush();
  assert.equal(a.popups.length,0);
  assert.deepEqual(a.calls.filter(e=>e.method==='getBureauLaunchTarget').map(e=>Array.from(e.args)),[['reservations','TEST-MEMBRE']]);
  const open=a.panel().querySelector('a');
  assert.equal(open.hidden,false);
  assert.equal(open.href,roomsBase);
  assert.equal(open.target,'_blank');
  assert.equal(open.rel,'noopener noreferrer');
  assert.equal(a.card.href,roomsBase);
  assert.equal(a.dom.window.localStorage.length+a.dom.window.sessionStorage.length,0);
  // Observer le lien que le navigateur suivrait, sans sortir du test.
  let destination='';
  a.doc.addEventListener('click',e=>{if(!e.defaultPrevented)destination=e.target.href;e.preventDefault();},{once:true});
  open.click();
  assert.equal(destination,roomsTarget);
  assert.equal(a.popups.length,0);
  a.dom.window.dispatchEvent(new a.dom.window.Event('pagehide'));
  assert.equal(a.panel(),null);
  assert.equal(open.hasAttribute('href'),false);
});
test('Chambres · pas de redirection vers le PIN ou une destination inattendue, nouvel essai possible',t=>{
  for(const url of [null,roomsBase,roomsBase+'#bureau=refuse',roomsTarget+'x',roomsTarget.replace('CHAMBRES','AUTRE'),'https://example.test/']){
    let first=true;
    const a=roomFixture(t,()=>{if(first){first=false;return {url};}return {url:roomsTarget};});
    a.card.click();a.flush();
    assert.equal(a.panel().querySelector('a').hasAttribute('href'),false);
    assert.equal(a.panel().querySelector('button').hidden,false);
    a.panel().querySelector('button').click();a.flush();
    assert.equal(a.panel().querySelector('a').hidden,false);
    assert.equal(a.popups.length,0);
  }
});
test('Chambres · distinguer un journal indisponible et une session expirée sans exposer de détails',t=>{
  for(const [code,expected] of [['CHAMBRES_JOURNAL_INDISPONIBLE',/droits sont confirmés/],['SESSION_EXPIRED',/session a expiré/]]){
    const a=roomFixture(t,()=>{throw Error('Exception: '+code+' DETAILS_PRIVES');});
    a.card.click();a.flush();
    assert.match(a.panel().textContent,expected);
    assert.doesNotMatch(a.panel().textContent,/DETAILS_PRIVES/);
    assert.equal(a.panel().querySelector('a').hasAttribute('href'),false);
    assert.equal(a.popups.length,0);
  }
});
test('Chambres · annulation, déconnexion ou masquage de la carte pendant la vérification',t=>{
  for(const action of ['cancel','logout','hide']){
    const a=roomFixture(t);
    a.card.click();
    if(action==='cancel')a.panel().querySelector('.secondary').click();
    if(action==='logout')a.doc.getElementById('lockSession').click();
    if(action==='hide')a.card.hidden=true;
    a.flush();
    assert.equal(a.panel(),null);
    assert.equal(a.popups.length,0);
  }
});
test('Chambres · expiration en arrière-plan et changement d’adresse au second toucher',t=>{
  for(const action of ['expired','changed']){
    const a=roomFixture(t);
    a.card.click();a.flush();
    const open=a.panel().querySelector('a');
    if(action==='expired')a.dom.window.Date.now=()=>Date.now()+71000;
    else a.card.href='https://example.test/';
    const event=new a.dom.window.MouseEvent('click',{bubbles:true,cancelable:true});
    open.dispatchEvent(event);
    assert.equal(event.defaultPrevented,true);
    assert.equal(open.hasAttribute('href'),false);
    if(action==='expired')assert.match(a.panel().textContent,/expiré/);
  }
});
test('Chambres · la réponse tardive de la première tentative ne remplace jamais la seconde',t=>{
  const a=roomFixture(t);
  let timeout;
  const schedule=a.dom.window.setTimeout;
  a.dom.window.setTimeout=(fn,ms)=>{if(ms===25000)timeout=fn;else return schedule(fn,ms);};
  a.card.click();timeout();
  assert.match(a.panel().textContent,/trop de temps/);
  a.panel().querySelector('button').click();
  a.flushMethod('getBureauLaunchTarget');
  assert.ok(a.panel().querySelector('a').hidden);
  a.flush();
  assert.equal(a.panel().querySelector('a').hidden,false);
  assert.equal(a.popups.length,0);
});

test('Droits · choix explicite entre deux comptes connus sans changement de contact',t=>{
 const comptesGoogle={fiche:'a@example.test',autre:'b@example.test',choix:''};
 const a=fixture({login:cashAdminLogin,profiles:[{...profile('MEM-ONE','Camille'),comptesGoogle}]});
 t.after(()=>a.dom.window.close());a.login();a.openAdmin();a.select('MEM-ONE');
 const q=id=>a.doc.getElementById(id);
 assert.equal(q('bureauApplicationAccountBox').hidden,false);assert.equal(q('bureauAccessSave').disabled,true);
 q('bureauApplicationAccount').value='autre';q('bureauApplicationAccount').dispatchEvent(new a.dom.window.Event('change',{bubbles:true}));assert.equal(q('bureauAccessSave').disabled,false);
 a.submit('bureauAccessEditor');a.flush();
 assert.equal(a.calls.find(e=>e.method==='saveBureauAccessProfile').args[0].compteApplications,'autre');
 q('lockSession').click();a.flush();assert.equal(q('bureauApplicationAccount').options.length,0);
});
