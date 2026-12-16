import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {JSDOM, VirtualConsole} from 'jsdom';

const read = file=>readFileSync(new URL('../src/'+file,import.meta.url),'utf8');

function pageHTML(role) {
  let file;
  const template={evaluate(){return this;},addMetaTag(){return this;},setTitle(){return this;},setXFrameOptionsMode(){return this;}};
  const server=vm.createContext({HtmlService:{createTemplateFromFile:name=>{file=name;return template;},XFrameOptionsMode:{ALLOWALL:'all'}}});
  vm.runInContext(read('Code.gs'),server);
  const parameter={vue:'passes',page:role==='youth'?'jeunes':role};
  server.doGet({parameter});
  return read(file+'.html').replace(/<\?!= include\('([A-Za-z]+)'\); \?>/g,(_,name)=>read(name+'.html'))
    .replace(/<\?= (\w+) \?>/g,(_,key)=>template[key]);
}

function setup(t,role,edit=true) {
  const events=[
    {id:'one',type:'Cours',date:'2026-03-19',place:'Musée',title:'Atelier',finished:true},
    {id:'two',type:'Rencontre',date:'2026-05-04',start:'19:00',end:'21:00',place:'Paris',title:'Accueil du printemps',finished:true},
    {id:'three',date:'2026-06-05',title:'Rencontre de juin',finished:false}
  ];
  const dashboard={year:2026,kpis:{},events,calendar:events,members:[],monthly:[],causes:[]};
  const config={activeYear:2026,eventTypes:[],eventTemplates:[],statuses:[],cayennes:[],urls:{},profile:{statut:'Aspirant'},archivedEvents:events.slice(0,2),events:events.slice(2)};
  const calls=[],pending=[],errors=[],saved=[],confirm=[];
  const data={groups:{present:['Laurent Exemple','<b>Camille</b>'],excused:['Luc Essai'],absent:[],unmarked:['Ali Test']},summary:'Premier bilan',revision:'a',canPublish:edit};
  const methods={
    getBootstrapConfig:()=>config,getPublicConfig:()=>config,getAgapesForMember:()=>[],
    loginBureau:()=>({token:'TEST',personal:true,administrator:false,modules:{presences:edit?'manage':'read'}}),
    loginYouthBureau:()=>({token:'TEST',shared:false,rights:edit?['attendance','documents']:['attendance']}),
    getDashboardData:()=>dashboard,getYouthDashboardData:()=>dashboard,logoutAccess:()=>({}),
    getAttendance:eventId=>({eventId,members:[],canEdit:edit}),getYouthAttendance:eventId=>({eventId,members:[],canEdit:true}),
    getMemberPastEvent:eventId=>({eventId,present:['Laurent Exemple'],summary:data.summary})
  };
  const dom=new JSDOM(pageHTML(role),{url:'https://test.invalid/',runScripts:'dangerously',
    virtualConsole:new VirtualConsole().on('jsdomError',e=>errors.push(e.message)),
    beforeParse(w){
      w.HTMLElement.prototype.scrollIntoView=function(){};
      w.confirm=()=>confirm.shift()===true;
      if(role==='public')w.sessionStorage.setItem('uc.member.session','TEST');
      w.google={script:{get run(){
        let done=()=>{},fail=()=>{};
        const rpc=new Proxy({}, {get(_,key){
          if(key==='withSuccessHandler')return callback=>{done=callback;return rpc;};
          if(key==='withFailureHandler')return callback=>{fail=callback;return rpc;};
          return (...args)=>{
            calls.push([key,...args]);
            if(key==='getBureauPastEvent')pending.push({args,fail,finish:()=>done({eventId:args[0],...data})});
            else if(key==='savePastEventSummary')saved.push({args,done,fail});
            else done(methods[key](...args));
          };
        }});
        return rpc;
      }}};
    }
  });
  const w=dom.window,q=sel=>w.document.querySelector(sel);
  t.after(()=>{w.close();assert.deepEqual(errors,[]);});
  if(role!=='public'){
    q(role==='admin'?'#adminPin':'#youthPin').value='TEST';
    q(role==='admin'?'#accessForm':'#youthAccessForm').dispatchEvent(new w.Event('submit',{cancelable:true}));
  }
  const input=(sel,value)=>{const el=q(sel);el.value=value;el.dispatchEvent(new w.Event('input',{bubbles:true}));};
  return {w,q,data,calls,pending,saved,confirm,input};
}

test('Le raccourci des membres ouvre les événements passés après connexion',t=>{
  const {q}=setup(t,'public');
  assert.equal(q('#memberTabPast').getAttribute('aria-selected'),'true');
  q('[data-past-event="two"]').click();
  assert.match(q('#memberArchiveList').textContent,/Premier bilan.*Laurent Exemple/);
  assert.doesNotMatch(q('#memberArchiveList').textContent,/Luc Essai|Ali Test/);
});

for (const role of ['admin','youth']) {
  test(role+' • lien direct, recherche, présences réelles, copie et pointage associé',t=>{
    const {q,pending,calls,input}=setup(t,role);
    const panel=q(role==='admin'?'#screen-past':'#youthPastScreen');
    assert.ok(panel.classList.contains('active'));
    assert.equal(panel.querySelectorAll('.past-card').length,2);
    assert.equal(q('.past-heading h3').textContent,'Accueil du printemps');
    assert.equal(pending.length,0);
    input('.past-tools input','musee');
    assert.equal(q('.past-card:not([hidden]) h3').textContent,'Atelier');
    input('.past-tools input','');
    q('[data-past-open]').click();
    assert.deepEqual(pending[0].args,['two',role,'TEST']);
    pending.shift().finish();
    assert.equal(q('.past-names li').textContent,'Laurent Exemple');
    assert.equal(q('.past-names b'),null);
    assert.equal(q('.past-text').textContent,'Premier bilan');
    q('[data-past-copy]').click();
    const text=q('.past-fallback').value;
    assert.match(text,/Accueil du printemps.*19:00 – 21:00.*Présents pointés \(2\).*Laurent Exemple.*Excusés \(1\).*Non pointés \(1\).*Premier bilan/s);
    q('[data-past-attendance]').click();
    assert.equal(q(role==='admin'?'#attendanceEvent':'#youthAttendanceEvent').value,'two');
    assert.ok(calls.some(([key,id])=>key===(role==='admin'?'getAttendance':'getYouthAttendance')&&id==='two'));
  });
  test(role+' • l’éditeur exige une confirmation et préserve le brouillon en cas de conflit',t=>{
    const {q,pending,saved,confirm,input}=setup(t,role);
    q('[data-past-open]').click();pending.shift().finish();
    q('.past-editor summary').click();input('.past-editor textarea','Résumé pour tous');
    q('[data-past-publish]').click();
    assert.equal(saved.length,0);
    q('[data-past-open]').click();
    assert.equal(q('.past-editor textarea').value,'Résumé pour tous');
    confirm.push(true);q('[data-past-publish]').click();
    assert.equal(saved.length,1);
    assert.deepEqual(structuredClone(saved[0].args),[{eventId:'two',summary:'Résumé pour tous',revision:'a'},role,'TEST']);
    saved.shift().fail(new Error('Conflit'));
    assert.equal(q('.past-editor textarea').value,'Résumé pour tous');
    assert.ok(!q('[data-past-publish]').disabled);
    confirm.push(true);q('[data-past-publish]').click();
    saved.shift().done({eventId:'two',summary:'Résumé pour tous',revision:'b'});
    assert.equal(q('.past-text').textContent,'Résumé pour tous');
    confirm.push(true);q('[data-past-remove]').click();
    assert.equal(saved[0].args[0].revision,'b');assert.equal(saved[0].args[0].summary,'');
    saved.shift().done({eventId:'two',summary:'',revision:'c'});
    assert.equal(q('.past-text').textContent,'Aucun résumé publié.');
  });
  test(role+' • pas d’édition en lecture seule ni d’affichage de réponse tardive',t=>{
    const {q,pending}=setup(t,role,false);
    q('[data-past-open]').click();
    q('.past-card[data-id="one"] [data-past-open]').click();
    pending.shift().finish();assert.equal(q('.past-text'),null);
    pending.shift().finish();assert.ok(q('.past-text'));assert.equal(q('.past-editor'),null);
    q('[data-past-open]').click();
    q(role==='admin'?'#lockSession':'#youthLogout').click();
    pending.shift().finish();assert.equal(q('.past-list'),null);
  });
}
