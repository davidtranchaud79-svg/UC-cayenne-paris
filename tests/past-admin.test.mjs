import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM,VirtualConsole} from 'jsdom';

const read = name => readFileSync(new URL('../src/'+name+'.html',import.meta.url),'utf8');
// Isoler la navigation du bureau et ses contrôles d’accès du rendu partagé.
const page=read('Admin').replace(/<\?!= include\('([A-Za-z]+)'\); \?>/g,(_,name)=>
  read(name)+(name==='PastEventsJs'?'<script>Ui.pastEvents=window.installPast;</script>':''));
function setup(t,mode='manage',hash=''){
  const errors=[],calls=[],renders=[],widget={draft:false},clock=Date.UTC(2026,11,15,12);
  const event=(id,finished)=>({id,title:'Rencontre '+id,date:'2026-12-15',type:'Cours',finished,endsAt:finished?clock-500:clock+60000});
  const events=[event('A',true),event('B',true),event('C',false)];
  const config={activeYear:2026,eventTypes:[],eventTemplates:[],statuses:[],cayennes:[],urls:{}};
  const methods={
    getBootstrapConfig:()=>config,
    loginBureau:()=>({token:'TEST_TOKEN',personal:true,administrator:false,modules:{presences:mode}}),
    getDashboardData:year=>({year,kpis:{},events,calendar:events.map(e=>({...e,place:'Salle du cours'})),members:[],monthly:[],causes:[]}),
    getAttendance:eventId=>({eventId,canEdit:mode==='manage',members:[{name:'Alex Exemple',actual:'Non pointé'}]}),
    logoutAccess:()=>({})
  };
  const dom=new JSDOM(page,{url:'https://test.invalid/'+hash,runScripts:'dangerously',
    virtualConsole:new VirtualConsole().on('jsdomError',e=>errors.push(e.message)),
    beforeParse(w){
      w.HTMLElement.prototype.scrollIntoView=function(){};
      w.Date.now=()=>clock;
      w.confirm=()=>false;
      w.installPast=(root,options)=>{
        assert.equal(root.id,'bureauPastEvents');
        assert.equal(widget.options,undefined);
        widget.options=options;
        return {
          clear(){root.replaceChildren();widget.draft=false;},
          render(calendar,year){renders.push({calendar,year});root.textContent='Année '+year;},
          hasDraft:()=>widget.draft
        };
      };
      w.google={script:{get run(){
        let done=()=>{};
        const rpc=new Proxy({}, {get(_,key){
          if(key==='withSuccessHandler')return callback=>{done=callback;return rpc;};
          if(key==='withFailureHandler')return ()=>rpc;
          return (...args)=>{calls.push([key,...args]);done(methods[key](...args));};
        }});
        return rpc;
      }}};
    }});
  t.after(()=>{dom.window.close();assert.deepEqual(errors,[]);});
  const w=dom.window,q=selector=>w.document.querySelector(selector);
  q('#adminPin').value='TEST';
  q('#accessForm').dispatchEvent(new w.Event('submit',{cancelable:true}));
  const changeYear=value=>{
    q('#adminYear').value=String(value);
    q('#adminYear').dispatchEvent(new w.Event('change'));
  };
  return {w,q,widget,calls,renders,clock,changeYear};
}

test('Compagnons • seul le droit de lecture des présences ouvre les événements passés',t=>{
  const {q,widget,calls,renders}=setup(t,'','#past');
  assert.equal(q('[data-screen="past"]').hidden,true);
  assert.equal(q('[data-go="past"]').hidden,true);
  assert.equal(q('.screen.active').id,'screen-applications');
  assert.equal(renders.length,0);
  assert.equal(widget.options.canPublish(),false);
  widget.options.openAttendance('A');
  assert.equal(calls.some(([name])=>name==='getAttendance'||name==='getDashboardData'),false);
});
test('Compagnons • lien direct, consultation du bon pointage en lecture seule et fermeture de session',t=>{
  const {w,q,widget,calls,renders}=setup(t,'read','#past');
  assert.equal(q('.screen.active').id,'screen-past');
  assert.equal(q('[data-screen="past"]').getAttribute('aria-current'),'page');
  assert.equal(q('[data-screen="past"] .nav-full').textContent,'Événements passés');
  assert.equal(q('[data-screen="past"] .nav-short').textContent,'Passés');
  assert.equal(widget.options.role,'admin');
  assert.equal(widget.options.getToken(),'TEST_TOKEN');
  assert.equal(widget.options.canPublish(),false);
  assert.equal(renders.at(-1).calendar[0].place,'Salle du cours');
  widget.options.openAttendance('C');
  assert.equal(q('.screen.active').id,'screen-past');
  widget.options.openAttendance('B');
  assert.equal(w.location.hash,'#reports');
  assert.equal(q('#attendanceEvent').value,'B');
  assert.equal(q('#reportsPeriod [data-period="archives"]').getAttribute('aria-pressed'),'true');
  assert.equal(q('[data-attendance-index]').disabled,true);
  assert.deepEqual(calls.filter(([name])=>name==='getAttendance'),[['getAttendance','B','TEST_TOKEN']]);
  assert.match(q('[data-confidential-event]').textContent,/réponses annoncées/);
  widget.options.onExpired();
  assert.equal(q('#bureauPastEvents').textContent,'');
  assert.equal(widget.options.getToken(),'');
  assert.equal(q('.bureau-nav').hidden,true);
});
test('Compagnons • protéger le pointage avant d’ouvrir un autre rendez-vous et conserver la saisie du même événement',t=>{
  const {w,q,widget,calls}=setup(t);
  q('[data-screen="past"]').click();
  assert.equal(w.location.hash,'#past');
  assert.equal(widget.options.canPublish(),true);
  widget.options.openAttendance('A');
  q('[data-attendance-index]').value='Présent';
  q('[data-screen="past"]').click();
  widget.options.openAttendance('B');
  assert.equal(w.location.hash,'#past');
  widget.options.openAttendance('A');
  assert.equal(w.location.hash,'#reports');
  assert.equal(q('[data-attendance-index]').value,'Présent');
  assert.equal(calls.filter(([name])=>name==='getAttendance').length,1);
  q('[data-go="past"]').click();
  w.confirm=()=>true;
  widget.options.openAttendance('B');
  assert.equal(q('#attendanceEvent').value,'B');
  assert.equal(q('[data-attendance-index]').value,'Non pointé');
  assert.equal(calls.some(([name])=>name==='saveAttendance'),false);
});
test('Compagnons • fin en direct, changement d’année et révocation des droits',t=>{
  const {w,q,widget,renders,clock,changeYear}=setup(t);
  q('[data-screen="past"]').click();
  const before=renders.length;
  w.Date.now=()=>clock+61000;
  w.document.dispatchEvent(new w.Event('visibilitychange'));
  assert.ok(renders.length>before);
  widget.options.openAttendance('C');
  assert.equal(q('#attendanceEvent').value,'C');
  q('[data-screen="past"]').click();
  widget.draft=true;
  w.applyBureauPermissions();
  assert.equal(widget.draft,true);
  changeYear(2025);
  assert.equal(q('#adminYear').value,'2026');
  assert.equal(widget.draft,true);
  w.confirm=()=>true;
  changeYear(2025);
  assert.equal(widget.draft,false);
  assert.equal(renders.at(-1).year,2025);
  w.eval("state.bureauAuth.modules.presences='';applyBureauPermissions()");
  assert.equal(q('[data-screen="past"]').hidden,true);
  assert.equal(q('#bureauPastEvents').textContent,'');
});
