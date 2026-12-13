import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const read = file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const source=read('src/BureauCredentials.gs');
function fixture() {
  const values=[
    ['Paramètre','Valeur'],
    ['admin_pin','test-compagnons-unique'],
    ['jeunes_pin','test-jeunes-unique']
  ];
  const store=new Map(),events=[];
  const scriptProps={
    getProperty(name){return store.get(name)??null;},
    setProperty(name,value){events.push('property:'+name);store.set(name,value);},
    deleteProperty(name){events.push('delete:'+name);store.delete(name);}
  };
  function getRange(row,col,numRows=1,numCols=1){
    return {
      getValues(){return Array.from({length:numRows},(_,i)=>
        Array.from({length:numCols},(_,j)=>values[row-1+i]?.[col-1+j]??''));},
      getValue(){return values[row-1]?.[col-1]??'';},
      clearContent(){events.push('clear:'+row);values[row-1][col-1]='';},
      setValue(value){values[row-1][col-1]=value;}
    };
  }
  const sheet={getLastRow(){return values.length;},getRange};
  let seq=0;
  const ctx=vm.createContext({
    PropertiesService:{getScriptProperties(){return scriptProps;}},
    getSpreadsheet_:()=>({getSheetByName(name){return name==='PARAMETRES'?sheet:null;}}),
    UC_APP:{sheets:{parametres:'PARAMETRES'}},
    clean_:v=>String(v??'').trim(),
    accessHash_:v=>createHash('sha256').update(String(v)).digest('hex'),
    Utilities:{getUuid:()=>('00000000-0000-4000-8000-'+String(++seq).padStart(12,'0'))}
  });
  vm.runInContext(source,ctx);
  return {ctx,values,store,events};
}

test('première vérification : les deux codes sont migrés puis effacés du Sheet partagé',()=>{
  const {ctx,values,store,events}=fixture();
  const version=ctx.bureauSecretCheck_('bureau','test-compagnons-unique');
  assert.match(version,/^[a-f0-9]{64}$/);
  assert.equal(values[1][1],'');
  assert.equal(values[2][1],'');
  assert.equal(ctx.bureauSecretCheck_('jeunes','test-compagnons-unique'),'');
  assert.ok(ctx.bureauSecretCheck_('jeunes','test-jeunes-unique'));
  assert.ok(store.has('uc.auth.bureau.v2'));
  assert.ok(store.has('uc.auth.jeunes.v2'));
  assert.ok(!JSON.stringify([...store]).includes('test-compagnons-unique'));
  assert.ok(!JSON.stringify([...store]).includes('test-jeunes-unique'));
  assert.ok(events.indexOf('property:uc.auth.bureau.v2')<events.indexOf('clear:2'));
  assert.ok(events.indexOf('property:uc.auth.jeunes.v2')<events.indexOf('clear:3'));
});

test('la modification invalide le code précédent, sans affecter l’autre Bureau',()=>{
  const {ctx,values}=fixture();
  ctx.bureauSecretCheck_('bureau','test-compagnons-unique');
  const before=ctx.bureauSecretVersion_('bureau');
  const youth=ctx.bureauSecretVersion_('jeunes');
  assert.throws(()=>ctx.bureauSecretSet_('bureau','test-jeunes-unique'),/différents/);
  const updated=ctx.bureauSecretSet_('bureau','nouveau-secret-compagnons');
  assert.notEqual(before,updated);
  assert.equal(ctx.bureauSecretCheck_('bureau','test-compagnons-unique'),'');
  assert.equal(ctx.bureauSecretCheck_('bureau','nouveau-secret-compagnons'),updated);
  assert.equal(ctx.bureauSecretVersion_('jeunes'),youth);
  assert.equal(values[1][1],'');
  assert.equal(values[2][1],'');
});

test('un enregistrement privé corrompu bloque les codes, sans revenir au Sheet',()=>{
  const {ctx,store,values}=fixture();
  store.set('uc.auth.bureau.v2','{incorrect-json');
  assert.throws(()=>ctx.bureauSecretVersion_('bureau'),/illisible/);
  assert.equal(values[1][1],'test-compagnons-unique');
});

test('les fonctions de connexion sont câblées sur les propriétés privées',()=>{
  const access=read('src/Access.gs'),code=read('src/Code.gs');
  assert.match(access,/bureauSecretCheck_\('bureau',code\)/);
  assert.match(access,/bureauSecretCheck_\('jeunes',code\)/);
  assert.match(access,/bureauSecretSet_\('bureau',newCode\)/);
  assert.match(access,/bureauSecretSet_\('jeunes',newCode\)/);
  assert.match(code,/assertBureauSession_\(pin\)/);
  assert.match(read('src/BureauProfiles.gs'),/bureauSecretVersion_\('bureau'\)/);
  assert.match(code,/bureauSecretRecord_\('bureau'\)/);
  assert.match(code,/bureauSecretRecord_\('jeunes'\)/);
  assert.match(code,/adminPin: ''/);
  assert.match(code,/\['admin_pin', '',/);
  assert.match(code,/\['jeunes_pin', '',/);
});

test('un code re-déposé dans le classeur partagé est à nouveau effacé après la migration',()=>{
  const {ctx,values,store}=fixture();
  const version=ctx.bureauSecretCheck_('bureau','test-compagnons-unique');
  assert.equal(values[1][1],'');
  assert.equal(values[2][1],'');
  assert.equal(store.get('uc.auth.bureau.cleaned'),'1');
  values[1][1]='ancien-code-recopie-par-erreur';
  const after=ctx.bureauSecretVersion_('bureau');
  assert.equal(after,version);
  assert.equal(values[1][1],'');
  assert.equal(ctx.bureauSecretCheck_('bureau','ancien-code-recopie-par-erreur'),'');
});

test('le diagnostic exige la session Bureau et ne divulgue jamais les codes ou empreintes',()=>{
  const {ctx}=fixture();
  ctx.assertAdmin_=token=>{
    if(token!=='bureau-validé')throw Error('Accès réservé');
  };
  assert.throws(()=>ctx.getBureauCredentialSecurityStatus('anonymous'),/Accès réservé/);
  const result=ctx.getBureauCredentialSecurityStatus('bureau-validé');
  assert.equal(result.codes.compagnons.safe,true);
  assert.equal(result.codes.jeunes.safe,true);
  assert.equal(result.codes.compagnons.sharedSheetEmpty,true);
  assert.equal(result.codes.jeunes.sharedSheetEmpty,true);
  const serialized=JSON.stringify(result);
  assert.ok(!serialized.includes('test-compagnons-unique'));
  assert.ok(!serialized.includes('test-jeunes-unique'));
  assert.doesNotMatch(serialized,/uc\.auth\./);
});

test('la page de réglages montre l’état des deux codes après authentification',()=>{
  const admin=read('src/Admin.html');
  assert.match(admin,/id="bureauCodeSecurityStatus"/);
  assert.match(admin,/id="refreshBureauCodeSecurity"[^>]+data-protected disabled/);
  assert.match(admin,/getBureauCredentialSecurityStatus\(pin\(\)\)/);
  assert.match(admin,/loadDashboard\(\);loadMemberAccess\(\);loadBureauCodeSecurity\(\)/);
});
