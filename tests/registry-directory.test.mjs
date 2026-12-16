import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const code=readFileSync(new URL('../src/BureauDirectories.gs',import.meta.url),'utf8');

function fixture(){
  const contacts=[['N Mat','N Fact','Nom','Prénom','Statut','Email','Paiement']];
  contacts[0][24]='Identifiant membre interne';
  const listing=[['Actif (1/0)','Statut','Cayenne','Prénom','Nom']];
  listing[0][12]='N Mat (liaison)';
  const addContact=(key,nom='MARTIN',prenom='Léa')=>{
    const row=[contacts.length,'Facture '+contacts.length,nom,prenom,'Aspirant','',1];
    row[24]=key;contacts.push(row);
  };
  const addMember=(key,active,nom='Martin',prenom='Lea')=>{
    const row=[active,'Aspirant','Paris',prenom,nom];row[12]=key;listing.push(row);
  };
  function sheet(data){
    return {getLastRow:()=>data.length,getMaxColumns:()=>26,getRange(r,c,h,w){
      return {getDisplayValues:()=>Array.from({length:h},(_,i)=>
        Array.from({length:w},(_,j)=>String(data[r+i-1]?.[c+j-1]??'')))};
    }};
  }
  let reads=0;
  const book={getSheetByName:n=>n==='Contacts'?sheet(contacts):n==='listing 2026'?sheet(listing):null};
  const context=vm.createContext({
    assertBureauAccess_(token){if(token!=='test-bureau')throw Error('Accès refusé');},
    integrationRegistry_(){reads++;return sheet([[],['Listing et publipostage','fake-test-data-book-2026']]);},
    SpreadsheetApp:{openById:()=>book}
  });
  vm.runInContext(code,context);
  return {addContact,addMember,contacts,listing,reads:()=>reads,
    directory:(token='test-bureau')=>context.getBureauDirectory('contacts',token)};
}

test('Répertoire • la sortie puis la réintégration suivent M/Y et ne changent aucune facture',()=>{
  const f=fixture();
  assert.throws(()=>f.directory('autre'),/Accès refusé/);assert.equal(f.reads(),0);
  f.addContact('42');f.addContact('14','DUPONT');
  f.addMember('14',1,'Dupont');f.addMember('42',0);
  const old=structuredClone(f.contacts),result=f.directory();
  assert.equal(result.rows.length,1);assert.equal(result.rows[0].nom,'DUPONT');
  assert.equal(result.rows[0].facture,'Facture 2');
  assert.equal('contactId' in result.rows[0],false);
  f.listing[2][0]=1;
  assert.equal(f.directory().rows.length,2);
  assert.deepEqual(f.contacts,old);
});

test('Répertoire • conserver les identités incertaines, identifiants absents ou dupliqués et états non renseignés',()=>{
  for(const setup of [
    f=>f.addMember('1',0), // ne pas utiliser N Mat, qui dépend de la ligne
    f=>f.addMember('42',0,'Autre'),
    f=>f.addMember('42',''),
    f=>{f.addMember('42',0);f.addMember('42',1);},
    f=>{f.addMember('42',0);f.addContact('42','Autre');},
    f=>{f.addMember('42',0);f.contacts[1][24]='';},
    f=>{f.addMember('42',0);f.listing[0][12]='Autre colonne';}
  ]){
    const f=fixture();f.addContact('42');setup(f);
    assert.equal(f.directory().rows.length,f.contacts.length-1);
  }
});

test('Répertoire • une seconde clé Y hors de la page affichée empêche aussi le masquage',()=>{
  const f=fixture();f.addContact('42');f.addMember('42',0);
  for(let i=0;i<249;i++)f.addContact(String(100+i),'Autre');
  f.addContact('42');
  const result=f.directory();
  assert.equal(result.hasMore,true);assert.equal(result.rows.length,250);
});
