import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

function fixture(){
  let authorized=false,reads=0,writes=0;
  const dg=[...Array.from({length:5},()=>Array(16).fill('')),
    ['', 'Nom','Prénom','Statut','Situation 2027','Métier','Téléphone','E-mail','Cayenne 2027','Dernier mouvement','Date d’effet enregistrée','Mutation vers','Observations / écarts','Réf. DG','Réf. 1er en ville','Réf. publipostage'],
    ['', 'BONNET','Lina','Aspirant','Actif','Cuisinière','','lina@example.fr','PARIS','','','','','','',''],
    ['', 'MOREAU','Paul','Compagnon','Mutation','Pâtissier','','paul@example.fr','NICE','Mutation','','Nice','','','','']];
  const contacts=[
    ['N Mat','N Fact','Nom','Prénom','Statut','Email','Paiement','Type d’envoi','Envoyer','Appel à cotisation envoyé','Relance envoyée','Reçu fiscal envoyé','Template Key','Envoyé le','Erreur','Note','Téléphone','Adresse','Code postal','Ville','Cayenne','Nom de province'],
    ['12','45','BERNARD','Lucie','Sociétaire','lucie@example.fr','Réglé','','','','','','','','','','','','','','','']
  ];
  const sheet=(grid)=>({
    getLastRow(){reads++;return grid.length;},
    getRange(row,col,n,m){
      reads++;return {getDisplayValues(){return Array.from({length:n},(_,i)=>
        Array.from({length:m},(_,j)=>String(grid[row+i-1]?.[col+j-1]??'')));}};
    }
  });
  const register={getLastRow(){reads++;return 3;},getRange(){reads++;return {getDisplayValues(){
    return [['Listing DG 2027','1NSQKxQ8fDp2tghRoZJIQ-QfBf4xfSc2FacpcbsnZoXs'],['Listing et publipostage','16NO6W5io5CoDPZb9m4GuaFUF1PtojsAD_5xwYTox0hI']];}};}};
  const context=vm.createContext({
    Date,
    assertBureauAccess_(token){if(token!=='bureau')throw Error('Interdit');authorized=true;},
    integrationRegistry_(){if(!authorized)throw Error('Registre consulté avant contrôle');return register;},
    SpreadsheetApp:{openById(id){if(!authorized)throw Error('Classeur consulté avant contrôle');
      const grid=id.startsWith('1NS')?dg:contacts;
      return {getSheetByName(name){if(name==='Contacts'&&grid!==contacts)return null;if(name==='listing 2027 dg'&&grid!==dg)return null;return sheet(grid);}};}}
  });
  vm.runInContext(read('src/BureauDirectories.gs'),context);
  return {context,getReads:()=>reads,getWrites:()=>writes};
}

test('le répertoire DG exige une session Bureau et présente des fiches en lecture seule',()=>{
  const {context,getReads,getWrites}=fixture();
  assert.throws(()=>context.getBureauDirectory('dg','membre'),/Interdit/);
  assert.equal(getReads(),0);
  const x=context.getBureauDirectory('dg','bureau');
  assert.equal(x.readOnly,true);assert.equal(x.rows.length,2);
  assert.equal(x.rows.find(r=>r.nom==='MOREAU')?.situation,'Mutation');
  assert.equal(x.rows.find(r=>r.nom==='BONNET')?.statut,'Aspirant');
  assert.equal(getWrites(),0);
  assert.ok(!JSON.stringify(x).includes('docs.google.com'));
});

test('les contacts HTML ne modifient pas les factures et ne donnent aucun lien Sheets',()=>{
  const {context}=fixture();
  const x=context.getBureauDirectory('contacts','bureau');
  assert.equal(x.rows.length,1);
  assert.equal(x.rows[0].nom,'BERNARD');
  assert.equal(x.rows[0].facture,'45');
  assert.equal(x.rows[0].email,'lucie@example.fr');
  assert.equal(x.readOnly,true);
  assert.equal(Object.keys(x).includes('url'),false);
  assert.throws(()=>context.getBureauDirectory('arbitraire','bureau'),/inconnu/);
});

test('les écrans internes affichent les données avec textContent et libèrent les données à la déconnexion',()=>{
  const s=read('src/Admin.html');
  for(const id of ['screen-listing-publipostage','screen-listing-dg','bureauContactsSearch','bureauDgSearch'])assert.ok(s.includes('id="'+id+'"'));
  assert.match(s,/getBureauDirectory\(cfg.kind,token\)/);
  assert.match(s,/name.textContent=/);
  assert.match(s,/identity.textContent=/);
  assert.match(s,/function clearBureauDirectories\(\)/);
  const logout=s.slice(s.indexOf('function lockSession()'),s.indexOf('function ',s.indexOf('function lockSession()')+10));
  assert.match(logout,/clearBureauDirectories\(\)/);
  assert.doesNotMatch(s.slice(s.indexOf('id="screen-applications"'),s.indexOf('id="screen-dashboard"')),/href="https:\/\/docs\.google\.com\/spreadsheets\/d\//);
});
