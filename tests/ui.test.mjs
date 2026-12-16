import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM, VirtualConsole } from 'jsdom';

const src = new URL('../src/', import.meta.url);
const publicUrl = 'https://script.google.com/macros/s/TEST_FIXTURE/exec';
const events = [
  {id:'evt-1',date:'19/09/2026',title:'Journées du patrimoine',type:'JEP',start:'09:00',end:'18:00',place:'Paris',sheetName:'CR_JEP'},
  {id:'evt-2',date:'21/11/2026',title:'Fête de novembre',type:'Fête de novembre',start:'19:00',end:'23:00',place:'Paris',sheetName:'CR_FETE'}
];
const config = {activeYear:2026,statuses:['Sociétaire','Aspirant','Compagnon'],cayennes:['Paris','Autre'],responseTypes:['Présent','Absent','Absent excusé'],causes:['Travail','Familiale'],events,eventTypes:['JEP','Fête de novembre'],eventTemplates:[{id:'tpl-1',name:'JEP',defaultTitle:'Journées du patrimoine',type:'JEP',cayenne:'Paris',start:'09:00',end:'18:00',place:'Paris'}],urls:{publicUrl,adminUrl:publicUrl+'?page=admin',youthUrl:publicUrl+'?page=jeunes'}};
const dashboard = {year:2026,kpis:{events:2,members:1,presents:1,excused:0,noResponse:1,aids:1},events:events.map(e=>({...e,presents:1,excused:0,noResponse:0,aids:1})),members:[{nom:'Exemple',prenom:'Camille',statut:'Sociétaire',cayenne:'Paris',presents:1,excused:0,noResponse:1,aids:1,presenceRate:0.5}],causes:[]};
const youthMeeting={id:'evt-youth',date:'07/10/2026',title:'Réunion des jeunes',type:'Réunion des jeunes',start:'19:00',end:'21:00',place:'Cayenne de Paris',sheetName:'CR_YOUTH',version:'YVY',cayenne:'Paris',modalites:'Standard',comment:'',agenda:{eligible:true,available:false},report:{eligible:true,available:false}};
const youthDashboard = {year:2026,kpis:{events:3,members:2,presents:2,excused:1,noResponse:1,aids:1},eventTypes:['Réunion des jeunes','JEP','Fête de novembre','Autre'],cayennes:['Paris','Autre'],events:[
  {...events[0],presents:2,excused:0,absent:0,noResponse:0,aids:1,missingMembers:[]},
  {...events[1],presents:0,excused:1,absent:0,noResponse:1,aids:0,missingMembers:[{nom:'Autre',prenom:'Alex',statut:'Sociétaire',cayenne:'Paris'}]},
  {...youthMeeting,presents:0,excused:0,absent:0,noResponse:0,aids:0,missingMembers:[]}
],calendar:[...events.map((e,i)=>({...e,version:'YV'+i,cayenne:'Paris',modalites:'Standard',comment:'',agenda:{eligible:false,available:false},report:{eligible:false,available:false}})),youthMeeting],followUps:[{eventId:'evt-2',title:'Fête de novembre',date:'21/11/2026',noResponse:1,missingMembers:[{nom:'Autre',prenom:'Alex'}]}],members:[],causes:[],attendance:{total:{present:1,absent:0,excused:0,unmarked:1},monthly:[],members:[{key:'MEM-ALEX',name:'Alex Autre',statut:'Sociétaire',present:0,absent:0,excused:0,unmarked:1},{key:'MEM-ZOE',name:'Zoé Aardvark',statut:'Aspirant',present:1,absent:0,excused:0,unmarked:0}]}};
function render(file) {
  return readFileSync(new URL(file,src),'utf8').replace(/<\?!= include\('([A-Za-z]+)'\); \?>/g,(_,name)=>readFileSync(new URL(name+'.html',src),'utf8')).replaceAll('<?= appVersion ?>','2026.12.05.2').replaceAll('<?= publicUrl ?>',publicUrl).replaceAll('<?= adminUrl ?>',publicUrl+'?page=admin').replaceAll('<?= youthUrl ?>',publicUrl+'?page=jeunes').replaceAll('<?= homeUrl ?>','https://davidtranchaud79-svg.github.io/UC-cayenne-paris/');
}
function app(file, overrides={}) {
  config.profile={nom:'Exemple',prenom:'Camille',statut:'Sociétaire',cayenne:'Paris',email:'camille@example.test',telephone:''};
  config.responses=[];
  config.notifications={enabled:true};
  const calls=[],errors=[],queue=[];
  const console=new VirtualConsole();console.on('jsdomError',error=>errors.push(error));
  const dom=new JSDOM(render(file),{url:'https://preview.invalid/',runScripts:'dangerously',virtualConsole:console,beforeParse(window){
    for(const [key,value] of Object.entries(overrides.localStorage||{}))window.localStorage.setItem(key,value);
    for(const [key,value] of Object.entries(overrides.sessionStorage||{}))window.sessionStorage.setItem(key,value);
    if(overrides.blockStorage)Object.defineProperty(window,'localStorage',{get(){throw Error('Storage blocked');}});
    window.HTMLElement.prototype.scrollIntoView=function(){};
    window.confirm=()=>true;
    window.google={script:{get run(){let success=()=>{},failure=()=>{};const runner=new Proxy({}, {get(_,method){
      if(method==='withSuccessHandler')return fn=>{success=fn;return runner;};
      if(method==='withFailureHandler')return fn=>{failure=fn;return runner;};
      return (...args)=>{calls.push({method,args});queue.push(()=>{try{
        if(overrides[method])success(overrides[method](...args));
        else if(method==='getPublicConfig'||method==='getBootstrapConfig')success(structuredClone(config));
        else if(method==='loginMember')success({token:'MEMBER_SESSION',remembered:args[1]===true});
        else if(method==='loginBureau')success({token:'BUREAU_SESSION',test:false});
        else if(method==='loginYouthBureau')success({token:'YOUTH_SESSION',shared:true,actor:'Code commun du Bureau des jeunes',rights:['events','delete','attendance','members','documents','import']});
        else if(method==='logoutAccess')success({ok:true});
        else if(method==='listMemberAccess')success([{...config.profile,key:config.profile.email,active:true,hasCode:false}]);
        else if(method==='listYouthMemberAccess')success([{nom:'Aardvark',prenom:'Zoé',statut:'Aspirant',cayenne:'Paris',email:'zoe@example.test',telephone:'',key:'MEM-ZOE',active:true,hasCode:false},{nom:'Autre',prenom:'Alex',statut:'Sociétaire',cayenne:'Paris',email:'alex@example.test',telephone:'',key:'MEM-ALEX',active:true,hasCode:true,hasPassword:true}]);
        else if(method==='listYouthProfiles')success([{nom:'Aardvark',prenom:'Zoé',statut:'Aspirant',cayenne:'Paris',email:'zoe@example.test',key:'MEM-ZOE',enabled:false,rights:[],hasAccess:true,accessType:'password'},{nom:'Autre',prenom:'Alex',statut:'Sociétaire',cayenne:'Paris',email:'alex@example.test',key:'MEM-ALEX',enabled:true,rights:['attendance'],hasAccess:true,accessType:'password'}]);
        else if(method==='saveYouthProfile')success({ok:true,message:'Profil Bureau des jeunes enregistré.'});
        else if(method==='getBureauTestStatus')success({enabled:false});
        else if(method==='createBureauTestAccess')success({ok:true,code:'TEST-TEST-TEST-TEST',message:'Profil de test administrateur créé.'});
        else if(method==='revokeBureauTestAccess')success({ok:true,message:'Profil de test administrateur révoqué.'});
        else if(method==='manageMemberCode'||method==='createMemberAccess')success({profile:config.profile,code:'1234-5678-90AB-CDEF'});
        else if(method==='sendAllMemberAccessCodes')success({ok:true,message:'1 accès envoyé.',summary:{sent:1,password:1,no_email:1,error:0,inactive:0,total:3}});
        else if(method==='manageYouthMemberCode'||method==='createYouthMemberAccess')throw Error('Youth Bureau must not manage access');
        else if(method==='createYouthMemberProfile')success({ok:true,profile:{nom:'Autre',prenom:'Alex',statut:'Sociétaire',cayenne:'Paris',email:'alex@example.test'},message:'Membre ajouté. La gestion de son accès reste réservée au bureau principal.'});
        else if(method==='changeBureauCode'||method==='changeYouthBureauCode')success({ok:true});
        else if(method==='updateOwnEmail')success({ok:true,email:args[0],message:'Adresse email mise à jour.'});
        else if(method==='updateYouthMemberProfile')success({ok:true,message:'Membre mis à jour dans l’espace Bureau des jeunes.'});
        else if(method==='setMemberPassword')success({ok:true,token:'MEMBER_SESSION_2',remembered:false,message:'Votre mot de passe personnel est enregistré.'});
        else if(method==='deleteEvent')success({ok:true,deletedResponses:2,message:'Événement supprimé définitivement avec 2 réponse(s) associée(s).'});
        else if(method==='deleteMember')success({ok:true,deletedResponses:2,message:'Membre supprimé définitivement avec 2 réponse(s) associée(s).'});
        else if(method==='getDashboardData')success(structuredClone(dashboard));
        else if(method==='getYouthDashboardData')success(structuredClone(youthDashboard));
        else if(method==='getYouthAttendance')success({eventId:args[0],canEdit:true,counts:{present:1,absent:0,excused:0,unmarked:1},groupMembers:{present:[{key:'MEM-ZOE',name:'Zoé Aardvark',statut:'Aspirant'}],absent:[],excused:[],unmarked:[{key:'MEM-ALEX',name:'Alex Autre',statut:'Sociétaire'}]},members:[{key:'MEM-ALEX',name:'Alex Autre',statut:'Sociétaire',announced:'Sans réponse',actual:'Non pointé',version:''},{key:'MEM-ZOE',name:'Zoé Aardvark',statut:'Aspirant',announced:'Présent',actual:'Présent',version:'P1'}]});
        else if(method==='saveYouthAttendance')success({ok:true,warning:''});
        else if(method==='getYouthEventResponseDetails')success([{name:'Alex Autre',statut:'Sociétaire',response:'Présent'},{name:'Zoé Aardvark',statut:'Aspirant',response:'Présent'}]);
        else if(method==='createYouthEvent')success({ok:true,event:{id:'evt-new'},message:'Événement créé : Réunion jeunes'});
        else if(method==='updateYouthEvent')success({ok:true,message:'Événement mis à jour.'});
        else if(method==='deleteYouthEvent')success({ok:true,deletedResponses:1,message:'Événement supprimé définitivement avec 1 réponse(s) associée(s).'});
        else if(method==='importYouthEventsFromSheet')success({ok:true,imported:2,skipped:1,errors:0,message:'2 événement(s) importé(s), 1 ignoré(s), 0 erreur(s).'});
        else if(method==='saveYouthAgendaPdf')success({ok:true,message:'Ordre du jour enregistré.'});
        else if(method==='saveYouthReportPdf')success({ok:true,message:'Compte rendu enregistré.'});
        else if(method==='getYouthAgendaPdf'||method==='getYouthReportPdf')success({name:'document.pdf',mimeType:'application/pdf',data:'JVBERi0xLjQ='});
        else if(method==='deleteYouthAgendaPdf')success({ok:true,deleted:true,message:'Ordre du jour supprimé.'});
        else if(method==='deleteYouthReportPdf')success({ok:true,deleted:true,message:'Compte rendu supprimé.'});
        else if(method==='submitResponses')success({ok:true,saved:args[0].answers.length});
        else if(method==='createEventFromTemplate')success({ok:true,message:'Événement créé.'});
        else if(method==='generateEventSheet')success({sheetName:'CR_JEP',sheetUrl:'https://docs.google.com/spreadsheets/d/demo/edit#gid=1'});
        else if(method==='generateAllEventSheets')success([{sheetName:'CR_JEP',sheetUrl:'https://docs.google.com/spreadsheets/d/demo/edit#gid=1'}]);
        else if(method==='saveAgendaPdf')success({ok:true,message:'Ordre du jour enregistré.'});
        else if(method==='deleteAgendaPdf')success({ok:true,message:'Ordre du jour supprimé.'});
        else if(method==='getAgendaPdf'||method==='getAgendaPdfAdmin')success({name:'odj.pdf',mimeType:'application/pdf',data:'JVBERi0xLjQ='});
        else throw Error('Unexpected method '+method);
      }catch(error){failure(error);}});};
    }});return runner;}}};
  }});
  const doc=dom.window.document;
  function flush(limit=Infinity){let processed=0;while(queue.length&&processed++<limit)queue.shift()();assert.equal(errors.length,0,errors.map(e=>e.message).join('\n'));}
  function fill(id,value,event='input'){const node=doc.getElementById(id);node.value=value;node.dispatchEvent(new dom.window.Event(event,{bubbles:true}));}
  function submit(id){const node=doc.getElementById(id);assert.equal(node.checkValidity(),true,'Form should be valid');node.dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true}));}
  function login(){fill('adminPin','LOCAL_TEST_VALUE');submit('accessForm');flush();}
  function memberLogin(){fill('memberCode','1234-5678-90AB-CDEF');submit('memberLoginForm');flush();}
  flush();if(file==='Public.html'&&!overrides.startLocked)memberLogin();
  return {dom,doc,calls,flush,fill,submit,login,memberLogin};
}
function identity(a){assert.equal(a.doc.getElementById('prenom').value,'Camille');assert.ok(a.doc.getElementById('prenom').disabled);}

test('member creation is visible in the Members header and requires a bureau session',()=>{
 const a=app('Admin.html');
 const button=a.doc.getElementById('openNewMember');
 assert.equal(button.hidden,true);
 a.doc.querySelector('[data-screen="members"]').click();
 assert.equal(button.hidden,false);assert.equal(button.disabled,false);
 assert.equal(a.doc.getElementById('headerNewEvent').hidden,true);
 button.click();
 assert.match(a.doc.getElementById('adminNotice').textContent,/code.*ajouter un membre/);
 assert.equal(a.doc.activeElement.id,'adminPin');
 assert.equal(a.doc.getElementById('newMemberDetails').open,false);
 assert.equal(a.doc.getElementById('newMemberBtn').disabled,true);
 assert.equal(a.calls.some(c=>c.method==='createMemberAccess'),false);
 a.login();button.click();
 assert.equal(a.doc.getElementById('memberAccessPanel').hidden,false);
 assert.equal(a.doc.getElementById('newMemberDetails').open,true);
 assert.equal(a.doc.activeElement.id,'newPrenom');
 assert.equal(a.doc.getElementById('newMemberBtn').disabled,false);
 a.dom.window.close();
});

test('new member form sends the selected configuration and telephone then refreshes the list',()=>{
 const custom={...structuredClone(config),statuses:['Sociétaire','Aspirant','Compagnon'],cayennes:['Paris','Lyon']};
 const a=app('Admin.html',{getBootstrapConfig:()=>custom});a.login();
 a.doc.querySelector('[data-screen="members"]').click();a.doc.getElementById('openNewMember').click();
 a.fill('newPrenom','Lou');a.fill('newNom','Exemple');a.fill('newStatut','Aspirant','change');a.fill('newCayenne','Lyon','change');
 a.fill('newTelephone','+33 6 12 34 56 78');
 const before=a.calls.filter(c=>c.method==='listMemberAccess').length;
 a.submit('newMemberForm');
 assert.equal(a.doc.getElementById('newMemberBtn').disabled,true);
 a.flush();
 const calls=a.calls.filter(c=>c.method==='createMemberAccess');assert.equal(calls.length,1);
 assert.deepEqual({...calls[0].args[0]},{prenom:'Lou',nom:'Exemple',statut:'Aspirant',cayenne:'Lyon',email:'',telephone:'+33 6 12 34 56 78'});
 assert.equal(calls[0].args[1],'BUREAU_SESSION');
 assert.equal(a.calls.filter(c=>c.method==='listMemberAccess').length,before+1);
 assert.equal(a.doc.getElementById('newPrenom').value,'');
 a.dom.window.close();
});

test('member list failure keeps addition available and can be retried without losing the form',()=>{
 let fail=true;
 const a=app('Admin.html',{listMemberAccess:()=>{if(fail)throw Error('Chargement interrompu');return [{...config.profile,key:'MEM-CAMILLE',active:true,hasCode:false}];},createMemberAccess:()=>{throw Error('Vérifiez les informations saisies.');}});
 a.login();a.doc.querySelector('[data-screen="members"]').click();
 assert.equal(a.doc.getElementById('memberAccessPanel').hidden,false);
 assert.equal(a.doc.getElementById('memberAccessLoadNotice').hidden,false);
 a.doc.getElementById('openNewMember').click();a.fill('newPrenom','Lou');a.fill('newNom','Exemple');
 a.doc.getElementById('refreshDashboard').click();a.flush();
 assert.equal(a.doc.getElementById('memberAccessLoadNotice').hidden,false,'dashboard refresh must not hide a member-list error');
 assert.match(a.doc.getElementById('memberAccessLoadMessage').textContent,/Chargement interrompu/);
 fail=false;a.doc.getElementById('retryMemberAccess').click();a.flush();
 assert.equal(a.doc.getElementById('memberAccessLoadNotice').hidden,true);
 assert.match(a.doc.getElementById('memberAccessList').textContent,/Camille Exemple/);
 assert.equal(a.doc.getElementById('newPrenom').value,'Lou');
 assert.equal(a.doc.getElementById('newMemberDetails').open,true);
 a.submit('newMemberForm');a.flush();
 assert.equal(a.doc.getElementById('newPrenom').value,'Lou');
 assert.equal(a.doc.getElementById('newNom').value,'Exemple');
 assert.match(a.doc.getElementById('accessNotice').textContent,/Vérifiez/);
 assert.equal(a.doc.getElementById('newMemberBtn').disabled,false);
 a.dom.window.close();
});

test('a configuration response preserves status and Cayenne already chosen in member forms',()=>{
 const a=app('Admin.html');a.login();
 a.doc.getElementById('openNewMember').click();
 a.fill('newStatut','Aspirant','change');a.fill('newCayenne','Autre','change');
 a.doc.querySelector('[data-email-member]').click();
 a.fill('memberEditStatut','Compagnon','change');a.fill('memberEditCayenne','Autre','change');
 a.dom.window.init();a.flush();
 assert.equal(a.doc.getElementById('newStatut').value,'Aspirant');
 assert.equal(a.doc.getElementById('newCayenne').value,'Autre');
 assert.equal(a.doc.getElementById('memberEditStatut').value,'Compagnon');
 assert.equal(a.doc.getElementById('memberEditCayenne').value,'Autre');
 a.dom.window.close();
});

test('a late member list cannot reopen the panel after the bureau locks',()=>{
 const a=app('Admin.html');
 a.fill('adminPin','LOCAL_TEST_VALUE');a.submit('accessForm');a.flush(1);
 a.doc.getElementById('lockSession').click();a.flush();
 assert.equal(a.doc.getElementById('memberAccessPanel').hidden,true);
 assert.equal(a.doc.getElementById('memberAccessLoadNotice').hidden,true);
 assert.equal(a.doc.getElementById('newMemberDetails').open,false);
 assert.equal(a.doc.getElementById('memberAccessList').textContent,'');
 assert.equal(a.calls.some(c=>c.method==='createMemberAccess'),false);
 a.dom.window.close();
});

test('bureau mail status shows pending deliveries and clears at logout',()=>{
 const a=app('Admin.html',{getDashboardData:()=>({...structuredClone(dashboard),notifications:{enabled:true,waiting:2,review:1,lastRun:'2026-09-22T10:00:00Z',error:''}})});
 a.login();const status=a.doc.getElementById('notificationStatus');assert.match(status.textContent,/activés/);assert.match(status.textContent,/2 envoi/);assert.match(status.textContent,/1 envoi/);
 a.doc.getElementById('lockSession').click();a.flush();assert.match(status.textContent,/Connectez-vous/);assert.doesNotMatch(status.textContent,/2 envoi/);
});

test('bureau attendance preserves drafts after failure and clears personal data when locked',()=>{
 const a=app('Admin.html',{getAttendance:()=>({eventId:'evt-1',members:[{key:'camille@example.test',name:'Camille Exemple',announced:'Je ne sais pas encore',actual:'Non pointé',version:''}]}),saveAttendance:()=>{throw Error('Connexion interrompue');}});
 a.login();a.fill('attendanceEvent','evt-1','change');a.doc.getElementById('loadAttendance').click();a.flush();
 const select=a.doc.querySelector('[data-attendance-index]');assert.equal(select.value,'Non pointé');select.value='Présent';
 a.doc.getElementById('saveAttendance').click();a.flush();
 const call=a.calls.find(c=>c.method==='saveAttendance');assert.equal(call.args[1],'BUREAU_SESSION');assert.equal(call.args[0].changes[0].actual,'Présent');
 assert.equal(select.value,'Présent');assert.equal(a.doc.getElementById('saveAttendance').disabled,false);
 a.doc.getElementById('lockSession').click();a.flush();assert.equal(a.doc.getElementById('attendanceRoster').textContent,'');assert.equal(a.doc.getElementById('attendanceSummary').textContent,'');
 a.dom.window.close();
});

function answer(a,id,value){a.doc.querySelector('[data-event="'+id+'"] [data-field="reponse"][value="'+value+'"]').click();}

test('upcoming events stay chronological, filters retain drafts, and server receipt time appears after saving',()=>{
 const data={...structuredClone(config),today:'2026-09-23',events:[{...events[0],date:'2026-12-10',version:'V1'},{...events[1],date:'2026-11-21',version:'V2'}],responses:[{eventId:'evt-2',date:'2026-11-21',title:'Fête de novembre',response:'Présent',causes:[]}]};
 const a=app('Public.html',{getPublicConfig:()=>data,submitResponses:payload=>({ok:true,receipts:payload.answers.map(r=>({eventId:r.eventId,savedAt:'2026-09-23T12:34:00Z'}))})});
 assert.equal(a.doc.querySelector('[data-event]').dataset.event,'evt-2','future events are sorted by date even when the earliest is already answered');
 answer(a,'evt-1','Présent');a.fill('eventView','upcoming','change');answer(a,'evt-2','Absent');
 a.doc.getElementById('saveAllTop').click();a.flush();assert.equal(a.calls.find(c=>c.method==='submitResponses').args[0].answers.length,2);
 assert.match(a.doc.querySelector('[data-event="evt-2"] .save-indicator').textContent,/23\/09.*14:34/);
 assert.equal(a.calls.find(c=>c.method==='submitResponses').args[0].answers[0].eventVersion,'V1');
 a.fill('eventView','unanswered','change');assert.equal(a.doc.querySelectorAll('[data-event]').length,0);a.dom.window.close();
});

test('bureau edits or cancels an existing event with its ID, version and selected audience',()=>{
 const event={...events[0],date:'2026-09-19',version:'ORIGINAL',statuses:['Compagnon'],cayennes:['Paris'],active:true,modalites:'Standard'};
 const a=app('Admin.html',{getDashboardData:()=>({...structuredClone(dashboard),calendar:[event]}),updateEvent:()=>({ok:true,message:'Mis à jour'})});
 a.login();a.doc.querySelector('[data-edit-calendar]').click();
 assert.equal(a.doc.getElementById('eventDate').value,'2026-09-19');assert.equal(a.doc.getElementById('templateSelect').disabled,true);
 assert.equal(a.doc.querySelector('[data-audience="statuses"][value="Compagnon"]').checked,true);
 a.fill('eventDate','2027-02-04');a.fill('eventTitle','Réunion reportée');a.submit('eventForm');a.flush();
 const call=a.calls.find(c=>c.method==='updateEvent');assert.equal(call.args[0].id,'evt-1');assert.equal(call.args[0].version,'ORIGINAL');assert.equal(call.args[0].date,'2027-02-04');assert.equal(call.args[0].statuses[0],'Compagnon');
 assert.equal(a.calls.filter(c=>c.method==='createEventFromTemplate').length,0);
 a.doc.querySelector('[data-toggle-calendar]').click();a.flush();assert.equal(a.calls.filter(c=>c.method==='updateEvent').at(-1).args[0].active,false);
 a.doc.querySelector('[data-delete-calendar]').click();a.flush();assert.equal(a.calls.find(c=>c.method==='deleteEvent').args[0],'evt-1');
 a.dom.window.close();
});

test('bureau corrects email without replacing code and discards private mail/reason displays on logout',()=>{
 const a=app('Admin.html',{
   updateMemberProfile:()=>({ok:true,message:'Adresse corrigée'}),
   listMailDeliveries:()=>[{id:'CONF1',name:'Camille Exemple',title:'Réunion des jeunes',email:'PRIVATE_EMAIL',type:'CONFIRMATION',state:'SANS_EMAIL',detail:'Adresse à corriger'}],
   getEventConfidentialDetails:()=>[{name:'Camille Exemple',response:'Absent excusé',causes:'PRIVATE_REASON',precision:'PRIVATE_DETAIL',comment:'PRIVATE_COMMENT'}]
 });
 a.login();a.doc.querySelector('[data-email-member]').click();a.fill('memberEmailValue','nouvelle@example.test');a.submit('memberEmailForm');a.flush();
 const call=a.calls.find(c=>c.method==='updateMemberProfile');assert.equal(call.args[0].previousEmail,'camille@example.test');assert.equal(call.args[0].email,'nouvelle@example.test');assert.equal(call.args[1],'BUREAU_SESSION');
 assert.equal(a.calls.filter(c=>c.method==='manageMemberCode').length,0);
 a.doc.getElementById('loadMailLog').click();a.flush();assert.match(a.doc.getElementById('mailDeliveries').textContent,/Réunion des jeunes.*Confirmation.*Adresse à corriger/);
 a.fill('mailSearch','introuvable');assert.doesNotMatch(a.doc.getElementById('mailDeliveries').textContent,/PRIVATE_EMAIL/);
 a.doc.querySelector('[data-confidential-event]').click();a.flush();assert.match(a.doc.getElementById('confidentialDetails').textContent,/PRIVATE_REASON/);
 a.doc.getElementById('lockSession').click();a.flush();assert.doesNotMatch(a.doc.body.textContent,/PRIVATE_EMAIL|PRIVATE_REASON|PRIVATE_DETAIL|PRIVATE_COMMENT/);assert.equal(a.doc.getElementById('memberEmailForm').hidden,true);
 a.dom.window.close();
});

test('a late confidential response is discarded after closing the panel or locking the bureau',()=>{
 const a=app('Admin.html',{getEventConfidentialDetails:()=>[{name:'Personne',precision:'PRIVATE_LATE'}]});a.login();
 a.doc.querySelector('[data-confidential-event]').click();a.doc.getElementById('closeConfidential').click();a.flush();
 assert.equal(a.doc.getElementById('confidentialPanel').hidden,true);assert.doesNotMatch(a.doc.body.textContent,/PRIVATE_LATE/);
 a.doc.querySelector('[data-confidential-event]').click();a.doc.getElementById('lockSession').click();a.flush();assert.doesNotMatch(a.doc.body.textContent,/PRIVATE_LATE/);a.dom.window.close();
});

test('either general save button records every changed choice, including the youth meeting hidden by a filter',()=>{
 for(const buttonId of ['saveAllTop','submitBtn']){
   const a=app('Public.html',{getPublicConfig:()=>({...structuredClone(config),events:events.map((e,i)=>i?e:{...e,title:'Réunion des jeunes'})})});
   answer(a,'evt-1','Présent');a.fill('eventSearch','novembre');answer(a,'evt-2','Absent');
   assert.match(a.doc.getElementById('pendingResponses').textContent,/Réunion des jeunes/);
   assert.equal(a.doc.getElementById('saveAllTop').textContent,a.doc.getElementById('submitBtn').textContent);
   a.doc.getElementById(buttonId).click();a.doc.getElementById(buttonId==='saveAllTop'?'submitBtn':'saveAllTop').click();a.flush();
   const calls=a.calls.filter(c=>c.method==='submitResponses');assert.equal(calls.length,1);
   assert.deepEqual(Array.from(calls[0].args[0].answers,a=>[a.eventId,a.reponse]),[['evt-1','Présent'],['evt-2','Absent']]);
   assert.equal(a.doc.getElementById('submitBtn').disabled,true);assert.equal(a.doc.getElementById('saveAllTop').disabled,true);
   assert.equal(a.doc.getElementById('pendingResponses').hidden,true);
   assert.match(a.doc.getElementById('saveFeedback').textContent,/Aucune autre validation/);
   assert.match(a.doc.getElementById('memberHistory').textContent,/Réunion des jeunes/);a.dom.window.close();
 }
});

test('individual saving names its scope and warns about remaining choices before a single general save',()=>{
 const a=app('Public.html');answer(a,'evt-1','Présent');answer(a,'evt-2','Absent');
 assert.match(a.doc.querySelector('[data-save-event]').textContent,/Enregistrer ma réponse/);assert.ok(a.doc.querySelector('[data-save-event]').classList.contains('event-save-btn'));
 a.doc.querySelector('[data-save-event="evt-1"]').click();a.flush();
 assert.match(a.doc.getElementById('saveFeedback').textContent,/1 autre réponse reste à enregistrer/);
 assert.ok(a.doc.getElementById('saveFeedback').classList.contains('warning'));
 assert.match(a.doc.getElementById('pendingResponses').textContent,/Fête de novembre/);
 assert.match(a.doc.getElementById('selectionSummary').textContent,/1 réponse à enregistrer/);
 a.doc.getElementById('saveAllTop').click();a.flush();
 const calls=a.calls.filter(c=>c.method==='submitResponses');assert.equal(calls.length,2);
 assert.deepEqual(Array.from(calls[1].args[0].answers,a=>a.eventId),['evt-2']);
 assert.match(a.doc.querySelector('[data-event="evt-1"] .save-indicator').textContent,/Enregistré : Présent/);
 assert.equal(a.doc.getElementById('saveAllTop').disabled,true);a.dom.window.close();
});

test('general save reveals an incomplete hidden event and saves nothing until it is corrected',()=>{
 const a=app('Public.html');answer(a,'evt-1','Absent excusé');detail(a,'evt-1','cause','Autres');
 a.fill('eventSearch','novembre');answer(a,'evt-2','Présent');a.doc.getElementById('saveAllTop').click();a.flush();
 assert.equal(a.calls.some(c=>c.method==='submitResponses'),false);assert.equal(a.doc.getElementById('eventSearch').value,'');
 assert.equal(a.doc.activeElement.dataset.field,'precision');assert.match(a.doc.getElementById('saveFeedback').textContent,/non effectué/);
 detail(a,'evt-1','precision','Déplacement personnel');a.doc.getElementById('saveAllTop').click();a.flush();
 assert.equal(a.calls.find(c=>c.method==='submitResponses').args[0].answers.length,2);a.dom.window.close();
});

test('email guidance explains the action, address and delay, and does not promise disabled confirmations',()=>{
 const a=app('Public.html');const help=a.doc.getElementById('emailHelp').textContent;
 assert.match(help,/confirmation par événement/);assert.match(help,/camille@example.test/);
 assert.match(help,/corriger cette adresse/);a.dom.window.close();
 const b=app('Public.html',{getPublicConfig:()=>({...structuredClone(config),notifications:{enabled:false}})});
 assert.match(b.doc.getElementById('emailHelp').textContent,/pas encore activés/);
 assert.doesNotMatch(b.doc.getElementById('emailHelp').textContent,/vous recevrez/);b.dom.window.close();
 const c=app('Public.html',{getPublicConfig:()=>({...structuredClone(config),profile:{...config.profile,email:''}})});
 assert.match(c.doc.getElementById('emailHelp').textContent,/Complétez ou corrigez/);c.dom.window.close();
});

test('first login remembers the session without storing the raw member code, and a new visit restores the member',()=>{
 const a=app('Public.html');const storage=a.dom.window.localStorage;
 assert.equal(a.calls.find(c=>c.method==='loginMember').args[1],true);
 assert.equal(storage.getItem('uc.member.remembered'),'MEMBER_SESSION');
 assert.equal(storage.getItem('uc.member.savedCode'),null);
 assert.equal(a.doc.getElementById('memberCode').value,'');assert.match(a.doc.getElementById('memberConnection').textContent,/Session conservée/);
 const saved={...storage};a.dom.window.close();
 const b=app('Public.html',{startLocked:true,localStorage:saved});
 assert.equal(b.calls.some(c=>c.method==='loginMember'),false);assert.equal(b.calls[0].method,'getPublicConfig');
 assert.equal(b.calls[0].args[0],'MEMBER_SESSION');assert.equal(b.doc.getElementById('memberLogin').hidden,true);
 b.doc.getElementById('memberLogout').click();b.flush();
 assert.equal(b.dom.window.localStorage.getItem('uc.member.remembered'),null);
 assert.equal(b.dom.window.localStorage.getItem('uc.member.savedCode'),null);
 assert.equal(b.dom.window.sessionStorage.getItem('uc.member.session'),null);
 assert.equal(b.doc.getElementById('memberIdentity').textContent,'');
 assert.equal(b.doc.getElementById('emailHelp').textContent,'');assert.equal(b.calls.at(-1).method,'logoutAccess');b.dom.window.close();
});

test('remembering is optional and blocked device storage is explained without blocking login',()=>{
 const a=app('Public.html',{startLocked:true});a.doc.getElementById('rememberMember').checked=false;a.memberLogin();
 assert.equal(a.calls.find(c=>c.method==='loginMember').args[1],false);
 assert.equal(a.dom.window.localStorage.getItem('uc.member.remembered'),null);
 assert.equal(a.dom.window.localStorage.getItem('uc.member.savedCode'),null);
 assert.equal(a.dom.window.sessionStorage.getItem('uc.member.session'),'MEMBER_SESSION');a.dom.window.close();
 const b=app('Public.html',{blockStorage:true});assert.equal(b.doc.getElementById('memberLogin').hidden,true);
 assert.match(b.doc.getElementById('memberConnection').textContent,/empêche la mémorisation/);b.dom.window.close();
});

test('a rejected remembered session is removed, while a temporary connection error preserves it for retry',()=>{
 for(const expired of [true,false]){
   const a=app('Public.html',{startLocked:true,localStorage:{'uc.member.remembered':'OLD_SESSION'},getPublicConfig:()=>{throw Error(expired?'SESSION_EXPIRED: Reconnectez-vous.':'Réseau indisponible');}});
   assert.equal(a.dom.window.localStorage.getItem('uc.member.remembered'),expired?null:'OLD_SESSION');assert.equal(a.dom.window.localStorage.getItem('uc.member.savedCode'),null);
   assert.equal(a.doc.getElementById('memberLogin').hidden,false);if(expired)assert.equal(a.doc.getElementById('memberCode').value,'');assert.equal(a.doc.getElementById('memberLoginBtn').disabled,false);
   assert.equal(a.calls.some(c=>c.method==='loginMember'),false);a.dom.window.close();
 }
});

test('individual validation saves only its event, keeps other drafts, and ignores their incomplete fields',()=>{
 const a=app('Public.html');answer(a,'evt-1','Présent');answer(a,'evt-2','Absent excusé');
 a.doc.querySelector('[data-save-event="evt-1"]').click();a.flush();
 const sent=a.calls.filter(c=>c.method==='submitResponses');assert.equal(sent.length,1);assert.equal(sent[0].args[0].answers.length,1);assert.equal(sent[0].args[0].answers[0].eventId,'evt-1');
 assert.ok(a.doc.querySelector('[data-save-event="evt-1"]').disabled);assert.equal(a.doc.querySelector('[data-save-event="evt-2"]').disabled,false);
 assert.match(a.doc.querySelector('[data-event="evt-2"] .save-indicator').textContent,/à enregistrer/);
 a.doc.querySelector('[data-save-event="evt-2"]').click();a.flush();assert.equal(a.calls.filter(c=>c.method==='submitResponses').length,1);
 detail(a,'evt-2','cause','Travail');a.doc.querySelector('[data-save-event="evt-2"]').click();a.flush();
 assert.equal(a.calls.filter(c=>c.method==='submitResponses').length,2);assert.equal(a.doc.querySelector('[data-save-event="evt-2"]').disabled,true);a.dom.window.close();
});

test('individual retry keeps its ID even after another draft is changed; saving another event uses a different ID',()=>{
 let fail=true;const a=app('Public.html',{submitResponses:()=>{if(fail)throw Error('Réseau');return {ok:true};}});
 answer(a,'evt-1','Présent');a.doc.querySelector('[data-save-event="evt-1"]').click();a.flush();
 answer(a,'evt-2','Absent');fail=false;a.doc.querySelector('[data-save-event="evt-1"]').click();a.flush();
 a.doc.querySelector('[data-save-event="evt-2"]').click();a.flush();
 const calls=a.calls.filter(c=>c.method==='submitResponses');assert.equal(calls.length,3);assert.equal(calls[0].args[0].requestId,calls[1].args[0].requestId);assert.notEqual(calls[1].args[0].requestId,calls[2].args[0].requestId);a.dom.window.close();
});

test('returning to a previous choice after a successful edit never reuses an uncertain old request',()=>{
 let fail=true;const a=app('Public.html',{submitResponses:()=>{if(fail)throw Error('Réponse du serveur perdue');return {ok:true};}});
 answer(a,'evt-1','Présent');a.doc.getElementById('saveAllTop').click();a.flush();
 fail=false;answer(a,'evt-1','Absent');a.doc.getElementById('saveAllTop').click();a.flush();
 answer(a,'evt-1','Présent');a.doc.getElementById('saveAllTop').click();a.flush();
 const calls=a.calls.filter(c=>c.method==='submitResponses');assert.equal(calls.length,3);
 assert.notEqual(calls[2].args[0].requestId,calls[0].args[0].requestId);a.dom.window.close();
});
function detail(a,id,key,value){const n=a.doc.querySelector('[data-event="'+id+'"] [data-field="'+key+'"]');n.value=value;n.dispatchEvent(new a.dom.window.Event('change',{bubbles:true}));}
test('one independent response per event, no admin link, and no fabricated initial answer',()=>{
 const a=app('Public.html');assert.equal(a.doc.querySelectorAll('[data-event]').length,2);assert.equal(a.doc.querySelectorAll('[data-field="reponse"]:checked').length,0);assert.ok(a.doc.getElementById('submitBtn').disabled);assert.equal(a.doc.querySelectorAll('a[href*="page=admin"]').length,0);a.dom.window.close();
});
test('different answers survive filtering and are sent together without member identity',()=>{
 const a=app('Public.html');answer(a,'evt-1','Absent excusé');detail(a,'evt-1','cause','Travail');a.fill('eventSearch','novembre');answer(a,'evt-2','Absent');a.submit('presenceForm');a.flush();const sent=a.calls.find(c=>c.method==='submitResponses');assert.equal(sent.args[0].answers.length,2);assert.equal(sent.args[0].answers[0].reponse,'Absent excusé');assert.equal(sent.args[0].answers[1].reponse,'Absent');assert.equal(sent.args[1],'MEMBER_SESSION');assert.equal('nom' in sent.args[0],false);assert.equal(a.doc.getElementById('submitBtn').disabled,true);a.dom.window.close();
});
test('changing an excuse to help removes stale reasons and retains overnight hours',()=>{
 const a=app('Public.html');answer(a,'evt-1','Absent excusé');detail(a,'evt-1','cause','Travail');answer(a,'evt-1','Présent');a.doc.querySelector('[data-event="evt-1"] [data-field="aideDisponible"]').click();detail(a,'evt-1','heureDebutAide','22:00');detail(a,'evt-1','heureFinAide','01:00');a.submit('presenceForm');a.flush();const row=a.calls.find(c=>c.method==='submitResponses').args[0].answers[0];assert.equal(row.causes.length,0);assert.equal(row.aideDisponible,true);assert.equal(row.heureFinAide,'01:00');a.dom.window.close();
});
test('failed batch preserves drafts and reuses the request ID on retry',()=>{
 const a=app('Public.html',{submitResponses:()=>{throw Error('Réseau indisponible');}});answer(a,'evt-1','Présent');a.submit('presenceForm');a.flush();assert.equal(a.doc.querySelector('[data-event="evt-1"] [data-field="reponse"]:checked').value,'Présent');a.submit('presenceForm');a.flush();const calls=a.calls.filter(c=>c.method==='submitResponses');assert.equal(calls[0].args[0].requestId,calls[1].args[0].requestId);assert.match(a.doc.getElementById('publicNotice').textContent,/Réseau/);a.dom.window.close();
});
test('other reason requires text even when its event is filtered out',()=>{
 const a=app('Public.html');answer(a,'evt-1','Absent excusé');detail(a,'evt-1','cause','Autres');a.fill('eventSearch','novembre');a.submit('presenceForm');a.flush();assert.equal(a.calls.some(c=>c.method==='submitResponses'),false);assert.match(a.doc.getElementById('publicNotice').textContent,/précision/);a.dom.window.close();
});
test('member and bureau login forms expose standard password-manager metadata',()=>{
  const member=app('Public.html',{startLocked:true}),bureau=app('Admin.html');
  const memberPassword=member.doc.getElementById('memberCode'),bureauPassword=bureau.doc.getElementById('adminPin');
  assert.equal(memberPassword.getAttribute('name'),'password');assert.equal(memberPassword.getAttribute('autocomplete'),'current-password');
  assert.equal(member.doc.querySelector('#memberLoginForm [name="username"]').value,'membre-cayenne-paris');
  assert.equal(bureauPassword.getAttribute('name'),'password');assert.equal(bureauPassword.getAttribute('autocomplete'),'current-password');
  const bureauEmail=bureau.doc.querySelector('#accessForm [name="username"]');assert.equal(bureauEmail.type,'email');assert.equal(bureauEmail.autocomplete,'username');assert.equal(bureauEmail.required,false);assert.equal(bureauEmail.value,'');
  member.dom.window.close();bureau.dom.window.close();
});
test('bureau shows no fabricated figures before authentication and clears data when locked',()=>{
  const a=app('Admin.html');assert.match(a.doc.getElementById('kpiRoot').textContent,/—/);assert.equal(a.calls.some(c=>c.method==='getDashboardData'),false);a.login();assert.equal(a.doc.getElementById('accessPanel').hidden,true);assert.match(a.doc.getElementById('membersRoot').textContent,/Camille Exemple/);a.doc.getElementById('lockSession').click();assert.equal(a.doc.getElementById('adminPin').value,'');assert.doesNotMatch(a.doc.getElementById('membersRoot').textContent,/Camille Exemple/);assert.ok(a.doc.getElementById('generateAll').disabled);a.dom.window.close();
});
test('bureau navigation, filters, model creation, and individual report generation keep their server contracts',()=>{
  const a=app('Admin.html');a.login();a.doc.querySelector('[data-screen="events"]').click();assert.ok(a.doc.getElementById('screen-events').classList.contains('active'));assert.equal(a.doc.getElementById('eventTitle').value,'Journées du patrimoine');a.fill('eventDate','2026-10-10');a.submit('eventForm');a.flush();const sent=a.calls.find(c=>c.method==='createEventFromTemplate');assert.equal(sent.args[0].date,'2026-10-10');assert.equal(sent.args[0].templateId,'tpl-1');assert.equal(sent.args[1],'BUREAU_SESSION');a.doc.querySelector('[data-screen="members"]').click();a.fill('memberSearch','introuvable');assert.match(a.doc.getElementById('membersRoot').textContent,/Aucun membre/);a.fill('memberSearch','Camille');assert.match(a.doc.getElementById('membersRoot').textContent,/Camille Exemple/);a.doc.querySelector('[data-screen="reports"]').click();a.doc.querySelector('[data-event-id="evt-1"]').click();a.flush();assert.equal(a.calls.find(c=>c.method==='generateEventSheet').args[0],'evt-1');assert.ok(a.doc.querySelector('.report-links a[href^="https://docs.google.com/spreadsheets/"]'));a.dom.window.close();
});
test('members can correct their own email and public choices no longer offer undecided',()=>{
 const a=app('Public.html');assert.equal(a.doc.querySelectorAll('[data-field="reponse"]').length,6);assert.equal(a.doc.querySelector('[data-field="reponse"][value="Je ne sais pas encore"]'),null);
 a.fill('memberOwnEmail','nouvelle@example.test');a.submit('memberOwnEmailForm');a.flush();const call=a.calls.find(c=>c.method==='updateOwnEmail');assert.equal(call.args[0],'nouvelle@example.test');assert.equal(call.args[1],'MEMBER_SESSION');assert.match(a.doc.getElementById('emailHelp').textContent,/nouvelle@example.test/);a.dom.window.close();
});
test('event titles from the Sheet remain escaped text',()=>{
  const hostile=structuredClone(config);hostile.events[0].title='<img src=x onerror="alert(1)">';const a=app('Public.html',{getPublicConfig:()=>hostile});assert.equal(a.doc.querySelectorAll('.event-answer img').length,0);assert.match(a.doc.getElementById('events').textContent,/<img src=x/);a.dom.window.close();
});

// A refresh and an event/report write can overlap on a slow connection.
test('member login protects the initial screen and logout discards late responses and personal information',()=>{
  const a=app('Public.html',{startLocked:true});
  assert.equal(a.calls.length,0);assert.equal(a.doc.getElementById('formContent').hidden,true);
  a.memberLogin();assert.match(a.doc.getElementById('memberWelcome').textContent,/Camille/);
  a.doc.getElementById('memberRefresh').click();a.doc.getElementById('memberLogout').click();a.flush();
  assert.equal(a.doc.getElementById('memberLogin').hidden,false);assert.equal(a.doc.getElementById('memberOverview').hidden,true);
  assert.equal(a.doc.getElementById('memberIdentity').textContent,'');assert.equal(a.doc.getElementById('events').textContent,'');
  assert.equal(a.calls.at(-1).method,'logoutAccess');a.dom.window.close();
});
test('bureau issues a code without exposing it after locking, and uses only its session for member management',()=>{
  const a=app('Admin.html');a.login();a.doc.querySelector('[data-access-action="issue"]').click();a.flush();
  assert.equal(a.calls.find(c=>c.method==='manageMemberCode').args[2],'BUREAU_SESSION');
  assert.equal(a.doc.getElementById('issuedCodePanel').hidden,false);
  a.doc.getElementById('lockSession').click();a.flush();
  assert.equal(a.doc.getElementById('issuedCode').value,'');assert.equal(a.doc.getElementById('memberAccessList').textContent,'');
  a.dom.window.close();
});
test('legacy undecided answers are shown as needing completion and can change to present',()=>{
 const a=app('Public.html',{getPublicConfig:()=>({...config,responses:[{eventId:'evt-1',date:'19/09/2026',title:'JEP',response:'Je ne sais pas encore',causes:[]}]})});
 assert.equal(a.doc.querySelector('[data-event="evt-1"] [data-field="reponse"]:checked'),null);assert.match(a.doc.getElementById('memberHistory').textContent,/À compléter/);a.doc.querySelector('[data-edit-event]').click();answer(a,'evt-1','Présent');a.submit('presenceForm');a.flush();assert.equal(a.calls.find(c=>c.method==='submitResponses').args[0].answers[0].reponse,'Présent');assert.match(a.doc.getElementById('memberSummary').textContent,/1 présence/);a.dom.window.close();
});
test('meal and reception choices are independent and retained after save',()=>{
 const a=app('Public.html',{getPublicConfig:()=>({...config,events:config.events.map((e,i)=>({...e,modalites:i?'Réception':'Repas et aide'}))})});
 answer(a,'evt-1','Présent');detail(a,'evt-1','participation','Aide seulement (sans repas)');answer(a,'evt-2','Présent');a.doc.querySelectorAll('[data-event="evt-2"] [data-field="creneaux"]').forEach(n=>n.click());a.submit('presenceForm');a.flush();const rows=a.calls.find(c=>c.method==='submitResponses').args[0].answers;assert.equal(rows[0].aideDisponible,true);assert.equal(rows[0].participation,'Aide seulement (sans repas)');assert.equal(rows[1].creneaux.length,2);assert.match(a.doc.getElementById('memberHistory').textContent,/Matin · Soir/);a.dom.window.close();
});
test('refreshing does not strand an in-flight report and locking ignores its late response',()=>{
  const a=app('Admin.html');a.login();
  a.doc.querySelector('[data-event-id="evt-1"]').click();
  a.doc.getElementById('refreshDashboard').click();a.flush();
  assert.ok(a.doc.querySelector('.report-links a'));
  assert.equal(a.doc.querySelector('[data-event-id="evt-1"]').disabled,false);
  a.doc.getElementById('generateAll').click();a.doc.getElementById('lockSession').click();a.flush();
  assert.equal(a.doc.getElementById('accessPanel').hidden,false);
  assert.equal(a.doc.querySelector('.report-links a'),null);
  assert.equal(a.doc.getElementById('generateAll').disabled,true);
  a.dom.window.close();
});


test('agenda controls appear only when the server exposes an agenda, and bureau cards label companion confidentiality',()=>{
  const companionEvent={...events[0],type:'Réunion compagnon',agenda:{eligible:true,available:true,name:'ODJ.pdf',restrictedToCompanions:true}};
  const admin=app('Admin.html',{getDashboardData:()=>({...structuredClone(dashboard),calendar:[companionEvent]})});admin.login();
  assert.ok(admin.doc.querySelector('[data-agenda-upload="evt-1"]'));assert.ok(admin.doc.querySelector('[data-agenda-open="evt-1"]'));assert.match(admin.doc.getElementById('eventsRoot').textContent,/Compagnons uniquement/);admin.dom.window.close();
  const member=app('Public.html',{getPublicConfig:()=>({...structuredClone(config),events:[{...events[0],agenda:{available:true,name:'ODJ.pdf'}}]})});
  assert.ok(member.doc.querySelector('[data-agenda-open="evt-1"]'));member.dom.window.close();
});

test('bureau can send all access codes and sees a delivery summary',()=>{
 const a=app('Admin.html',{listMemberAccess:()=>[
  {...config.profile,key:'camille@example.test',active:true,hasCode:true,delivery:{state:'sent',at:'2026-09-28T21:45:00Z',address:'camille@example.test'}},
  {nom:'Autre',prenom:'Alex',statut:'Aspirant',cayenne:'Paris',email:'alex@example.test',telephone:'',key:'alex@example.test',active:true,hasCode:true,hasPassword:true,delivery:{state:'password',at:'2026-09-28T21:45:00Z'}}
 ]});
 a.login();
 assert.match(a.doc.getElementById('memberAccessList').textContent,/Envoyé/);
 assert.match(a.doc.getElementById('memberAccessList').textContent,/Mot de passe actif/);
 a.doc.getElementById('sendAllAccessCodes').click();a.flush();
 assert.ok(a.calls.find(c=>c.method==='sendAllMemberAccessCodes'));
 assert.match(a.doc.getElementById('bulkAccessSummary').textContent,/Envoi global terminé/);
 assert.match(a.doc.getElementById('bulkAccessSummary').textContent,/1 envoyé/);
 a.dom.window.close();
});

test('bureau can edit the complete member profile and permanently delete a member',()=>{
 const a=app('Admin.html',{updateMemberProfile:()=>({ok:true,message:'Membre mis à jour.'})});a.login();
 a.doc.querySelector('[data-email-member]').click();assert.equal(a.doc.getElementById('memberEditPrenom').value,'Camille');
 a.fill('memberEditStatut','Compagnon','change');a.fill('memberEditTelephone','0612345678');a.submit('memberEmailForm');a.flush();
 const edit=a.calls.find(c=>c.method==='updateMemberProfile');assert.equal(edit.args[0].statut,'Compagnon');assert.equal(edit.args[0].telephone,'0612345678');
 a.doc.querySelector('[data-email-member]').click();a.doc.getElementById('openMemberDelete').click();assert.equal(a.doc.getElementById('deleteMemberBtn').disabled,true);a.fill('memberDeleteConfirm','SUPPRIMER');a.doc.getElementById('deleteMemberBtn').click();a.flush();
 assert.equal(a.calls.find(c=>c.method==='deleteMember').args[0],'camille@example.test');a.dom.window.close();
});
test('first access forces the Settings tab until a personal password is chosen',()=>{
  let first=true;
  const a=app('Public.html',{getPublicConfig:()=>({...structuredClone(config),mustChoosePassword:first?(first=false,true):false})});
  assert.equal(a.doc.getElementById('memberSettingsPanel').hidden,false);
  assert.equal(a.doc.getElementById('memberMainPanel').hidden,true);
  assert.equal(a.doc.getElementById('formContent').hidden,true);
  assert.equal(a.doc.getElementById('memberTabMain').disabled,true);
  a.doc.getElementById('memberTabMain').click();
  assert.equal(a.doc.getElementById('memberSettingsPanel').hidden,false);
  assert.match(a.doc.getElementById('memberIntro').textContent,/Première connexion.*obligatoirement/i);
  a.fill('memberNewPassword','MonMotDePasse2026');a.fill('memberNewPasswordConfirm','MonMotDePasse2026');a.submit('memberPasswordForm');a.flush();
  assert.ok(a.calls.find(c=>c.method==='setMemberPassword'));
  assert.equal(a.doc.getElementById('memberSettingsPanel').hidden,true);
  assert.equal(a.doc.getElementById('memberMainPanel').hidden,false);
  assert.equal(a.doc.getElementById('formContent').hidden,false);
  assert.equal(a.doc.getElementById('memberTabMain').disabled,false);
  a.dom.window.close();
});

test('returning members see password controls only inside the Settings tab',()=>{
  const a=app('Public.html',{getPublicConfig:()=>({...structuredClone(config),mustChoosePassword:false})});
  assert.equal(a.doc.getElementById('memberSettingsPanel').hidden,true);
  assert.equal(a.doc.getElementById('memberMainPanel').hidden,false);
  assert.equal(a.doc.getElementById('formContent').hidden,false);
  a.doc.getElementById('memberTabSettings').click();
  assert.equal(a.doc.getElementById('memberSettingsPanel').hidden,false);
  assert.equal(a.doc.getElementById('memberMainPanel').hidden,true);
  assert.equal(a.doc.getElementById('formContent').hidden,true);
  assert.match(a.doc.getElementById('memberSettingsPanel').textContent,/Modifier mon mot de passe/);
  a.doc.getElementById('memberTabMain').click();
  assert.equal(a.doc.getElementById('memberSettingsPanel').hidden,true);
  assert.equal(a.doc.getElementById('formContent').hidden,false);
  a.dom.window.close();
});

test('Youth Bureau pointage and event rosters are visible and sorted by status',()=>{
  const a=app('Youth.html',{});
  a.fill('youthPin','JEUNES-TEST');a.submit('youthAccessForm');a.flush();
  a.doc.querySelector('[data-youth-screen="attendance"]').click();
  assert.equal(a.doc.getElementById('youthAttendanceScreen').hidden,false);
  a.fill('youthAttendanceEvent','evt-1','change');a.doc.getElementById('loadYouthAttendance').click();a.flush();
  assert.ok(a.calls.find(c=>c.method==='getYouthAttendance'&&c.args[1]==='YOUTH_SESSION'));
  const attendanceNames=Array.from(a.doc.querySelectorAll('#youthAttendanceRoster .attendance-row strong')).map(n=>n.textContent);
  assert.deepEqual(attendanceNames,['Zoé Aardvark','Alex Autre']);
  const editable=Array.from(a.doc.querySelectorAll('[data-youth-attendance-index]'));assert.equal(editable.length,2);
  editable[1].value='Absent';a.doc.getElementById('saveYouthAttendance').click();a.flush();
  assert.ok(a.calls.find(c=>c.method==='saveYouthAttendance'));
  a.doc.querySelector('[data-youth-screen="events"]').click();
  a.doc.querySelector('[data-youth-show-details="evt-1"]').click();a.flush();
  assert.ok(a.calls.find(c=>c.method==='getYouthEventResponseDetails'));
  const eventNames=Array.from(a.doc.querySelectorAll('[data-youth-event-details="evt-1"] .detail-list li strong')).map(n=>n.textContent);
  assert.deepEqual(eventNames,['Zoé Aardvark','Alex Autre']);
  a.dom.window.close();
});

test('Youth Bureau has overview, editable non-companion events, documents and youth-member management without general settings or access controls',()=>{
 const a=app('Youth.html',{});
 a.fill('youthPin','JEUNES-TEST');a.submit('youthAccessForm');a.flush();
 assert.ok(a.calls.find(c=>c.method==='loginYouthBureau'));assert.ok(a.calls.find(c=>c.method==='listYouthMemberAccess'));assert.ok(a.calls.find(c=>c.method==='getYouthDashboardData'));
 assert.equal(a.doc.getElementById('youthSpace').hidden,false);
 assert.match(a.doc.getElementById('youthOverviewKpis').textContent,/Membres actifs.*2/);
 assert.match(a.doc.getElementById('youthFollowUps').textContent,/Fête de novembre.*1 sans réponse.*Alex Autre/);
 a.doc.querySelector('[data-youth-screen="events"]').click();
 assert.equal(a.doc.getElementById('youthEventsScreen').hidden,false);
 assert.match(a.doc.getElementById('youthEvents').textContent,/Journées du patrimoine/);
 assert.match(a.doc.getElementById('youthEvents').textContent,/Fête de novembre/);
 assert.ok(a.doc.querySelector('[data-youth-event-edit="evt-1"]'));
 assert.ok(a.doc.querySelector('[data-youth-event-delete="evt-1"]'));
 assert.equal(a.doc.querySelector('[data-youth-doc-upload="agenda"][data-event-id="evt-1"]'),null);
 assert.equal(a.doc.querySelector('[data-youth-doc-upload="report"][data-event-id="evt-1"]'),null);
  assert.ok(a.doc.getElementById('youthImportLink').href.includes('1I3XwVdrc0K7XXkCtvA9E3rzjnhXIBADkA-oXOF9_eTc'));
  a.doc.getElementById('youthImportEvents').click();a.flush();
  assert.ok(a.calls.find(c=>c.method==='importYouthEventsFromSheet'&&c.args[0]==='YOUTH_SESSION'));
  assert.match(a.doc.getElementById('youthImportNotice').textContent,/2 événement/);
 assert.ok(a.doc.querySelector('[data-youth-doc-upload="agenda"][data-event-id="evt-youth"]'));
 assert.ok(a.doc.querySelector('[data-youth-doc-upload="report"][data-event-id="evt-youth"]'));
 a.doc.querySelector('[data-youth-event-delete="evt-1"]').click();a.flush();
 assert.ok(a.calls.find(c=>c.method==='deleteYouthEvent'&&c.args[0]==='evt-1'&&c.args[1]==='YOUTH_SESSION'));
 a.doc.getElementById('newYouthEvent').click();
 a.fill('youthEventDate','2026-10-07','change');a.fill('youthEventTitle','Réunion jeunes');
 a.submit('youthEventForm');a.flush();
 assert.ok(a.calls.find(c=>c.method==='createYouthEvent'));
 a.doc.querySelector('[data-youth-event-edit="evt-1"]').click();
 a.fill('youthEventTitle','JEP modifié');a.submit('youthEventForm');a.flush();
 assert.ok(a.calls.find(c=>c.method==='updateYouthEvent'));
 a.doc.querySelector('[data-youth-screen="members"]').click();
 assert.match(a.doc.getElementById('youthMembers').textContent,/Zoé Aardvark/);
 assert.match(a.doc.getElementById('youthMembers').textContent,/Alex Autre/);
 assert.doesNotMatch(a.doc.body.textContent,/Code commun du bureau|Bibliothèque d’événements|Réglages/);
 assert.doesNotMatch(a.doc.getElementById('youthMembers').textContent,/Compagnon/);
 assert.doesNotMatch(a.doc.body.textContent,/Réinitialiser l’accès|Révoquer|Créer l’accès|Code temporaire/);
 a.fill('youthNewPrenom','Lina');a.fill('youthNewNom','Jeune');a.fill('youthNewEmail','lina@example.test');a.submit('youthNewForm');a.flush();
 assert.ok(a.calls.find(c=>c.method==='createYouthMemberProfile'));
 assert.equal(a.calls.some(c=>c.method==='manageYouthMemberCode'||c.method==='createYouthMemberAccess'),false);
 a.dom.window.close();
});

test('Bureau des jeunes: new-event action clears a previously selected event instead of editing it',()=>{
  const a=app('Youth.html');
  a.fill('youthPin','JEUNES-TEST');a.submit('youthAccessForm');a.flush();
  a.doc.querySelector('[data-youth-screen="events"]').click();

  a.doc.querySelector('[data-youth-event-edit="evt-1"]').click();
  assert.equal(a.doc.getElementById('youthEventId').value,'evt-1');
  assert.equal(a.doc.getElementById('youthEventTitle').value,'Journées du patrimoine');
  assert.match(a.doc.getElementById('youthEventMode').textContent,/Modification/);
  assert.match(a.doc.getElementById('saveYouthEvent').textContent,/modifications/);

  a.doc.getElementById('youthCreateNewEvent').click();
  assert.equal(a.doc.getElementById('youthEventId').value,'');
  assert.equal(a.doc.getElementById('youthEventVersion').value,'');
  assert.equal(a.doc.getElementById('youthEventDate').value,'');
  assert.equal(a.doc.getElementById('youthEventTitle').value,'');
  assert.equal(a.doc.getElementById('youthEventComment').value,'');
  assert.equal(a.doc.getElementById('cancelYouthEvent').hidden,true);
  assert.match(a.doc.getElementById('youthEventMode').textContent,/Création/);
  assert.match(a.doc.getElementById('saveYouthEvent').textContent,/Ajouter au calendrier/);

  a.fill('youthEventDate','2026-11-02','change');
  a.fill('youthEventTitle','Fruits et légumes de saison');
  a.submit('youthEventForm');a.flush();
  assert.ok(a.calls.find(c=>c.method==='createYouthEvent'&&c.args[0].title==='Fruits et légumes de saison'&&c.args[0].id===''));
  assert.equal(a.calls.filter(c=>c.method==='updateYouthEvent').length,0);

  a.doc.querySelector('[data-youth-event-edit="evt-1"]').click();
  a.doc.querySelector('[data-youth-screen="attendance"]').click();
  a.doc.querySelector('[data-youth-screen="events"]').click();
  assert.equal(a.doc.getElementById('youthEventId').value,'','navigating back to Événements opens creation, not previous editing');
  a.dom.window.close();
});

test('personal Youth profile exposes only its granted advanced rights',()=>{
  const a=app('Youth.html',{loginYouthBureau:()=>({token:'YOUTH-LIMITED',shared:false,actor:'Alex Autre',profile:{prenom:'Alex',nom:'Autre'},rights:['attendance']})});
  a.fill('youthPin','alex-password');a.submit('youthAccessForm');a.flush();
  assert.equal(a.calls.some(call=>call.method==='listYouthMemberAccess'),false,'member management is not loaded without the members right');
  assert.match(a.doc.getElementById('youthSessionStatus').textContent,/Alex Autre/);
  assert.equal(a.doc.querySelector('[data-youth-screen="attendance"]').hidden,false);
  assert.equal(a.doc.querySelector('[data-youth-screen="members"]').hidden,true);
  assert.equal(a.doc.getElementById('newYouthEvent').hidden,true);
  assert.equal(a.doc.getElementById('youthEventForm').hidden,true);
  assert.equal(a.doc.getElementById('youthImportPanel').hidden,true);
  assert.equal(a.doc.querySelector('[data-youth-event-edit="evt-1"]').hidden,true);
  assert.equal(a.doc.querySelector('[data-youth-event-delete="evt-1"]').hidden,true);
  a.doc.querySelector('[data-youth-screen="attendance"]').click();
  assert.equal(a.doc.getElementById('youthAttendanceScreen').hidden,false);
  a.dom.window.close();
});

test('admin can configure Youth profiles and create a separate full-rights test access',()=>{
  const a=app('Admin.html',{});
  a.login();
  a.doc.querySelector('[data-screen="settings"]').click();a.flush();
  assert.ok(a.calls.find(call=>call.method==='listYouthProfiles'));
  assert.ok(a.calls.find(call=>call.method==='getBureauTestStatus'));
  const profile=a.doc.querySelector('[data-youth-profile="MEM-ALEX"]');
  assert.ok(profile);
  profile.querySelector('[data-youth-enabled]').checked=true;
  profile.querySelector('[data-youth-right="events"]').checked=true;
  profile.querySelector('[data-save-youth-profile]').click();a.flush();
  assert.ok(a.calls.find(call=>call.method==='saveYouthProfile'&&call.args[0].key==='MEM-ALEX'));
  a.doc.getElementById('createBureauTestAccess').click();a.flush();
  assert.equal(a.doc.getElementById('bureauTestCode').value,'TEST-TEST-TEST-TEST');
  assert.equal(a.doc.getElementById('bureauTestCodePanel').hidden,false);
  a.dom.window.close();
});

test('future events can be selected for read-only attendance preview',()=>{
 const a=app('Admin.html',{getDashboardData:()=>({...structuredClone(dashboard),events:[{...events[1],date:'21/11/2099'}]}),getAttendance:()=>({eventId:'evt-2',canEdit:false,members:[{key:'m',name:'Camille',announced:'Présent',actual:'Non pointé',version:''}]})});
 a.login();a.fill('attendanceEvent','evt-2','change');assert.equal(a.doc.getElementById('attendanceEvent').value,'evt-2');
 a.doc.getElementById('loadAttendance').click();a.flush();assert.equal(a.doc.getElementById('saveAttendance').disabled,true);
 assert.equal(a.doc.querySelector('[data-attendance-index]').disabled,true);assert.match(a.doc.getElementById('attendanceNotice').textContent,/jour de/);a.dom.window.close();
});


test('dedicated member management searches all identities and suspends or reactivates without deleting history',()=>{
 let roster=[{nom:'Exemple',prenom:'Camille',statut:'Sociétaire',cayenne:'Paris',email:'camille@example.test',telephone:'',key:'MEM-CAMILLE',active:true,hasCode:true},{nom:'Autre',prenom:'Alex',statut:'Aspirant',cayenne:'Paris',email:'alex@example.test',telephone:'',key:'MEM-ALEX',active:false,hasCode:false}];
 const a=app('Admin.html',{listMemberAccess:()=>structuredClone(roster),updateMemberProfile:payload=>{const member=roster.find(m=>m.key===payload.key);member.active=payload.active;if(!payload.active)member.hasCode=false;return {ok:true,message:'Accès personnel désactivé ; réponses conservées dans le classeur.'};}});
 a.login();a.doc.querySelector('[data-screen="member-management"]').click();
 assert.ok(a.doc.getElementById('screen-member-management').classList.contains('active'));
 assert.equal(a.doc.getElementById('screen-members').contains(a.doc.getElementById('memberAccessPanel')),false);
 assert.equal(a.doc.getElementById('screen-member-management').contains(a.doc.getElementById('memberAccessPanel')),true);
 assert.equal(a.doc.querySelectorAll('#memberAccessPanel').length,1);
 a.fill('accessMemberSearch','alex@example.test');assert.match(a.doc.getElementById('memberAccessList').textContent,/Alex Autre/);assert.doesNotMatch(a.doc.getElementById('memberAccessList').textContent,/Camille Exemple/);
 a.fill('accessMemberActivity','active','change');assert.match(a.doc.getElementById('memberAccessList').textContent,/Aucun membre ne correspond/);
 a.fill('accessMemberSearch','');a.fill('accessMemberActivity','all','change');
 const confirmations=[];a.dom.window.confirm=text=>{confirmations.push(text);return true;};
 a.doc.querySelector('[data-toggle-member="MEM-CAMILLE"]').click();assert.equal(a.doc.querySelector('[data-delete-member="MEM-ALEX"]').disabled,true);a.flush();
 const suspended=a.calls.find(c=>c.method==='updateMemberProfile');assert.equal(suspended.args[0].key,'MEM-CAMILLE');assert.equal(suspended.args[0].active,false);assert.equal(suspended.args[1],'BUREAU_SESSION');
 assert.match(confirmations[0],/Camille Exemple/);assert.match(confirmations[0],/réponses et pointages.*conservés/);
 assert.equal(a.calls.some(c=>c.method==='deleteMember'),false);
 a.fill('accessMemberActivity','inactive','change');assert.match(a.doc.getElementById('memberAccessList').textContent,/Camille Exemple/);
 a.doc.querySelector('[data-toggle-member="MEM-CAMILLE"]').click();a.flush();a.fill('accessMemberActivity','active','change');
 assert.equal(a.calls.filter(c=>c.method==='updateMemberProfile').at(-1).args[0].active,true);
 assert.match(a.doc.querySelector('[data-member-key="MEM-CAMILLE"][data-access-action="issue"]').textContent,/Créer et envoyer l’accès/);
 assert.equal(a.calls.some(c=>c.method==='manageMemberCode'||c.method==='createMemberAccess'),false);
 assert.match(a.doc.getElementById('accessNotice').textContent,/nouvel accès personnel/);
 a.dom.window.close();
});

test('permanent member deletion needs exact confirmation for the selected identity and cannot retarget while busy',()=>{
 const roster=[{nom:'Exemple',prenom:'Camille',statut:'Sociétaire',cayenne:'Paris',email:'camille@example.test',telephone:'',key:'MEM-CAMILLE',active:true,hasCode:true},{nom:'Autre',prenom:'Alex',statut:'Aspirant',cayenne:'Paris',email:'alex@example.test',telephone:'',key:'MEM-ALEX',active:true,hasCode:true}];
 let failDelete=true;
 const a=app('Admin.html',{listMemberAccess:()=>structuredClone(roster),deleteMember:()=>{if(failDelete)throw Error('Connexion interrompue.');return {ok:true,message:'Membre supprimé.'};}});a.login();
 a.doc.querySelector('[data-delete-member="MEM-CAMILLE"]').click();
 assert.equal(a.doc.getElementById('memberDeletePanel').hidden,false);assert.match(a.doc.getElementById('memberDeleteName').textContent,/Camille Exemple/);
 a.doc.getElementById('deleteMemberBtn').click();assert.equal(a.calls.some(c=>c.method==='deleteMember'),false);
 a.fill('memberDeleteConfirm','supprimer');assert.equal(a.doc.getElementById('deleteMemberBtn').disabled,true);
 a.fill('memberDeleteConfirm','SUPPRIMER');assert.equal(a.doc.getElementById('deleteMemberBtn').disabled,false);
 const enter=new a.dom.window.KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true});a.doc.getElementById('memberDeleteConfirm').dispatchEvent(enter);
 assert.equal(enter.defaultPrevented,true);assert.equal(a.calls.some(c=>c.method==='updateMemberProfile'||c.method==='deleteMember'),false);
 a.doc.querySelector('[data-delete-member="MEM-ALEX"]').click();assert.equal(a.doc.getElementById('memberDeleteConfirm').value,'');assert.equal(a.doc.getElementById('deleteMemberBtn').disabled,true);
 a.fill('memberDeleteConfirm','SUPPRIMER');let confirmation='';a.dom.window.confirm=text=>{confirmation=text;return false;};a.doc.getElementById('deleteMemberBtn').click();
 assert.equal(a.calls.some(c=>c.method==='deleteMember'),false);assert.match(confirmation,/Alex Autre/);assert.match(confirmation,/réponses.*pointages.*journal/);
 a.dom.window.confirm=()=>true;a.doc.getElementById('deleteMemberBtn').click();
 assert.equal(a.doc.querySelector('[data-email-member="MEM-CAMILLE"]').disabled,true);assert.equal(a.doc.querySelector('[data-delete-member="MEM-CAMILLE"]').disabled,true);assert.equal(a.doc.getElementById('memberDeleteConfirm').disabled,true);
 a.doc.querySelector('[data-delete-member="MEM-CAMILLE"]').click();a.doc.getElementById('deleteMemberBtn').click();
 const calls=a.calls.filter(c=>c.method==='deleteMember');assert.equal(calls.length,1);assert.deepEqual(Array.from(calls[0].args),['MEM-ALEX','BUREAU_SESSION']);
 a.flush();assert.match(a.doc.getElementById('accessNotice').textContent,/Connexion interrompue/);assert.equal(a.doc.getElementById('deleteMemberBtn').disabled,false);assert.equal(a.doc.querySelector('[data-email-member="MEM-CAMILLE"]').disabled,false);assert.match(a.doc.getElementById('memberDeleteName').textContent,/Alex Autre/);
 failDelete=false;a.doc.getElementById('deleteMemberBtn').click();assert.equal(a.calls.filter(c=>c.method==='deleteMember').length,2);
 a.doc.getElementById('lockSession').click();a.flush();
 assert.equal(a.doc.getElementById('memberAccessPanel').hidden,true);assert.equal(a.doc.getElementById('memberDeletePanel').hidden,true);assert.equal(a.doc.getElementById('memberDeleteConfirm').value,'');assert.equal(a.doc.getElementById('memberAccessList').textContent,'');
 a.login();assert.equal(a.doc.getElementById('memberAccessPanel').hidden,false);assert.equal(a.doc.getElementById('newMemberBtn').disabled,false);assert.equal(a.doc.querySelector('[data-email-member="MEM-CAMILLE"]').disabled,false);assert.equal(a.doc.getElementById('memberDeletePanel').hidden,true);
 a.dom.window.close();
});

test('membre avec agapes : modifier une réponse et corriger une erreur ciblent le formulaire de présence visible',()=>{
 const a=app('Public.html',{
   getPublicConfig:()=>({...structuredClone(config),responses:[{eventId:'evt-1',title:events[0].title,date:events[0].date,response:'Présent'}]}),
   getAgapesForMember:()=>[{eventId:'evt-1',eventTitle:events[0].title,team:[],teamCount:0,target:5}]
 });
 assert.ok(a.doc.querySelector('#memberAgapesList [data-event="evt-1"]'));
 a.doc.querySelector('[data-edit-event="evt-1"]').click();
 assert.ok(a.doc.querySelector('#events [data-event="evt-1"]').contains(a.doc.activeElement));
 answer(a,'evt-1','Absent excusé');
 a.doc.querySelector('[data-save-event="evt-1"]').click();a.flush();
 assert.match(a.doc.querySelector('#events [data-event="evt-1"] .event-error').textContent,/motif/);
 assert.equal(a.calls.some(c=>c.method==='submitResponses'),false);
 a.dom.window.close();
});

test('membre : un PDF bloqué par le navigateur reste ouvrable par lien et le verrouillage révoque le lien',()=>{
 const a=app('Public.html',{getPublicConfig:()=>({...structuredClone(config),events:[{...events[0],agenda:{available:true}}]})});
 const revoked=[];
 a.dom.window.open=()=>null;
 a.dom.window.URL.createObjectURL=()=> 'blob:https://preview.invalid/odj';
 a.dom.window.URL.revokeObjectURL=url=>revoked.push(url);
 a.doc.querySelector('[data-agenda-open="evt-1"]').click();a.flush();
 const link=a.doc.querySelector('#events a[href^="blob:"]');
 assert.ok(link);assert.equal(link.target,'_blank');assert.equal(link.rel,'noopener noreferrer');
 a.doc.getElementById('memberLogout').click();a.flush();
 assert.equal(link.isConnected,false);
 assert.deepEqual(revoked,['blob:https://preview.invalid/odj']);
 a.dom.window.close();
});
