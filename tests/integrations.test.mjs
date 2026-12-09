import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const source = read('src/Integrations.gs');
function fixture() {
  let opened=0;
  let valid=false;
  const rows=[
    ['Présences','abcdefghijklmnopqrstuvwx','https://script.google.com/macros/s/test/exec','MEMBRES|CALENDRIER','Bureau','1','Tester','Actif'],
    ['Autre','abcdefghijklmnopqrstuvwxy','https://malicious.test/evil','PRESENT|MANQUANT','Bureau','2','Raccorder','Partiel'],
    ['Caisse / Jour J','','','','Bureau','1','Configurer','En attente']
  ];
  const context={
    Date,
    assertAdmin_(token){if(token!=='admin')throw Error('Interdit');valid=true;},
    getSpreadsheet_(){if(!valid)throw Error('Read before auth');return {getSheetByName(name){if(name!=='INTEGRATIONS_CAYENNE')return null;return {getLastRow(){return 4;},getRange(){return {getDisplayValues(){return rows;}};}};}};},
    SpreadsheetApp:{openById(id){opened++;return {getSheets(){return (id.endsWith('x')?['MEMBRES','CALENDRIER']:['PRESENT']).map(name=>({getName(){return name;}}));}};}}
  };
  vm.runInNewContext(source,context);
  return {context,getOpened:()=>opened};
}

test('le diagnostic exige la session Bureau avant la moindre lecture',()=>{
  const {context,getOpened}=fixture();
  assert.throws(()=>context.getIntegrationsAudit('incorrect'),/Interdit/);
  assert.equal(getOpened(),0);
});

test('la vérification reste en lecture et distingue les onglets manquants',()=>{
  const {context,getOpened}=fixture();
  const result=context.getIntegrationsAudit('admin');
  assert.equal(result.modules.length,3);
  assert.equal(getOpened(),2);
  assert.equal(result.modules[0].state,'Classeur accessible');
  assert.equal(result.modules[1].state,'Onglets manquants');
  assert.equal(result.modules[1].appUrl,'');
  assert.equal(result.modules[1].missingTabs.length,1);
  assert.equal(result.modules[2].state,'À raccorder');
  assert.equal(result.modules[2].appUrl,'');
  assert.match(result.notice,/ne teste ni les opérations métier/);
});

test('le Bureau propose un accès au pilotage sans annoncer une sécurité centralisée',()=>{
  const html=read('src/Admin.html');
  assert.match(html,/screen-integrations/);
  assert.match(html,/getIntegrationsAudit\(token\)/);
  assert.match(html,/Contrôle en lecture seule des classeurs/);
  assert.match(read('bureau.html'),/page=admin#integrations/);
});
