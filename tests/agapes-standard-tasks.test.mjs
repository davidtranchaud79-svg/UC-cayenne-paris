import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const read = path => readFileSync(new URL('../'+path,import.meta.url),'utf8');
const src=read('src/Agapes.gs');
const index=src.indexOf('function createAgapesStandardTasks(eventId,adminToken)');
assert.ok(index>=0,'Le générateur existe');
const fn=src.slice(index);
function make() {
  const events=[{ID_Evenement:'E1',Actif:'Oui'}],rows=[];
  let i=0,auth=false;
  const c={
    Date,Set,
    assertBureauAccess_(token){if(token!=='ok')throw Error('Interdit');auth=true;},
    accessLocked_(run){assert.equal(auth,true);return run();},
    setupSystemIfMissing_(){},
    clean_:x=>String(x??'').trim(),
    agapesEvent_:id=>events.find(x=>x.ID_Evenement===id),
    agapesConfig_:id=>id==='E1'?{Actif:'Oui'}:null,
    isActive_:x=>x==='Oui',
    agapesRows_:()=>rows,
    agapesWrite_(_kind,_row,obj){rows.push({...obj});},
    memberSortText_:x=>String(x??'').toUpperCase(),
    Utilities:{getUuid:()=>String(++i)}
  };
  vm.runInNewContext(fn,c);
  return {c,rows};
}
test('le Bureau installe 6 tâches, sans participant fictif, ni doublons',()=>{
  const {c,rows}=make();
  assert.throws(()=>c.createAgapesStandardTasks('E1','no'),/Interdit/);
  const a=c.createAgapesStandardTasks('E1','ok');
  assert.equal(a.created,6);
  assert.equal(rows.length,6);
  assert.ok(rows.every(r=>r.Responsable===''&&r.Etat==='À faire'&&r.ID_Evenement==='E1'));
  const b=c.createAgapesStandardTasks('E1','ok');
  assert.equal(b.created,0);
  assert.equal(rows.length,6);
});
test('un événement non configuré ne reçoit aucune tâche',()=>{
  const {c,rows}=make();
  assert.throws(()=>c.createAgapesStandardTasks('E2','ok'),/événement actif/);
  assert.equal(rows.length,0);
});
test('le bouton de préparation existe dans le bureau, avec appel serveur protégé',()=>{
  assert.match(read('src/AgapesAdmin.html'),/id="agapesTaskTemplates"/);
  assert.match(read('src/AgapesAdminJs.html'),/createAgapesStandardTasks\(id,token\)/);
  assert.match(read('src/AgapesAdminJs.html'),/window\.confirm/);
});
