import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {JSDOM, VirtualConsole} from 'jsdom';

const read = file=>readFileSync(new URL('../src/'+file,import.meta.url),'utf8');

function makePage(t,width){
  const server=vm.createContext({});
  vm.runInContext(['Code.gs','BureauProfiles.gs','Access.gs'].map(read).join('\n'),server);
  const rights=server.youthRightIds_();
  const user={key:'TEST',prenom:'Tom',nom:'Exemple',statut:'Aspirant',cayenne:'Paris'};
  const event={id:'RDV',title:'Atelier',date:'19/12/2026',type:'Cours en Cayenne'};
  const urls=server.getAppUrls_();
  const home=vm.runInContext('UC_APP.defaults.landingPageUrl',server);
  const template={evaluate(){return this;},addMetaTag(){return this;},setTitle(){return this;},setXFrameOptionsMode(){return this;}};
  let view;
  Object.assign(server,{
    HtmlService:{createTemplateFromFile:name=>{view=name;return template},XFrameOptionsMode:{ALLOWALL:'all'}},
    assertYouthAdmin_:()=>({shared:false,key:user.key}),setupSystemIfMissing_:()=>{},
    computeDashboard_:year=>({year,events:[event]}),youthMemberAllowed_:()=>true,
    getRowsAsObjects_:()=>[],youthGrant_:()=>({enabled:true,rights}),
    getOptionList_:(_,options)=>options,calendarRows_:()=>[]
  });
  server.doGet({parameter:{page:new URL(urls.youthUrl).searchParams.get('page')}});
  assert.equal(view,'Youth');
  const data=server.getYouthDashboardData(2026,'TEST');
  const html=read(view+'.html').replace(/<\?!= include\('([A-Za-z]+)'\); \?>/g,(_,name)=>read(name+'.html'))
    .replace(/<\?= (\w+) \?>/g,(_,key)=>template[key]);
  const errors=[],virtualConsole=new VirtualConsole();
  virtualConsole.on('jsdomError',error=>errors.push(error.message));
  const dom=new JSDOM(html,{url:urls.youthUrl,runScripts:'dangerously',virtualConsole,beforeParse(win){
    Object.defineProperty(win,'innerWidth',{value:width});
    win.HTMLElement.prototype.scrollIntoView=function(){};
    win.google={script:{get run(){
      let success;
      return {
        withSuccessHandler(fn){success=fn;return this;},withFailureHandler(){return this;},
        loginYouthBureauWithPassword(){success({token:'TEST',shared:false,rights});},
        listYouthMemberAccess(){success([user]);},
        getYouthDashboardData(){success({...data,calendar:[event]});},
        getYouthEventResponseDetails(){success([]);},logoutAccess(){}
      };
    }}};
  }});
  t.after(()=>dom.window.close());
  const doc=dom.window.document;
  const get=selector=>{const el=doc.querySelector(selector);assert.ok(el,selector);return el};
  const click=selector=>{const el=get(selector);assert.ok(!el.closest('[hidden]'),selector);el.click();};
  const expectPanel=screen=>assert.deepEqual([...doc.querySelectorAll('[data-youth-panel]:not([hidden])')].map(e=>e.dataset.youthPanel),[screen]);
  return {get,click,doc,dom,home,urls,errors,expectPanel};
}

for(const width of [390,1440])test('Jeunes — serveur et navigation directe, largeur simulée '+width+' px',t=>{
  const {get,click,dom,home,urls,errors,expectPanel}=makePage(t,width);
  assert.equal(get('.app-home-link').href,home);
  assert.equal(get('.sidebar-bottom a').href,urls.publicUrl);
  assert.equal(get('.sidebar-bottom a').target,'_top');
  click('#bureauResetOpen');click('#bureauResetClose');
  get('#youthEmail').value='utilisateur@example.test';
  get('#youthPin').value='exemple-test';
  get('#youthAccessForm').dispatchEvent(new dom.window.Event('submit',{cancelable:true}));
  expectPanel('overview');
  function directLink(selector,expected){
    const link=get(selector);
    assert.ok(!link.closest('[hidden]'));assert.equal(link.href,expected);assert.equal(link.target,'_blank');
    const event=new dom.window.MouseEvent('click',{bubbles:true,cancelable:true});
    let native=false;
    dom.window.addEventListener('click',event=>{native=!event.defaultPrevented;event.preventDefault();},{once:true});
    link.dispatchEvent(event);assert.ok(native,selector);
  }
  for(const name of ['mouvements','comptage']){
    directLink('[data-cash-page="'+name+'"]','https://script.google.com/macros/s/AKfycbxURmn9zYxQbBV5P1GiQCvhYrBTgS3MgSJYm1tLuH9Jay1XZIgu2oREPyP1ZuWVnX4/exec?page='+name);
  }
  const go=name=>{click('[data-youth-screen="'+name+'"]');expectPanel(name);};
  click('#youthOpenImport');expectPanel('import');
  for(const [id,gid] of [['youthImportLink',1440531549],['youthImportExamples',163075121]]){
    directLink('#'+id,'https://docs.google.com/spreadsheets/d/1I3XwVdrc0K7XXkCtvA9E3rzjnhXIBADkA-oXOF9_eTc/edit#gid='+gid);
  }
  go('events');click('#youthEventsImport');expectPanel('import');
  go('attendance');go('members');click('#showYouthNewMember');assert.ok(get('#youthNewMemberDetails').open);
  click((width<701?'.mobile-members':'.member-table-wrap')+' [data-youth-edit]');assert.ok(!get('#youthEditForm').hidden);click('#youthEditCancel');
  go('import');go('overview');click('#youthShowCalendar');expectPanel('events');
  click('[data-youth-show-details]');assert.ok(!get('[data-youth-event-details]').hidden);
  click('[data-youth-event-edit]');assert.equal(get('#youthEventId').value,'RDV');
  click('#cancelYouthEvent');click('#newYouthEvent');expectPanel('events');
  go('overview');click('#youthPreparePanel button');expectPanel('events');
  click('#youthLogout');assert.ok(get('#youthSpace').hidden);
  assert.deepEqual(errors,[]);
});
