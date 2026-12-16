import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM, VirtualConsole} from 'jsdom';

const read = name => readFileSync(new URL('../src/'+name+'.html', import.meta.url), 'utf8');
const page = read('Public').replace(/<\?!= include\('([A-Za-z]+)'\); \?>/g, (_,name) => read(name));
const sections = {main:'Main', past:'Past', agapes:'Agapes', dashboard:'Dashboard', cash:'YoungCash', settings:'Settings'};

function openMember(t, initial='main', mustChoosePassword=false) {
  const calls = [], errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', e => errors.push(e.message));
  let load;
  const dom = new JSDOM(page.replace('<?= memberInitialTab ?>', initial), {
    url:'https://test.invalid/', runScripts:'dangerously', virtualConsole,
    beforeParse(w) {
      w.sessionStorage.setItem('uc.member.session','TEST');
      w.confirm = () => { calls.push('confirm'); return false; };
      w.google = {script:{get run() {
        let success;
        return {
          withSuccessHandler(fn) { success=fn; return this; },
          withFailureHandler() { return this; },
          getPublicConfig() { calls.push('config'); load=success; },
          getAgapesForMember() { success([]); },
          submitResponses({answers}) { calls.push('save '+answers.length); success({}); },
          getMemberPresentLists() { success({}); },
          getMemberYoungCashDashboard() {
            calls.push('cash');
            success({updatedAt:'01/12/2026 10:00', kpis:Array.from({length:7},(_,i)=>({label:'Indicateur '+i,value:'0'}))});
          }
        };
      }}};
    }
  });
  t.after(() => { dom.window.close(); assert.deepEqual(errors,[]); });
  load({
    activeYear:2026, profile:{prenom:'Camille',nom:'Martin',statut:'Aspirant'}, mustChoosePassword,
    events:[{id:'next',date:'2026-12-20',title:'Visite',type:'Autre'}], archivedEvents:[], responses:[]
  });
  const doc = dom.window.document;
  const tabs = [...doc.querySelectorAll('#memberTabs[role="tablist"] button[role="tab"]')];
  const tab = name => doc.getElementById('memberTab'+sections[name]);
  function check(name) {
    assert.deepEqual(tabs.filter(b=>b.tabIndex===0).map(b=>b.id), [tab(name).id]);
    for (const [key,suffix] of Object.entries(sections)) {
      assert.equal(tab(key).getAttribute('aria-selected'), String(key===name), key);
      assert.equal(doc.getElementById('member'+suffix+'Panel').hidden, key!==name, key);
    }
  }
  return {doc, tabs, tab, check, calls};
}

test('membre • six boutons illustrés ouvrent chacun leur rubrique en un geste', t => {
  const {doc,tabs,tab,check,calls} = openMember(t);
  assert.deepEqual(tabs.map(b=>b.dataset.memberTab), Object.keys(sections));
  check('main');
  for (const [key,suffix] of Object.entries(sections)) {
    const button = tab(key);
    assert.equal(button.type,'button');
    assert.ok(button.textContent.trim());
    const icon = button.querySelector('svg');
    assert.ok(icon?.closest('[aria-hidden="true"]'));
    assert.equal(button.getAttribute('aria-controls'), 'member'+suffix+'Panel');
    const panel = doc.getElementById(button.getAttribute('aria-controls'));
    assert.equal(panel.getAttribute('role'), 'tabpanel');
    assert.equal(panel.getAttribute('aria-labelledby'), button.id);
    icon.dispatchEvent(new doc.defaultView.MouseEvent('click',{bubbles:true}));
    check(key);
  }
  tab('cash').click();
  check('cash');
  assert.deepEqual(calls, ['config','cash']);
});

test('membre • les flèches déplacent le focus sans ouvrir les rubriques ni charger la caisse', t => {
  const {doc,tab,calls,check} = openMember(t);
  tab('main').focus();
  for (const [key,expected] of [['ArrowRight','past'],['End','settings'],['Home','main'],['ArrowLeft','settings'],['ArrowLeft','cash']]) {
    doc.activeElement.dispatchEvent(new doc.defaultView.KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
    assert.equal(doc.activeElement.id, tab(expected).id);
    assert.equal(tab('main').getAttribute('aria-selected'),'true');
    assert.equal(doc.getElementById('memberYoungCashPanel').hidden,true);
  }
  assert.deepEqual(calls, ['config']);
  doc.activeElement.click();
  check('cash');
  assert.deepEqual(calls, ['config','cash']);
});

test('membre • le compteur de brouillons suit la navigation et toute réinitialisation demande confirmation', t => {
  const {doc,tab,check,calls} = openMember(t);
  const answer = () => doc.querySelector('[data-event="next"] [data-field="reponse"][value="Présent"]');
  const count = doc.getElementById('memberDraftCount');
  assert.equal(count.hidden,true);
  answer().click();
  for (const name of ['past','agapes','dashboard','cash','settings']) {
    tab(name).click();
    check(name);
    assert.equal(count.hidden,false);
    assert.equal(count.textContent,'1');
  }
  assert.deepEqual(calls,['config','cash']);
  doc.getElementById('memberNewPassword').value='Mot de passe fictif';
  doc.getElementById('memberNewPasswordConfirm').value='Mot de passe fictif';
  doc.getElementById('saveMemberPassword').click();
  assert.deepEqual(calls,['config','cash','confirm']);
  check('settings');
  tab('main').click();
  check('main');
  doc.getElementById('memberRefresh').click();
  assert.deepEqual(calls,['config','cash','confirm','confirm']);
  assert.equal(count.textContent,'1');
  assert.ok(answer().checked);
  assert.equal(doc.getElementById('saveAllTop').disabled,false);
  doc.getElementById('saveAllTop').click();
  assert.equal(calls.at(-1),'save 1');
  assert.equal(count.hidden,true);
  assert.equal(doc.getElementById('memberDraftLabel').textContent,'');
  assert.equal(doc.getElementById('saveAllTop').disabled,true);
});

test('membre • les liens directs respectent la rubrique demandée et la première connexion obligatoire', t => {
  for (const name of ['past','agapes','cash']) {
    const app = openMember(t,name);
    app.check(name);
    assert.deepEqual(app.calls, name==='cash' ? ['config','cash'] : ['config']);
  }
  const first = openMember(t,'cash',true);
  first.check('settings');
  for (const b of first.tabs) {
    assert.equal(b.disabled,b.dataset.memberTab!=='settings');
    b.click();
    first.check('settings');
  }
  assert.deepEqual(first.calls,['config']);
});
