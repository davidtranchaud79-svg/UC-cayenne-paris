import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../src/Integrations.gs',import.meta.url),'utf8');
const pos=source.indexOf('function integrationMoneyAudit_(ss)');
assert.ok(pos>=0);
const ctx=vm.createContext({});
vm.runInContext(source.slice(pos),ctx);

function book(tables){
  let readCount=0;
  return {getSheetByName(name){
    if(!tables[name])return null;
    const values=tables[name];
    return {getLastRow(){return values.length+1;},getRange(row,col,number,width){
      readCount++;
      return {getDisplayValues(){return values.map(a=>a.slice(col-1,col+width)).slice(0,number);}};
    }};
  },getReads(){return readCount;}};
}

test('la comptabilité présente les contrôles sans contrepassation fictive',()=>{
  const b=book({
    CONTROLES:[['Solde ouverture','À VÉRIFIER'],['Compte de résultat','NON PRODUIT']],
    RAPPROCHEMENTS:[
      ['BRED','2026-03-02','2026-03-27','','','','','','20,00 €','','COMPTABILISÉ — ÉCART 0,00 €'],
      ['BRED','2026-08-01','2026-08-31','','','','','','0,00 €','','TOTAUX OK — NON COMPTABILISÉ']
    ],
    SUMUP_IMPORTS:[],
    SUMUP_RAPPROCHEMENTS:[['Rapport SumUp à déposer','','','','','','','','À EXAMINER']]
  });
  const result=ctx.integrationMoneyAudit_(b);
  assert.match(result.join(' | '),/2 contrôle\(s\)/);
  assert.match(result.join(' | '),/1 relevé\(s\)/);
  assert.match(result.join(' | '),/1 ligne\(s\) affichent 20 €/);
  assert.match(result.join(' | '),/0 import\(s\)/);
  assert.match(result.join(' | '),/1 rapprochement\(s\)/);
  assert.equal(b.getReads(),3);
});

test('la synthèse des quittances ne confond pas envoi et réception',()=>{
  const b=book({
    SUIVI_ENVOIS_AUTO:[
      ['K1','','','','','','','','','ENVOYÉ'],
      ['K2','','','','','','','','','ENVOYÉ'],
      ['K1','','','','','','','','','ENVOYÉ']
    ],
    JOURNAL_QUITTANCES:[['','','','','','','','IGNORE'],['','','','','','','','OK']]
  });
  const lines=ctx.integrationQuittanceAudit_(b).join(' | ');
  assert.match(lines,/3 entrée\(s\).*ENVOYÉ/);
  assert.match(lines,/1 clé\(s\).*double/);
  assert.match(lines,/1 entrée\(s\) ignorées/);
  assert.match(lines,/non prouvée/);
});
