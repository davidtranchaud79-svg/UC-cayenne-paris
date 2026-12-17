import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';
import {gzipSync} from 'node:zlib';
const read=f=>readFileSync(new URL('../src/'+f+'.gs',import.meta.url),'utf8');

class Sheet {
  constructor(name){this.name=name;this.rows=[];}
  getRange(r,c,n=1,m=1){
    const read=()=>Array.from({length:n},(_,i)=>Array.from({length:m},(_,j)=>this.rows[r-1+i]?.[c-1+j]??''));
    const write=values=>{
      assert.equal(values.length,n);
      values.forEach((v,i)=>{assert.equal(v.length,m);v.forEach((x,j)=>{(this.rows[r-1+i]??=[])[c-1+j]=x;});});
    };
    return {getValues:read,getDisplayValues:read,setValues(v){write(v);return this;},
      setFontWeight(){return this;},setFontColor(){return this;},setBackground(){return this;},setNumberFormat(){return this;},
      clearContent(){write(read().map(row=>row.map(()=>'')));}};
  }
  getMaxRows(){return 1000;} getMaxColumns(){return 26;}
  setName(n){this.name=n;return this;}getLastRow(){return this.rows.length;}
  setFrozenRows(){} setColumnWidth(){return this;} setColumnWidths(){} setRowHeight(){} hideSheet(){} hideColumns(){}
}
class Book {
  sheets=[new Sheet('A')];
  id=randomUUID();
  getId(){return this.id;}
  getOwner(){return {getEmail:()=>'admin@example.invalid'};}
  getEditors(){return [];} getViewers(){return [];}
  getSheets(){return this.sheets;}
  getSheetByName(n){return this.sheets.find(s=>s.name===n);}
  insertSheet(n){const s=new Sheet(n);this.sheets.push(s);return s;}
}
function platform(){
  const db=new Map(),props=new Map(),cache=new Map(),timers=[],calls=[];
  const data={dg:[['','Martin','Léo','Aspirant','Actif','Boulanger','','leo@example.invalid','PARIS']],
    presence:[['Martin','Léo','Aspirant','Paris','leo@example.invalid','','Oui','','ID1']],
    listing:[['1','Aspirant','Paris','Léo','Martin','','','','leo@example.invalid','','','','4']],
    contacts:[['','','Martin','Léo','Aspirant','leo@example.invalid',...Array(18).fill(''),'4']],
    young:[['J-1','Métiers de bouche','Martin','Léo','Boulanger','Aspirant','','','','','leo@example.invalid']],
    links:[['J-1','4']],moves:[['','Martin','Léo','Changement de rang','Sociétaire','Aspirant','04/12/2025','','','Validé']],
    external:[['1','Aspirant','Paris','Léo','Martin','','','','leo@example.invalid']],missing:[]};
  const effects={},rights=new Map([['reader','read'],['manager','manage']]),privileged=new Set();
  const run=key=>(book,op,dryRun)=>{
    assert.equal(book,key);
    if(!dryRun)calls.push([key,op.type,op.after.actif,op.after.jeune,op.after.contactId]);
    if(effects[key])return effects[key](op,dryRun);
    return {ok:true,message:'Vérifié',ids:key==='contacts'?{contactId:op.after.contactId||'19'}:key==='young'&&op.after.jeune?{youngId:op.after.youngId||'J-19'}:{}};
  };
  const ctx=vm.createContext({
    SpreadsheetApp:{create(){const b=new Book();db.set(b.id,b);return b;},openById:id=>db.get(id),flush(){}},
    Session:{getEffectiveUser:()=>({getEmail:()=>'admin@example.invalid'})},
    Utilities:{formatDate:d=>d.toISOString().slice(0,10),parseDate:s=>new Date(s.slice(0,10)+'T12:00:00Z'),getUuid:randomUUID,
      gzip:b=>({getBytes:()=>gzipSync(b)}),newBlob:s=>Buffer.from(s),base64Encode:b=>b.toString('base64')},
    PropertiesService:{getScriptProperties:()=>({getProperty:k=>props.get(k),setProperty:(k,v)=>props.set(k,v)})},
    CacheService:{getScriptCache:()=>({get:k=>cache.get(k),put:(k,v)=>cache.set(k,v),remove:k=>cache.delete(k)})},
    ScriptApp:{getProjectTriggers:()=>timers,newTrigger:name=>({timeBased(){return this;},atHour(){return this;},
      everyDays(){return this;},inTimezone(){return this;},create(){timers.push({getHandlerFunction:()=>name});}})},
    LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},
    clean_:v=>String(v??'').trim(),accessHash_:s=>createHash('sha256').update(s).digest('hex'),
    UC_APP:{sheets:{membres:'MEMBRES'}},accessLocked_:fn=>fn(),
    normalizePasswordResetEmail_:value=>String(value??'').trim().toLowerCase(),
    memberAliases_:m=>[m.ID_Membre,m.Cle_Historique].filter(Boolean),
    getTableData_:()=>({headerRow:1,rows:data.presence.map(r=>({Nom:r[0],Prenom:r[1],Email:r[4],ID_Membre:r[8]}))}),
    youthGrant_:key=>({enabled:privileged.has(key)}),
    registryPresence_:run('presence'),registryContacts_:run('contacts'),registryYoung_:run('young'),
    registryDG_:run('dg'),registryExternal_:run('external')
  });
  vm.runInContext(['BureauProfiles','Registry','RegistrySeed','RegistryMovements'].map(read).join('\n'),ctx);
  ctx.assertBureauSession_=token=>({actor:token==='manager'?'Gestionnaire':'Responsable',key:'key-'+token,
    administrator:['primary','secondary','shared','test'].includes(token),personal:token!=='shared',test:token==='test',
    modules:rights.has(token)?{registre:rights.get(token)}:{}});
  ctx.regBooks_=()=>({presence:'presence',contacts:'contacts',young:'young',dg:'dg',external:'external'});
  ctx.regData_=()=>data;
  const get=()=>ctx.getMemberRegistry('primary');
  const payload=(type,changes={},m=get().members[0])=>({type,date:'2026-01-03',changes,...(type==='Admission'?{}:{id:m.id,revision:m.revision})});
  const preview=p=>ctx.previewRegistryMovement(p,'primary');
  const apply=(p,confirmation=preview(p).confirmation)=>ctx.applyRegistryMovement({...p,confirmation},'primary');
  return {ctx,db,props,calls,timers,get,payload,preview,apply,effects,data,rights,privileged};
}
test('registre privé • initialisation unique, 1er en ville, historique, sauvegarde et contrôle sans mutation',()=>{
  const {ctx,db,calls,get,timers}=platform();
  assert.equal(ctx.regEnsure_(),'Ready');assert.equal(ctx.regEnsure_(),'Ready');
  assert.equal(db.size,2);assert.equal(timers.length,1);assert.equal(calls.length,0);
  const a=get();assert.equal(a.members.length,1);assert.equal(a.history[0].canUndo,false);
  assert.equal(a.members[0].suiviJeune,true);assert.ok(!('presenceKey' in a.members[0]));
  assert.equal(ctx.regOpen_().getSheetByName('1er en ville').rows[1][0],'J-1');
  const backup=[...db.values()][1].getSheetByName('Sauvegardes');
  ctx.regMaintenance_();assert.equal(backup.rows.length,2);
  assert.equal(get().members[0].id,a.members[0].id);
  assert.equal(calls.length,0);
});
test('registre • une source manquante suspend le démarrage sans toucher au fichier existant',()=>{
  const {ctx,db,data,calls}=platform();
  data.missing.push('Jeunes');assert.equal(ctx.regEnsure_(),'Read');
  assert.equal(calls.length,0);assert.equal(db.size,0);
});
test('registre • refus des sessions génériques, test et sans droit individuel',()=>{
  const {ctx}=platform();
  for(const key of ['shared','test','members','']){
    assert.throws(()=>ctx.getMemberRegistry(key),/non autorisé/);
    assert.throws(()=>ctx.previewRegistryMovement({},key),/non autorisé/);
    assert.throws(()=>ctx.applyRegistryMovement({},key),/non autorisé/);
  }
});
test('registre • un gestionnaire peut répercuter un mouvement, un lecteur ne voit ni notes ni commandes',()=>{
  const {ctx,get,payload,calls,effects}=platform();ctx.regEnsure_();
  assert.equal(ctx.getMemberRegistry('manager').canWrite,true);
  const p={...payload('Changement de rang',{statut:'Compagnon'}),reason:'Commentaire interne',actor:'Faux responsable'};
  effects.external=()=>({ok:false,message:'À vérifier'});
  const confirmation=ctx.previewRegistryMovement(p,'manager').confirmation;
  assert.throws(()=>ctx.previewRegistryMovement(p,'reader'),/non autorisé/);
  assert.throws(()=>ctx.applyRegistryMovement({...p,confirmation},'reader'),/non autorisé/);
  assert.equal(calls.length,0);
  ctx.applyRegistryMovement({...p,confirmation},'manager');
  assert.deepEqual(calls.map(c=>c[0]),['presence','contacts','young','dg','external']);
  const history=get().history[0];
  assert.equal(history.actor,'Gestionnaire');assert.equal(history.canUndo,true);assert.equal(history.canRetry,true);
  const view=ctx.getMemberRegistry('reader'),last=view.history[0];
  assert.equal(view.canWrite,false);assert.equal(view.members[0].statut,'Compagnon');
  assert.equal(view.members[0].suiviJeune,true);assert.equal(last.type,p.type);
  assert.equal(last.canUndo,false);assert.equal(last.canRetry,false);assert.equal(last.results.length,0);
  assert.ok(!JSON.stringify(view).includes(p.reason));
  const saved=ctx.regJournal_(ctx.regOpen_()).history.at(-1);
  for(const field of ['actorKey','delegated','token'])assert.ok(!(field in saved));
});
test('registre • la session est recontrôlée sous verrou avant lecture et avant confirmation',()=>{
  const {ctx,payload,calls,rights,get}=platform();ctx.regEnsure_();
  const p=payload('Démission'),confirmation=ctx.previewRegistryMovement(p,'manager').confirmation;
  ctx.accessLocked_=fn=>{rights.set('manager','read');rights.delete('reader');return fn();};
  assert.throws(()=>ctx.getMemberRegistry('reader'),/non autorisé/);
  assert.throws(()=>ctx.applyRegistryMovement({...p,confirmation},'manager'),/non autorisé/);
  assert.equal(calls.length,0);assert.equal(get().history.length,1);
});
test('registre • protection des deux bureaux, de sa propre fiche et des courriels y compris en relance',()=>{
  const {ctx,privileged,payload,calls,get,apply,effects,data}=platform();ctx.regEnsure_();
  const p={...payload('Coordonnées',{ville:'Exemple'}),delegated:false,administrator:true};
  const check=op=>ctx.previewRegistryMovement(op,'manager');
  assert.throws(()=>check(payload('Coordonnées',{email:'tiers@example.invalid'})),/administrateur/);
  const confirmation=check(p).confirmation;
  privileged.add('ID1');
  assert.throws(()=>ctx.applyRegistryMovement({...p,confirmation},'manager'),/administrateur/);
  assert.throws(()=>check(payload('Démission')),/administrateur/);
  privileged.clear();
  data.presence[0][8]='key-manager';
  assert.throws(()=>check(p),/administrateur/);
  data.presence[0][8]='ID1';assert.equal(calls.length,0);
  effects.external=()=>({ok:false,message:'À reprendre'});apply(p);
  assert.equal(calls.length,5);
  const retry={...payload('Relance'),eventId:get().history[0].id};
  ctx.bureauProfileGrant_=key=>({enabled:key==='ID1',administrator:key==='ID1'});
  assert.throws(()=>check(retry),/administrateur/);assert.equal(calls.length,5);
});
test('registre • aperçu sans écriture, confirmation personnelle non rejouable, relance ciblée et retour au même dossier',()=>{
  const {ctx,get,payload,preview,apply,calls,effects}=platform();ctx.regEnsure_();
  const p=payload('Changement de rang',{statut:'Compagnon'});
  effects.external=()=>({ok:false,message:'Droit insuffisant'});
  const view=preview(p);
  assert.equal(view.warnings.length,1);assert.equal(calls.length,0);
  const args={...p,confirmation:view.confirmation};
  assert.throws(()=>ctx.applyRegistryMovement(args,'secondary'),/changé/);
  assert.throws(()=>apply({...p,changes:{statut:'Sociétaire'}},view.confirmation),/changé/);
  assert.equal(calls.length,0);
  assert.equal(apply(p,view.confirmation).partial,true);
  assert.throws(()=>apply(p,view.confirmation),/expirée/);
  assert.throws(()=>preview(p),/changé/);
  assert.equal(calls.length,5);assert.equal(calls[2][3],false);
  const event=get().history[0];assert.equal(event.canRetry,true);
  delete effects.external;
  const retry={...payload('Relance'),eventId:event.id};
  assert.equal(apply(retry).partial,false);assert.equal(calls.length,6);
  assert.equal(calls.at(-1)[0],'external');assert.equal(get().history.length,2);
  assert.throws(()=>preview(retry),/déjà/);
  assert.equal(apply({...payload('Annulation'),eventId:event.id,reason:'Rectification'}).partial,false);
  assert.equal(get().members[0].statut,'Aspirant');
  assert.equal(get().history[0].canUndo,false);
  assert.equal(ctx.regOpen_().getSheetByName('1er en ville').rows[1][0],'J-1');
});
test('registre • correction par gestionnaire, propagation, reprise et annulation sur la même fiche',()=>{
  const {ctx,get,calls,effects,payload}=platform();ctx.regEnsure_();
  const original=get().members[0],p=payload('Identité',{nom:'Martin-Benoît',prenom:'Léon'});
  const check=op=>ctx.previewRegistryMovement(op,'manager');
  const confirm=(op,confirmation=check(op).confirmation)=>ctx.applyRegistryMovement({...op,confirmation},'manager');
  effects.contacts=()=>({ok:false,message:'Contrôle de la diffusion nécessaire'});
  assert.throws(()=>ctx.previewRegistryMovement(p,'reader'),/non autorisé/);
  const preview=check(p);
  assert.match(preview.summary,/Léo Martin → Léon Martin-Benoît/);
  assert.equal(preview.warnings.length,1);assert.equal(calls.length,0);
  assert.throws(()=>confirm({...p,changes:{prenom:'Maxime'}},preview.confirmation),/changé/);
  assert.equal(confirm(p,preview.confirmation).partial,true);
  assert.deepEqual(calls.map(c=>c[0]),['presence','contacts','young','dg','external']);
  const current=get();assert.equal(current.members.length,1);assert.equal(current.members[0].id,original.id);
  assert.equal(current.members[0].nom,'Martin-Benoît');assert.equal(current.members[0].prenom,'Léon');
  assert.equal(current.members[0].suiviJeune,true);assert.match(current.history[0].reason,/Léo Martin/);
  assert.throws(()=>check(p),/changé/);
  const book=ctx.regOpen_(),entry=ctx.regJournal_(book).history.at(-1);
  assert.equal(entry.actor,'Gestionnaire');assert.ok(entry.actorRef);
  assert.deepEqual(Array.from(entry.fields),['nom','prenom']);
  for(const field of ['id','presenceKey','contactId','youngId','email','statut','actif','situation'])assert.equal(entry.before[field],entry.after[field]);
  assert.equal(book.getSheetByName('1er en ville').rows[1][1],'Martin-Benoît');
  delete effects.contacts;
  assert.equal(confirm({...payload('Relance'),eventId:entry.id}).partial,false);
  assert.equal(calls.length,6);assert.equal(calls.at(-1)[0],'contacts');
  assert.equal(confirm({...payload('Annulation'),eventId:entry.id,reason:'Rectification'}).partial,false);
  assert.equal(get().members[0].nom,original.nom);assert.equal(get().members[0].prenom,original.prenom);
  assert.equal(get().members[0].id,original.id);assert.equal(get().history.length,3);
});

test('registre • corriger son nom exige le lien personnel, un autre compte Bureau reste protégé',()=>{
  const {ctx,data,payload,privileged,calls,get}=platform();
  data.presence[0][8]='key-manager';privileged.add('key-manager');ctx.regEnsure_();
  const p=payload('Identité',{nom:'Martins'});
  const own=ctx.previewRegistryMovement(p,'manager');
  assert.ok(own.confirmation);
  assert.throws(()=>ctx.previewRegistryMovement(payload('Démission'),'manager'),/administrateur/);
  const session=ctx.assertBureauSession_;
  ctx.assertBureauSession_=token=>({...session(token),modules:{presences:'read',registre:'manage'}});
  assert.throws(()=>ctx.previewRegistryMovement(p,'another'),/administrateur/);
  assert.equal(ctx.getMemberRegistry('manager','key-manager').focusId,get().members[0].id);
  assert.equal(ctx.getMemberRegistry('manager','inconnu').focusId,'');
  ctx.assertBureauSession_=session;
  assert.equal(ctx.getMemberRegistry('manager','key-manager').focusId,'');
  assert.equal(calls.length,0);
});

test('registre • un nom modifié ne permet ni fusion ni modification de statut, d’e-mail ou de clé',()=>{
  const {ctx,payload,preview,calls,data,get}=platform();
  data.dg.push(['','Dupont','Zoé','Compagnon','Actif','','','zoe@example.test','PARIS']);
  ctx.regEnsure_();
  const m=get().members.find(row=>row.nom==='Martin'),p=changes=>payload('Identité',changes,m);
  for(const changes of [{},{nom:'Martin'},{nom:''},{prenom:'  '},{nom:'=TEST'},{nom:'@Exemple'},{nom:'Dupont',prenom:'Zoe'},{prenom:'DUPONT',nom:'Zoé'}])
    assert.throws(()=>preview(p(changes)));
  for(const field of ['statut','actif','situation','email','id','presenceKey','contactId','youngId','administrator'])
    assert.throws(()=>preview(p({nom:'Autre',[field]:'x'})),/non autorisé/);
  assert.equal(calls.length,0);
});

test('registre • une correction sur une fiche sortie conserve sa situation et tous ses liens',()=>{
  const {ctx,payload,apply,get}=platform();ctx.regEnsure_();
  apply(payload('Décès'));
  apply(payload('Identité',{nom:'Martins'}));
  assert.equal(get().members[0].situation,'Décès');assert.equal(get().members[0].actif,false);
  assert.equal(get().members[0].suiviJeune,true);assert.equal(get().members[0].jeune,false);
});

test('registre • une admission jeune relie Contacts avant le 1er en ville, aucune création en double',()=>{
  const {ctx,get,payload,apply,preview,calls}=platform();ctx.regEnsure_();
  const p=payload('Admission',{nom:'Exemple',prenom:'Anne',statut:'Sociétaire'});
  assert.throws(()=>preview(p),/secteur/);p.changes.secteur='Bâtiment';
  apply(p);assert.equal(calls[2][4],'19');
  assert.throws(()=>preview(p),/déjà/);assert.equal(get().members.length,2);
  assert.equal(ctx.regJournal_(ctx.regOpen_()).members[1].youngId,'J-19');
  assert.equal(get().members[1].suiviJeune,true);
});
test('registre • sortie sensible bloquée, date obligatoire, aucune altération directe des identifiants',()=>{
  const {ctx,get,payload,preview,calls,effects}=platform();ctx.regEnsure_();
  effects.presence=()=>({ok:false,message:'Dernier administrateur'});
  const p=payload('Démission');
  assert.equal(preview(p).blocked,true);assert.ok(!preview(p).confirmation);
  assert.throws(()=>preview({...p,date:'2999-01-01'}),/date/);
  assert.throws(()=>preview({...p,changes:{presenceKey:'X'}}),/non autorisé/);
  assert.throws(()=>preview(payload('Mutation')),/destination/);
  assert.equal(calls.length,0);assert.equal(get().history.length,1);
});
test('registre • admission et changements interdits en présence d’une ambiguïté ou d’une date de mutation inconnue',()=>{
  const {ctx,payload,preview,get,data,calls,apply}=platform();
  data.dg=[];data.moves.push(['','Martin','Léo','Mutation','Aspirant','','','','Nice','','']);
  data.dg.push(['','Autre','Exemple','Sociétaire','Actif','','','','PARIS']);
  ctx.regEnsure_();
  const m=get().members.find(m=>m.nom==='Martin');assert.equal(m.situation,'Mutation à dater');
  assert.throws(()=>preview(payload('Coordonnées',{ville:'Test'},m)),/situation/);
  const transfer=payload('Mutation',{},m);
  assert.throws(()=>preview({...transfer,destination:'Lyon'}),/destination/);
  assert.equal(calls.length,0);
  apply({...transfer,destination:'Nice'});assert.equal(get().history[0].canUndo,false);
});
test('registre • la présence d’un lecteur ou éditeur tiers arrête la mise à jour privée',()=>{
  const {ctx,db,calls,get}=platform();
  assert.equal(ctx.regEnsure_(),'Ready');
  const book=[...db.values()][0];
  book.getViewers=()=>[{getEmail:()=> 'reader@example.invalid'}];
  assert.throws(get,/privé/);
  book.getViewers=()=>[];book.getEditors=()=>[{getEmail:()=> 'editor@example.invalid'}];
  assert.throws(get,/privé/);
  assert.equal(calls.length,0);
});
