import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=readFileSync(new URL('../src/RegistryDG.gs',import.meta.url),'utf8');
const member={nom:'Exemple',prenom:'Léa',statut:'Aspirant',actif:true,cayenne:'Paris',
  email:'lea@example.invalid',contactId:'72',situation:'Actif'};
function event(type='Changement de rang',after={statut:'Compagnon'},before=member){
  return {id:'abc',date:'2027-01-03',destination:'Nice',type,before,after:{...member,...after},
    fields:Object.keys(after),actor:'Privé',reason:'Détail confidentiel'};
}

function fixture(dg=true){
  const first=dg?6:1, title=dg?'listing 2027 dg':'listing 2026';
  const row=dg?['','EXEMPLE','Léa','Aspirant','Actif','Métier','',member.email,'PARIS','','','','À garder']:
    [1,'Aspirant','PARIS','Léa','Exemple','','','',member.email,'','','','72',2,'=formule','=facture'];
  const header=dg?['','Nom','Prénom','Statut','Situation 2027','Métier','Téléphone','E-mail','Cayenne 2027',
    'Dernier mouvement','Date d’effet enregistrée','Mutation vers','Observations / écarts']:
    ['Actif (1/0)','Statut','Cayenne','Prénom','Nom','Nom de province','Métier','Téléphone','Email',
      'Adresse','Code postal','Ville','N Mat (liaison)','Ordre de classement','N Mat','N Fact'];
  const grid=[header,row],writes=[],formulas={},notes={},reads=[];
  let deny=false;
  const sheet={
    getSheetId(){return dg?188426246:1769495468;},
    getLastRow(){return first+grid.length-1;},
    getRange(r,c,n=1,m=1){
      reads.push([r,c,n,m]);
      const data=()=>grid.slice(r-first,r-first+n).map(a=>a.slice(c-1,c-1+m));
      const mark=()=>{if(deny)throw Error('Privé');writes.push([r,c,n,m]);};
      return {
        getDisplayValues:()=>data().map(a=>a.map(v=>v instanceof Date?v.toISOString().slice(0,10).split('-').reverse().join('/'):String(v))),
        getFormulas:()=>data().map(a=>a.map((v,i)=>formulas[c-1+i]||'')),
        getNote:()=>notes[c]||'',
        setNote(value){mark();notes[c]=value;},
        setValues(vals){
          mark();
          for(let i=0;i<n;i++)grid[r-first+i].splice(c-1,m,...vals[i]);
        }
      };
    }
  };
  const book={getSheetByName(name){if(name!==title)throw Error('Mauvais onglet');return sheet;}};
  const regNorm_=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]/g,'');
  const context=vm.createContext({
    SpreadsheetApp:{flush(){}},regNorm_,regName_:(n,p)=>regNorm_(n)+'|'+regNorm_(p),
    regRole_:s=>s.trim().replace(/^Compagnons/,'Compagnon'),regDate_:s=>new Date(s+'T12:00:00Z')
  });
  vm.runInContext(source,context);
  const fn=dg?context.registryDG_:context.registryExternal_;
  return {sheet,grid,row,header,writes,reads,formulas,notes,update:context.regDgIdentityUpdate_,deny:()=>{deny=true;},run:(op,dry=false)=>fn(book,op,dry)};
}

test('DG après fusion • un changement de rang conserve les prénoms complets et le fichier externe ne reçoit que le prénom usuel',()=>{
  const before={...member,dgNom:'EXEMPLE',dgPrenom:'Léa Odile Jeanne'};
  const op=event('Changement de rang',{...before,statut:'Compagnon'},before),original=structuredClone(op);
  const dg=fixture(),annual=fixture(false);dg.row[2]=before.dgPrenom;
  assert.equal(dg.run(op,true).ok,true);assert.equal(dg.writes.length,0);
  assert.equal(dg.run(op).ok,true);assert.equal(annual.run(op).ok,true);
  assert.equal(dg.row[2],before.dgPrenom);assert.equal(dg.row[3],'Compagnon');
  assert.equal(annual.row[3],member.prenom);assert.equal(annual.row[1],'Compagnons');
  assert.deepEqual(op,original);
});

test('DG après fusion • correction, relance et annulation conservent les autres prénoms',()=>{
  const before={...member,dgNom:'EXEMPLE',dgPrenom:'Léa Odile Jeanne'};
  const dg=fixture(),annual=fixture(false);dg.row[2]=before.dgPrenom;
  const op=event('Identité',{...before,nom:'Exemplaire',prenom:'Léa Marie'},before);
  dg.update(before,op.after);
  assert.equal(op.after.dgNom,'Exemplaire');
  assert.equal(op.after.dgPrenom,'Léa Marie Odile Jeanne');
  assert.equal(dg.run(op,true).ok,true);assert.equal(dg.writes.length,0);
  assert.equal(dg.run(op).ok,true);assert.equal(dg.run(op).ok,true);assert.equal(dg.writes.length,1);
  assert.equal(annual.run(op).ok,true);
  assert.deepEqual(dg.row.slice(1,3),['Exemplaire','Léa Marie Odile Jeanne']);
  assert.deepEqual(annual.row.slice(3,5),['Léa Marie','Exemplaire']);
  const undo=event('Annulation',before,op.after);
  assert.equal(dg.run(undo).ok,true);
  assert.deepEqual(dg.row.slice(1,3),['EXEMPLE','Léa Odile Jeanne']);
});

test('DG après fusion • un prénom usuel non identifiable ou une liaison incertaine suspend la correction',()=>{
  const before={...member,dgNom:'EXEMPLE',dgPrenom:'Léa Odile Jeanne'};
  const dg=fixture(),after={...before,prenom:'Léane'};
  for(const dgPrenom of ['Léa-Marie Odile','Léanne Odile','Anne Léa','']){
    assert.throws(()=>dg.update({...before,dgPrenom},after),/Vérifier/);
    assert.equal(after.dgPrenom,before.dgPrenom);
  }
  assert.throws(()=>dg.update(before,{...after,prenom:'Léane Odile Jeanne'}),/Vérifier/);
  assert.throws(()=>dg.update(before,{...after,prenom:'Léane Odile'}),/Vérifier/);
  assert.throws(()=>dg.update({...before,dgNom:'Autre'},{...after,nom:'Modifié'}),/Vérifier/);
  for(const mutate of [
    t=>{t.row[7]='';},t=>{t.row[7]='autre@example.invalid';},t=>{t.grid.pop();},
    t=>{t.row[2]='Léa Autre';},t=>{t.row[2]='Léa Odile-Jeanne';},
    t=>{const r=t.row.slice();r[2]='Léa';r[7]='autre@example.invalid';t.grid.push(r);},
    t=>{const r=t.row.slice();r[2]='Sans lien';t.grid.push(r);},
    (t,op)=>{op.after.dgPrenom='Léane';}
  ]){
    const t=fixture(),op=event('Identité',{...after},before);t.row[2]=before.dgPrenom;
    t.update(before,op.after);mutate(t,op);
    assert.equal(t.run(op).ok,false);assert.equal(t.writes.length,0);
  }
});

test('DG • aperçu sans écriture, rang et date ciblés, relance sans doublon',()=>{
  const t=fixture(),op=event();
  assert.equal(t.run(op,true).ok,true);
  assert.equal(t.writes.length,0);
  assert.equal(t.run(op).ok,true);
  assert.equal(t.row[3],'Compagnon');
  assert.equal(t.row[9],'Changement de rang');
  assert.equal(t.row[10].toISOString().slice(0,10),op.date);
  assert.equal(t.row[12],'À garder');
  const count=t.writes.length;
  assert.equal(t.run(op).ok,true);
  assert.equal(t.writes.length,count);
  assert.ok(t.writes.every(([r,c])=>r===7&&[4,10].includes(c)));
});

test('DG • sortie sans publier la cause, annulation et conservation de la même ligne',()=>{
  for(const type of ['Mutation','Décès','Démission']){
    const t=fixture(),op=event(type,{actif:false,situation:type});
    assert.equal(t.run(op).ok,true);
    assert.equal(t.row[4],'Inactif');
    assert.equal(t.row[9],'Sortie');
    assert.equal(t.row[11],'');
    assert.doesNotMatch(JSON.stringify(t.grid),/Décès|Démission|Nice|confidentiel|Privé/);
    const undo=event('Annulation',{actif:true},op.after);
    assert.equal(t.run(undo).ok,true);
    assert.equal(t.row[4],'Actif');
    assert.equal(t.row[9],'Annulation');
    assert.equal(t.grid.length,2);
  }
});

test('DG • les liens historiques et les notes tierces restent intacts',()=>{
  const t=fixture();
  t.row[9]='Réintégration';t.row[10]='04/12/2026';
  t.formulas[9]='=HYPERLINK("https://example.invalid";"Réintégration")';
  const r=t.run(event());
  assert.equal(r.ok,true);
  assert.match(r.message,/historique/);
  assert.deepEqual(t.writes,[[7,4,1,1]]);
  assert.equal(t.row[10],'04/12/2026');
  const u=fixture();
  u.notes[10]='Note à conserver';
  assert.equal(u.run(event()).ok,true);
  assert.equal(u.notes[10],'Note à conserver');
});

test('2027 externe • mise à jour des seules colonnes A et B, aucun contact, montant ou numéro modifié',()=>{
  const t=fixture(false),other=t.row.slice(2);
  assert.equal(t.run(event(),true).ok,true);
  assert.equal(t.writes.length,0);
  assert.equal(t.run(event()).ok,true);
  assert.equal(t.row[1],'Compagnons');
  assert.equal(t.run(event('Démission',{actif:false})).ok,true);
  assert.equal(t.row[0],0);
  assert.equal(t.run(event('Réintégration',{actif:true},{...member,actif:false})).ok,true);
  assert.equal(t.row[0],1);
  assert.deepEqual(t.row.slice(2),other);
  assert.deepEqual(t.writes,[[2,2,1,1],[2,1,1,1],[2,1,1,1]]);
});

test('listes annuelles • un conflit de rang exige une synchronisation explicite',()=>{
  for(const dg of [true,false]){
    const t=fixture(dg);
    t.row[dg?3:1]='Sociétaire';
    assert.equal(t.run(event()).ok,false);
    assert.equal(t.writes.length,0);
    assert.equal(t.run(event('Synchronisation',{statut:'Compagnon'})).ok,true);
    assert.equal(t.row[dg?3:1],dg?'Compagnon':'Compagnons');
    assert.equal(t.writes.length,1);
  }
});

test('mutation à dater • la fiche déjà retirée de la DG est désactivée sur le listing externe',()=>{
  const before={...member,actif:false,situation:'Mutation à dater'};
  const op=event('Mutation',{actif:false,situation:'Mutation',cayenne:'Nice'},before);
  const dg=fixture(),annual=fixture(false);
  dg.grid.pop();
  assert.equal(dg.run(op).ok,true);
  assert.equal(dg.writes.length,0);
  assert.equal(annual.run(op,true).ok,true);
  assert.equal(annual.row[0],1);
  assert.equal(annual.run(op).ok,true);
  assert.equal(annual.row[0],0);
  assert.equal(annual.run(op).ok,true);
  assert.deepEqual(annual.writes,[[2,1,1,1]]);
});

test('confirmation • la situation de la DG passe à Actif sans changer le rang, même à activité identique',()=>{
  const t=fixture(),annual=fixture(false);
  t.row[4]='À confirmer';
  const before={...member,situation:'À confirmer'};
  const op=event('Confirmation',{situation:'Actif'},before);
  assert.equal(t.run(op,true).ok,true);
  assert.equal(t.row[4],'À confirmer');
  assert.equal(t.run(op).ok,true);
  assert.equal(t.row[3],'Aspirant');
  assert.equal(t.row[4],'Actif');
  assert.equal(t.row[9],'Confirmation');
  assert.equal(annual.run(op).ok,true);
  assert.equal(annual.writes.length,0);
  const undo=event('Annulation',before,op.after);
  assert.equal(t.run(undo).ok,true);
  assert.equal(t.row[4],'À confirmer');
});

test('visiteurs • conservés dans le DG sans création externe ni maintien parmi les actifs du publipostage',()=>{
  const dg=fixture(),annual=fixture(false),missing=fixture(false);
  missing.grid.pop();
  const op=event('Changement de rang',{statut:'Visiteur'});
  assert.equal(dg.run(op).ok,true);
  assert.deepEqual(dg.row.slice(3,5),['Visiteur','Actif']);
  assert.equal(annual.run(op).ok,true);
  assert.deepEqual(annual.row.slice(0,2),[0,'Visiteur']);
  assert.equal(annual.run(event('Changement de rang',{statut:'Sociétaire'},op.after)).ok,true);
  assert.deepEqual(annual.row.slice(0,2),[1,'Sociétaire']);
  assert.equal(missing.run(event('Admission',op.after,null)).ok,true);
  assert.equal(missing.run(event('Confirmation',op.after)).ok,true);
  assert.equal(missing.writes.length,0);
});

test('listes annuelles • aucune publication de personne ou de coordonnées, y compris les formules',()=>{
  for(const dg of [true,false]){
    const t=fixture(dg);
    for(const op of [event('Admission',{},null),event('Coordonnées',{email:'confidentiel@example.invalid'}),
      event('Changement de rang',{statut:'=1+1'})]){
      assert.equal(t.run(op).ok,false);
    }
    t.grid.pop();
    assert.equal(t.run(event()).ok,false);
    assert.equal(t.run(event('Mutation',{actif:false})).ok,true);
    assert.equal(t.writes.length,0);
  }
});

test('listes annuelles • ambiguïtés, mauvaise année, changement de structure et formule bloquent la modification',()=>{
  for(const dg of [true,false]){
    const role=dg?3:1;
    for(const mutate of [
      t=>t.grid.push([...t.row]),
      t=>{t.sheet.getSheetId=()=>506151767;},
      t=>{t.header[role]='Colonne insérée';},
      t=>{t.row[dg?7:8]='autre@example.invalid';},
      t=>{t.row[dg?8:2]='AUTRE';},
      t=>{t.formulas[role]='=A1';},
      t=>{t.row[dg?4:0]='À confirmer';}
    ]){
      const t=fixture(dg);
      mutate(t);
      assert.equal(t.run(event()).ok,false);
      assert.equal(t.writes.length,0);
    }
  }
  const t=fixture(false);
  t.row[12]='75';
  assert.equal(t.run(event()).ok,false);
  assert.equal(t.writes.length,0);
});

test('listes annuelles • accès insuffisant signalé sans détail privé ni faux succès',()=>{
  const t=fixture(false);
  t.deny();
  const r=t.run(event());
  assert.equal(r.ok,false);
  assert.doesNotMatch(r.message,/Privé/);
  assert.equal(t.writes.length,0);
});

test('identité • correction ciblée dans les deux sens, aperçu, relance et annulation sans modifier les références',()=>{
  const op=event('Identité',{nom:'Durand',prenom:'Léane'});
  for(const dg of [true,false]){
    const t=fixture(dg),names=dg?[1,2]:[4,3];
    t.notes[10]='Note conservée';
    if(dg){t.row[9]='Historique';t.formulas[9]='=HYPERLINK("https://example.invalid")';}
    const expected=t.row.slice();
    assert.match(t.run(op,true).message,/liste partagée/);
    assert.equal(t.writes.length,0);
    expected[names[0]]='Durand';expected[names[1]]='Léane';
    assert.equal(t.run(op).ok,true);
    assert.deepEqual(t.row,expected);
    assert.equal(t.run(op).ok,true);
    assert.deepEqual(t.writes,[dg?[7,2,1,2]:[2,4,1,2]]);
    const undo=event('Annulation',{nom:member.nom,prenom:member.prenom},op.after);
    expected[names[0]]=member.nom;expected[names[1]]=member.prenom;
    assert.equal(t.run(undo).ok,true);assert.equal(t.run(undo).ok,true);
    assert.deepEqual(t.row,expected);assert.equal(t.writes.length,2);
    assert.equal(t.notes[10],'Note conservée');
  }
});

test('identité • accent corrigé seul, ligne archivée conservée inactive, aucun ajout aux listes',()=>{
  const before={...member,actif:false,situation:'Mutation',cayenne:'Nice'};
  const op=event('Identité',{...before,prenom:'Lea'},before);
  for(const dg of [true,false]){
    const t=fixture(dg);
    t.row[dg?4:0]=dg?'Inactif':0;
    t.row[dg?8:2]=dg?'NICE':'PARIS';
    const expected=t.row.slice();expected[dg?2:3]='Lea';
    assert.equal(t.run(op).ok,true);
    assert.deepEqual(t.row,expected);
    assert.deepEqual(t.writes,[dg?[7,3,1,1]:[2,4,1,1]]);
    const missing=fixture(dg);missing.grid.pop();
    assert.equal(missing.run(op).ok,true);
    assert.match(missing.run(event('Identité',{nom:'Nouvel'})).message,/Aucune fiche/);
    assert.equal(missing.writes.length,0);
  }
});

test('identité • l’e-mail valide la DG, la liaison M ou à défaut l’e-mail valide le fichier externe',()=>{
  const withoutMail={...member,email:''},withoutLink={...member,contactId:''};
  const noMail=event('Identité',{...withoutMail,nom:'Nouveau'},withoutMail);
  const noLink=event('Identité',{...withoutLink,nom:'Nouveau'},withoutLink);
  const a=fixture(),b=fixture(false),c=fixture(false);
  a.row[7]='';b.row[8]='';
  assert.equal(a.run(noMail).ok,false);assert.equal(a.writes.length,0);
  assert.equal(b.run(noMail).ok,true);assert.equal(b.row[4],'Nouveau');
  assert.equal(c.run(noLink).ok,true);assert.equal(c.row[4],'Nouveau');
  const d=fixture(false);
  d.row[12]='76';assert.equal(d.run(event('Identité',{nom:'Nouveau'})).ok,false);
  d.row[8]='';assert.equal(d.run(noLink).ok,false);assert.equal(d.writes.length,0);
});

test('identité • homonymes, autre ligne, formule, nouvelle adresse, saisie dangereuse ou modification concurrente bloquent la correction',()=>{
  for(const dg of [true,false]){
    const n=dg?1:4,p=dg?2:3,e=dg?7:8;
    const op=event('Identité',{nom:'Nouveau'});
    for(const mutate of [
      t=>{const row=t.row.slice();row[n]='Nouveau';row[e]='';row[12]='';t.grid.push(row);},
      t=>{const row=t.row.slice();row[n]='Léa';row[p]='Exemple';row[e]='';row[12]='';t.grid.push(row);},
      t=>{t.row[n]='Autre';},t=>{t.row[p]='';},t=>{t.row[e]='autre@example.invalid';},
      t=>{t.formulas[n]='=A1';},t=>{t.formulas[p]='=A1';},t=>{t.formulas[e]='=A1';},
      t=>{const get=t.sheet.getRange;t.sheet.getRange=(...args)=>{if(args[0]===(dg?7:2))t.row[n]='Modifié';return get(...args);};}
    ]){
      const t=fixture(dg);mutate(t);
      assert.equal(t.run(op).ok,false);assert.equal(t.writes.length,0);
    }
    for(const changes of [{nom:'=A1'},{nom:'Nouveau',email:'autre@example.invalid'},{nom:'Nouveau',statut:'Compagnon'}]){
      const t=fixture(dg);
      assert.equal(t.run(event('Identité',changes)).ok,false);assert.equal(t.writes.length,0);
    }
  }
});
