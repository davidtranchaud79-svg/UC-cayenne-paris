import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createHash} from 'node:crypto';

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
  const grid=[header,row],writes=[],formulas={},notes={},reads=[],formats=[];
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
        getNotes:()=>data().map(a=>a.map((v,i)=>notes[c+i]||'')),
        setNote(value){mark();notes[c]=value;},
        setNumberFormat(value){formats.push([r,c,value]);return this;},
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
  return {book,sheet,grid,row,header,writes,reads,formulas,notes,formats,context,update:context.regDgIdentityUpdate_,deny:()=>{deny=true;},run:(op,dry=false)=>fn(book,op,dry)};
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

test('listes annuelles • ni ajout de personne, ni coordonnées sans référence, ni formules',()=>{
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

const profile={...member,id:'UC-42',telephone:'0102030405',metier:'Métier',adresse:'10 rue du Test',
  province:'Exemple',ville:'Paris',cp:'75001'};
function coordinates(changes,before=profile,undo=false){
  return {...event(undo?'Annulation':'Coordonnées',{...before,...changes},before),
    contactEdit:true,fields:Object.keys(changes)};
}
const corrected={email:'nouvelle@example.invalid',metier:'Menuisière',telephone:'+33 6 07 08 09 10',
  province:'Témoin',adresse:'8 rue du Test',cp:'01234',ville:'Autre'};
function filled(dg=true){
  const t=fixture(dg);
  if(dg)t.row[6]=profile.telephone;
  else{
    t.row.splice(5,3,profile.province,profile.metier,profile.telephone);
    t.row.splice(9,3,profile.adresse,profile.cp,profile.ville);
  }
  return t;
}

test('coordonnées • aperçu sans écriture, correction ciblée, relance et annulation sur la même ligne',()=>{
  for(const dg of [true,false]){
    const t=filled(dg),original=t.row.slice(),op=coordinates(corrected),expected=t.row.slice();
    const columns=dg?{5:'metier',6:'telephone',7:'email'}:
      {5:'province',6:'metier',7:'telephone',8:'email',9:'adresse',10:'cp',11:'ville'};
    for(const [index,k] of Object.entries(columns))expected[index]=corrected[k];
    const preview=t.run(op,true);
    assert.equal(preview.ok,true);assert.match(preview.message,/déjà publiés/);
    assert.doesNotMatch(preview.message,/invalid|75001|rue du Test/);
    assert.equal(t.writes.length+t.formats.length,0);
    assert.equal(t.run(op).ok,true);assert.deepEqual(t.row,expected);
    assert.equal(t.writes.length,Object.keys(columns).length);
    assert.equal(t.writes.at(-1)[1],dg?8:9);
    assert.deepEqual(t.formats,dg?[[7,7,'@']]:[[2,8,'@'],[2,11,'@']]);
    assert.equal(t.run(op).ok,true);
    assert.equal(t.writes.length,Object.keys(columns).length);
    const undo=coordinates(Object.fromEntries(op.fields.map(k=>[k,profile[k]])),op.after,true);
    assert.equal(t.run(undo).ok,true);assert.deepEqual(t.row,original);
    assert.equal(t.run(undo).ok,true);
    assert.equal(t.writes.length,2*Object.keys(columns).length);
    assert.equal(t.grid.length,2);
  }
});

test('coordonnées • ne diffuse jamais une donnée jusque-là absente et ne crée aucune fiche',()=>{
  for(const dg of [true,false]){
    const op=coordinates({email:corrected.email,telephone:corrected.telephone,secteur:'Bâtiment'});
    for(const mutate of [t=>{t.row[dg?7:8]='';},t=>t.grid.pop()]){
      const t=fixture(dg);mutate(t);
      assert.equal(t.run(op).ok,true);
      assert.equal(t.writes.length+t.formats.length,0);
    }
    const t=fixture(dg);
    assert.equal(t.run(op).ok,true);assert.equal(t.writes.length,1);
    assert.equal(t.row[dg?6:7],'');
    const ignore=filled(dg);
    for(const op of [coordinates({secteur:'Bâtiment'}),coordinates({email:profile.email}),
       coordinates({email:corrected.email},{...profile,actif:false,situation:'Démission'})]){
      assert.equal(ignore.run(op).ok,true);
    }
    assert.equal(ignore.reads.length+ignore.writes.length,0);
  }
  const t=fixture();
  assert.equal(t.run(coordinates({ville:'Autre',adresse:'10 rue du Sud'})).ok,true);
  assert.equal(t.reads.length,0);
});

test('coordonnées • formule, ambiguïté, destinataire distinct, écart ou changement simultané arrêtent les écritures',()=>{
  for(const dg of [true,false]){
    const mail=dg?7:8,phone=mail-1,n=dg?1:4;
    for(const mutate of [
      t=>{t.row[n]='Autre';},t=>{t.row[mail]='autre@example.invalid';},
      t=>{t.row[phone]='0101010101';},t=>{t.header[phone]='Autre';},
      t=>{t.formulas[phone]='=A1';},t=>{t.formulas[mail]='=A1';},t=>{t.formulas[n]='=A1';},
      t=>{t.row[dg?4:0]=dg?'Inactif':0;},
      t=>{t.row[dg?3:1]='Sociétaire';},
      t=>{if(dg)t.row[mail]='';else t.row[12]='76';},
      t=>{const r=t.row.slice();r[n]='Autre';r[mail]=corrected.email;r[12]='76';t.grid.push(r);},
      t=>{const r=t.row.slice();r[n]='Autre';r[12]='76';t.grid.push(r);},
      t=>{const get=t.sheet.getRange;t.sheet.getRange=(...args)=>{if(args[0]===(dg?7:2))t.row[phone]='0111111111';return get(...args);};}
    ]){
      const t=filled(dg);mutate(t);
      assert.equal(t.run(coordinates(corrected)).ok,false);
      assert.equal(t.writes.length+t.formats.length,0);
    }
    for(const changes of [{email:'=test@example.invalid'},{email:'invalide'},{telephone:'+33=2+2'},
      {metier:'=CODE()'},{metier:'@test'},{metier:'\u200b=1'},{email:corrected.email,contactId:'75'},
      {email:corrected.email,statut:'Compagnon'},{email:corrected.email,nom:'Autre'},{email:corrected.email,ambiguous:true}]){
      const t=filled(dg);
      assert.equal(t.run(coordinates(changes)).ok,false);
      assert.equal(t.writes.length+t.formats.length,0);
    }
  }
});

test('coordonnées • liaison DG et prénoms complets conservés après fusion, y compris en cas d’écart tiers',()=>{
  const b={...profile,dgNom:'EXEMPLE',dgPrenom:'Léa Odile Jeanne'};
  const t=filled(),op=coordinates({email:corrected.email,telephone:corrected.telephone},b);
  t.row[2]=b.dgPrenom;
  assert.equal(t.run(op).ok,true);
  assert.equal(t.row[7],corrected.email);assert.equal(t.row[2],b.dgPrenom);
  assert.equal(t.run(op).ok,true);assert.equal(t.writes.length,2);
  assert.equal(t.run(coordinates({email:b.email,telephone:b.telephone},op.after,true)).ok,true);
  assert.equal(t.row[7],b.email);assert.equal(t.row[2],b.dgPrenom);

  const u=filled();
  u.row[2]=b.dgPrenom;u.row[6]='0199999999';
  const proof=u.context.regDgProof_,matches=u.context.regDgMailMatches_;
  assert.equal(proof(b,b.email),'');
  assert.equal(matches({...b,email:corrected.email,dgProof:'invalide'},b.email),false);
  u.context.accessHash_=s=>createHash('sha256').update(s).digest('hex');
  const result=u.run(op);
  assert.equal(result.ok,false);assert.equal(u.writes.length,0);
  assert.match(result.dgProof,/^[a-f0-9]{64}$/);
  const linked={...op.after,dgProof:result.dgProof};
  assert.equal(matches(linked,b.email),true);assert.equal(matches(linked,corrected.email),true);
  assert.equal(matches({...linked,id:'Autre'},b.email),false);assert.equal(matches(linked,''),false);
  assert.equal(matches(linked,'autre@example.invalid'),false);
  const change=event('Changement de rang',{...linked,statut:'Compagnon'},linked);
  const other=u.row.slice();other[1]='Autre';u.grid.push(other);
  assert.equal(u.run(change).ok,false);assert.equal(u.writes.length,0);
  u.grid.pop();
  assert.equal(u.run(change).ok,true);assert.equal(u.row[3],'Compagnon');
  assert.equal(u.row[2],b.dgPrenom);assert.equal(u.row[7],b.email);
});

test('synchronisation • le rang est répercuté, les champs en écart ou absents restent signalés à chaque relance',()=>{
  for(const dg of [true,false]){
    const t=filled(dg),rank=dg?3:1,mail=dg?7:8;
    const op=event('Synchronisation',profile,profile);
    t.row[rank]='Sociétaire';t.row[mail]='autre@example.invalid';t.row[mail-2]='';
    if(!dg)t.row[9]='13 voie fictive';
    const original=t.row.slice();
    for(const dry of [true,false,false]){
      const r=t.run(op,dry);
      assert.equal(r.incomplete,true);assert.match(r.message,/Écart.*E-?mail/);
      assert.match(r.message,/non publiés.*Métier/);
      if(!dg)assert.match(r.message,/Adresse/);
      assert.doesNotMatch(r.message,/invalid|fictive|0102030405/);
      assert.equal(t.writes.length,dry?0:1);
      const expected=original.slice();if(!dry)expected[rank]=profile.statut;
      assert.deepEqual(t.row,expected);
    }
    t.row[mail]=profile.email.toUpperCase();t.row[mail-1]='+33 1 02 03 04 05';t.row[mail-2]=profile.metier;
    if(!dg)t.row[9]=profile.adresse;
    assert.equal(t.run(op).ok,true);assert.equal(t.run(op).incomplete,undefined);
    t.row[mail-1]='0199999999';
    assert.match(t.run(op,true).message,/Écart.*Téléphone/);
    assert.equal(t.run(op).incomplete,true);assert.equal(t.writes.length,1);
  }
  const dg=filled();
  dg.row[7]='témoin@example.invalid';dg.row[6]='';dg.row[3]='Sociétaire';
  const refused=dg.run(event('Synchronisation',profile,profile));
  assert.equal(refused.ok,false);assert.match(refused.message,/E-mail/);assert.equal(dg.writes.length,0);
});

test('coordonnées • le bilan distingue champ absent, fiche absente, correction partielle et correction complète',()=>{
  const op=coordinates({telephone:corrected.telephone,email:corrected.email});
  for(const dg of [true,false]){
    const t=fixture(dg);
    for(const dry of [true,false,false]){
      const r=t.run(op,dry);
      assert.equal(r.incomplete,true);assert.match(r.message,/non publiés.*Téléphone/);
      assert.equal(t.writes.length,dry?0:1);assert.equal(t.row[dg?6:7],'');
      assert.equal(t.row[dg?7:8],dry?profile.email:corrected.email);
    }
    t.grid.pop();
    const r=t.run(op);assert.equal(r.incomplete,true);assert.match(r.message,/Fiche absente/);
    assert.equal(t.writes.length,1);
    const ok=filled(dg);
    assert.equal(ok.run(op).ok,true);assert.equal(ok.run(op).incomplete,undefined);
    ok.header[dg?6:7]='Autre';
    const missing=ok.run(op,true);assert.equal(missing.ok,false);assert.match(missing.message,/Colonnes.*Téléphone/);
  }
});

// Ajout sur une grille de taille fixe. Les cellules hors des colonnes de
// l’adaptateur peuvent contenir des formules, des notes et des références.
function annualSheet(dg){
  const t=fixture(dg),first=dg?6:1,width=16;
  const notes=new Map(),formulas=new Map();
  t.grid.pop();
  t.context.registryMailPrivate_=()=>true;
  t.context.accessHash_=s=>createHash('sha256').update(s).digest('hex');
  t.sheet.getMaxRows=()=>1000;t.sheet.getMaxColumns=()=>width;
  t.sheet.getRange=(r,c,n=1,m=1)=>{
    const read=fn=>Array.from({length:n},(_,i)=>Array.from({length:m},(_,j)=>fn(r+i,c+j)));
    const value=(i,j)=>t.grid[i-first]?.[j-1]??'';
    const note=(i,j)=>notes.get(i+','+j)||'';
    return {
      getValues:()=>read(value),getDisplayValues:()=>read((i,j)=>String(value(i,j))),
      getFormulas:()=>read((i,j)=>formulas.get(i+','+j)||''),isPartOfMerge:()=>!!t.merged,
      getNotes:()=>read(note),getNote:()=>note(r,c),
      setNote(v){notes.set(r+','+c,v);t.writes.push(['note',r,c]);},
      setValues(data){
        if(t.interrupt)throw Error('Interruption');
        for(let i=0;i<n;i++)(t.grid[r+i-first]??=Array(width).fill('')).splice(c-1,m,...data[i]);
        t.writes.push(['valeurs',r,c,n,m]);
      }
    };
  };
  return Object.assign(t,{cellNotes:notes,cellFormulas:formulas});
}
function enrollment(type='Admission'){
  return event(type,profile,type==='Admission'?null:{...profile,actif:type!=='Réintégration',
    situation:type==='Confirmation'?'À confirmer':type==='Réintégration'?'Démission':'Actif'});
}

test('ajout annuel • accord explicite par cible, données minimales et relance sur la même ligne',()=>{
  for(const dg of [true,false])for(const type of ['Admission','Confirmation','Réintégration','Synchronisation']){
    const t=annualSheet(dg),op=enrollment(type),approved={...op,publishAnnual:true};
    const view=t.run(op,true);assert.equal(view.ok,false);assert.equal(view.annualPublication,true,view.message);
    assert.match(view.message,/Aucune coordonnée/);
    assert.equal(t.run(approved,true).annualPublication,true);
    for(const flag of [undefined,false,1,'oui'])assert.equal(t.run({...op,publishAnnual:flag}).ok,false);
    assert.equal(t.writes.length,0);
    const result=t.run(approved);assert.equal(result.ok,true,result.message);
    const row=t.grid[1],expected=Array(16).fill('');
    if(dg)expected.splice(1,8,profile.nom,profile.prenom,'Aspirant','Actif','','','','PARIS');
    else expected.splice(0,5,1,'Aspirant','PARIS',profile.prenom,profile.nom);
    assert.deepEqual(row,expected);assert.equal(t.cellNotes.size,1);
    assert.match([...t.cellNotes.values()][0],/^Liaison registre · [a-f0-9]{64}$/);
    const replay=t.run(approved);
    assert.equal(replay.ok,true,replay.message);
    assert.equal(t.run(op,true).annualPublication,undefined);
    assert.equal(t.grid.length,2);assert.equal(t.writes.length,2);
    const synced=t.run(enrollment('Synchronisation'));
    assert.equal(synced.incomplete,true);assert.match(synced.message,/non publiés/);
    assert.equal(t.writes.length,2);assert.deepEqual(row,expected);
    const renamed=event('Identité',{...profile,nom:'Autre'},profile);
    assert.equal(t.run(renamed).ok,true);assert.equal(row[dg?1:4],'Autre');
    const before=t.writes.length;
    const duplicate=t.run(approved);
    assert.equal(duplicate.ok,false);assert.equal(t.writes.length,before);
  }
});

test('ajout annuel • partage, identité, place ou structure non vérifiés bloquent même avec accord',()=>{
  for(const dg of [true,false]){
    for(const alter of [
      t=>{t.context.registryMailPrivate_=()=>false;},
      t=>{delete t.context.registryMailPrivate_;},
      t=>{t.header[dg?5:6]='Inconnue';},
      t=>{t.sheet.getSheetId=()=>1;},
      t=>{t.sheet.getMaxRows=()=>t.sheet.getLastRow();},
      t=>{t.cellFormulas.set((dg?7:2)+',16','=IF(FALSE;1;"")');},
      t=>{t.cellNotes.set((dg?7:2)+',16','À garder');},
      t=>{t.merged=true;},
      t=>{t.grid.push(t.row);},
      t=>{const r=t.row.slice();r[dg?1:4]='Autre';r[dg?7:8]='';r[dg?6:7]='+33 1 02 03 04 05';r[12]='';t.grid.push(r);},
      (t,op)=>{op.after.ambiguous=true;},(t,op)=>{op.after.nom='=A2';},(t,op)=>{op.after.id='';},
      (t,op)=>{op.after.statut='=A2';},(t,op)=>{op.after.situation='À confirmer';}
    ]){
      const t=annualSheet(dg),op={...enrollment(),publishAnnual:true};alter(t,op);
      const preview=t.run(op,true);assert.equal(preview.ok,false);assert.equal(preview.annualPublication,undefined);
      assert.equal(t.run(op).ok,false);assert.equal(t.writes.length,0);
    }
    const t=annualSheet(dg),op={...enrollment(),publishAnnual:true};
    let checked=0;t.context.registryMailPrivate_=()=>++checked===1;
    assert.equal(t.run(op).ok,false);assert.equal(t.writes.length,0);
    t.context.registryMailPrivate_=()=>true;t.interrupt=true;
    assert.equal(t.run(op).ok,false);assert.equal(t.writes.length,1);
    t.interrupt=false;
    assert.equal(t.run(op).ok,true);assert.equal(t.grid.length,2);assert.equal(t.writes.length,2);
  }
});

test('liste externe • total fixe et références préservés, seule une ligne libre comprise dans la somme peut être utilisée',()=>{
  const reserved=annualSheet(false),op={...enrollment('Confirmation'),publishAnnual:true};
  const other=[1,'Aspirant','PARIS','Ali','Témoin','','','','autre@example.invalid','','','','77',5,'ref','fact'];
  const total=['1',...Array(15).fill('')];
  reserved.grid.push([...other],Array(16).fill(''),[...total]);
  reserved.cellFormulas.set('4,1','=SUM($A$2:$A$3)');
  assert.equal(reserved.run(op,true).annualPublication,true);
  assert.equal(reserved.run(op).ok,true);assert.equal(reserved.run(op).ok,true);
  assert.equal(reserved.grid.length,4);assert.deepEqual(reserved.grid[1],other);
  assert.deepEqual(reserved.grid[3],total);assert.equal(reserved.cellFormulas.get('4,1'),'=SUM($A$2:$A$3)');
  assert.deepEqual(reserved.writes,[['note',3,5],['valeurs',3,1,1,5]]);
  const full=annualSheet(false);
  full.grid.push([...other],[...total]);full.cellFormulas.set('3,1','=SUM(A2:A2)');
  assert.match(full.run(op,true).message,/avant le total/);
  assert.equal(full.run(op).ok,false);assert.equal(full.writes.length,0);
});

test('pied externe • une seule requête autorisée crée la ligne avant la somme et préserve les anciennes références',()=>{
  const t=annualSheet(false),op={...enrollment('Confirmation'),publishAnnual:true};
  const other=[1,'Aspirant','PARIS','Ali','Témoin','','','','autre@example.invalid','','','','77',5,'ref','fact'];
  const total=[1,...Array(12).fill(''),1000,'',''];
  t.grid.push([...other],[...total]);
  const lookup=(r,col)=>'=IF(M'+r+'="";"";XLOOKUP(M'+r+';Contacts!$Y$2:$Y;Contacts!$'+col+'$2:$'+col+';""))';
  t.cellFormulas.set('3,1','=SUM(A2:A2)');t.cellFormulas.set('3,15',lookup(3,'A'));t.cellFormulas.set('3,16',lookup(3,'B'));
  t.book.getId=()=>'classeur-annuel-fictif-2027';
  t.context.ScriptApp={getOAuthToken:()=>'jeton-fictif'};
  const properties={sheetId:t.sheet.getSheetId()};
  let posts=0,available=false;
  const response=obj=>({getResponseCode:()=>available?200:403,getContentText:()=>JSON.stringify(obj)});
  t.context.UrlFetchApp={fetch(url,options){
    if(!options.method)return response({sheets:[{properties}]});
    posts++;
    const p=JSON.parse(options.payload);
    assert.deepEqual(p.requests[0].insertDimension.range,{sheetId:properties.sheetId,dimension:'ROWS',startIndex:2,endIndex:3});
    assert.equal(p.requests.length,3);assert.equal(p.requests[1].updateCells.start.rowIndex,2);
    assert.equal(p.requests[2].updateCells.start.rowIndex,3);
    const inserted=p.requests[1].updateCells.rows[0].values,foot=p.requests[2].updateCells.rows[0].values;
    assert.equal(foot[0].userEnteredValue.formulaValue,'=SUM(A2:A3)');
    assert.equal(inserted.length,5);
    t.grid.splice(2,0,[1,'Aspirant','PARIS','Léa','Exemple',...Array(11).fill('')]);
    t.cellNotes.set('3,5',inserted[4].note);
    foot[13]={formattedValue:'1000'};
    for(const [i,col] of ['A','B'].entries())foot[14+i]={userEnteredValue:{formulaValue:lookup(4,col)}};
    const rowData=[{values:inserted},{values:foot}];
    return response({updatedSpreadsheet:{sheets:[{properties,data:[{rowData}]}]}});
  }};
  assert.equal(t.run(op,true).annualPublication,undefined);
  available=true;t.grid[2][13]=999;
  assert.equal(t.run(op).ok,false);
  t.grid[2][13]=1000;
  assert.equal(t.run(op,true).annualPublication,true);
  assert.equal(t.run({...op,publishAnnual:false}).ok,false);assert.equal(posts,0);
  assert.equal(t.run(op).ok,true);assert.equal(t.run(op).ok,true);
  assert.equal(posts,1);assert.deepEqual(t.grid[1],other);assert.deepEqual(t.grid[3],total);
});
