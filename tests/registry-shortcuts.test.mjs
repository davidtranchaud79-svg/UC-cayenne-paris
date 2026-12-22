import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM, VirtualConsole} from 'jsdom';

const read=name=>readFileSync(new URL('../src/'+name+'.html',import.meta.url),'utf8');
const html=read('Admin').replace(/<\?!= include\('([A-Za-z]+)'\); \?>/g,(_,name)=>read(name));
function fixture(t,personal=true){
  const errors=[],opens=[],rpc=[],vc=new VirtualConsole();
  vc.on('jsdomError',e=>errors.push(e.message));
  const dom=new JSDOM(html,{url:'https://test.invalid/',runScripts:'dangerously',virtualConsole:vc,beforeParse(w){
    w.HTMLElement.prototype.scrollIntoView=()=>{};
    const api=new Proxy({},{get:(_,method)=>(...args)=>{
      if(method==='withSuccessHandler'||method==='withFailureHandler')return api;
      rpc.push(method);
    }});
    w.google={script:{run:api}};
  }});
  const w=dom.window,q=selector=>w.document.querySelector(selector);
  t.after(()=>{w.close();assert.deepEqual(errors,[]);});
  const state=w.eval('state');
  Object.assign(state,{token:'TEST',bureauAuth:{administrator:true,personal,modules:{}},
    accessMembers:[{prenom:'Lou',nom:'Martin',statut:'Aspirant',cayenne:'Paris',key:'MEM-1',active:true,hasCode:true},
      {prenom:'Lou',nom:'Martin',statut:'Aspirant',cayenne:'Paris',key:'MEM-2',active:false}]});
  w.eval('MemberRegistryUI').open=(...args)=>opens.push(args);
  const back=()=>w.showScreen('member-management');
  back();w.renderMemberAccess();rpc.length=0;
  return {state,q,back,opens,rpc};
}

test('Gestion des membres · admission, mouvements et coordonnées ciblent le registre par identifiant',t=>{
  const {q,back,opens,rpc}=fixture(t);
  assert.equal(q('#registerAdmission').hidden,false);
  assert.ok(q('[data-access-action="reset"]'));
  assert.ok(q('[data-access-action="revoke"]'));
  for(const selector of ['#openNewMember','#registerAdmission']){
    q(selector).click();
    assert.deepEqual(opens.pop(),[null,'Admission']);
    assert.equal(q('#newMemberDetails').open,false);back();
  }
  for(const action of ['Fiche','Coordonnées']){
    q('[data-register-member="MEM-2"][data-register-action="'+action+'"]').click();
    assert.deepEqual(opens.pop(),['MEM-2',action]);
    assert.equal(q('.screen.active').id,'screen-registre');back();
  }
  assert.deepEqual(rpc,[]);
});

test('Gestion des membres · accès commun limité aux actions locales et aux codes',t=>{
  const {q,opens}=fixture(t,false);
  assert.equal(q('#registerAdmission').hidden,true);
  assert.equal(q('[data-register-member]'),null);
  q('#openNewMember').click();
  assert.equal(q('#newMemberDetails').open,true);
  assert.match(q('#newMemberDetails summary').textContent,/Présences uniquement/);
  const local=q('[data-email-member]').closest('details');
  assert.match(local.querySelector('summary').textContent,/Présences uniquement/);
  local.open=true;q('[data-email-member]').click();
  assert.equal(q('#memberEmailForm').hidden,false);
  assert.deepEqual(opens,[]);
});

test('Gestion des membres · un raccourci affiché avant un changement de session ne suffit pas',t=>{
  const {state,q,opens,rpc}=fixture(t);
  state.bureauAuth.personal=false;
  q('[data-register-member]').click();
  q('#registerAdmission').click();
  assert.deepEqual(opens,[]);
  assert.deepEqual(rpc,[]);
});
