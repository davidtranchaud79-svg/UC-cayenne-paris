import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const source = read('src/Integrations.gs');
function fixture(administrator=true) {
  let opened=0;
  let valid=false;
  const rows=[
    ['Présences','abcdefghijklmnopqrstuvwx','https://script.google.com/macros/s/test/exec','MEMBRES|CALENDRIER','Bureau','1','Tester','Actif'],
    ['Autre','abcdefghijklmnopqrstuvwxy','https://malicious.test/evil','PRESENT|MANQUANT','Bureau','2','Raccorder','Partiel'],
    ['Caisse / Jour J','','','','Bureau','1','Configurer','En attente']
  ];
  const context={
    Date,
    assertBureauAccess_(token){if(token!=='admin')throw Error('Interdit');valid=true;return {administrator};},
    getSpreadsheet_(){if(!valid)throw Error('Read before auth');return {getSheetByName(name){if(name!=='INTEGRATIONS_CAYENNE')return null;return {getParent(){return {getUrl(){return 'https://docs.google.com/spreadsheets/d/private-example/edit';},getSheetByName(name){const ids={AUDIT_MEMBRES_2027:872612091,MOUVEMENTS_2027_AUDIT:872612092,AUDIT_PARTAGES:872612093,MATRICE_DROITS_CAYENNE:872612094};return ids[name]?{getSheetId(){return ids[name];}}:null;}};},getLastRow(){return 4;},getRange(){return {getDisplayValues(){return rows;}};}};}};},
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
  assert.match(result.audit2027Url,/#gid=872612091$/);
  assert.match(result.movement2027Url,/#gid=872612092$/);
  assert.match(result.accessAuditUrl,/#gid=872612093$/);
  assert.match(result.rightsMatrixUrl,/#gid=872612094$/);
});

test('le Bureau propose un accès au pilotage sans annoncer une sécurité centralisée',()=>{
  const html=read('src/Admin.html');
  assert.match(html,/screen-integrations/);
  assert.match(html,/getIntegrationsAudit\(token\)/);
  assert.match(html,/Contrôle en lecture seule des classeurs/);
  assert.match(read('bureau.html'),/\?page=admin/);
  assert.match(read('bureau.html'),/#integrations/);
  assert.match(html,/id="integrationRightsMatrix"[^>]*hidden/);
  assert.match(html,/\['integrationRightsMatrix',data\?\.rightsMatrixUrl\]/);
});

test('le rapprochement Listing vers Présences n’écrit rien et conserve les écarts',()=>{
  let authorized=false;
  const source=[
    ['Actif (1/0)','Statut','Cayenne','Prénom','Nom','','','','Email'],
    ['1','Compagnon','PARIS','Boris','Algarra','','','','nouveau@example.test'],
    ['1','Aspirant','PARIS','Lucie','Martin','','','','lucie@example.test'],
    ['1','Sociétaire','PARIS','Noé','Petit','','','','noe@example.test'],
    ['1','Compagnon','AUTRE','Alain','Externe','','','','alain@example.test'],
    ['0','Compagnon','PARIS','Paul','Inactif','','','','paul@example.test']
  ];
  const members=[
    {Nom:'ALGARRA',Prenom:'Boris',Statut:'Compagnon',Email:'ancien@example.test'},
    {Nom:'PETIT',Prenom:'Noé',Statut:'Aspirant',Email:'noe@example.test'}
  ];
  const context={
    Date,Set,
    assertBureauAccess_(token){if(token!=='admin')throw Error('Interdit');authorized=true;return {administrator:true};},
    getSpreadsheet_(){assert.equal(authorized,true);return {getSheetByName(){return {getLastRow(){return 2;},getRange(){return {getDisplayValues(){return [['Listing et publipostage','abcdefghijklmnopqrstuvwx']];}};}};}};},
    SpreadsheetApp:{openById(){return {getSheetByName(){return {getLastRow(){return source.length;},getRange(){return {getDisplayValues(){return source;}};}};}};}},
    UC_APP:{sheets:{membres:'MEMBRES'}},
    getRowsAsObjects_:()=>members
  };
  vm.runInNewContext(read('src/Integrations.gs'),context);
  assert.throws(()=>context.getMemberReconciliation('no'),/Interdit/);
  const x=context.getMemberReconciliation('admin');
  assert.equal(x.eligible,3);
  assert.equal(x.matched,2);
  assert.equal(x.missing.length,1);
  assert.equal(x.statusDifferences.length,1);
  assert.equal(x.emailDifferences.length,1);
  assert.match(x.message,/lecture seule/);
});


test('un profil de pilotage limité ne reçoit ni lien privé, ni lien application, ni mesure financière',()=>{
  const {context}=fixture(false);
  const result=context.getIntegrationsAudit('admin');
  assert.equal(result.modules.length,3);
  assert.ok(result.modules.every(item=>item.appUrl===''&&!Object.hasOwn(item,'metrics')));
  for(const field of ['registryUrl','audit2027Url','movement2027Url','accessAuditUrl','rightsMatrixUrl'])assert.equal(result[field],'');
});
