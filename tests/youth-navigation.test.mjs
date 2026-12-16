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
        listYouthMemberAccess(){success([]);},
        loginYouthBureau(){success({token:'TEST',rights,shared:options.shared===true});},
        getYouthDashboardData(){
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
