import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM, VirtualConsole} from 'jsdom';

const read=name=>readFileSync(new URL('../src/'+name+'.html',import.meta.url),'utf8');
// Isoler les droits et la navigation de la page, sans appels aux fiches du vrai composant.
const html=read('Youth').replace(/<\?!= include\('([A-Za-z]+)'\); \?>/g,(_,name)=>
  read(name)+(name==='PastEventsJs'?'<script>Ui.pastEvents=window.mountPast;</script>':''));
function fixture(t,rights=['attendance','documents']){
  const calendar=[
    {id:'old',title:'Atelier',date:'2026-03-13',finished:true},
    {id:'other',title:'Cours de dessin',date:'2026-03-14',finished:true},
    {id:'next',title:'Cours du jour',date:'2026-03-15',finished:false,endsAt:5000}
  ];
  const state={rights,calendar,marked:[],renders:[],draft:false,errors:[],clock:1000,confirm:[],mounts:0};
  const virtualConsole=new VirtualConsole();
  virtualConsole.on('jsdomError',e=>state.errors.push(e.message));
  const dom=new JSDOM(html,{url:'https://test.invalid/',runScripts:'dangerously',virtualConsole,beforeParse(w){
    w.HTMLElement.prototype.scrollIntoView=function(){};
    w.confirm=message=>{state.confirm.push(message);return !!state.accept;};
    w.Date.now=()=>state.clock;
    w.setTimeout=fn=>{state.timer=fn;return 101;};w.clearTimeout=()=>{};
    w.mountPast=(root,options)=>{
      state.mounts++;state.options=options;
      return {
        render(events,year){state.renders.push({events,year});root.textContent='Exemple privé';},
        clear(){root.replaceChildren();state.draft=false;},
        hasDraft(){return state.draft;}
      };
    };
    w.google={script:{get run(){
      let success;
      return {
        withSuccessHandler(fn){success=fn;return this;},withFailureHandler(){return this;},
        loginYouthBureau(){success({token:'TEST',rights,shared:false});},
        getYouthDashboardData(year){
          const data={year:Number(year||2026),calendar,events:calendar.map(e=>({...e})),youthRights:state.rights};
          if(state.hold)state.resume=()=>success(data);else success(data);
        },
        getYouthAttendance(eventId,token){
          state.marked.push([eventId,token]);
          success({eventId,members:[{key:'test',name:'Camille Exemple',actual:'Non pointé'}]});
        },logoutAccess(){}
      };
    }}};
  }});
  t.after(()=>{dom.window.close();assert.deepEqual(state.errors,[]);});
  const doc=dom.window.document;
  const get=id=>doc.getElementById(id);
  const tab=doc.querySelector('[data-youth-screen="past"]');
  const login=()=>get('youthAccessForm').dispatchEvent(new dom.window.Event('submit',{cancelable:true}));
  const change=(id,value)=>{get(id).value=value;get(id).dispatchEvent(new dom.window.Event('change'));};
  return {state,doc,get,tab,login,change};
}

test('Jeunes · accès aux événements passés réservé au pointage, publication soumise au droit documents',t=>{
  const {state,get,tab,login}=fixture(t,['documents']);
  assert.ok(tab.hidden);
  login();tab.click();
  assert.ok(tab.hidden&&get('youthPastScreen').hidden);
  assert.equal(state.renders.length,0);
  assert.ok(!state.options.canPublish());
  state.options.openAttendance('old');
  assert.equal(state.marked.length,0);
  state.rights=['attendance'];get('youthRefresh').click();
  assert.ok(!tab.hidden);tab.click();
  assert.equal(state.options.role,'youth');assert.equal(state.options.getToken(),'TEST');
  assert.ok(!state.options.canPublish());
  assert.equal(tab.getAttribute('aria-current'),'page');
  assert.equal(get('youthScreenTitle').textContent,'Événements passés');
  assert.ok(!get('youthPastScreen').hidden);
  assert.equal(state.renders.at(-1).events,state.calendar);
  state.rights=['attendance','documents'];get('youthRefresh').click();
  assert.ok(state.options.canPublish());assert.equal(state.mounts,1);
  state.rights=['documents'];get('youthRefresh').click();
  assert.ok(tab.hidden&&get('youthPastScreen').hidden&&!get('youthOverviewScreen').hidden);
  assert.equal(get('youthPastEvents').textContent,'');
  state.options.openAttendance('old');assert.equal(state.marked.length,0);
});

test('Jeunes · le raccourci de pointage sélectionne la bonne archive et respecte la saisie en cours',t=>{
  const {state,doc,get,tab,login,change}=fixture(t);
  login();tab.click();
  const open=state.options.openAttendance;
  open('next');open('unknown');assert.deepEqual(state.marked,[]);
  open('old');
  assert.equal(get('youthAttendanceScope').value,'archive');
  assert.equal(get('youthAttendanceEvent').value,'old');
  assert.ok(!get('youthAttendanceScreen').hidden);
  assert.deepEqual(state.marked,[['old','TEST']]);
  const field=doc.querySelector('[data-youth-attendance-index]');field.value='Présent';
  tab.click();open('old');
  assert.equal(state.confirm.length,0);assert.equal(state.marked.length,1);
  assert.equal(doc.querySelector('[data-youth-attendance-index]'),field);
  tab.click();open('other');
  assert.equal(state.confirm.length,1);assert.equal(get('youthAttendanceEvent').value,'old');
  assert.equal(field.value,'Présent');assert.ok(!get('youthPastScreen').hidden);
  change('youthYear','2025');assert.equal(get('youthYear').value,'2026');
  state.accept=true;open('other');
  assert.equal(get('youthAttendanceEvent').value,'other');
  assert.deepEqual(state.marked,[['old','TEST'],['other','TEST']]);
});

test('Jeunes · la session expirée dans une fiche masque les archives et purge la liste',t=>{
  const {state,get,tab,login}=fixture(t);
  login();tab.click();
  assert.ok(get('youthPastEvents').textContent);
  state.options.onExpired();
  assert.ok(tab.hidden&&get('youthPastScreen').hidden&&get('youthSpace').hidden);
  assert.equal(get('youthPastEvents').textContent,'');
  assert.equal(state.options.getToken(),'');
});

test('Jeunes · mise à jour à la fin, protection du résumé et purge des anciennes données',t=>{
  const {state,tab,get,login,change}=fixture(t);
  login();
  assert.equal(state.renders.length,1);
  tab.click();assert.equal(state.renders.length,2);
  state.clock=5000;state.timer();assert.equal(state.renders.length,3);
  state.draft=true;change('youthYear','2025');
  assert.match(state.confirm[0],/résumé/);assert.equal(get('youthYear').value,'2026');
  assert.ok(state.draft);
  state.accept=true;state.hold=true;change('youthYear','2025');
  assert.equal(get('youthPastEvents').textContent,'');
  tab.click();state.options.openAttendance('old');assert.equal(state.marked.length,0);
  state.resume();assert.equal(state.renders.at(-1).year,2025);
  state.options.openAttendance('next');assert.equal(get('youthAttendanceEvent').value,'next');
  get('youthRefresh').click();get('youthLogout').click();state.resume();
  assert.ok(tab.hidden&&get('youthPastScreen').hidden);
  assert.equal(get('youthPastEvents').textContent,'');
  assert.equal(state.options.getToken(),'');assert.ok(!state.options.canPublish());
});
