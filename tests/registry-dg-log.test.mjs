import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const script=readFileSync(new URL('../src/RegistryDGLog.gs',import.meta.url),'utf8');
const profile={id:'UC-privé',nom:'Témoin',prenom:'Lou',actif:true,statut:'Aspirant',email:'lou@example.invalid'};
function event(type='Changement de rang'){
  const exit=['Mutation','Démission','Décès'].includes(type);
  return {id:'mouvement-privé',type,date:'2027-01-03',destination:'Nice',reason:'secret',actor:'auteur',
    before:type==='Admission'?null:{...profile},after:{...profile,cayenne:type==='Mutation'?'Nice':'Paris',actif:!exit,statut:type==='Changement de rang'?'Compagnon':'Aspirant'}};
}
function fixture(){
  const rows=[['','Nom','Prénom','Mouvement','Ancien statut','Nouveau statut','Date d’effet enregistrée',
    'Horodatage source','Destination','Traitement','Portée actuelle','Observations','Source'],
    ...Array.from({length:14},(_,i)=>['','Autre','Prénom'+i,'Admission','','Aspirant','10/01/2026'])];
  const notes={},formulas={},writes=[];
  const sheet={getSheetId:()=>506151768,getLastRow:()=>rows.length+5,getMaxColumns:()=>18,getMaxRows:()=>1000,
    getRange(r,c,n=1,m=1){
      const read=f=>Array.from({length:n},(_,i)=>Array.from({length:m},(_,j)=>f(r+i,c+j)));
      const note=(i,j)=>notes[i+','+j]||'';
      return {getValues:()=>read((i,j)=>rows[i-6]?.[j-1]??''),getNotes:()=>read(note),
        getFormulas:()=>read((i,j)=>formulas[i+','+j]||''),getNote:()=>note(r,c),
        isPartOfMerge:()=>!!sheet.merged,
        setNote(v){writes.push([r,c,'note']);notes[r+','+c]=v;},
        setNumberFormat(v){writes.push([r,c,v]);},
        setValues([values]){
          if(sheet.interrupt)throw Error('secret');
          writes.push([r,c,m]);(rows[r-6]??=Array(13).fill('')).splice(c-1,m,...values);
        }};
    }};
  const book={getSheetByName:n=>n==='Mouvements'?sheet:null};
  const regNorm_=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]/g,'');
  const ctx=vm.createContext({regNorm_,regName_:(n,p)=>regNorm_(n)+'|'+regNorm_(p),
    regDate_:s=>new Date(s+'T12:00:00Z'),regDay_:d=>d.toISOString().slice(0,10),SpreadsheetApp:{flush(){}},
    registryMailPrivate_:()=>true,accessHash_:s=>createHash('sha256').update(s).digest('hex')});
  vm.runInContext(script,ctx);
  return {sheet,ctx,rows,writes,notes,formulas,run:(op,dry=false)=>ctx.regDGLog_(book,op,dry)};
}

test('mouvements DG • aperçu, ajout minimal puis relance sans doublon',()=>{
  for(const kind of ['Mutation','Démission','Décès','Admission','Confirmation','Réintégration','Changement de rang']){
    const t=fixture(),op=event(kind),old=structuredClone(t.rows);
    assert.equal(t.run(op,true).ok,true);assert.equal(t.writes.length,0);
    assert.equal(t.run(op).ok,true);assert.equal(t.run(op).ok,true);
    assert.deepEqual(t.writes,[[21,2,'note'],[21,7,'dd/mm/yyyy'],[21,2,12]]);
    assert.deepEqual(t.rows.slice(0,15),old);
    assert.deepEqual(t.rows[15],['','Témoin','Lou',kind,op.before?.statut||'',op.after.statut,
      new Date('2027-01-03T12:00:00Z'),'',kind==='Mutation'?'Nice':'','Validé',op.after.actif?'Actif à Paris':'Inactif à Paris','','Registre du Bureau']);
    assert.doesNotMatch(JSON.stringify([t.rows,t.notes]),/privé|invalid|secret|auteur/);
    assert.match(t.notes['21,2'],/[a-f0-9]{64}$/);
    assert.equal(t.run({...op,id:'autre'}).ok,false);
    assert.equal(t.run({...op,date:'2027-01-04'}).ok,false);
    assert.equal(t.writes.length,3);
  }
});
test('mouvements DG • annulation en ajout seul, liée à une empreinte vérifiée',()=>{
  const t=fixture(),op=event(),undo={...op,type:'Annulation',id:'annuler',reverses:op.id,before:op.after,after:op.before};
  assert.equal(t.run(undo).ok,true);assert.equal(t.writes.length,0);
  assert.equal(t.run(op).ok,true);const old=structuredClone(t.rows);
  assert.equal(t.run(undo,true).ok,true);assert.equal(t.writes.length,3);
  assert.equal(t.run(undo).ok,true);assert.equal(t.run(undo).ok,true);
  assert.deepEqual(t.rows.slice(0,16),old);assert.equal(t.rows[16][3],'Annulation');assert.equal(t.writes.length,6);
  t.rows[15][1]='Autre';assert.equal(t.run(undo).ok,false);
});
test('mouvements DG • interruption après réservation, reprise sur la même ligne',()=>{
  const t=fixture(),op=event();t.sheet.interrupt=true;
  assert.equal(t.run(op).ok,false);t.sheet.interrupt=false;
  assert.equal(t.run(op).ok,true);assert.equal(t.rows.length,16);
  assert.equal(t.writes.filter(w=>w[2]==='note').length,1);
});
test('mouvements DG • refus sans écriture sur anomalie, ambiguïté ou partage insuffisant',()=>{
  for(const alter of [
    t=>t.ctx.registryMailPrivate_=()=>false,
    t=>{let count=0;t.ctx.registryMailPrivate_=()=>++count===1;},
    t=>t.rows[0][7]='Autre',t=>t.sheet.getSheetId=()=>1,t=>t.formulas['21,17']='=A1',
    t=>t.notes['21,4']='Note historique',t=>t.sheet.merged=true,t=>t.sheet.getMaxRows=()=>20,
    t=>t.rows[1]=['','Lou','Temoin','Admission','','','3/1/2027'],
    (t,op)=>op.after.nom='=A2',(t,op)=>op.after.ambiguous=true,(t,op)=>op.date='2027-02-31',
    t=>{let count=0;t.ctx.registryMailPrivate_=()=>{if(++count===2)t.rows[1][1]='Concurrence';return true;};}
  ]){
    const t=fixture(),op=event();alter(t,op);
    assert.equal(t.run(op).ok,false,String(alter));assert.equal(t.writes.length,0);
  }
  const t=fixture();
  for(const kind of ['Synchronisation','Identité','Coordonnées','Fusion'])assert.equal(t.run(event(kind)).ok,true);
  assert.equal(t.writes.length,0);
});
