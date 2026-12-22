import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID,createHash} from 'node:crypto';
import vm from 'node:vm';

const source=['Code','Reliability','Access','BureauProfiles','BureauInvitations','Notifications','Background','Registry','RegistryPresence']
  .map(name=>readFileSync(new URL('../src/'+name+'.gs',import.meta.url),'utf8')).join('\n');
const profile={id:'UC-1',presenceKey:'MEM-1',nom:'Martin',prenom:'Anaïs',statut:'Aspirant',actif:true,
  email:'anais@example.test',telephone:'+33 6 01 02 03 04',cayenne:'Paris'};
const movement=(type,patch,before=profile)=>({id:randomUUID(),type,before,after:{...before,...patch},fields:Object.keys(patch)});

function fixture(){
  const props=new Map(), writes=[];
  const c=vm.createContext({
    PropertiesService:{getScriptProperties:()=>({
      getProperty:k=>props.get(k)||null,getProperties:()=>Object.fromEntries(props),
      setProperty:(k,v)=>props.set(k,v),deleteProperty:k=>props.delete(k),
      setProperties:o=>Object.entries(o).forEach(([k,v])=>props.set(k,v))
    })},
    Utilities:{getUuid:randomUUID,computeDigest:(_,s)=>Array.from(createHash('sha256').update(s).digest()),
      DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'}},
    MailApp:{sendEmail:()=>assert.fail('Pas de mail depuis le registre')},
    LockService:{getScriptLock:()=>assert.fail('Le registre tient déjà le verrou')}
  });
  vm.runInContext(source,c);
  const headers=vm.runInContext('UC_APP.headers.membres',c);
  const grid=[['Nom'],[],[...headers,'ID_Membre','Cle_Historique'],
    ['Martin','Anaïs','Aspirant','Paris',profile.email,profile.telephone,'','Ancienne fiche','MEM-1','ancienne@example.test']];
  const sheet={getLastRow:()=>grid.length,getLastColumn:()=>grid[2].length,getMaxRows:()=>500,
    getRange(row,col,rows=1,cols=1){
      const range={
        getValues:()=>Array.from({length:rows},(_,i)=>Array.from({length:cols},(_,j)=>grid[row-1+i]?.[col-1+j]??'')),
        getFormulas:()=>range.getValues().map(line=>line.map(v=>String(v).startsWith('=')?v:'')),
        setValues(vals){
          assert.equal(vals.length,rows);assert.ok(vals.every(v=>v.length===cols));
          writes.push([row,col]);vals.forEach((v,i)=>v.forEach((cell,j)=>{grid[row-1+i]??=[];grid[row-1+i][col-1+j]=cell;}));
          return range;
        },
        setValue:v=>range.setValues([[v]]),setNumberFormat:()=>range
      };
      return range;
    }
  };
  const id=vm.runInContext('UC_APP.spreadsheetId',c);
  const book={getId:()=>id,getSheetByName:n=>{assert.equal(n,'MEMBRES');return sheet;}};
  c.getSpreadsheet_=()=>book;
  const read=c.getRowsAsObjects_;
  c.getRowsAsObjects_=name=>name==='CALENDRIER'?[{ID_Evenement:'EVT'}]:read(name);
  c.ensureAuditSchema_=()=>{};
  c.assertYouthRight_=()=>{};
  const grant=(admin=false)=>{
    props.set(c.bureauProfileProperty_('MEM-1'),JSON.stringify({v:1,enabled:true,administrator:admin,modules:{},revision:'v1'}));
    props.set(c.memberAccessKey_('MEM-1'),'hash');
    props.set('uc.code.hash','MEM-1');
    props.set(c.memberCredentialKindKey_('MEM-1'),'password');
    c.saveYouthGrant_('MEM-1',true,['events']);
  };
  return {c,grid,props,writes,grant,run:(op,preview=false)=>c.registryPresence_(book,op,preview)};
}

test('Présences · délégation sans modification des accès, même en cas de rapprochement ou de synchronisation',()=>{
  const {grid,writes,props,grant,run}=fixture();
  const delegated=op=>({...op,actorKey:'MEM-2',delegated:true});
  const sync=delegated(movement('Synchronisation',{}));
  grid[3][4]='autre@example.test';
  for(const dry of [true,false])assert.match(run(sync,dry).message,/administrateur/);
  grid[3][4]=profile.email;
  const op=delegated(movement('Changement de rang',{statut:'Compagnon'},{...profile,presenceKey:''}));
  assert.equal(run(op,true).ok,true);
  assert.equal(run({...op,actorKey:'MEM-1'}).ok,false);
  grant();const initial=structuredClone(props);
  for(const dry of [true,false])assert.match(run(op,dry).message,/administrateur/);
  assert.deepEqual(props,initial);assert.equal(writes.length,0);
});

test('Présences · nom et prénom corrigés sur place, lien historique, réponses et compte personnel inchangés',()=>{
  const {c,grid,props,writes,grant,run}=fixture();grant();
  const prior=structuredClone(grid[3]),resolved=c.identityResolver_(),beforeHash=c.memberCodeHash_(c.getRowsAsObjects_('MEMBRES')[0]);
  const op={...movement('Identité',{nom:"D’Arcy-Martin",prenom:'Anaïs Élise'}),delegated:true,actorKey:'MEM-1'};
  const access=()=>[...props].filter(([key])=>!key.includes('background')&&!key.includes('followup'));
  const initial=access();
  assert.equal(run(op,true).ok,true);assert.equal(writes.length,0);
  assert.equal(run(op).ok,true);assert.deepEqual(grid[3].slice(0,2),['D’Arcy-Martin','Anaïs Élise']);
  assert.deepEqual(grid[3].slice(2),prior.slice(2));assert.equal(grid.length,4);
  assert.equal(run(op).ok,true);assert.equal(writes.length,1);
  assert.equal(c.identityResolver_()({Cle_Personne:'ancienne@example.test'}),resolved({Cle_Personne:'MEM-1'}));
  assert.equal(c.memberCodeHash_(c.getRowsAsObjects_('MEMBRES')[0]),beforeHash);
  assert.equal(c.youthGrant_('MEM-1').enabled,true);assert.equal(c.bureauProfileGrant_('MEM-1').enabled,true);
  assert.equal(run({...movement('Annulation',{nom:profile.nom,prenom:profile.prenom},op.after),delegated:true,actorKey:'MEM-1'}).ok,true);
  assert.deepEqual(grid[3],prior);
  for(const [key,value] of initial)assert.equal(props.get(key),value);
});

test('Présences · correction sans réactivation, sans nouvelle ligne et sans écraser un homonyme ou une formule',()=>{
  const op={...movement('Identité',{nom:'Martinet'}),delegated:true,actorKey:'MEM-2'};
  const a=fixture();a.grid[3][6]='Non';
  const archived=movement('Identité',{prenom:'Anaïse'},{...profile,actif:false,situation:'Décès'});
  assert.equal(a.run(archived).ok,true);assert.equal(a.grid[3][6],'Non');assert.equal(a.grid[3][1],'Anaïse');
  const b=fixture();b.grid[3][0]='=Martin';assert.equal(b.run(op).ok,false);assert.equal(b.writes.length,0);
  const c=fixture();c.grid.push(['MARTINET','Anais','Aspirant','Paris','','','','','MEM-3','']);
  assert.equal(c.run(op).ok,false);assert.equal(c.writes.length,0);
  const d=fixture();d.grant(true);assert.equal(d.run(op).ok,true);assert.equal(d.writes.length,1);assert.equal(d.grid[3][4],profile.email);
  const e=fixture();e.grid[3][8]='MEM-OTHER';assert.equal(e.run(op).ok,false);assert.equal(e.writes.length,0);
  const f=fixture();f.grid.pop();assert.equal(f.run(op).ok,false);
  assert.equal(f.run(movement('Identité',{nom:'Martinet'},{...profile,presenceKey:''})).ok,true);
  assert.equal(f.writes.length,0);
});

test('Présences · simulation, passage Compagnon, protection de la clé et retrait du seul droit jeune',()=>{
  const {c,grid,props,writes,grant,run}=fixture();
  grant();
  const op=movement('Changement de rang',{statut:'Compagnon'});
  const captured=structuredClone(props);
  assert.equal(c.listYouthMemberAccess('token').length,1);
  assert.equal(run(op,true).ok,true);assert.deepEqual(props,captured);assert.equal(writes.length,0);
  assert.equal(run(op).ids.presenceKey,'MEM-1');
  assert.equal(grid[3][2],'Compagnon');assert.deepEqual(grid[3].slice(7),['Ancienne fiche','MEM-1','ancienne@example.test']);
  assert.equal(c.youthGrant_('MEM-1').enabled,false);assert.equal(c.bureauProfileGrant_('MEM-1').enabled,true);
  assert.equal(c.memberCodeHash_(c.getRowsAsObjects_('MEMBRES')[0]),'hash');
  assert.equal(c.listYouthMemberAccess('token').length,0);
  assert.equal(run(op).ok,true);assert.equal(writes.length,1);
});

test('Présences · sortie, même après relance, puis retour sans droits ni codes automatiques',()=>{
  const {c,grid,props,grant,run}=fixture();
  grant();
  props.set('uc.remembered.app',JSON.stringify({key:'MEM-1',expires:Date.now()+60000}));
  props.set('uc.password.reset.token.pending',JSON.stringify({key:'ancienne@example.test',expires:Date.now()+60000}));
  const exit=movement('Mutation',{actif:false,cayenne:'Nice'});
  assert.equal(run(exit).ok,true);assert.equal(run(exit).ok,true);
  assert.equal(grid[3][6],'Non');assert.equal(c.listYouthMemberAccess('token').length,0);
  for(const key of ['uc.code.hash','uc.remembered.app','uc.password.reset.token.pending',c.memberAccessKey_('MEM-1'),
    c.bureauProfileProperty_('MEM-1'),c.youthGrantKey_('MEM-1')])assert.equal(props.has(key),false,key);
  const restore=movement('Annulation',{actif:true,cayenne:'Paris'},exit.after);
  assert.equal(run(restore).ok,true);assert.equal(grid.length,4);assert.equal(grid[3][6],'Oui');
  assert.equal(c.listYouthMemberAccess('token').length,1);assert.equal(c.memberCodeHash_(c.getRowsAsObjects_('MEMBRES')[0]),'');
  assert.equal(c.bureauMemberHasPrivilegedAccess_('MEM-1'),false);
});

test('Présences · dernier administrateur et e-mail privilégié protégés dès la simulation',()=>{
  const {grant,writes,props,run}=fixture();grant(true);
  const captured=structuredClone(props);
  for(const preview of [true,false]){
    assert.match(run(movement('Démission',{actif:false}),preview).message,/administrateur/);
    const email=run(movement('Coordonnées',{email:'change@example.test'}),preview);
    assert.equal(email.ok,true);assert.equal(email.separateEmail,true);assert.match(email.message,/récupération du Bureau/);
  }
  assert.equal(writes.length,0);assert.deepEqual(props,captured);
});

test('Présences · admission sans accès, relance sans doublon et annulation sans suppression',()=>{
  const {grid,run,c}=fixture();
  const record={...profile,id:'UC-2',nom:'Exemple',prenom:'Alix',presenceKey:'',email:'alix@example.test'};
  const admission=movement('Admission',record,null);
  const result=run(admission,true);assert.equal(result.ok,true);assert.equal(grid.length,4);
  const applied=run(admission);assert.equal(applied.ok,true);assert.equal(grid[4][8],applied.ids.presenceKey);
  assert.equal(run(admission).ok,true);assert.equal(grid.length,5);
  assert.equal(c.bureauMemberHasPrivilegedAccess_(applied.ids.presenceKey),false);
  assert.equal(run(movement('Annulation',{actif:false},record)).ok,true);
  assert.equal(grid[4][6],'Non');assert.equal(grid.length,5);
});

test('Présences · conserver les données locales non concernées, ne jamais effacer les valeurs par synchronisation vide',()=>{
  const {grid,run}=fixture();grid[3][4]='local@example.test';
  const phone=movement('Coordonnées',{telephone:'0600000000'});
  assert.equal(run(phone).ok,true);assert.equal(grid[3][5],'0600000000');assert.equal(grid[3][4],'local@example.test');
  assert.equal(run(movement('Coordonnées',{email:'neuf@example.test'})).ok,false);
  assert.equal(run(movement('Synchronisation',{email:'',telephone:''})).ok,true);
  assert.equal(grid[3][4],'local@example.test');assert.equal(grid[3][5],'0600000000');
  for(const dry of [true,false]){
    assert.equal(run(movement('Synchronisation',{}),dry).ok,false);
    assert.equal(grid[3][4],'local@example.test');assert.equal(grid[3][5],'0600000000');
  }
  grid[3][4]=profile.email;
  assert.equal(run(movement('Synchronisation',{})).ok,false);
  assert.equal(grid[3][5],'0600000000');
});

test('Présences · doublons, identité incompatible ou saisie de formule bloqués, sorties absentes et visiteurs sans création',()=>{
  const {grid,run,writes}=fixture();
  const person={...profile,id:'UC-3',presenceKey:'',nom:'Nouveau',email:'autre@example.test'};
  assert.equal(run(movement('Admission',{...person,statut:'Visiteur'},null)).ok,true);
  assert.equal(run(movement('Décès',{actif:false},person)).ok,true);
  assert.equal(run(movement('Admission',{...person,email:profile.email},null)).ok,false);
  assert.equal(run(movement('Admission',{...person,nom:'=MAL()'},null)).ok,false);
  assert.equal(run(movement('Coordonnées',{telephone:'+MAL()'})).ok,false);
  assert.equal(run(movement('Démission',{actif:false,presenceKey:'MEM-2'})).ok,false);
  grid.push([...grid[3].slice(0,4),'doublon@example.test','','Oui','','MEM-2','']);
  assert.equal(run(movement('Démission',{actif:false})).ok,false);
  assert.equal(writes.length,0);
});

test('Présences · passage Visiteur vers Sociétaire, annulation puis nouvelle admission sans recréer la fiche',()=>{
  const {grid,run,c}=fixture();
  const person={...profile,id:'UC-4',presenceKey:'',nom:'Autre',email:'autre@example.test',statut:'Visiteur'};
  const change=movement('Changement de rang',{statut:'Sociétaire'},person);
  change.after.presenceKey=run(change,true).ids.presenceKey;
  assert.equal(run(change).ok,true);assert.equal(c.listYouthMemberAccess('token').length,2);
  const undo=movement('Annulation',{statut:'Visiteur'},change.after);
  assert.equal(run(undo).ok,true);assert.equal(grid[4][6],'Non');assert.equal(c.listYouthMemberAccess('token').length,1);
  const again=movement('Changement de rang',{statut:'Sociétaire'},undo.after);
  assert.equal(run(again).ok,true);assert.equal(grid.length,5);assert.equal(grid[4][6],'Oui');
  assert.equal(grid[4][8],change.after.presenceKey);
});

test('Présences · pas de remplacement de formule, réactivation explicite uniquement et perte des droits dormants',()=>{
  const {c,grid,run,grant,writes}=fixture();
  grid[3][6]='=AUTRE()';
  assert.equal(run(movement('Décès',{actif:false})).ok,false);
  grid[3][6]='Non';grant();
  assert.equal(run(movement('Changement de rang',{statut:'Compagnon'})).ok,false);
  assert.equal(writes.length,0);
  const restore=movement('Réintégration',{actif:true},{...profile,actif:false});
  assert.equal(run(restore).ok,true);assert.equal(grid[3][6],'Oui');
  assert.equal(c.bureauMemberHasPrivilegedAccess_('MEM-1'),false);
  assert.equal(c.memberCodeHash_(c.getRowsAsObjects_('MEMBRES')[0]),'');
});

test('Présences · une situation à confirmer ou une mutation sans date ne valent jamais une sortie validée',()=>{
  const {run,grant,writes,props}=fixture();grant();
  const before=structuredClone(props);
  for(const situation of ['À confirmer','Mutation à dater']){
    const unknown={...profile,situation,actif:false};
    assert.equal(run(movement('Coordonnées',{telephone:'0102030405'},unknown)).ok,true);
    assert.equal(run(movement('Synchronisation',{},unknown)).ok,true);
  }
  assert.deepEqual(writes,[[4,6]]);for(const [key,value] of before)assert.equal(props.get(key),value);
});

test('Présences · un gestionnaire corrige le mail ordinaire sans changer les identifiants ni le mot de passe',()=>{
  const {run,grid,props,writes,c}=fixture();
  const prior=structuredClone(grid[3]);
  const mail='nouvelle@example.test';
  const reset='uc.password.reset.token.';
  for(const key of ['MEM-1','ancienne@example.test','MEM-3'])
    props.set(reset+key,JSON.stringify({key,expires:Date.now()+60000}));
  props.set(c.memberAccessKey_('MEM-1'),'hash');
  const op={...movement('Coordonnées',{email:mail,telephone:'0611111111'}),actorKey:'MEM-2',delegated:true};
  assert.ok(run(op,true).ok);assert.equal(writes.length,0);assert.ok(props.has(reset+'MEM-1'));
  assert.ok(run(op).ok);assert.equal(grid.length,4);
  prior[4]=mail;prior[5]='0611111111';assert.deepEqual(grid[3],prior);
  assert.equal(props.get(c.memberAccessKey_('MEM-1')),'hash');
  assert.ok(!props.has(reset+'MEM-1')&&!props.has(reset+'ancienne@example.test')&&props.has(reset+'MEM-3'));
  const count=writes.length;
  assert.ok(run(op).ok);assert.equal(writes.length,count);
  assert.ok(run({...op,...movement('Annulation',{email:profile.email,telephone:profile.telephone},op.after),contactEdit:true}).ok);
  assert.deepEqual(grid[3].slice(4,6),[profile.email,profile.telephone]);
});
test('Présences · ne transférer ni la récupération des deux bureaux ni les accès historiques',()=>{
  for(const protection of ['bureau','jeunes','historique','soi']){
    const {c,grid,props,run,grant}=fixture();
    if(protection==='bureau')grant(true);
    if(protection==='jeunes'||protection==='historique')c.saveYouthGrant_(protection==='jeunes'?'MEM-1':'ancienne@example.test',true,['events']);
    const op={...movement('Coordonnées',{telephone:'0100000000',email:'contact@example.test'}),delegated:true,
      actorKey:protection==='soi'?'MEM-1':'MEM-14'};
    const old=structuredClone(props);
    const result=run(op);assert.equal(result.ok,true);assert.equal(result.separateEmail,true);
    assert.deepEqual(grid[3].slice(4,6),[profile.email,'0100000000']);
    for(const [k,v] of old)assert.equal(props.get(k),v);
    assert.equal(run({...op,...movement('Annulation',{telephone:profile.telephone,email:profile.email},op.after),contactEdit:true}).ok,true);
    assert.deepEqual(grid[3].slice(4,6),[profile.email,profile.telephone]);
  }
});
test('Présences · correction de coordonnées sans création, ni réactivation ni prise de contrôle par adresse dupliquée',()=>{
  const op={...movement('Coordonnées',{email:'autre@example.test'}),delegated:true,actorKey:'MEM-7'};
  const a=fixture();a.grid[3][6]='Non';assert.ok(a.run(op).ok);assert.equal(a.grid[3][6],'Non');
  const b=fixture();b.grid.push(['Autre','Test','Aspirant','Paris',op.after.email,'','Oui','','MEM-2','']);
  assert.equal(b.run(op).ok,false);assert.equal(b.writes.length,0);
  const c=fixture();c.grid.pop();assert.equal(c.run(op).ok,false);
  const missing=movement('Coordonnées',{email:'absent@example.test'},{...profile,presenceKey:''});
  assert.ok(c.run(missing).ok);assert.equal(c.grid.length,3);assert.equal(c.writes.length,0);
  const d=fixture();d.grid[3][8]='MEM-NEW';assert.equal(d.run(op).ok,false);
  const e=fixture();e.grid[3][4]='=SOURCE()';assert.equal(e.run(op).ok,false);
});
