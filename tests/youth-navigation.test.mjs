import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const read = name => readFileSync(new URL('../src/'+name+'.html',import.meta.url),'utf8');
const html = read('Youth').replace(/<\?!= include\('([A-Za-z]+)'\); \?>/g,(_,name)=>read(name));
function youthPage(rights,requests=[],options={}){
  const calendar=[{id:'one',title:'Cours de dessin',date:'15/12/2026',type:'Cours',agenda:{eligible:true,available:true},report:{eligible:true,available:true}}];
  const dom=new JSDOM(html,{url:'https://example.test/',runScripts:'dangerously',beforeParse(win){
    win.HTMLElement.prototype.scrollIntoView=function(){};
    win.google={script:{get run(){
      let success,failure;
      return {
        withSuccessHandler(fn){success=fn;return this;},
        withFailureHandler(fn){failure=fn;return this;},
        getYouthAgendaPdf(id,token){requests.push({kind:'agenda',id,token,success,failure});},
        getYouthReportPdf(id,token){requests.push({kind:'report',id,token,success,failure});},
        getYouthAttendance(eventId,token){
          requests.push({kind:'pointage',eventId,token});
          success({eventId,canEdit:true,members:[{key:'one',name:'Alex',statut:'Aspirant',actual:'Non pointé'}]});
        },
        listYouthMemberAccess(){success([]);},
        loginYouthBureau(){success({token:'TEST',rights,shared:options.shared===true});},
        createYouthEvent(payload,token){requests.push({kind:'create',payload,token,success,failure});},
        updateYouthEvent(payload,token){requests.push({kind:'update',payload,token,success,failure});},
        getYouthDashboardData(year,token){
          if(options.onDashboard)return options.onDashboard({year,token,success,failure});
          const data={year:2026,calendar,events:calendar,eventTypes:['Cours'],...options.dashboard};
          if(options.pending)options.pending.push(()=>success(data));
          else success(data);
        },
        logoutAccess(){}
      };
    }}};
  }});
  const doc=dom.window.document;
  const byId=id=>doc.getElementById(id);
  const login=()=>{
    byId('youthPin').value='TEST';
    byId('youthAccessForm').dispatchEvent(new dom.window.Event('submit',{cancelable:true}));
  };
  return {dom,doc,byId,login};
}

test('Jeunes — le lien annuel ouvre le calendrier demandé, le lien ordinaire conserve la vue d’ensemble',t=>{
  for(const year of ['2027','']){
    const calls=[];
    const a=youthPage(['events'],[],{onDashboard:request=>calls.push(request)});
    t.after(()=>a.dom.window.close());
    if(year)a.doc.body.dataset.youthYear=year;
    a.login();
    assert.deepEqual(calls.map(request=>String(request.year)),[year]);
    const calendar=[{id:'one',title:'Atelier fictif',date:'05/01/'+(year||'2026'),type:'Cours',finished:false}];
    calls[0].success({year:Number(year||2026),calendar,events:calendar,eventTypes:['Cours']});
    assert.equal(a.byId('youthOverviewScreen').hidden,Boolean(year));
    assert.equal(a.byId('youthEventsScreen').hidden,!year);
    if(year){
      assert.equal(a.byId('youthYear').value,year);
      assert.equal(a.doc.activeElement.id,'youthCalendar');
      assert.match(a.byId('youthEvents').textContent,/Atelier fictif/);
    }
  }
});

test('Jeunes — Tout voir ouvre le calendrier entier et préserve le brouillon',t=>{
  const {dom,byId,doc,login}=youthPage(['events']);
  t.after(()=>dom.window.close());
  login();
  doc.querySelector('#youthPreparePanel button').click();
  byId('youthEventTitle').value='Brouillon';
  byId('youthEventSearch').value='introuvable';
  byId('youthEventSearch').dispatchEvent(new dom.window.Event('input'));
  doc.querySelector('[data-youth-screen="overview"]').click();
  byId('youthShowCalendar').click();
  assert.equal(doc.activeElement.id,'youthCalendar');
  assert.equal(byId('youthEventsScreen').hidden,false);
  assert.match(byId('youthEvents').textContent,/Cours de dessin/);
  assert.equal(byId('youthEventTitle').value,'Brouillon');
  byId('newYouthEvent').click();
  assert.equal(byId('youthEventTitle').value,'');
});

test('Jeunes — les commandes suivent la session et les droits de création',t=>{
  const {dom,byId,doc,login}=youthPage(['attendance']);
  t.after(()=>dom.window.close());
  for(const id of ['newYouthEvent','youthRefresh'])assert.equal(byId(id).hidden,true);
  assert.equal(doc.querySelector('.youth-nav').hidden,true);
  login();
  assert.equal(doc.querySelector('.youth-nav').hidden,false);
  assert.equal(byId('youthRefresh').hidden,false);
  assert.equal(byId('youthPreparePanel').hidden,true);
  assert.equal(byId('newYouthEvent').hidden,true);
  byId('youthShowCalendar').click();
  assert.equal(doc.activeElement.id,'youthCalendar');
  assert.equal(byId('youthEventForm').hidden,true);
  assert.equal(doc.querySelector('[data-youth-event-edit]').hidden,true);
  assert.equal(byId('youthCashActions').hidden,true);
  assert.equal(doc.querySelector('#youthCashActions a[href]'),null);
  byId('youthLogout').click();
  assert.equal(doc.querySelector('.youth-nav').hidden,true);
  assert.equal(byId('youthRefresh').hidden,true);
});

test('Jeunes — PDF accessibles sans fenêtre et liens révoqués au verrouillage',t=>{
  const requests=[],revoked=[];
  const {dom,doc,byId,login}=youthPage(['documents'],requests);
  t.after(()=>dom.window.close());
  dom.window.open=()=>null;
  dom.window.URL.createObjectURL=()=>('blob:document-'+requests.length);
  dom.window.URL.revokeObjectURL=url=>revoked.push(url);
  login();byId('youthShowCalendar').click();
  for(const kind of ['agenda','report']){
    const button=doc.querySelector('[data-youth-doc-open="'+kind+'"]');
    button.click();button.click();
    assert.equal(button.disabled,true);
    const request=requests.at(-1);
    assert.deepEqual([request.kind,request.id,request.token],[kind,'one','TEST']);
    request.success({data:'JVBERg=='});
    const link=doc.activeElement;
    assert.equal(link.tagName,'A');
    assert.equal(link.href,'blob:document-'+requests.length);
    assert.equal(link.target,'_blank');
    assert.equal(link.rel,'noopener noreferrer');
    assert.match(link.textContent,kind==='agenda'?/ordre du jour PDF/:/compte rendu PDF/);
  }
  assert.equal(requests.length,2);
  byId('youthLogout').click();
  assert.deepEqual(revoked,['blob:document-1','blob:document-2']);
  assert.equal(doc.querySelector('#youthEvents a'),null);
});

test('Jeunes — le chargement PDF est annulé à la déconnexion',t=>{
  const requests=[];
  const {dom,doc,byId,login}=youthPage(['documents'],requests);
  t.after(()=>dom.window.close());
  const popup={location:{},close(){this.closed=true;}};
  dom.window.open=()=>popup;
  let created=0;
  dom.window.URL.createObjectURL=()=>{created++;return 'blob:test';};
  login();byId('youthShowCalendar').click();
  doc.querySelector('[data-youth-doc-open="report"]').click();
  byId('youthLogout').click();
  assert.equal(popup.closed,true);
  login();
  requests[0].success({data:'JVBERg=='});
  assert.equal(created,0);
  assert.equal(doc.querySelector('#youthEvents a'),null);
});

test('Caisse jeunes — les deux liens directs suivent les droits et disparaissent au verrouillage',t=>{
  const base='https://script.google.com/macros/s/TEST-CASH/exec?page=';
  const youthCashLinks={mouvements:base+'mouvements',comptage:base+'comptage'};
  const options={dashboard:{youthRights:['caisse_jeunes'],youthCashLinks}};
  const {dom,byId,doc,login}=youthPage(['caisse_jeunes'],[],options);
  t.after(()=>dom.window.close());
  const links=()=>Array.from(doc.querySelectorAll('#youthCashActions a[href]'),link=>link.href);
  assert.deepEqual(links(),[]);
  login();
  assert.equal(byId('youthCashActions').hidden,false);
  assert.deepEqual(links(),Object.values(youthCashLinks));
  assert.equal(byId('youthPreparePanel').hidden,true);
  assert.equal(byId('youthImportShortcut').hidden,true);
  for(const a of doc.querySelectorAll('#youthCashActions a')){
    assert.equal(a.target,'_blank');assert.match(a.rel,/noreferrer/);
  }
  options.dashboard={youthRights:[]};byId('youthRefresh').click();
  assert.equal(byId('youthCashActions').hidden,true);assert.deepEqual(links(),[]);
  options.dashboard={youthRights:['caisse_jeunes'],youthCashLinks};byId('youthRefresh').click();
  assert.deepEqual(links(),Object.values(youthCashLinks));
  byId('youthLogout').click();
  assert.equal(byId('youthCashActions').hidden,true);assert.deepEqual(links(),[]);
});

test('Caisse jeunes — ni le code commun ni un retour ancien ne font apparaître les boutons',t=>{
  const youthCashLinks={mouvements:'https://example.test/mouvements',comptage:'https://example.test/comptage'};
  const dashboard={youthRights:['caisse_jeunes'],youthCashLinks};
  const common=youthPage(['caisse_jeunes'],[],{shared:true,dashboard});
  t.after(()=>common.dom.window.close());
  common.login();assert.equal(common.byId('youthSpace').hidden,false);assert.equal(common.byId('youthCashActions').hidden,true);
  assert.equal(common.doc.querySelector('#youthCashActions a[href]'),null);
  const options={dashboard,pending:[]};
  const {dom,doc,login,byId}=youthPage(['caisse_jeunes'],[],options);
  t.after(()=>dom.window.close());
  login();options.dashboard={youthRights:[]};
  dom.window.loadYouthDashboard();
  options.pending[1]();options.pending[0]();
  assert.equal(byId('youthCashActions').hidden,true);
  assert.equal(doc.querySelector('#youthCashActions a[href]'),null);
});

function chooseYouth(a,id,value){
  const element=a.byId(id);element.value=value;
  element.dispatchEvent(new a.dom.window.Event('change',{bubbles:true}));
}

function youthSavePage(t){
  const requests=[],refreshes=[],options={};
  const a=youthPage(['events','attendance'],requests,options);
  t.after(()=>a.dom.window.close());
  a.login();
  assert.equal(a.byId('youthYear').value,'2026');
  options.onDashboard=request=>refreshes.push(request);
  function submit(kind){
    a.byId('youthEventDate').value='2027-01-05';
    a.byId('youthEventTitle').value='Atelier fictif';
    a.byId('youthEventType').value='Cours';
    a.byId('youthEventForm').dispatchEvent(new a.dom.window.Event('submit',{cancelable:true}));
    const saved=requests.at(-1);
    assert.equal(saved.kind,kind);
    assert.equal(saved.token,'TEST');
    assert.equal(saved.payload.date,'2027-01-05');
    const event={id:saved.payload.id||'two',year:2027,date:'05/01/2027',title:saved.payload.title,type:'Cours'};
    saved.success(kind==='create'?{ok:true,event,message:'Événement créé.'}:{ok:true,message:'Événement mis à jour.'});
    return event;
  }
  function complete(event){
    assert.equal(refreshes.length,1);
    assert.equal(String(refreshes[0].year),'2027');
    assert.equal(refreshes[0].token,'TEST');
    const calendar=[{...event,id:'another',title:'Autre cours'},event];
    refreshes[0].success({year:2027,calendar,events:calendar,eventTypes:['Cours']});
    assert.equal(a.byId('youthYear').value,'2027');
    assert.equal(a.byId('youthEventsScreen').hidden,false);
    const card=a.doc.activeElement;
    assert.ok(card.matches('article.calendar-card'));
    assert.equal(card.querySelector('[data-youth-event-edit]').dataset.youthEventEdit,event.id);
    assert.match(card.textContent,/Atelier fictif/);
  }
  return {...a,requests,refreshes,submit,complete};
}

test('Jeunes — une création en 2027 depuis 2026 ouvre la carte enregistrée et réinitialise les filtres',t=>{
  const a=youthSavePage(t);
  a.byId('newYouthEvent').click();
  chooseYouth(a,'youthCalendarScope','archive');
  a.byId('youthEventSearch').value='introuvable';
  a.byId('youthEventSearch').dispatchEvent(new a.dom.window.Event('input'));
  const event=a.submit('create');
  a.complete({...event,finished:false});
  assert.equal(a.byId('youthEventSearch').value,'');
  assert.equal(a.byId('youthCalendarScope').value,'current');
});

test('Jeunes — une modification sans événement renvoyé utilise la date saisie, puis le classement du serveur',t=>{
  const a=youthSavePage(t);
  a.byId('youthShowCalendar').click();
  a.doc.querySelector('[data-youth-event-edit="one"]').click();
  const event=a.submit('update');
  assert.equal(event.id,'one');
  a.complete({...event,finished:true});
  assert.equal(a.byId('youthCalendarScope').value,'archive');
});

test('Jeunes — une création dans une autre année préserve le pointage non enregistré et indique l’année à ouvrir',t=>{
  const a=youthSavePage(t);
  chooseYouth(a,'youthAttendanceEvent','one');
  a.byId('loadYouthAttendance').click();
  const actual=a.doc.querySelector('[data-youth-attendance-index]');
  actual.value='Présent';
  a.dom.window.confirm=()=>false;
  a.byId('newYouthEvent').click();
  a.submit('create');
  for(const request of a.refreshes){
    assert.equal(String(request.year),'2026');
    const calendar=[{id:'one',title:'Cours de dessin',date:'15/12/2026',type:'Cours'}];
    request.success({year:2026,calendar,events:calendar,eventTypes:['Cours']});
  }
  assert.equal(a.byId('youthYear').value,'2026');
  assert.equal(a.byId('youthAttendanceEvent').value,'one');
  assert.equal(a.doc.querySelector('[data-youth-attendance-index]'),actual);
  assert.equal(actual.value,'Présent');
  assert.equal(a.byId('youthNotice').hidden,false);
  assert.match(a.byId('youthNotice').textContent,/2027/);
});

test('Jeunes — un échec du rafraîchissement après création prévient de la sauvegarde et évite une nouvelle saisie',t=>{
  const a=youthSavePage(t);
  a.byId('newYouthEvent').click();
  a.submit('create');
  a.refreshes[0].failure(new Error('Réseau indisponible'));
  assert.equal(a.byId('youthNotice').hidden,false);
  assert.match(a.byId('youthNotice').textContent,/enregistr|créé/i);
  assert.match(a.byId('youthNotice').textContent,/2027/);
  assert.equal(a.requests.filter(r=>r.kind==='create').length,1);
  assert.equal(a.byId('youthEventTitle').value,'');
  assert.equal(a.byId('youthRefresh').disabled,false);
});

test('Jeunes — une session expirée pendant la relecture du calendrier ferme l’espace et refuse une réponse tardive',t=>{
  const a=youthSavePage(t);
  a.byId('newYouthEvent').click();
  const event=a.submit('create');
  a.refreshes[0].failure(new Error('SESSION_EXPIRED'));
  a.refreshes[0].success({year:2027,calendar:[event],events:[event],eventTypes:['Cours']});
  assert.equal(a.byId('youthSpace').hidden,true);
  assert.equal(a.byId('youthLogin').hidden,false);
  assert.equal(a.byId('youthEvents').textContent,'');
});

test('Archives jeunes — agenda, relances et pointage actifs par défaut, bilan annuel inchangé',t=>{
  const old={id:'old',title:'Cours terminé',date:'02/01/2026',finished:true,endsAt:null,agenda:{eligible:true},report:{eligible:true,available:true}};
  const current={id:'new',title:'Cours actif',date:'03/01/2026',finished:false,endsAt:null};
  const dashboard={
    events:[{...old},{...current}],calendar:[old,current],kpis:{events:2,presents:23},
    attendance:{total:{present:17}},followUps:[old,current].map(e=>({eventId:e.id,title:e.title,noResponse:1}))
  };
  const requests=[],a=youthPage(['attendance','documents'],requests,{dashboard});
  t.after(()=>a.dom.window.close());a.login();
  for(const id of ['youthDashboardEvents','youthFollowUps','youthEvents','youthAttendanceEvent']){
    assert.match(a.byId(id).textContent,/Cours actif/);
    assert.doesNotMatch(a.byId(id).textContent,/Cours terminé/);
  }
  assert.match(a.byId('youthOverviewKpis').textContent,/Événements2.*Présences annoncées23/);
  const balance=a.byId('youthAttendanceSummary').textContent;
  assert.match(balance,/17 présents/);
  a.byId('youthShowCalendar').click();
  chooseYouth(a,'youthCalendarScope','archive');
  assert.match(a.byId('youthEvents').textContent,/Cours terminé/);
  assert.doesNotMatch(a.byId('youthEvents').textContent,/Cours actif/);
  assert.equal(a.doc.querySelector('[data-youth-event-delete="old"]').hidden,true);
  assert.equal(a.doc.querySelector('[data-youth-doc-upload="report"]').hidden,false);
  a.dom.window.open=()=>null;
  a.doc.querySelector('[data-youth-doc-open="report"]').click();
  assert.equal(requests[0].id,'old');
  assert.equal(a.byId('youthAttendanceScope').value,'current');
  chooseYouth(a,'youthAttendanceScope','archive');
  assert.equal(a.byId('youthAttendanceEvent').options[1].value,'old');
  chooseYouth(a,'youthAttendanceEvent','old');a.byId('loadYouthAttendance').click();
  assert.equal(requests[1].eventId,'old');
  assert.equal(a.byId('saveYouthAttendance').disabled,false);
  assert.equal(a.byId('youthAttendanceSummary').textContent,balance);
  a.byId('youthLogout').click();
  for(const id of ['youthCalendarScope','youthAttendanceScope'])assert.equal(a.byId(id).value,'current');
});

test('Archives jeunes — passage à l’heure de fin sans effacer le brouillon ou le pointage',t=>{
  let now=1000;
  const event={id:'one',title:'Dessin',date:'18/12/2026',finished:false,endsAt:2000,report:{eligible:true}};
  const dashboard={events:[{...event}],calendar:[event]};
  const a=youthPage(['events','attendance'],[],{dashboard});
  t.after(()=>a.dom.window.close());
  let pending=null;
  a.dom.window.Date.now=()=>now;
  a.dom.window.setTimeout=(callback,delay)=>{pending={callback,delay};return 1;};
  a.dom.window.clearTimeout=()=>{pending=null;};
  a.login();
  assert.equal(pending.delay,1000);
  a.byId('youthEventTitle').value='Brouillon à préserver';
  chooseYouth(a,'youthAttendanceEvent','one');a.byId('loadYouthAttendance').click();
  const actual=a.doc.querySelector('[data-youth-attendance-index]');
  actual.value='Présent';
  now=2000;pending.callback();
  assert.equal(pending,null);
  assert.doesNotMatch(a.byId('youthDashboardEvents').textContent,/Dessin/);
  assert.doesNotMatch(a.byId('youthEvents').textContent,/Dessin/);
  assert.equal(a.byId('youthAttendanceScope').value,'archive');
  assert.equal(a.byId('youthAttendanceEvent').value,'one');
  a.dom.window.confirm=()=>false;
  chooseYouth(a,'youthAttendanceScope','current');
  assert.equal(a.byId('youthAttendanceScope').value,'archive');
  assert.equal(a.doc.querySelector('[data-youth-attendance-index]'),actual);
  assert.equal(actual.value,'Présent');
  assert.equal(a.byId('youthEventTitle').value,'Brouillon à préserver');
  chooseYouth(a,'youthCalendarScope','archive');
  assert.match(a.byId('youthEvents').textContent,/Dessin/);
  assert.equal(a.doc.querySelector('[data-youth-doc-upload="report"]').hidden,true);
});

test('Archives jeunes — une fin différée est annulée au verrouillage',t=>{
  const event={id:'one',title:'Événement privé',date:'10/12/2026',finished:false,endsAt:Date.now()+86400000};
  const a=youthPage(['attendance'],[],{dashboard:{calendar:[event],events:[event]}});
  t.after(()=>a.dom.window.close());
  let callback,cancelled=false;
  a.dom.window.setTimeout=fn=>{callback=fn;return 5;};
  a.dom.window.clearTimeout=id=>{if(id===5)cancelled=true;};
  a.login();a.byId('youthLogout').click();
  assert.equal(cancelled,true);callback();
  for(const id of ['youthEvents','youthAttendanceEvent','youthDashboardEvents'])assert.equal(a.byId(id).textContent,'');
});

test('Jeunes — une fiche pas encore visible après relecture ne déclenche pas de seconde création',t=>{
  const a=youthSavePage(t);
  a.byId('newYouthEvent').click();
  a.submit('create');
  a.refreshes[0].success({year:2027,calendar:[],events:[],eventTypes:['Cours']});
  assert.equal(a.byId('youthYear').value,'2027');
  assert.match(a.byId('youthNotice').textContent,/2027.*sans la recréer/);
  assert.equal(a.requests.filter(r=>r.kind==='create').length,1);
});

test('Jeunes — un pointage commencé pendant le chargement de la nouvelle année est préservé',t=>{
  const a=youthSavePage(t);
  a.byId('newYouthEvent').click();
  const event=a.submit('create');
  chooseYouth(a,'youthAttendanceEvent','one');a.byId('loadYouthAttendance').click();
  const field=a.doc.querySelector('[data-youth-attendance-index]');
  field.value='Présent';
  a.refreshes[0].success({year:2027,calendar:[event],events:[event],eventTypes:['Cours']});
  assert.equal(a.byId('youthYear').value,'2026');
  assert.equal(a.doc.querySelector('[data-youth-attendance-index]'),field);
  assert.equal(field.value,'Présent');
  assert.match(a.byId('youthNotice').textContent,/2027/);
});
