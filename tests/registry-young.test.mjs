import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=readFileSync(new URL('../src/RegistryYoung.gs',import.meta.url),'utf8');
const headers=['ID jeune','Secteur','Nom','Prénom','Métier','Statut','Province','Date admission','Parrain','N° adhérent','Email','Téléphone','Entrée / visite Union','Entreprise','Adresse entreprise','Chef ou responsable','Bureau des jeunes','Situation','Dernière mise à jour','Version','Ordre automatique des jeunes (technique)'];
const person={id:'UC-123',nom:'Martin',prenom:'Andréa',metier:'Charpentier',province:'',statut:'Aspirant',actif:true,
  secteur:'Bâtiment',jeune:true,cayenne:'Paris',situation:'Actif',email:'a@example.test',telephone:'0123456789',youngId:'J-2020-001',contactId:'25'};
const initial=[person.youngId,person.secteur,person.nom,person.prenom,person.metier,person.statut,'','2020-01-01','P','N',
  person.email,person.telephone,'M','N','O','P','Oui','Confirmé','2025-01-01',6,35];
const op=(type,changes,before=person)=>({id:'m-1',actor:'test',date:'2026-12-01',type,before,after:{...before,...changes},fields:Object.keys(changes)});
function fixture(empty=false){
  const grid=[[...headers]],links=[['ID jeune','N Mat listing','Base listing JSON','Base suivi JSON']];
  if (!empty) {grid.push([...initial]);links.push([person.youngId,25,'original','original']);}
  const writes=[],formulas=new Set();
  function sheet(data){
    return {
      getLastRow:()=>data.length,getMaxRows:()=>1000,
      getRange(r,c,h=1,w=1){
        const map=f=>Array.from({length:h},(_,i)=>Array.from({length:w},(_,j)=>f(r+i-1,c+j-1)));
        return {
          getDisplayValues:()=>map((i,j)=>String(data[i]?.[j]??'')),
          getDisplayValue:()=>String(data[r-1]?.[c-1]??''),
          getFormulas:()=>map((i,j)=>formulas.has(j+1)?'=1':''),
          setValues(rows){
            writes.push({r,c,h,w});
            assert.equal(rows.length,h);
            map((i,j)=>{
              const value=rows[i-r+1][j-c+1];
              assert.ok(value!=null);
              assert.doesNotMatch(String(value),/^=/);
              (data[i]??=[])[j]=value;
            });
          }
        };
      }
    };
  }
  const book={getSheetByName(name){
    if (name==='Jeunes')return sheet(grid);
    if (name==='Liaison publipostage')return sheet(links);
    throw Error('Aucun accès autorisé à '+name);
  }};
  const regNorm_=v=>String(v||'').normalize('NFD').toUpperCase().replace(/[^A-Z0-9]/g,'');
  const ctx=vm.createContext({
    regNorm_,regName_:(nom,prenom)=>regNorm_(nom)+'|'+regNorm_(prenom),
    regSafe_:v=>typeof v==='string'&&v.startsWith('=')?"'"+v:v,
    regRole_:s=>s==='Vétéran'?'Compagnon vétéran':s, regDate_:s=>new Date(s+'T12:00:00Z')
  });
  vm.runInContext(source,ctx);
  return {grid,links,formulas,writes,apply:(operation,preview=false)=>ctx.registryYoung_(book,operation,preview)};
}

test('1er en ville · passage Compagnon, historique conservé, rejeu et annulation',()=>{
  const {grid,writes,apply,links}=fixture();
  const passage=op('Changement de rang',{statut:'Compagnon',jeune:false});
  assert.equal(apply(passage,true).ok,true);
  assert.equal(writes.length,0);
  assert.equal(apply(passage).ids.youngId,person.youngId);
  assert.equal(grid[1][5],'Compagnon');
  assert.equal(grid[1][17],'Archivé — Compagnon');
  assert.equal(grid[1][19],7);
  const count=writes.length;
  assert.equal(apply(passage).ok,true);
  assert.equal(writes.length,count);
  assert.ok(apply(op('Annulation',{statut:'Aspirant',jeune:true},passage.after)).ok);
  assert.equal(grid[1][19],8);
  assert.equal(grid[1][17],'Confirmé');
  for(let i=0;i<initial.length;i++) if(i!==18&&i!==19)assert.equal(grid[1][i],initial[i]);
  assert.deepEqual(links[1],[person.youngId,25,'original','original']);
});

test('1er en ville · départ, réintégration de la même fiche et aucune suppression',()=>{
  for (const type of ['Mutation','Décès','Démission']) {
    const {apply,grid}=fixture();
    const out=op(type,{actif:false,jeune:false,situation:type});
    assert.ok(apply(out).ok);
    assert.equal(grid[1][17],'Archivé — retrait');
    assert.equal(grid[1][5],initial[5]);
    assert.equal(apply(op('Coordonnées',{telephone:'0102030405'})).ok,false);
    assert.ok(apply(op('Réintégration',{statut:'Sociétaire',actif:true,jeune:true,situation:'Actif'},out.after)).ok);
    assert.equal(grid.length,2);
    assert.equal(grid[1][17],'Confirmé');
    assert.equal(grid[1][5],'Sociétaire');
    assert.equal(grid[1][0],initial[0]);
  }
});

test('1er en ville · admission, identifiant stable et liaison différée sans doublons',()=>{
  const {grid,writes,apply,links}=fixture(true);
  const admission=op('Admission',{...person,youngId:'',contactId:'',statut:'Visiteur',metier:'=3+8'},null);
  assert.ok(apply(admission,true).ok);
  assert.equal(writes.length,0);
  const entry=apply(admission);
  assert.ok(entry.ok);
  assert.equal(grid[1][0],entry.ids.youngId);
  assert.equal(grid[1][4],"'=3+8");
  assert.equal(grid[1][5],'Visiteur');
  assert.equal(grid[1][7].toISOString(),'2026-12-01T12:00:00.000Z');
  assert.equal(grid[1][19],1);
  assert.equal(links.length,1);
  admission.after.contactId='134';
  assert.ok(apply(admission).ok);
  assert.ok(apply(admission).ok);
  assert.deepEqual(links[1],[entry.ids.youngId,134]);
  assert.equal(links.length,2);
  assert.equal(grid.length,2);
  assert.equal(writes.length,2);
  const cancel=op('Annulation',{actif:false,jeune:false},admission.after);
  assert.ok(apply(cancel).ok);
  assert.equal(grid[1][17],'Archivé — retrait');
});

test('1er en ville · vérification du secteur et ambiguïtés sans écriture',()=>{
  const fresh=fixture(true);
  assert.equal(fresh.apply(op('Admission',{...person,youngId:'',secteur:'Autre'},null)).ok,false);
  assert.equal(fresh.apply(op('Synchronisation',{})).ok,false);
  assert.equal(fresh.writes.length,0);
  for(const mutate of [
    f=>f.grid[0][17]='Mauvaise colonne',
    f=>f.grid.push([...initial]),
    f=>f.links[1][1]=77,
    f=>f.grid[1][0]='J-écrasé',
    f=>f.grid[1][2]='Autre nom',
    f=>f.grid[1][5]='Visiteur',
    f=>f.formulas.add(6),
    f=>f.grid[1][19]='inconnu'
  ]) {
    const f=fixture();mutate(f);
    assert.equal(f.apply(op('Changement de rang',{statut:'Sociétaire'})).ok,false);
    assert.equal(f.writes.length,0);
  }
});

test('1er en ville · seules les coordonnées demandées changent, préservation des écarts',()=>{
  const {apply,grid,writes}=fixture();
  grid[1][5]='Sociétaire';grid[1][17]='Situation à confirmer';
  grid[1][10]='autre@example.test';grid[1][6]='Province conservée';
  assert.equal(apply(op('Coordonnées',{email:'misajour@example.test'})).ok,false);
  assert.equal(writes.length,0);
  assert.equal(apply(op('Coordonnées',{telephone:'0100000000'})).ok,true);
  assert.equal(grid[1][5],'Sociétaire');
  assert.equal(grid[1][17],'Situation à confirmer');
  assert.equal(grid[1][10],'autre@example.test');
  assert.equal(grid[1][11],'0100000000');
  const result=apply(op('Synchronisation',{}));
  assert.ok(result.ok&&result.incomplete);
  assert.match(result.message,/e-mail.*téléphone/);
  assert.equal(grid[1][5],'Aspirant');
  assert.equal(grid[1][6],'Province conservée');
  assert.equal(grid[1][10],'autre@example.test');
  assert.equal(grid[1][11],'0100000000');
  assert.equal(grid[1][17],'Confirmé');
});

test('1er en ville · synchroniser uniquement les champs vides sans écraser un métier ou un secteur',()=>{
  const f=fixture(),sync=op('Synchronisation',{province:'Bretagne',metier:'Cuisinier',secteur:'Métiers de bouche'});
  const preview=f.apply(sync,true);
  assert.ok(preview.incomplete&&preview.ok);assert.equal(f.writes.length,0);
  assert.match(preview.message,/secteur.*métier/);
  assert.ok(f.apply(sync).incomplete);
  assert.equal(f.grid[1][6],'Bretagne');assert.equal(f.grid[1][4],person.metier);assert.equal(f.grid[1][1],person.secteur);
  const count=f.writes.length;
  assert.ok(f.apply(sync).incomplete);assert.equal(f.writes.length,count);
});

test('1er en ville · une synchronisation rétablit le lien manquant après double contrôle, une seule fois',()=>{
  const f=fixture(),sync=op('Synchronisation',{});
  f.links.pop();
  f.grid[1][10]='A@example.test';f.grid[1][11]='+33 1 23 45 67 89';
  const initial=structuredClone(f.grid);
  assert.match(f.apply(sync,true).message,/Liaison/);assert.equal(f.writes.length,0);
  assert.match(f.apply(sync).message,/rétablie/);
  assert.deepEqual(f.links[1],[person.youngId,25]);assert.deepEqual(f.grid,initial);
  assert.ok(f.apply(sync).ok);assert.equal(f.writes.length,1);
});

test('1er en ville · aucune liaison sans preuves indépendantes, y compris au second essai',()=>{
  for(const change of [
    f=>f.grid[1][10]='', f=>f.grid[1][11]='', f=>f.grid[1][10]='autre@example.test',
    f=>f.grid[1][11]='0122222222',
    f=>f.grid.push(['J-2020-002','','Leroy','Jean','','','','','','','j@example.test',person.telephone]),
    f=>f.operation.results=[{key:'contacts',ok:false}]
  ]){
    const f=fixture();f.links.pop();f.operation=op('Synchronisation',{});
    change(f);
    for (const dry of [true,false,false]) {
      const report=f.apply(f.operation,dry);
      assert.ok(report.incomplete);assert.match(report.message,/liaison/);
    }
    assert.equal(f.links.length,1);assert.equal(f.writes.length,0);
  }
});

test('1er en ville · la confirmation explicite réactive la fiche de retrait existante et signale une liaison absente',()=>{
  for(const linked of [true,false]){
    const f=fixture();
    f.grid[1][17]='Archivé — retrait';
    const review={...person,situation:'À confirmer',actif:false,jeune:false};
    if(!linked)f.links.pop();
    const confirm=op('Confirmation',{actif:true,jeune:true,situation:'Actif',statut:'Sociétaire'},review);
    assert.ok(f.apply(confirm,true).ok);assert.equal(f.writes.length,0);
    const result=f.apply(confirm);
    assert.equal(result.ok,true);assert.equal(!!result.incomplete,!linked);
    assert.equal(f.grid[1][17],'Confirmé');assert.equal(f.grid[1][5],'Sociétaire');
    assert.equal(f.grid[1][0],person.youngId);assert.equal(f.grid.length,2);
    assert.equal(f.links.length,linked?2:1);assert.equal(f.grid[1][7],initial[7]);
    assert.deepEqual(f.grid[1].slice(8,17),initial.slice(8,17));
  }
  const f=fixture();f.grid[1][17]='Archivé — Compagnon';
  assert.equal(f.apply(op('Confirmation',{actif:true,jeune:true,situation:'Actif'},{...person,situation:'À confirmer'})).ok,false);
  assert.equal(f.writes.length,0);
});

test('1er en ville · confirmer un dossier en attente puis annuler sans le classer en départ',()=>{
  const f=fixture();
  f.grid[1][17]='Situation à confirmer';
  const review={...person,situation:'À confirmer',actif:false,jeune:false,suiviJeune:true};
  const confirm=op('Confirmation',{actif:true,jeune:true,situation:'Actif'},review);
  assert.ok(f.apply(confirm).ok);
  assert.equal(f.grid[1][17],'Confirmé');
  const cancel=op('Annulation',{actif:false,jeune:false,situation:'À confirmer'},confirm.after);
  assert.ok(f.apply(cancel).ok);
  assert.equal(f.grid[1][17],'Situation à confirmer');
  assert.equal(f.grid.length,2);
});

test('1er en ville · une légère variante du nom exige les deux liens et les coordonnées concordantes',()=>{
  const move=op('Changement de rang',{statut:'Sociétaire'});
  for(const reset of [f=>f.links.pop(),f=>f.grid[1][10]='autre@example.test',f=>f.grid[1][11]='']) {
    const f=fixture();
    f.grid[1][2]='Martins';reset(f);
    assert.equal(f.apply(move).ok,false);
    assert.equal(f.writes.length,0);
  }
  const f=fixture();
  f.grid[1][2]='Martins';
  assert.ok(f.apply(move).ok);
  assert.equal(f.grid[1][2],'Martins');
  assert.equal(f.grid[1][5],'Sociétaire');
});

test('1er en ville · corriger les noms au même endroit, y compris les archives, sans réactiver ni recréer',()=>{
  for (const archived of [false,true]) {
    const {apply,writes,grid,links}=fixture();
    const before=archived?{...person,statut:'Compagnon',jeune:false}:person;
    if (archived){grid[1][17]='Archivé — Compagnon';grid[1][5]='Compagnon';}
    const snapshot=structuredClone(grid[1]),linkSnapshot=structuredClone(links);
    const correction=op('Identité',{nom:'Martin-Leclerc',prenom:'Andrée'},before);
    assert.ok(apply(correction,true).ok);
    assert.equal(writes.length,0);
    assert.equal(apply(correction).ids.youngId,person.youngId);
    assert.deepEqual(grid[1].slice(2,4),['Martin-Leclerc','Andrée']);
    assert.equal(grid[1][19],7);
    for(let i=0;i<snapshot.length;i++) if(![2,3,18,19].includes(i))assert.equal(grid[1][i],snapshot[i]);
    assert.deepEqual(writes.map(r=>[r.c,r.w]),[[3,2],[19,2]]);
    assert.ok(apply(correction).ok);
    assert.equal(writes.length,2);
    assert.ok(apply(op('Annulation',{nom:before.nom,prenom:before.prenom},correction.after)).ok);
    assert.equal(grid[1][19],8);
    assert.deepEqual(grid[1].slice(0,18),snapshot.slice(0,18));
    assert.deepEqual(links,linkSnapshot);assert.equal(grid.length,2);
  }
});

test('1er en ville · corriger seulement la casse ou un accent conserve les autres champs',()=>{
  const {grid,links,formulas,apply,writes}=fixture();
  grid[1][2]='MARTIN';formulas.add(3);links.pop();
  const correction=op('Identité',{prenom:'Andréà'});
  assert.ok(apply(correction).ok);assert.ok(apply(correction).ok);
  assert.deepEqual(grid[1].slice(2,4),['MARTIN','Andréà']);
  assert.deepEqual(writes.map(r=>[r.c,r.w]),[[4,1],[19,2]]);
  assert.equal(links.length,1);
});

test('1er en ville · une correction sans dossier ni lien ne crée rien, un ID absent ou orphelin est signalé',()=>{
  const {apply,links,writes,grid}=fixture(true);
  const correction=op('Identité',{nom:'Giraud'},{...person,youngId:''});
  const result=apply(correction);
  assert.equal(apply({...correction,before:null}).ok,false);
  assert.equal(result.ok,true);assert.match(result.message,/Aucune fiche/);
  assert.equal(apply(op('Identité',{nom:'Giraud'})).ok,false);
  links.push(['J-123',25]);
  assert.equal(apply(correction).ok,false);
  assert.equal(grid.length,1);assert.equal(writes.length,0);
});

test('1er en ville · refuser la correction en cas de doublon, conflit d’identité, formule ou version invalide',()=>{
  const correction=op('Identité',{nom:'Giraud',prenom:'Aline'});
  for(const mutate of [
    f=>f.grid[1][0]='J-999',
    f=>f.grid[1][2]='Inconnu',
    f=>f.grid[1][10]='autre@example.test',
    f=>f.grid.push(['J-222','','Martin','Andréa']),
    f=>f.grid.push(['J-222','','Giraud','Aline']),
    f=>f.grid.push(['J-222','','Aline','Giraud']),
    f=>f.grid[1][19]='inconnu',
    f=>f.links[1][1]=42,
    ...[3,4,19,20].map(column=>f=>f.formulas.add(column))
  ]) {
    const f=fixture();mutate(f);
    for(const dryRun of [true,false])assert.equal(f.apply(correction,dryRun).ok,false);
    assert.equal(f.writes.length,0);
  }
});

test('1er en ville · coordonnées et annulation sur dossier en attente ou archivé, sans changement de situation',()=>{
  for(const situation of ['Actif','À confirmer','Mutation à dater','Mutation','Démission','Décès']){
    const {apply,grid,writes,links}=fixture();
    const before={...person,situation,actif:situation==='Actif',jeune:situation==='Actif'};
    if(!before.actif)grid[1][17]=situation==='À confirmer'?'Situation à confirmer':'Archivé — retrait';
    const old=structuredClone(grid[1]),liaison=structuredClone(links);
    const changes={secteur:'Métiers de bouche',metier:'Cuisinier',province:'Touraine',email:'test@example.test',
      telephone:'+33100000000',adresse:'Adresse du listing',cp:'06000',ville:'Nice'};
    const expected=structuredClone(old);
    for(const [key,col] of [['secteur',1],['metier',4],['province',6],['email',10],['telephone',11]])expected[col]=changes[key];
    const correction=op('Coordonnées',changes,before);
    assert.equal(apply(correction,true).ok,true);assert.equal(writes.length,0);
    assert.equal(apply(correction).ok,true);assert.equal(apply(correction).ok,true);
    assert.equal(grid[1][19],7);assert.equal(grid.length,2);
    assert.deepEqual(grid[1].slice(0,18),expected.slice(0,18));assert.equal(grid[1][20],old[20]);
    const prior=Object.fromEntries(Object.keys(changes).map(k=>[k,before[k]]));
    const undo={...op('Annulation',prior,correction.after),contactEdit:true};
    assert.equal(apply(undo,true).ok,true);assert.equal(apply(undo).ok,true);
    assert.deepEqual(grid[1].slice(0,18),old.slice(0,18));assert.equal(grid[1][19],8);
    assert.deepEqual(links,liaison);
  }
});

test('1er en ville · une modification sans fiche liée ne crée ni fiche ni liaison',()=>{
  const absent=fixture(true);
  assert.equal(absent.apply(op('Coordonnées',{email:'a2@example.test'},{...person,youngId:''})).ok,true);
  assert.equal(absent.writes.length,0);assert.equal(absent.grid.length,1);assert.equal(absent.links.length,1);
  const known=fixture();known.links.pop();known.grid[1][0]='J-123';
  const existing=op('Coordonnées',{email:'corrige@example.test'},{...person,youngId:'J-123'});
  assert.equal(known.apply(existing).ok,true);
  assert.equal(known.links.length,1);
  assert.equal(known.grid[1][10],'corrige@example.test');
  assert.equal(known.apply(op('Coordonnées',{email:'tiers@example.test'},{...person,youngId:''})).ok,false);
});

test('1er en ville · une correction de coordonnées nécessite une liaison certaine, sans remplacer de formule',()=>{
  for(const mutate of [
    f=>f.grid[1][0]='J-404',f=>f.grid[1][2]='Autre',
    f=>f.grid.push(['J-999','','Dupont','Test','','','','','','','nouveau@example.test']),
    f=>f.links[1][1]=42,f=>f.grid[1][10]='concurrent@example.test',
    f=>f.grid[1][19]='non valide',...[11,12,19,20].map(c=>f=>f.formulas.add(c))
  ]){
    const f=fixture();mutate(f);
    const correction=op('Coordonnées',{email:'nouveau@example.test',telephone:'0100000000'});
    for(const preview of [true,false])assert.equal(f.apply(correction,preview).ok,false,String(mutate));
    assert.equal(f.writes.length,0);
  }
});
