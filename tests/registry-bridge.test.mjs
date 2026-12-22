import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const source=['Registry.gs','RegistryBridge.gs']
  .map(name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8')).join('\n');
const ctx={clean_:v=>String(v??'').trim(),SpreadsheetApp:{flush(){}}};
vm.runInNewContext(source,ctx);
const legacy=line=>['A','B'].map(col=>'=IF(M'+line+'="";"";XLOOKUP(M'+line+';Contacts!$Y$2:$Y;Contacts!$'+col+'$2:$'+col+';""))');
function fixture(n=1){
  const listing=[],contacts=[],external=[],formulas=[];
  for(let i=0;i<n;i++){
    const id=String(i+71),last='Exemple-'+i;
    const row=['1','Aspirant','PARIS','Noé',last,'','','','mail@example.invalid','','','',id];
    listing.push(row);
    external.push(row.slice());
    const contact=Array(25).fill('');
    contact.splice(0,4,String(i+1),'2026-'+String(i+1).padStart(2,'0'),last,'Noe');
    contact[24]=id;
    contacts.push(contact);
    formulas.push(legacy(i+2));
  }
  return {listing,contacts,external,formulas};
}
const plan=d=>JSON.parse(JSON.stringify(ctx.regNumberPlan_(d.listing,d.contacts,d.external,d.formulas)));

test('liaison • reprend les deux références historiques à partir de M/Y, indépendamment de l’ordre des lignes',()=>{
  const d=fixture(98);
  d.external.push(['98']);d.formulas.push(legacy(100));
  d.contacts.reverse();d.listing.reverse();
  const copy=structuredClone(d);
  const {rows,linked,unresolved}=plan(d);
  assert.deepEqual(d,copy);
  assert.equal(linked,98);
  assert.equal(unresolved,0);
  assert.equal(rows[98],null);
  assert.match(rows[0][0],/;1;"À relier"/);
  assert.match(rows[0][1],/;"2026-01";"À relier"/);
  assert.match(rows[97][1],/;"2026-98";"À relier"/);
  for(const formula of rows[0]){
    assert.match(formula,/UC-LIAISON/);
    assert.ok(formula.includes('$A2&""="1"'));
    assert.ok(formula.includes('$M2&""="71"'));
    assert.ok(formula.includes('COUNTIF($M$2:$M;$M2)=1'));
    assert.doesNotMatch(formula,/Exemple|No[eé]|@|Contacts|IMPORTRANGE|XLOOKUP|,/);
  }
  d.formulas=rows.map((pair,i)=>pair||d.formulas[i]);
  assert.deepEqual(plan(d),{rows,linked,unresolved});
});

test('liaison • les clés, noms, numéros et références doivent tous être uniques et valides',()=>{
  for(const mutate of [
    d=>d.contacts.pop(),
    d=>d.listing.pop(),
    d=>{d.contacts[0][24]='072';},
    d=>{d.listing[0][12]='';},
    d=>{d.external[0][12]='';},
    d=>{d.listing[0][0]='0';},
    d=>{d.contacts[0][2]='Autre';},
    d=>{d.external[0][3]='Noé Paul';},
    d=>{d.listing[0][4]='';},
    d=>{d.contacts[0][0]='1.2';},
    d=>{d.contacts[0][0]='0';},
    d=>{d.contacts[0][1]='2026-00';},
    d=>{d.contacts[0][1]='=1+1';},
    d=>{d.contacts[0][1]='2026-01";IMPORTDATA("x")';},
    d=>{const row=d.contacts[0].slice();row[24]='9';row[2]='Autre';row[0]='2';d.contacts.push(row);},
    d=>{const row=d.contacts[0].slice();row[24]='9';row[2]='Autre';row[1]='2026-02';d.contacts.push(row);},
    d=>{const row=d.contacts[0].slice();row[2]='Autre';row[0]='2';row[1]='2026-02';d.contacts.push(row);},
    d=>{const row=d.listing[0].slice();row[4]='Autre';row[12]='071';d.listing.push(row);},
    d=>{const row=d.listing[0].slice();row[12]='72';d.listing.push(row);},
    d=>{const row=d.external[0].slice();row[4]='Autre';d.external.push(row);d.formulas.push(['','']);}
  ]){
    const d=fixture();mutate(d);
    const p=plan(d);
    assert.equal(p.linked,0,String(mutate));
    assert.equal(p.unresolved,1,String(mutate));
    for(const f of p.rows[0]){
      assert.match(f,/UC-LIAISON.*"À relier"/);
      assert.doesNotMatch(f,/2026-|IMPORTDATA|COUNTIF/);
    }
  }
});

test('liaison • ne traite pas les valeurs manuelles, les totaux ou les formules personnalisées',()=>{
  const d=fixture(6);
  d.formulas[0][0]='';
  d.formulas[1][1]='=N("UC-LIAISON")+112';
  d.formulas[2][1]+='+0';
  d.formulas[3][0]=legacy(2)[0];
  d.formulas[4][1]=plan(fixture()).rows[0][1]+'&""';
  d.external[5][0]='0';
  d.external.push(['Total']);d.formulas.push(legacy(8));
  const p=plan(d);
  assert.equal(p.linked,0);assert.equal(p.unresolved,0);
  assert.deepEqual(p.rows.slice(0,5),Array(5).fill(null));
  assert.equal(p.rows[6],null);
  assert.ok(p.rows[5].every(f=>f.includes('$A7&""="1"')&&!f.includes('2026-')));
  assert.throws(()=>plan({...d,formulas:[]}),/Plages/);
});

function sheets(){
  const d=fixture(5),writes=[],reads=[];
  const header=['Actif (1/0)','','','Prénom','Nom','','','','','','','','N Mat (liaison)','','N Mat','N Fact'];
  const contactHeader=Array(25).fill('');
  contactHeader.splice(0,4,'N Mat','N Fact','Nom','Prénom');contactHeader[24]='Identifiant membre interne';
  d.formulas[2][1]='';
  d.external[2][15]='Manuel';
  d.external.push(['Total']);d.formulas.push(['','']);
  const state={d,writes,reads,header,contactHeader};
  function sheet(kind,gid,labels){
    const values=[labels,...d[kind]];
    return {
      getSheetId:()=>gid,getLastRow:()=>values.length,
      getRange(r,c,h,w){
        const block=()=>d.formulas.slice(r-2,r-2+h).map(t=>t.slice());
        return {
          getDisplayValues(){
            reads.push([kind,c,w]);
            state.beforeRead?.(kind,r,c);
            return values.slice(r-1,r-1+h).map(row=>row.slice(c-1,c-1+w));
          },
          isPartOfMerge:()=>!!state.merged,
          getFormulas(){
            assert.equal(kind,'external');assert.equal(c,15);assert.equal(w,2);
            state.beforeFormulas?.(r,h);
            return block();
          },
          setFormulas(pairs){
            assert.equal(kind,'external');assert.equal(c,15);assert.equal(w,2);
            assert.equal(pairs.length,h);
            writes.push([r,c,h,w]);
            if(!state.failWrite)d.formulas.splice(r-2,h,...structuredClone(pairs));
          }
        };
      }
    };
  }
  state.list=sheet('listing',922757281,header.slice());
  state.contacts=sheet('contacts',1275803827,contactHeader);
  state.external=sheet('external',1769495468,header);
  state.books={
    contacts:{getSheetByName:n=>n==='Contacts'?state.contacts:n==='listing 2026'?state.list:null},
    external:{getSheetByName:n=>n==='listing 2026'?state.external:null}
  };
  state.refresh=()=>JSON.parse(JSON.stringify(ctx.regRefreshNumbers_(state.books)));
  return state;
}

test('liaison • lecture restreinte, blocs O:P contigus, aucune réécriture à l’identique, relance ciblée',()=>{
  const s=sheets(),before=structuredClone(s.d);
  assert.deepEqual(s.refresh(),{linked:4,unresolved:0});
  assert.deepEqual(s.writes,[[2,15,2,2],[5,15,2,2]]);
  for(const k of ['contacts','listing','external'])assert.deepEqual(s.d[k],before[k]);
  assert.deepEqual(s.d.formulas[2],before.formulas[2]);
  assert.deepEqual(s.d.formulas[5],before.formulas[5]);
  for(const [kind,c,w] of s.reads){
    const allowed=kind==='contacts'?['1,4','25,1']:['1,1','4,2','13,1','15,2'];
    assert.ok(allowed.includes([c,w].join(',')));
  }
  s.refresh();
  assert.equal(s.writes.length,2);
  s.d.contacts[0][24]='';
  assert.deepEqual(s.refresh(),{linked:3,unresolved:1});
  assert.deepEqual(s.writes[2],[2,15,1,2]);
  assert.doesNotMatch(s.d.formulas[0][1],/2026-/);
  s.d.contacts[0][24]='71';
  assert.deepEqual(s.refresh(),{linked:4,unresolved:0});
  assert.match(s.d.formulas[0][1],/2026-01/);
});

test('liaison • arrête la mise à jour si les feuilles, les sources ou la destination changent',()=>{
  for(const change of [
    s=>{s.books.contacts=null;},
    s=>{s.external.getSheetId=()=>922757281;},
    s=>{s.contacts.getSheetId=()=>0;},
    s=>{s.header[14]='Autre';},
    s=>{s.contactHeader[24]='Identifiant';},
    s=>{s.merged=true;},
    s=>{let n=0;s.beforeRead=(kind,r,c)=>{if(kind==='contacts'&&c===1&&++n===2)s.d.contacts[0][1]='2026-77';};},
    s=>{let n=0;s.beforeRead=(kind,r,c)=>{if(kind==='external'&&c===4&&++n===2)s.d.external[0][4]='Autre';};},
    s=>{s.beforeFormulas=(r,h)=>{if(r===2&&h===2)s.d.formulas[0][0]='';};}
  ]){
    const s=sheets();change(s);
    assert.throws(s.refresh);
    assert.equal(s.writes.length,0,String(change));
  }
  const s=sheets();s.failWrite=true;
  assert.throws(s.refresh,/non confirmés/);
});
