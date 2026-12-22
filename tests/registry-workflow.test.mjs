import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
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
    regDGLog_:()=>({ok:true,message:'Historique vérifié.'}),
    regRefreshNumbers_:()=>({linked:1,unresolved:0}),
    registryPresence_:run('presence'),registryContacts_:run('contacts'),registryYoung_:run('young'),
    registryDG_:run('dg'),registryExternal_:run('external')
  });
  vm.runInContext(['BureauProfiles','Registry','RegistrySeed','RegistryMovements','RegistryDG','RegistryFusion'].map(read).join('\n'),ctx);
  ctx.registryDG_=run('dg');ctx.registryExternal_=run('external');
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
test('registre • le droit de gérer couvre les coordonnées, jamais les accès ou la sortie des titulaires du Bureau',()=>{
  const {ctx,privileged,payload,calls,get,effects,data}=platform();ctx.regEnsure_();
  const check=op=>ctx.previewRegistryMovement(op,'manager');
  const p={...payload('Coordonnées',{email:'nouveau@example.invalid',ville:'Nantes'}),delegated:false,administrator:true};
  assert.throws(()=>ctx.previewRegistryMovement(p,'reader'),/non autorisé/);
  const old=check(p).confirmation;
  privileged.add('ID1');
  effects.presence=op=>{
    assert.equal(op.delegated,true);
    return {ok:true,message:'Adresse protégée',separateEmail:true};
  };
  assert.throws(()=>ctx.applyRegistryMovement({...p,confirmation:old},'manager'),/aperçu/);
  assert.throws(()=>check(payload('Démission')),/administrateur/);
  assert.throws(()=>check(payload('Synchronisation')),/administrateur/);
  assert.throws(()=>check(payload('Changement de rang',{statut:'Compagnon'})),/administrateur/);
  assert.equal(get().members[0].protectedEmail,true);
  assert.equal('protectedEmail' in ctx.getMemberRegistry('reader').members[0],false);
  data.presence[0][8]='key-manager';
  assert.throws(()=>check(p),/administrateur/);assert.equal(calls.length,0);
  data.presence[0][8]='ID1';
  effects.external=()=>({ok:false,message:'À reprendre'});
  const submit=op=>ctx.applyRegistryMovement({...op,confirmation:check(op).confirmation},'manager');
  assert.equal(submit(p).partial,true);assert.equal(calls.length,5);
  const member=get().members[0];
  assert.equal(member.email,'nouveau@example.invalid');assert.equal(member.ville,'Nantes');
  assert.equal('separateEmail' in member,false);
  const event=ctx.regJournal_(ctx.regOpen_()).history.at(-1);
  assert.ok(event.after.separateEmail&&event.actorRef);assert.equal(event.actor,'Gestionnaire');
  assert.equal(data.presence[0][4],'leo@example.invalid');
  effects.external=()=>({ok:true,message:'Reprise'});
  assert.equal(submit({...payload('Relance'),eventId:event.id}).partial,false);
  assert.equal(calls.length,6);
  assert.equal(submit({...payload('Annulation'),eventId:event.id,reason:'Corriger la saisie'}).partial,false);
  assert.equal(get().members[0].email,'leo@example.invalid');
});

test('registre • modifier son contact ou celui d’un membre ne permet pas de transmettre des champs administratifs',()=>{
  const {ctx,payload,calls,data}=platform();ctx.regEnsure_();
  const check=fields=>ctx.previewRegistryMovement(payload('Coordonnées',fields),'manager');
  for(const field of ['id','presenceKey','statut','situation','nom','prenom','cayenne','administrator','contactId','dgProof','protectedEmail','actif','modules'])
    assert.throws(()=>check({[field]:'test'}),/Champ non autorisé/);
  for(const email of ['non-valide','=test@example.org','test@exemple.','test @example.org'])assert.throws(()=>check({email}),/e-mail/);
  data.presence.push(['Autre','Test','Aspirant','Paris','tiers@example.invalid','','Oui','','ID2']);
  assert.throws(()=>check({email:'TIERS@example.invalid'}),/autre compte/);
  assert.throws(()=>check({telephone:'+MAL()'}),/invalide/);
  assert.ok(check({email:'valide@example.invalid'}).confirmation);
  assert.equal(calls.length,0);
});

test('registre • les deux répertoires exigent une source unique, des droits et une fiche non ambiguë',()=>{
  const {ctx,data,get}=platform();ctx.regEnsure_();
  const id=get().members[0].id;
  const auth=ctx.assertBureauSession_;
  const target=(directory,email='leo@example.invalid')=>({directory,email,nom:'Martin',prenom:'Léo'});
  const open=focus=>ctx.getMemberRegistry('manager',focus).focusId;
  assert.equal(open(target('dg')),'');
  ctx.assertBureauSession_=token=>({...auth(token),modules:{registre:'manage',contacts:'read',listing_dg:'read'}});
  for(const name of ['dg','contacts']){
    assert.equal(open(target(name)),id);
    assert.equal(open(target(name,'autre@example.invalid')),'');
    assert.equal(open({...target(name),nom:'Autre'}),'');
    data[name].push([...data[name][0]]);assert.equal(open(target(name)),'');data[name].pop();
  }
  data.contacts[0][24]='13';assert.equal(open(target('contacts')),'');
  assert.equal(open(target('inconnu')),'');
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

test('registre • correction du nom du titulaire d’un accès Bureau sur sa fiche liée',()=>{
  const {ctx,data,payload,privileged,calls,get}=platform();
  data.presence[0][8]='key-manager';privileged.add('key-manager');ctx.regEnsure_();
  const p=payload('Identité',{nom:'Martins'});
  const own=ctx.previewRegistryMovement(p,'manager');
  assert.ok(own.confirmation);
  assert.throws(()=>ctx.previewRegistryMovement(payload('Démission'),'manager'),/administrateur/);
  const session=ctx.assertBureauSession_;
  ctx.assertBureauSession_=token=>({...session(token),modules:{presences:'read',registre:'manage'}});
  assert.ok(ctx.previewRegistryMovement(p,'another').confirmation);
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
  assert.ok(preview(payload('Coordonnées',{ville:'Test'},m)).confirmation);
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

function mergeFixture(prepare=()=>{}){
  const f=platform(),{data,ctx,effects,get}=f;
  // Trois graphies, une seule clé Présences, un seul dossier Jeunes et un seul M.
  data.presence[0][0]='Léaux';data.presence[0][1]='Martin ';
  data.dg[0][2]='Léo Arsène Éloi';
  data.dg[0][6]=data.young[0][11]=data.listing[0][7]=data.contacts[0][16]='0100000000';
  data.external[0][12]='4';
  data.moves[0][1]='Léaux';data.moves[0][2]='Martin';
  prepare(data);
  assert.equal(ctx.regEnsure_(),'Ready');
  const initial=get(),first=initial.members.find(m=>m.prenom==='Léo');
  assert.equal(initial.members.length,3);assert.ok(first);
  const ref=m=>({id:m.id,revision:m.revision});
  const request={type:'Fusion',...ref(first),duplicates:initial.members.filter(m=>m!==first).map(ref),
    changes:{nom:first.nom,prenom:first.prenom},date:'2026-01-03',reason:''};
  const correct=(op,dryRun)=>{
    if(!dryRun){
      data.presence[0][0]=op.after.nom;
      data.presence[0][1]=op.after.prenom;
    }
    return {ok:true,message:'Correction vérifiée',ids:{presenceKey:'ID1'}};
  };
  effects.presence=correct;
  return {...f,request,initial,correct};
}

test('fusion • le registre conserve les clés, les archives et les prénoms DG, sans créer ni supprimer de ligne source',()=>{
  const {ctx,get,db,calls,data,preview,apply,request,initial}=mergeFixture();
  const sources=structuredClone(data),book=ctx.regOpen_(),backups=[...db.values()][1].getSheetByName('Sauvegardes');
  const original=ctx.regJournal_(book),rows=backups.getLastRow(),base=structuredClone(book.getSheetByName('Base initiale').rows);
  assert.equal(initial.canMerge,true);
  assert.ok(initial.members[0].mergeGroup);
  assert.equal(new Set(initial.members.map(m=>m.mergeGroup)).size,1);
  for(const key of ['presence','young','contacts','dg','external'])assert.ok(initial.members.some(m=>m.links?.[key]),key);
  assert.ok(initial.history[0].memberId&&initial.history[0].memberId!==request.id);
  const view=preview(request);
  assert.ok(view.confirmation);assert.equal(view.blocked,false);
  assert.deepEqual(data,sources);assert.equal(backups.getLastRow(),rows);assert.equal(calls.length,0);
  assert.equal(apply(request,view.confirmation).partial,false);
  assert.deepEqual(calls.map(c=>c.slice(0,2)),[['presence','Identité']]);
  assert.equal(backups.getLastRow(),rows+1);
  const snapshot=JSON.parse(gunzipSync(Buffer.from(backups.rows.at(-1).slice(4).join(''),'base64')));
  assert.deepEqual(snapshot.members,structuredClone(original.members));
  assert.deepEqual(snapshot.history,structuredClone(original.history));
  assert.deepEqual(book.getSheetByName('Base initiale').rows,base);
  sources.presence[0][0]='Martin';sources.presence[0][1]='Léo';
  assert.deepEqual(data,sources);
  const saved=ctx.regJournal_(book),event=saved.history.at(-1),person=saved.members[0];
  assert.equal(saved.members.length,1);assert.equal(event.type,'Fusion');
  assert.deepEqual(new Set(event.merged.map(m=>m.id)),new Set(request.duplicates.map(d=>d.id)));
  assert.equal(person.id,request.id);assert.notEqual(person.revision,request.revision);
  assert.deepEqual([person.nom,person.prenom,person.dgNom,person.dgPrenom],['Martin','Léo','Martin','Léo Arsène Éloi']);
  assert.deepEqual([person.presenceKey,person.youngId,person.contactId],['ID1','J-1','4']);
  assert.deepEqual([person.actif,person.jeune,person.suiviJeune,person.statut],[true,true,true,'Aspirant']);
  const visible=get();assert.equal(visible.members.length,1);
  assert.equal(visible.history.length,2);assert.equal(visible.history[1].id,initial.history[0].id);
  assert.ok(visible.history.every(h=>h.memberId===request.id));
  assert.equal(visible.history[0].canUndo,false);
  assert.throws(()=>preview({id:person.id,revision:person.revision,type:'Annulation',date:request.date,eventId:event.id,reason:'Essai'}));
  assert.throws(()=>apply(request,view.confirmation));
  assert.ok(!visible.members[0].ambiguous);
  assert.equal(book.getSheetByName('1er en ville').rows[1][0],'J-1');
  for(const field of ['presenceKey','contactId','youngId','dgNom','dgPrenom','merged'])assert.ok(!(field in visible.members[0]));
  for(const h of visible.history)assert.ok(!('merged' in h)&&!('before' in h)&&!('after' in h));
});

test('fusion • aperçu et enregistrement réservés aux profils personnels habilités, y compris si le rôle change',()=>{
  const {ctx,request,calls,preview,get}=mergeFixture();
  const {confirmation}=preview(request);assert.ok(confirmation);
  for(const token of ['reader','manager','test','shared']){
    if(token==='reader'||token==='manager'){
      const state=ctx.getMemberRegistry(token);
      assert.equal(state.canMerge,false);
      assert.ok(state.members.every(m=>!m.mergeGroup&&!m.links));
    }
    assert.throws(()=>ctx.previewRegistryMovement({...request,administrator:true},token));
    assert.throws(()=>ctx.applyRegistryMovement({...request,confirmation},token));
  }
  const auth=ctx.assertBureauSession_;
  ctx.accessLocked_=fn=>{
    ctx.assertBureauSession_=token=>token==='primary'?auth('manager'):auth(token);
    return fn();
  };
  assert.throws(()=>ctx.applyRegistryMovement({...request,confirmation},'primary'));
  assert.equal(calls.length,0);assert.equal(get().members.length,3);
});

test('fusion • révisions, sélection, homonyme et liaison modifiée sont vérifiés avant toute écriture',()=>{
  const {ctx,data,request,preview,calls,get,apply}=mergeFixture();
  const [a,b]=request.duplicates;
  const denied=p=>{
    let result;
    try{result=preview(p);}catch(e){assert.equal(e.name,'Error');return;}
    assert.equal(result.blocked,true);assert.ok(!result.confirmation);
  };
  for(const duplicates of [[],[a,a],[b,{id:request.id,revision:request.revision}],[a,{...b,revision:'obsolète'}],[a,{...b,id:'absent'}]])
    denied({...request,duplicates});
  denied({...request,revision:'obsolète'});
  denied({...request,changes:{...request.changes,email:'tiers@example.invalid'}});
  denied({...request,changes:{...request.changes,presenceKey:'AUTRE'}});
  denied({...request,changes:{...request.changes,nom:'=TEST'}});
  denied({...request,changes:{nom:'Martin',prenom:'Autre'}});
  const confirmation=preview(request).confirmation;
  assert.throws(()=>apply({...request,changes:{...request.changes,prenom:'Léon'}},confirmation));
  const other=[...data.presence[0]];
  other[0]='Martin';other[1]='Léo';other[4]='autre@example.invalid';other[8]='ID-2';
  data.presence.push(other);denied(request);data.presence.pop();
  data.links[0][1]='99';
  assert.throws(()=>apply(request,confirmation));
  assert.equal(calls.length,0);assert.equal(get().members.length,3);
  assert.equal(ctx.regJournal_(ctx.regOpen_()).history.length,1);
});

test('fusion • après incident, la relance exige le droit de fusion et ne duplique pas le mouvement',()=>{
  const {ctx,calls,request,effects,correct,apply,get,payload}=mergeFixture();
  effects.presence=(op,dry)=>dry?correct(op,true):{ok:false,message:'Écriture interrompue'};
  assert.equal(apply(request).partial,true);
  const last=get().history[0];assert.equal(last.type,'Fusion');assert.equal(last.canRetry,true);
  effects.presence=correct;
  const retry={...payload('Relance'),eventId:last.id};
  assert.throws(()=>ctx.previewRegistryMovement(retry,'manager'));
  assert.equal(apply(retry).partial,false);
  assert.equal(get().history.length,2);assert.equal(get().members.length,1);
  assert.equal(get().history[0].id,last.id);assert.equal(get().history[0].canRetry,false);
  assert.equal(calls.length,2);
});

test('fusion • contact absent, fiche Présences conservée comme référence, sauvegarde obligatoire',()=>{
  const {ctx,data,initial,request,preview,apply,db,calls}=mergeFixture(d=>{d.contacts=[];});
  const source=initial.members.find(m=>m.nom==='Léaux');
  const p={...request,id:source.id,revision:source.revision,
    duplicates:initial.members.filter(m=>m!==source).map(({id,revision})=>({id,revision}))};
  const view=preview(p);assert.ok(view.confirmation);
  const backup=[...db.values()][1];
  backup.getViewers=()=>[{getEmail:()=> 'other@example.invalid'}];
  assert.throws(()=>apply(p,view.confirmation));
  assert.equal(calls.length,0);
  assert.equal(ctx.regJournal_(ctx.regOpen_()).members.length,3);
  backup.getViewers=()=>[];
  assert.equal(apply(p).partial,false);
  const journal=ctx.regJournal_(ctx.regOpen_());
  assert.equal(journal.members.length,1);assert.equal(journal.members[0].id,source.id);
  assert.equal(journal.members[0].contactId,'4');
  assert.equal(data.contacts.length,0);
});

test('fusion • une adresse commune ne permet pas de réunir des familles différentes ou deux comptes',()=>{
  const a=mergeFixture(d=>{d.presence[0][1]=d.moves[0][2]='Dupont';});
  assert.throws(()=>a.preview(a.request),/noms de famille/);
  assert.equal(a.calls.length,0);
  const b=mergeFixture();
  const base=b.ctx.regOpen_().getSheetByName('Base initiale');
  const row=base.rows.slice(1).find(r=>JSON.parse(r[1]).youngId);
  row[1]=JSON.stringify({...JSON.parse(row[1]),presenceKey:'ID2'});
  assert.throws(()=>b.preview(b.request),/comptes Présences/);
  assert.equal(b.calls.length,0);
});

test('registre • accord de diffusion limité au publipostage, à l’aperçu en cours et à une seule correction',()=>{
  for(const approved of [true,false]){
    const {ctx,payload,effects}=platform();ctx.regEnsure_();
    const seen=[];
    for(const k of ['contacts','presence','young','dg','external'])effects[k]=(op,dry)=>{
      if(!dry)seen.push([k,op.publishExisting]);
      return k==='contacts'&&!op.publishExisting?{ok:false,publication:true,message:'Liste partagée'}:{ok:true,message:'ok'};
    };
    const op=payload('Coordonnées',{email:'valide@example.invalid'});
    const preview=ctx.previewRegistryMovement(op,'manager');assert.equal(preview.publication,true);
    const response=ctx.applyRegistryMovement({...op,confirmation:preview.confirmation,publishExisting:approved},'manager');
    assert.equal(response.partial,!approved);
    assert.deepEqual(seen.filter(([,ok])=>ok).map(([k])=>k),approved?['contacts']:[]);
    assert.equal('publishExisting' in ctx.regJournal_(ctx.regOpen_()).history.at(-1),false);
  }
});

test('registre • adresse de rapprochement DG vérifiée après fusion, sans divulguer le repère ni masquer un doublon',()=>{
  const {ctx,data,apply,get,request,effects}=mergeFixture();apply(request);
  const old=data.dg[0][7];
  effects.presence=(op,dry)=>{
    if(!dry)data.presence[0][4]=op.after.email;
    return {ok:true,message:'Coordonnées mises à jour'};
  };
  effects.dg=(op,dry)=>({ok:false,message:'Formule à vérifier',dgProof:ctx.regDgProof_(op.after,old)});
  const entry=get().members[0];
  const change={type:'Coordonnées',id:entry.id,revision:entry.revision,date:request.date,changes:{email:'modif@example.invalid'}};
  assert.ok(apply(change).partial);
  const fixed=get().members[0],stored=ctx.regJournal_(ctx.regOpen_()).members[0];
  assert.ok(stored.dgProof&&!('dgProof' in fixed));
  assert.equal(fixed.issues.some(v=>v.includes('Identité DG à vérifier')),false);
  assert.equal(get().members.length,1);
  data.dg.push(['','Autre','Test','Aspirant','Actif','','',old,'PARIS']);
  assert.ok(get().members[0].issues.some(v=>v.includes('Identité DG à vérifier')));
});
test('registre • seule la capacité de protection du courriel est exposée aux gestionnaires, jamais les droits',()=>{
  const {ctx,props,get}=platform();ctx.regEnsure_();
  ctx.regProp_=()=>({getProperties:()=>Object.fromEntries(props),getProperty:key=>props.get(key)});
  const hash=ctx.accessHash_('ID1');
  for(const name of ['uc.bureau.profile.','uc.youth.profile.']){
    props.set(name+hash,JSON.stringify({enabled:true,rights:['confidentiel']}));
    const m=get().members[0];assert.equal(m.protectedEmail,true);
    assert.ok(!JSON.stringify(m).includes('confidentiel'));props.delete(name+hash);
  }
  assert.equal(get().members[0].protectedEmail,false);
});

function grantFusion(f,type='read'){
  const original=f.ctx.assertBureauSession_;
  const grant={active:true};
  f.ctx.assertBureauSession_=token=>{
    const auth=original(token);
    if(token==='delegate')return {...auth,modules:{registre:type,...(grant.active?{fusion_registre:'manage'}:{})}};
    return auth;
  };
  return grant;
}
test('fusion nominative • consulter et fusionner sans aucun autre mouvement, gestion sans fusion inchangée',()=>{
  const f=mergeFixture(),{ctx,request,calls,get,payload}=f;grantFusion(f);
  const state=ctx.getMemberRegistry('delegate');
  assert.equal(state.canWrite,false);assert.equal(state.canMerge,true);assert.equal(state.mergeAvailable,true);
  assert.ok(state.members.every(m=>m.mergeGroup&&m.links));
  for(const other of ['manager','reader','shared','test'])assert.throws(()=>ctx.previewRegistryMovement(request,other));
  for(const t of ['Identité','Admission','Démission','Coordonnées','Synchronisation','Mutation'])
    assert.throws(()=>ctx.previewRegistryMovement({...payload(t),fusion_registre:'manage'},'delegate'),/autorisé/);
  const view=ctx.previewRegistryMovement(request,'delegate');assert.ok(view.confirmation);
  assert.equal(calls.length,0);
  assert.equal(ctx.applyRegistryMovement({...request,confirmation:view.confirmation},'delegate').partial,false);
  assert.equal(get().members.length,1);assert.equal(calls.length,1);
  assert.throws(()=>ctx.applyRegistryMovement({...request,confirmation:view.confirmation},'delegate'));
});
test('fusion nominative • révocation avant validation, accès Bureau et alias historiques vérifiés sous verrou',()=>{
  for(const block of ['revoke','other','alias','own','missing','other-person']){
    const f=mergeFixture(),{ctx,request,privileged,calls,get}=f;
    const grant=grantFusion(f,'manage');
    const view=ctx.previewRegistryMovement(request,'delegate');assert.ok(view.confirmation);
    const table=ctx.getTableData_;
    ctx.accessLocked_=fn=>{
      if(block==='revoke')grant.active=false;
      if(block==='other')privileged.add('ID1');
      if(block==='alias')privileged.add('previous');
      ctx.getTableData_=()=>{
        const t=table();
        if(block==='alias')t.rows[0].Cle_Historique='previous';
        if(block==='own')t.rows[0].Cle_Historique='key-delegate';
        if(block==='missing')t.rows=[];
        if(block==='other-person')t.rows.push({...t.rows[0],ID_Membre:'ID2'});
        return t;
      };
      return fn();
    };
    assert.throws(()=>ctx.applyRegistryMovement({...request,confirmation:view.confirmation},'delegate'));
    assert.equal(calls.length,0);assert.equal(get().members.length,3);
  }
});
test('fusion nominative • la relance reste limitée au dernier événement de fusion',()=>{
  const f=mergeFixture(),{ctx,effects,correct,apply,request,get,payload,privileged}=f;
  grantFusion(f);
  effects.presence=(op,dry)=>dry?correct(op,true):{ok:false,message:'Reprendre'};
  assert.equal(apply(request).partial,true);
  const last=ctx.getMemberRegistry('delegate').history[0];assert.equal(last.canRetry,true);assert.equal(last.canUndo,false);
  const retry={...payload('Relance'),eventId:last.id};
  effects.presence=correct;
  privileged.add('ID1');
  assert.throws(()=>ctx.previewRegistryMovement(retry,'delegate'),/accès Bureau/);
  privileged.clear();
  const view=ctx.previewRegistryMovement(retry,'delegate');
  assert.equal(ctx.applyRegistryMovement({...retry,confirmation:view.confirmation},'delegate').partial,false);
  assert.equal(get().members.length,1);
  const b=platform();grantFusion(b);b.ctx.regEnsure_();
  b.effects.contacts=()=>({ok:false,message:'Incident'});
  b.apply(b.payload('Coordonnées',{ville:'Nantes'}));
  const other=b.get().history[0];
  assert.throws(()=>b.ctx.previewRegistryMovement({...b.payload('Relance'),eventId:other.id},'delegate'),/autorisé/);
});
test('fusion nominative • absence temporaire d’une liste et absence de droit restent distinctes',()=>{
  const f=mergeFixture();grantFusion(f);f.data.missing.push('Source');
  const state=f.ctx.getMemberRegistry('delegate');
  assert.ok(state.canMerge);assert.equal(state.mergeAvailable,false);
  assert.throws(()=>f.ctx.previewRegistryMovement(f.request,'delegate'),/indisponible/);
  assert.equal(f.calls.length,0);
});
test('fusion • deux prénoms sans rapport et une adresse familiale ne prouvent pas un doublon',()=>{
  const f=mergeFixture(data=>{data.dg[0][2]='Anne';});
  assert.throws(()=>f.preview(f.request),/prénoms différents/);
  assert.equal(f.calls.length,0);
});

// Deux fiches complémentaires, avec un nom composé et une liaison M/Y rompue.
// Les valeurs sont fictives et la simulation ne contacte aucun service Google.
function linkFixture(variant){
  const f=platform(),{data,ctx,effects}=f;
  const full=variant?.full??'MARTIN DU VAL',short=variant?.short??'MARTIN',phone='06 00 00 00 00',email='alexis@example.invalid';
  data.dg=[['',full,'Alexi','Aspirant','Actif','Boulanger',phone,email,'PARIS']];
  data.presence=[['Martin du Val','Alexi','Aspirant','Paris',email,'','','','ID1']];
  data.listing=[['1','Aspirant','PARIS','Alexie',short,'Parisien','Boulanger',phone,email,'','','','314']];
  data.external=[data.listing[0].slice()];
  data.contacts=[['','','Martin du Val','Alexi','Aspirant',email,...Array(18).fill(''),'51']];
  data.young=[['J-1','Métiers de bouche',short,'Alexie','Boulanger','Aspirant','Parisien','','','',email,phone]];
  data.links=[['J-1','314']];
  data.moves[0][1]=full;data.moves[0][2]='Alexi';
  if(variant){
    data.presence[0][0]=data.contacts[0][2]=full;
    data.listing[0][3]=data.external[0][3]=data.young[0][3]=variant.first||'Alexi';
    for(const [k,col] of Object.entries({dg:3,presence:2,listing:1,external:1,contacts:4,young:5}))
      data[k][0][col]='Sociétaire';
  }
  assert.equal(ctx.regEnsure_(),'Ready');
  grantFusion(f);
  const state=ctx.getMemberRegistry('delegate'),m=state.members.find(m=>m.nom===full);
  assert.equal(state.members.length,2);
  assert.ok(m&&m.mergeGroup);
  const ref=m=>({id:m.id,revision:m.revision});
  const request={type:'Fusion',...ref(m),duplicates:state.members.filter(v=>v!==m).map(ref),
    changes:{nom:m.nom,prenom:m.prenom},date:'2026-01-03'};
  const preview=r=>ctx.previewRegistryMovement(r,'delegate');
  const apply=(r,confirmation,confirmRelink)=>ctx.applyRegistryMovement({...r,confirmation,confirmRelink},'delegate');
  effects.contacts=(op,dryRun)=>{
    assert.deepEqual([op.relink.from,op.relink.to],['51','314']);
    assert.equal(op.type,'Fusion');
    if(!dryRun){
      data.contacts[0][24]=op.relink.to;
      data.listing[0][3]=op.after.prenom;data.listing[0][4]=op.after.nom;
    }
    return {ok:true,message:'Liaison certifiée.'};
  };
  for(const key of ['young','external'])effects[key]=(op,dryRun)=>{
    if(!dryRun){data[key][0][key==='young'?2:4]=op.after.nom;data[key][0][3]=op.after.prenom;}
    return {ok:true,message:'Nom contrôlé.'};
  };
  return {...f,request,preview,apply};
}
test('fusion • deux clés complémentaires, aperçu lié aux sources, accord explicite et conservation des identifiants',()=>{
  const {ctx,data,calls,get,preview,request,apply}=linkFixture();
  const original=structuredClone(data);
  const view=preview({...request,relink:{from:'51',to:'700'},confirmRelink:true});
  assert.equal(view.blocked,false);assert.equal(view.relink,true);
  assert.match(view.impacts.join(' '),/51 → 314/);
  for(const agree of [false,undefined,'true',1])assert.throws(()=>apply(request,view.confirmation,agree),/Confirmez/);
  assert.equal(calls.length,0);assert.deepEqual(data,original);assert.equal(get().members.length,2);
  assert.equal(apply(request,view.confirmation,true).partial,false);
  assert.deepEqual(calls.map(c=>c[0]),['contacts','young','external']);
  assert.deepEqual(data.presence,original.presence);assert.deepEqual(data.dg,original.dg);
  assert.deepEqual(data.links,original.links);assert.equal(data.contacts[0][24],'314');
  const saved=ctx.regJournal_(ctx.regOpen_());
  assert.equal(saved.members.length,1);
  const m=saved.members[0];
  assert.deepEqual([m.id,m.contactId,m.presenceKey,m.youngId,m.nom,m.prenom],
    [request.id,'314','ID1','J-1',request.changes.nom,request.changes.prenom]);
  assert.equal(saved.history.at(-1).before.contactId,'51');
  assert.equal(saved.history.at(-1).merged[0].contactId,'314');
  assert.equal(saved.history.at(-1).confirmRelink,undefined);
  assert.equal(get().members[0].mergeGroup,'');
  assert.throws(()=>apply(request,view.confirmation,true));
});
test('fusion • ancien numéro réattribué, changement de coordonnées ou compte protégé bloquent les deux matricules',()=>{
  for(const change of [
    d=>d.listing.push(['1','Aspirant','Paris','Léo','Leroy','','','','','','','','51']),
    d=>d.contacts.push(['','','Leroy','Léo',...Array(20).fill(''),'314']),
    d=>d.links.push(['J-2','51']),d=>d.links.push(['J-2','314']),
    d=>d.dg[0][6]='',d=>d.contacts[0][16]='01 00 00 00 00',d=>d.listing[0][7]='06 00 00 00 01',
    d=>d.young[0][10]='tiers@example.invalid',d=>d.young[0][17]='Archivé',
    d=>d.external[0][12]='51',d=>d.external[0][1]='Sociétaire',d=>d.contacts[0][4]='Compagnon',
    d=>d.dg[0][4]='Mutation',d=>d.listing[0][0]='0',d=>d.presence[0][6]='Non',
    d=>d.contacts[0][24]='314',d=>d.external.push([...d.external[0]]),
    (d,f)=>f.privileged.add('ID1'),
    (d,f)=>f.ctx.regOpen_().getSheetByName('Base initiale').rows.push(['UC-other',JSON.stringify({id:'UC-other',revision:'x',contactId:'51',nom:'Autre',prenom:'Personne'})])
  ]){
    const f=linkFixture(),view=f.preview(f.request);
    change(f.data,f);
    assert.throws(()=>f.apply(f.request,view.confirmation,true));
    assert.equal(f.calls.length,0);
  }
  const f=linkFixture();
  assert.throws(()=>f.preview({...f.request,changes:{nom:'MARTIN',prenom:'Alexie'}}),/listing DG/);
});
test('fusion • une interruption du publipostage suspend les autres écritures et exige un nouvel accord à la relance',()=>{
  const f=linkFixture(),{ctx,data,preview,request,apply,calls,effects}=f;
  const contact=effects.contacts;
  effects.contacts=(op,dryRun)=>dryRun?contact(op,true):{ok:false,message:'Erreur temporaire'};
  const first=preview(request);assert.equal(apply(request,first.confirmation,true).partial,true);
  assert.deepEqual(calls.map(c=>c[0]),['contacts']);
  const state=ctx.getMemberRegistry('delegate'),m=state.members[0];
  const retry={type:'Relance',date:request.date,id:m.id,revision:m.revision,eventId:state.history[0].id};
  effects.contacts=contact;
  const view=preview(retry);
  assert.equal(view.relink,true);assert.throws(()=>apply(retry,view.confirmation,false),/Confirmez/);
  data.links.push(['J-99','51']);assert.throws(()=>apply(retry,view.confirmation,true));
  data.links.pop();
  assert.equal(apply(retry,view.confirmation,true).partial,false);
  assert.equal(ctx.regJournal_(ctx.regOpen_()).history.filter(o=>o.type==='Fusion').length,1);
  assert.deepEqual(calls.map(c=>c[0]),['contacts','contacts','young','external']);
});
const compound={full:'SAINT MARTIN DU VAL',short:'ST-MARTIN'};
test('fusion • abréviations de patronyme avec prénom commun et contrôles croisés',()=>{
  for(const sample of [compound,{...compound,short:'St. Martin'},{...compound,short:'ST‑MARTIN'},
    {full:'SAINTE MARIE DU VAL',short:'Ste-Marie'}]){
    const f=linkFixture(sample),v=f.preview(f.request);
    assert.ok(v.relink&&v.confirmation&&!v.blocked);
    assert.throws(()=>f.apply(f.request,v.confirmation,false),/Confirmez/);
    assert.equal(f.calls.length,0);
    f.data.links[0][1]='55';
    assert.throws(()=>f.apply(f.request,v.confirmation,true),/1er en ville/);
    assert.equal(f.calls.length,0);
  }
});
test('fusion • un préfixe isolé, partiel ou ressemblant et des prénoms sans rapport ne suffisent jamais',()=>{
  for(const sample of ['ST','SAINT','Ste-Martin','ST-MAR','STMARTIN','ST-MARTINE','ST-MARC'].map(short=>({...compound,short})).concat([{...compound,first:'Annie'}])){
    const f=linkFixture(sample);
    assert.throws(()=>f.preview(f.request),/nom de famille|prénom/i);
    assert.equal(f.calls.length,0);
  }
});
test('fusion • les erreurs indiquent la liste et le champ à vérifier sans afficher les coordonnées',()=>{
  for(const [alter,problem] of [[d=>d.contacts[0][5]='autre@example.invalid',/e-mail.*Contacts/i],
    [d=>d.dg[0][6]='',/téléphone.*DG/i],[d=>d.young[0][5]='Aspirant',/rang.*1er en ville/i],
    [d=>d.external.push([...d.external[0]]),/plusieurs.*externe/i]]){
    const f=linkFixture(compound);alter(f.data);
    assert.throws(()=>f.preview(f.request),e=>problem.test(e.message)&&!/@|06 00 00/.test(e.message));
    assert.equal(f.calls.length,0);
  }
});
for(const variant of [undefined,compound])test('fusion • les adaptateurs ne modifient que les cellules visées · '+(variant?'nom abrégé':'nom et prénom'),()=>{
  const {ctx,data,preview,apply,request,get}=linkFixture(variant);
  vm.runInContext(['RegistryContacts','RegistryYoung','RegistryDG'].map(read).join('\n'),ctx);
  const books={contacts:new Book(),young:new Book(),external:new Book(),dg:new Book(),presence:new Book()};
  ctx.regBooks_=()=>books;
  const writes=[];
  function table(book,tab,gid,header,rows,formulas=[]){
    const sheet=books[book].insertSheet(tab),range=sheet.getRange.bind(sheet);
    sheet.getSheetId=()=>gid;
    sheet.rows=[header.split('|'),...rows];
    sheet.getRange=(r,c,n=1,m=1)=>{
      const region=range(r,c,n,m);
      const put=region.setValues;
      const display=()=>region.getValues().map(row=>row.map(String));
      return {...region,getDisplayValues:display,getDisplayValue:()=>display()[0][0],
        getFormulas:()=>display().map((row,i)=>row.map((_,j)=>r+i===2?formulas[c-1+j]||'':'')),
        setValues(v){writes.push([book,tab,c,m]);return put(v);},
        setValue(v){return this.setValues([[v]]);}
      };
    };
  }
  const header='Actif (1/0)|Statut|Cayenne|Prénom|Nom|Nom de province|Métier|Téléphone|Email|Adresse|Code postal|Ville|N Mat (liaison)';
  const contact='N Mat|N Fact|Nom|Prénom|Statut|Email|Paiement|Type d’envoi|Envoyer|Appel à cotisation envoyé|Relance envoyée|Reçu fiscal envoyé|Template Key|Envoyé le|Erreur|Note|Téléphone|Adresse|Code postal|Ville|Cayenne|Nom de province|Métier|Ordre de classement|Identifiant membre interne|N Fact avant renumérotation';
  const formulas=Array(16).fill('').concat([...'HJKLCFG'].map(c=>"=XLOOKUP($Y2;'listing 2026'!$M$2:$M;'listing 2026'!$"+c+"$2:$"+c+';"")&""'));
  const mailing=data.contacts[0];
  mailing[0]='A';mailing[1]='B';mailing[6]='Oui';mailing[25]='Z';
  // Les clés numériques du tableur sont des chaînes lors de la lecture affichée du registre.
  data.listing[0][12]=314;mailing[24]=51;
  data.young[0][19]='1';
  table('contacts','listing 2026',922757281,header+'|Ordre de classement|N Mat|N Fact',data.listing);
  table('contacts','Contacts',1275803827,contact,data.contacts,formulas);
  table('contacts','Mouvements',1930041201,"Date d'effet|N Mat|Nom|Prénom|Mouvement|Ancien statut|Nouveau statut|Cayenne destination|Observations|Traitement|Date de traitement|Email|Erreur de traitement",[]);
  table('contacts','Archives',1930041202,'N Mat|Nom|Prénom|Dernier statut|Date de sortie|Motif|Cayenne destination|Observations|Historique - N Mat|Historique - N Fact|Historique - Nom|Historique - Prénom|Historique - Statut|Historique - Email|Historique - Paiement|Historique - Type d’envoi|Historique - Envoyer|Historique - Appel à cotisation envoyé|Historique - Relance envoyée|Historique - Reçu fiscal envoyé|Historique - Template Key|Historique - Envoyé le|Historique - Erreur|Historique - Note|Date de réintégration',[]);
  table('young','Jeunes',6400102,'ID jeune|Secteur|Nom|Prénom|Métier|Statut|Province||||Email|Téléphone||||||Situation|Dernière mise à jour|Version',data.young);
  table('young','Liaison publipostage',1606318393,'ID jeune|N Mat listing',data.links);
  table('external','listing 2026',1769495468,header,data.external);
  const view=preview(request);
  assert.deepEqual(writes,[]);assert.equal(view.blocked,false,view.warnings.join(' '));
  assert.equal(apply(request,view.confirmation,true).partial,false);
  assert.deepEqual(writes,[['contacts','listing 2026',4,2],['contacts','Contacts',25,1],
    ['young','Jeunes',3,variant?1:2],['young','Jeunes',19,2],['external','listing 2026',variant?5:4,variant?1:2]]);
  assert.deepEqual([mailing[0],mailing[1],mailing[6],mailing[24],mailing[25]],['A','B','Oui',314,'Z']);
  assert.deepEqual([data.listing[0][4],data.young[0][2],data.external[0][4]].map(s=>s.toUpperCase()),Array(3).fill(request.changes.nom));
  assert.equal(get().members.length,1);assert.equal(get().members[0].ambiguous,false);
});

test('propositions nominatives sans écriture • clés uniques, aucun accès en lecture et aucune réapparition',()=>{
  const {ctx,get,calls}=platform();ctx.regEnsure_();
  const a={id:'a',nom:'Martin',prenom:'Léo',youngId:'J-1',contactId:'4',actif:false,situation:'À confirmer'};
  const b={id:'b',nom:'Durand',prenom:'Zoé',presenceKey:'K2',contactId:'5',actif:true,cayenne:'Paris'};
  const rules=[['youngId',ctx.accessHash_('uc.draft.2027/MARTIN|LEO/J-1/4')],['presenceKey',ctx.accessHash_('uc.draft.2027/DURAND|ZOE/K2/5')]];
  const prepared=ctx.regPrepared_;
  const run=(arr,history=[])=>structuredClone(prepared(arr,history,rules));
  assert.deepEqual(run([a,b]),[{id:'a',type:'Confirmation',statut:'Sociétaire',secteur:'Métiers de bouche'},
    {id:'b',type:'Mutation',destination:'Rennes'}]);
  assert.deepEqual(run([a,b],[{memberId:'a',type:'Confirmation'},{memberId:'b',type:'Mutation'}]),[]);
  for(const person of [{...a,actif:true},{...a,ambiguous:true},{...a,nom:'Autre'},{...a,contactId:'7'}])assert.deepEqual(run([person]),[]);
  assert.deepEqual(run([b,{...b,id:'d',nom:'Autre'}]),[]);
  ctx.regPrepared_=()=>[{id:'a',type:'Confirmation'}];
  assert.equal(get().drafts.length,1);assert.equal(ctx.getMemberRegistry('reader').drafts.length,0);
  assert.equal(calls.length,0);
});

test('références annuelles • un gestionnaire peut lancer le contrôle, une lecture simple ne modifie rien',()=>{
  const {ctx,get,calls}=platform();ctx.regEnsure_();let count=0;
  ctx.regRefreshNumbers_=()=>{count++;return {linked:5,unresolved:1};};
  ctx.getMemberRegistry('reader',null,true);get();assert.equal(count,0);
  assert.match(ctx.getMemberRegistry('manager',null,true).notice,/5 liaisons vérifiées, 1 à contrôler/);
  assert.equal(count,1);ctx.regMaintenance_();assert.equal(count,2);assert.equal(calls.length,0);
  ctx.regRefreshNumbers_=()=>{throw Error('détail confidentiel');};
  ctx.regFirstNumbers_();assert.match(get().notice,/Liaison des numéros/);assert.doesNotMatch(get().notice,/confidentiel/);
});

test('ajout annuel • accord borné aux listes présentées, écart incomplet relançable sans réutiliser l’accord',()=>{
  const {ctx,effects,payload,preview,apply,get}=platform();ctx.regEnsure_();
  const permissions=[];
  effects.dg=(o,dry)=>{if(dry)return {ok:false,annualPublication:true,message:'Ajout proposé'};
    permissions.push(['dg',o.publishAnnual]);return {ok:true,message:'Ajout réalisé'};};
  effects.external=(o,dry)=>{if(!dry)permissions.push(['external',o.publishAnnual]);return {ok:true,incomplete:true,message:'Écart conservé'};};
  const p=payload('Synchronisation'),v=preview(p);
  assert.deepEqual(Array.from(v.annualTargets),['dg']);
  assert.equal(apply({...p,publishAnnual:true},v.confirmation).partial,true);
  assert.deepEqual(permissions,[['dg',true],['external',false]]);
  const last=get().history[0];assert.equal(last.canRetry,true);
  const retry={...payload('Relance'),eventId:last.id};
  assert.equal(preview(retry).annualTargets,undefined);apply({...retry,publishAnnual:true});
  assert.deepEqual(permissions.at(-1),['external',false]);
});
