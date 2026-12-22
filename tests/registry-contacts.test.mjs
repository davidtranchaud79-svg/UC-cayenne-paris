import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const src=readFileSync(new URL('../src/RegistryContacts.gs',import.meta.url),'utf8');
const heads={
  'listing 2026':'Actif (1/0)|Statut|Cayenne|Prénom|Nom|Nom de province|Métier|Téléphone|Email|Adresse|Code postal|Ville|N Mat (liaison)|Ordre de classement|N Mat|N Fact',
  Contacts:'N Mat|N Fact|Nom|Prénom|Statut|Email|Paiement|Type d’envoi|Envoyer|Appel à cotisation envoyé|Relance envoyée|Reçu fiscal envoyé|Template Key|Envoyé le|Erreur|Note|Téléphone|Adresse|Code postal|Ville|Cayenne|Nom de province|Métier|Ordre de classement|Identifiant membre interne|N Fact avant renumérotation',
  Mouvements:"Date d'effet|N Mat|Nom|Prénom|Mouvement|Ancien statut|Nouveau statut|Cayenne destination|Observations|Traitement|Date de traitement|Email|Erreur de traitement",
  Archives:'N Mat|Nom|Prénom|Dernier statut|Date de sortie|Motif|Cayenne destination|Observations|Historique - N Mat|Historique - N Fact|Historique - Nom|Historique - Prénom|Historique - Statut|Historique - Email|Historique - Paiement|Historique - Type d’envoi|Historique - Envoyer|Historique - Appel à cotisation envoyé|Historique - Relance envoyée|Historique - Reçu fiscal envoyé|Historique - Template Key|Historique - Envoyé le|Historique - Erreur|Historique - Note|Date de réintégration'
};
const m={id:'UC-001',nom:'Martin',prenom:'Léa',statut:'Aspirant',actif:true,email:'lea@example.org',telephone:'0123',cayenne:'Paris',situation:'Actif',contactId:'14'};
function operation(type,changes={},before=m,id='movement-01'){
  return {type,before,after:{...before,...changes},id,date:'2027-01-03',fields:Object.keys(changes),destination:type==='Mutation'?'Nice':''};
}
const norm=v=>String(v||'').normalize('NFD').toUpperCase().replace(/[^A-Z0-9]/g,'');
const books=new Map();
const context=vm.createContext({
  ScriptApp:{getOAuthToken:()=>'FAKE'},
  UrlFetchApp:{fetch(url,opts){
    assert.equal(opts.followRedirects,false);
    const id=new URL(url).pathname.split('/').pop();
    return {getResponseCode:()=>books.has(id)?200:403,getContentText:()=>JSON.stringify({
      id,permissions:books.get(id),capabilities:{canEdit:true}
    })};
  }},
  regName_:(n,p)=>norm(n)+'|'+norm(p),regNorm_:norm,
  regRole_:s=>s?.replace('Compagnons','Compagnon'),
  regSafe_:s=>typeof s==='string'&&/^[=+@-]/.test(s)?"'"+s:s,
  regDate_:s=>new Date(s+'T12:00:00Z')
});
vm.runInContext(src,context);
function fixture(permissions=[{type:'user',role:'owner'}]){
  const id='test-workbook-registry-'+books.size;
  books.set(id,permissions);
  const sheets={},writes=[];
  for(const [name,header] of Object.entries(heads)){
    const rows=[header.split('|')],notes={},formulas={};
    const sheet=sheets[name]={rows,notes,formulas,
      getSheetId:()=>({'listing 2026':922757281,Contacts:1275803827,Mouvements:1930041201,Archives:1930041202}[name]),
      getLastRow:()=>rows.length,getMaxRows:()=>1000,
      insertRowsBefore(r,n){writes.push([name,r,'insert']);rows.splice(r-1,0,...Array.from({length:n},()=>[]));},
      getRange(r,c,h=1,w=1){
        const vv=(fn)=>Array.from({length:h},(_,i)=>Array.from({length:w},(_,j)=>fn(r+i,c+j)));
        const get=(i,j)=>rows[i-1]?.[j-1]??'';
        const formula=(i,j)=>formulas[i+','+j]||(String(get(i,j)).startsWith('=')?get(i,j):'');
        return {
          getValues:()=>vv(get),getDisplayValue:()=>String(get(r,c)),
          getDisplayValues:()=>vv((i,j)=>String(get(i,j))),
          getFormulas:()=>vv(formula),getFormula:()=>formula(r,c),
          getNote:()=>notes[r+','+c]||'',
          setNote(t){writes.push([name,r,c]);notes[r+','+c]=t;return this;},
          setNumberFormat(){writes.push([name,r,c]);return this;},
          setValue(v){return this.setValues([[v]]);},setFormula(v){return this.setValue(v);},
          clearContent(){return this.setValue('');},
          setValues(arr){
            writes.push([name,r,c]);assert.equal(arr.length,h);
            arr.forEach((vals,i)=>{
              assert.equal(vals.length,w);
              const row=rows[r-1+i]??=[];
              vals.forEach((v,j)=>{row[c+j-1]=v;delete formulas[(r+i)+','+(c+j)];});
            });
            return this;
          }
        };
      }
    };
  }
  const book={getSheetByName:n=>sheets[n],getId:()=>id};
  const l=sheets['listing 2026'].rows,c=sheets.Contacts.rows,j=sheets.Mouvements.rows,a=sheets.Archives.rows;
  l.push([1,'Aspirant','PARIS',m.prenom,m.nom,'','Cuisinière',m.telephone,m.email,'','75000','Paris',14,4,'=XLOOKUP(M2)','=XLOOKUP(M2)'],['=SUM(A2:A2)']);
  c.push(['1','2026-01',m.nom,m.prenom,'Aspirant',m.email,1,'RECU_FISCAL',1,1,0,1,'=E2&H2','hier','','à conserver','0123','','75000','Paris','PARIS','','Cuisinière',4,14,'2026-14']);
  for (const [col,ref] of [[3,'E'],[4,'D'],[5,'B'],[6,'I'],[17,'H']])
    sheets.Contacts.formulas['2,'+col]="=XLOOKUP($Y2;'listing 2026'!$M$2:$M;'listing 2026'!$"+ref+"$2:$"+ref+';"")';
  return {sheets,writes,l,c,j,a,run:(op,dry=false)=>context.registryContacts_(book,op,dry)};
}

test('Publipostage • ne pas créer un contact si le même e-mail existe sous un autre nom et un autre matricule',()=>{
  const {run,c,writes}=fixture();
  c[1][24]=92;c[1][2]='Autre';c[1][3]='Léa-Inès';
  for(const dry of [true,false]){
    const r=run(operation('Synchronisation'),dry);
    assert.equal(r.ok,false);assert.match(r.message,/autre fiche/);
  }
  assert.deepEqual(writes,[]);
});

test('Publipostage • correction du nom et du prénom avec formules liées, relance et annulation',()=>{
  const {run,l,c,j,a,sheets,writes}=fixture(),op=operation('Identité',{nom:'Durand',prenom:'Anaïs'});
  const snapshot=structuredClone({l,c,j,a,formulas:sheets.Contacts.formulas});
  assert.equal(run(op,true).ok,true);assert.equal(writes.length,0);
  assert.equal(run(op).ids.contactId,'14');
  assert.deepEqual(writes,[['listing 2026',2,4]]);
  assert.deepEqual(l[1].slice(3,5),['Anaïs','Durand']);
  assert.deepEqual(c,snapshot.c);assert.deepEqual(sheets.Contacts.formulas,snapshot.formulas);
  c[1][2]='Durand';c[1][3]='Anaïs'; // Recalcul des formules liées effectué par Sheets.
  assert.equal(run(op).ok,true);assert.equal(writes.length,1);
  const undo=operation('Annulation',{nom:m.nom,prenom:m.prenom},op.after,'undo');
  assert.equal(run(undo).ok,true);c[1][2]=m.nom;c[1][3]=m.prenom;
  assert.deepEqual({l,c,j,a,formulas:sheets.Contacts.formulas},snapshot);
});

test('Publipostage • correction des noms saisis dans Contacts, sans réactivation ni envoi ni changement d’archive',()=>{
  for(const situation of ['Actif','À confirmer','Mutation à dater','Démission']){
    const {run,l,c,j,a,sheets,writes}=fixture();
    const before={...m,situation,actif:situation==='Actif'};
    if(!before.actif){l[1][0]=0;c[1][8]='';}
    delete sheets.Contacts.formulas['2,3'];delete sheets.Contacts.formulas['2,4'];
    j.push(['2026-01-03',14,m.nom,m.prenom,'Ancien']);a.push([14,m.nom,m.prenom]);
    const expected=structuredClone({l,c,j,a});
    expected.l[1][4]='Mârtin';expected.c[1][2]='Mârtin';
    const op=operation('Identité',{nom:'Mârtin'},before);
    assert.equal(run(op).ok,true);assert.equal(run(op).ok,true);
    assert.deepEqual(writes,[['listing 2026',2,5],['Contacts',2,3]]);
    assert.deepEqual({l,c,j,a},expected);
  }
});

test('Publipostage • correction sans création de fiche pour un visiteur et sans rapprochement par nom seul',()=>{
  const {run,c,l,writes}=fixture();c.pop();l[1][0]=0;
  const visitor={...m,statut:'Visiteur'};
  assert.equal(run(operation('Identité',{prenom:'Lou'},visitor)).ok,true);
  assert.equal(l[1][3],'Lou');assert.equal(l[1][0],0);assert.equal(c.length,1);
  assert.equal(run(operation('Identité',{nom:'Durand'},{...visitor,contactId:''})).ok,false);
  const unknown=operation('Identité',{prenom:'Léon'},{...visitor,contactId:'',nom:'Autre',email:''});
  assert.match(run(unknown).message,/Aucune fiche/);assert.equal(writes.length,1);
});

test('Publipostage • conflits d’identité, liaison erronée, formules inconnues et partage non vérifié bloquent la correction',()=>{
  const op=operation('Identité',{nom:'Durand',prenom:'Anaïs'});
  for(const change of [
    f=>f.c[1][24]=13,f=>f.l[1][12]=15,f=>f.c[1][2]='Autre',f=>f.l[1][4]='Autre',
    f=>f.l[1][3]='Anaïs',f=>f.c[1][5]='autre@example.org',
    f=>f.l.push([...f.l[1]]),f=>f.c.push([...f.c[1]]),
    f=>f.l.push([1,'Aspirant','PARIS','Anaïs','Durand','','','','','','','',16]),
    f=>f.c.push(['2','2026-02','Anaïs','Durand']),
    f=>f.sheets.Contacts.formulas['2,3']='=AUTRE()',
    f=>f.sheets.Contacts.formulas['2,4']=f.sheets.Contacts.formulas['2,3'],
    f=>f.sheets['listing 2026'].formulas['2,5']='=AUTRE()'
  ]){
    const f=fixture();change(f);
    for(const dry of [true,false])assert.equal(f.run(op,dry).ok,false,String(change));
    assert.equal(f.writes.length,0);
  }
  const f=fixture([{type:'anyone',role:'reader'}]);
  assert.equal(f.run(op).ok,false);assert.equal(f.writes.length,0);
});

test('Publipostage • relance de la correction si Contacts n’a pas encore reçu le nouveau nom',()=>{
  const {run,c,l,sheets,writes}=fixture(),op=operation('Identité',{nom:'Durand',prenom:'Anne'});
  delete sheets.Contacts.formulas['2,4'];
  l[1][3]='Anne';l[1][4]='Durand';c[1][2]='Durand';
  assert.equal(run(op).ok,true);assert.equal(run(op).ok,true);
  assert.equal(c[1][3],'Anne');assert.deepEqual(writes,[['Contacts',2,4]]);
});

test('Publipostage • une ligne déplacée avant écriture suspend toute la correction',()=>{
  const {run,c,sheets,writes}=fixture(),op=operation('Identité',{nom:'Durand'});
  const range=sheets.Contacts.getRange;
  sheets.Contacts.getRange=(...args)=>{
    if(args[0]===2&&args[1]===1)c[1][24]=15;
    return range(...args);
  };
  assert.equal(run(op).ok,false);assert.equal(writes.length,0);
});

test('Publipostage • aperçu et changement de rang idempotent sans toucher aux références ni aux envois',()=>{
  const {run,l,c,j,writes}=fixture(),op=operation('Changement de rang',{statut:'Compagnon'});
  const initial=c[1].slice(0,23);
  assert.equal(run(op,true).ok,true);assert.equal(writes.length,0);
  assert.equal(run(op).ids.contactId,'14');
  assert.equal(l[1][1],'Compagnons');assert.equal(l[1][13],5);assert.equal(c[1][23],5);
  assert.deepEqual(c[1].slice(0,23),initial);assert.equal(c[1][25],'2026-14');
  assert.equal(j[1][6],'Compagnons');assert.equal(j[1][9],'Validé');
  const n=writes.length;assert.equal(run(op).ok,true);assert.equal(writes.length,n);
});

test('Publipostage • mutation, archivage et annulation sans perte financière ni remise en file',()=>{
  const {run,l,c,j,a}=fixture(),op=operation('Mutation',{actif:false,situation:'Mutation',cayenne:'Nice'});
  assert.equal(run(op).ok,true);assert.equal(l[1][0],0);
  assert.equal(c[1][8],'');assert.match(c[1][5],/^=IF\(XLOOKUP.*\$A\$2:\$A.*\$I\$2:\$I/);
  assert.equal(c[1][6],1);assert.equal(c[1][25],'2026-14');assert.equal(c.length,2);
  assert.equal(a[1][9],'2026-01');assert.equal(a[1][6],'Nice');assert.equal(j[1][4],'Mutation');
  run(op);assert.equal(a.length,2);assert.equal(j.length,2);
  const inverse=operation('Annulation',{actif:true,situation:'Actif',cayenne:'Paris'},op.after,'movement-02');
  assert.equal(run(inverse).ok,true);assert.equal(l[1][0],1);assert.ok(a[1][24]);
  assert.equal(c[1][8],'');assert.equal(c[1][24],14);assert.equal(j[2][9],'Annulé');
});

test('Publipostage • identité, numéro interne, courriel, calcul ou schéma incertains bloquent toute écriture',()=>{
  for(const change of [
    f=>f.c[1][24]=4, f=>f.c[1][2]='Autre',f=>f.l[1][12]=55,
    f=>f.l.push([...f.l[1]]), f=>f.c.push([...f.c[1]]),
    f=>f.l.splice(2,0,[1,'Aspirant','PARIS','Autre','Profil','','','','nouveau@example.org','','','',16]),
    f=>f.c[0][24]='Lien inconnu', f=>f.sheets.Contacts.formulas['2,6']='=EXTERNE()',
    f=>f.sheets['listing 2026'].formulas['2,9']='=AUTRE()'
  ]){
    const f=fixture();change(f);
    assert.equal(f.run(operation('Coordonnées',{email:'nouveau@example.org'})).ok,false);
    assert.equal(f.writes.length,0);
  }
});

test('Publipostage • modification limitée aux champs demandés et protection des saisies',()=>{
  const {run,l,c,sheets}=fixture();
  const formula=sheets.Contacts.formulas['2,6'];
  assert.equal(run(operation('Coordonnées',{email:'nouveau@example.org',adresse:'=TEST()'})).ok,true);
  assert.equal(l[1][8],'nouveau@example.org');assert.equal(l[1][9],"'=TEST()");
  assert.equal(c[1][17],"'=TEST()");assert.equal(sheets.Contacts.formulas['2,6'],formula);
  assert.equal(c[1][6],1);assert.equal(c[1][8],1);
  assert.equal(l[1][6],'Cuisinière');assert.equal(l[1][7],'0123');
});

test('Publipostage • admission avant le total et liaison en fin de Contacts, aucun envoi',()=>{
  const {run,l,c,j}=fixture();
  const op=operation('Admission',{...m,id:'UC-002',contactId:'',nom:'Durand',email:'autre@example.org'},null);
  const before=c[1].slice();
  assert.equal(run(op).ids.contactId,'15');assert.equal(l[3][0],'=SUM(A2:A3)');
  assert.equal(l[2][12],15);assert.equal(c[2][24],15);assert.equal(c[2][8],'');assert.equal(c[2][6],'');
  assert.match(c[2][2],/XLOOKUP\(\$Y3;.*\$E\$2:\$E/);assert.match(c[2][1],/2026-/);
  assert.deepEqual(c[1],before);assert.equal(j[1][4],'Nouvelle inscription');
  assert.equal(run(op).ids.contactId,'15');assert.equal(c.length,3);assert.equal(l.length,4);
});

test('Publipostage • le visiteur reste dans le suivi sans contact de facturation',()=>{
  const {run,l,c,j}=fixture();
  const op=operation('Admission',{...m,id:'UC-002',contactId:'',nom:'Durand',statut:'Visiteur',email:''},null);
  assert.equal(run(op).ok,true);assert.equal(l[2][0],0);assert.equal(l[2][1],'Visiteur');
  assert.equal(c.length,2);assert.equal(j[1][6],'');
});

test('Publipostage • la synchronisation conserve les coordonnées vides du registre et rétablit le contact manquant',()=>{
  const {run,l,c}=fixture();
  c.pop();
  assert.equal(run(operation('Coordonnées',{ville:'Nantes'})).ok,false);
  assert.equal(run(operation('Synchronisation',{telephone:'',statut:'Compagnon'})).ok,true);
  assert.equal(l[1][7],'0123');assert.equal(l[1][1],'Compagnons');assert.equal(c[1][24],14);
});

test('Publipostage • une synchronisation conserve les divergences des deux fiches, y compris le destinataire, et applique le rang',()=>{
  for (const change of [
    f=>f.c[1][5]='autre@example.org',
    f=>f.l[1][8]='autre@example.org',
    f=>{f.c[1][5]='tiers@example.org';delete f.sheets.Contacts.formulas['2,6'];},
    f=>{f.l[1][8]='';f.c[1][5]='tiers@example.org';delete f.sheets.Contacts.formulas['2,6'];}
  ]){
    const f=fixture();change(f);
    const op=operation('Synchronisation',{statut:'Compagnon',telephone:'0123456789',province:'Touraine',ville:'Nice'});
    const [mail,formula,listed]=[f.c[1][5],f.sheets.Contacts.formulas['2,6'],f.l[1][8]];
    const history=structuredClone(f.c[1].slice(6,16));
    const preview=f.run(op,true);
    assert.ok(preview.ok&&preview.incomplete);assert.equal(f.writes.length,0);
    assert.match(preview.message,/téléphone.*e-mail.*ville/);
    const result=f.run(op);
    assert.ok(result.ok&&result.incomplete);assert.equal(result.ids.contactId,'14');
    assert.equal(f.c[1][5],mail);assert.equal(f.sheets.Contacts.formulas['2,6'],formula);
    assert.equal(f.l[1][8],listed);assert.equal(f.l[1][7],m.telephone);
    assert.equal(f.l[1][11],'Paris');assert.equal(f.c[1][19],'Paris');
    assert.equal(f.l[1][5],'Touraine');assert.equal(f.c[1][21],'Touraine');
    assert.equal(f.l[1][1],'Compagnons');assert.equal(f.c[1][23],5);
    assert.deepEqual(f.c[1].slice(6,16),history);
    const count=f.writes.length;
    assert.ok(f.run(op).incomplete);assert.equal(f.writes.length,count);
    assert.equal(f.j.length,2);
  }
});

test('Publipostage • une synchronisation ne réactive pas un destinataire contradictoire',()=>{
  for(const missing of [true,false]){
    const f=fixture();
    if(missing)f.c.pop();else f.l[1][0]=0;
    f.l[1][8]='autre@example.org';
    const result=f.run(operation('Synchronisation'));
    assert.equal(result.ok,false);assert.match(result.message,/E-mail/);assert.equal(f.writes.length,0);
  }
});

test('Publipostage • le rang est actualisé malgré le partage public sans divulguer ni altérer les coordonnées',()=>{
  const f=fixture([{type:'user',role:'owner'},{type:'anyone',role:'reader'}]);
  const sync=operation('Synchronisation',{statut:'Compagnon',adresse:'10 rue privée',email:'privé@example.org'});
  const result=f.run(sync);
  assert.ok(result.ok&&result.incomplete);assert.match(result.message,/partage privé/);
  assert.equal(f.l[1][1],'Compagnons');assert.equal(f.l[1][9],'');assert.equal(f.c[1][17],'');
  assert.equal(f.c[1][5],m.email);assert.equal(f.j[1][11],m.email);
  assert.doesNotMatch(JSON.stringify([f.l,f.c,f.j,f.a]),/10 rue privée|privé@example/);
});

test('Publipostage • le contrôle final de synchronisation refuse une saisie concurrente sans changer de clé',()=>{
  const f=fixture(),tab=f.sheets['listing 2026'],range=tab.getRange;
  tab.getRange=(...args)=>{
    if(args[0]===2&&args[1]===13)f.l[1][9]='Ajout entre deux lectures';
    return range(...args);
  };
  const result=f.run(operation('Synchronisation',{adresse:'Adresse du registre'}));
  assert.equal(result.ok,false);assert.match(result.message,/vient de changer/);assert.equal(f.writes.length,0);
});

test('Publipostage • le partage public ou inconnu bloque les nouvelles données, pas la mutation à dater',()=>{
  for (const permissions of [null,[],[{type:'user',role:'owner'},{type:'anyone',role:'reader'}]]){
    const f=fixture(permissions);
    const change=operation('Coordonnées',{email:'confidentiel@example.org'});
    assert.equal(f.run(change).ok,false);
    const add=operation('Admission',{...m,id:'UC-002',contactId:'',nom:'Autre',email:''},null);
    assert.equal(f.run(add).ok,false);
    assert.equal(f.writes.length,0);
    const before={...m,actif:false,situation:'Mutation à dater',email:'confidentiel@example.org'};
    const op=operation('Mutation',{actif:false,situation:'Mutation',cayenne:'Nice'},before);
    assert.equal(f.run(op).ok,true);
    assert.equal(f.l[1][0],0);
    assert.equal(f.j[1][11],m.email);
    assert.equal(f.j[1][7],'Nice');
  }
});
test('Publipostage • une fiche à confirmer ne déclenche pas une sortie. La confirmation seule active le contact.',()=>{
  const f=fixture(null);
  f.l[1][0]=0;
  f.c.pop();
  const before={...m,actif:false,situation:'À confirmer'};
  assert.equal(f.run(operation('Coordonnées',{telephone:'0100'},before)).ok,false);
  assert.equal(f.writes.length,0);
  assert.equal(f.run(operation('Confirmation',{actif:true,situation:'Actif'},before)).ok,true);
  assert.equal(f.l[1][0],1);assert.equal(f.c[1][24],14);assert.equal(f.c[1][8],'');
});

test('Publipostage • réexécution après interruption avant le journal sans doubler une archive',()=>{
  const {sheets,run,a,j,c,l}=fixture();
  const op=operation('Démission',{actif:false,situation:'Démission'});
  const range=sheets.Mouvements.getRange;
  sheets.Mouvements.getRange=(...args)=>{
    if(args[0]===2)throw Error('Interruption simulée');
    return range(...args);
  };
  assert.throws(()=>run(op),/Interruption/);
  assert.equal(l[1][0],0);assert.equal(c[1][8],'');assert.equal(a.length,2);
  sheets.Mouvements.getRange=range;
  assert.equal(run(op).ok,true);assert.equal(j.length,2);assert.equal(a.length,2);
});

test('Publipostage • réintégration historique avec reprise des indicateurs de paiement, sans envoi',()=>{
  const {run,l,c,a}=fixture();
  const exit=operation('Démission',{actif:false,situation:'Démission'});
  assert.equal(run(exit).ok,true);
  c.pop(); // Ancien fonctionnement du classeur, contact supprimé après archivage.
  const back=operation('Réintégration',{actif:true,situation:'Actif'},exit.after,'movement-02');
  assert.equal(run(back).ok,true);assert.equal(c.length,2);
  assert.equal(l[1][0],1);assert.equal(c[1][24],14);
  assert.equal(c[1][6],1);assert.equal(c[1][9],1);assert.equal(c[1][11],1);
  assert.equal(c[1][8],'');assert.equal(c[1][25],'2026-01');assert.ok(a[1][24]);
  assert.equal(run(back).ok,true);assert.equal(c.length,2);
});

test('Publipostage • correction et annulation ciblées, sans inscription, archive ni remise en file',()=>{
  for(const situation of ['Actif','À confirmer','Mutation à dater','Mutation','Démission','Décès']){
    const {l,c,j,a,run,sheets,writes}=fixture();
    const before={...m,actif:situation==='Actif',situation,province:'',adresse:'',ville:'Paris',cp:'75000',metier:'Cuisinière'};
    if(!before.actif){l[1][0]=0;c[1][8]='';}
    delete sheets.Contacts.formulas['2,6'];delete sheets.Contacts.formulas['2,17'];
    a.push([14,m.nom,m.prenom,'Aspirant','2027-01-01']);j.push(['2027-01-01',14,m.nom,m.prenom,'Mouvement antérieur']);
    const old=structuredClone({l,c,j,a}),expected=structuredClone(old);
    const changes={province:'Provence',metier:'Pâtissière',telephone:'0123456789',email:'autre@example.org',
      adresse:'10 rue du Test',cp:'06000',ville:'Nice',secteur:'Bâtiment'};
    const op=operation('Coordonnées',changes,before);
    for(const [key,i,k] of [['province',5,21],['metier',6,22],['telephone',7,16],['email',8,5],['adresse',9,17],['cp',10,18],['ville',11,19]]){
      expected.l[1][i]=expected.c[1][k]=changes[key];
    }
    assert.equal(run(op,true).ok,true);assert.equal(writes.length,0);
    assert.equal(run(op).ids.contactId,'14');assert.deepEqual({l,c,j,a},expected);
    const count=writes.length;
    assert.equal(run(op).ok,true);assert.equal(writes.length,count);
    const original=Object.fromEntries(Object.keys(changes).map(k=>[k,before[k]]));
    const undo={...operation('Annulation',original,op.after,'annulation'),contactEdit:true};
    assert.equal(run(undo,true).ok,true);assert.equal(run(undo).ok,true);
    assert.deepEqual({l,c,j,a},old);
  }
});

test('Publipostage • le listing lié accepte la correction sans recréer un contact manquant',()=>{
  const {l,c,run,writes}=fixture();
  c.pop();
  const op=operation('Coordonnées',{email:'unique@example.org'});
  const preview=run(op,true);
  assert.ok(preview.ok&&preview.incomplete);assert.match(preview.message,/Contact lié manquant/);assert.equal(writes.length,0);
  assert.equal(run(op).ok,true);assert.equal(run(op).ok,true);
  assert.deepEqual(writes,[['listing 2026',2,9]]);
  assert.equal(c.length,1);assert.equal(l[1][8],'unique@example.org');
  const unrelated={...m,nom:'Autre',prenom:'Personne',email:'autre@example.org',contactId:''};
  assert.equal(run(operation('Coordonnées',{telephone:'0100'},unrelated)).ok,true);
  assert.equal(writes.length,1);
});

test('Publipostage • la formule de mail conditionnelle et la suppression de diffusion restent intactes',()=>{
  for(const active of [true,false]){
    const {l,c,sheets,writes,run}=fixture();
    const lookup=letter=>"XLOOKUP($Y2;'listing 2026'!$M$2:$M;'listing 2026'!$"+letter+"$2:$"+letter+';"")';
    const formula='=IF('+lookup('A')+'=1;'+lookup('I')+'&"";"")';
    sheets.Contacts.formulas['2,6']=formula;
    const before={...m,actif:active,situation:active?'Actif':'Démission'};
    if(!active){l[1][0]=0;c[1][5]='';c[1][8]='';}
    const op=operation('Coordonnées',{email:'autre@example.org'},before);
    assert.equal(run(op).ok,true);assert.equal(run(op).ok,true);
    assert.equal(sheets.Contacts.formulas['2,6'],formula);
    assert.deepEqual(writes,[['listing 2026',2,9]]);
    if(!active){
      delete sheets.Contacts.formulas['2,6'];
      assert.equal(run(op).ok,true);assert.equal(c[1][5],'');assert.equal(c[1][8],'');
      assert.equal(writes.length,1);
    }
  }
});

test('Publipostage • écarts préexistants, liens M/Y et doublons contrôlés sur les seuls champs demandés',()=>{
  for(const change of [
    f=>f.c[1][5]='tiers@example.org',f=>f.l[1][8]='tiers@example.org',
    f=>f.c[1][16]='99999',f=>f.l[1][7]='99999',f=>f.c[1][24]='13',
    f=>f.c.push(['2','2026-02','B','C','','autre@example.org']),
    f=>f.sheets.Contacts.formulas['2,6']=f.sheets.Contacts.formulas['2,6'].replace('$Y2','$Y3'),
    f=>f.sheets.Contacts.formulas['2,6']=f.sheets.Contacts.formulas['2,17']
  ]){
    const f=fixture();change(f);
    const op=operation('Coordonnées',{email:'autre@example.org',telephone:'5678'});
    assert.equal(f.run(op,true).ok,false,String(change));assert.equal(f.run(op).ok,false,String(change));
    assert.equal(f.writes.length,0);
  }
  const f=fixture();f.c[1][5]='tiers@example.org';
  assert.equal(f.run(operation('Coordonnées',{telephone:'0100'})).ok,true);
  assert.deepEqual(f.writes,[['listing 2026',2,8]]);
});

test('Publipostage • mutation de la ligne entre contrôle et écriture, aucun écrasement',()=>{
  const f=fixture(),range=f.sheets.Contacts.getRange;
  let reads=0;
  f.sheets.Contacts.getRange=(...args)=>{
    if(args[0]===1&&++reads===2)f.c[1][24]=38;
    return range(...args);
  };
  assert.equal(f.run(operation('Coordonnées',{email:'nouveau@example.org'})).ok,false);
  assert.equal(f.writes.length,0);assert.equal(f.l[1][8],m.email);
});

test('Publipostage • formule d’adresse nettoyée par REGEXREPLACE conservée sur la colonne F',()=>{
  const {sheets,l,run}=fixture();
  const trim='=REGEXREPLACE(XLOOKUP($Y2;\'listing 2026\'!$M$2:$M;\'listing 2026\'!$I$2:$I;"");"^\\s+|\\s+$";"")';
  sheets.Contacts.formulas['2,6']=trim;
  const op=operation('Coordonnées',{email:'change@example.org'});
  assert.equal(run(op,true).ok,true);assert.equal(run(op).ok,true);assert.equal(l[1][8],op.after.email);
  assert.equal(sheets.Contacts.formulas['2,6'],trim);
});
test('Publipostage • une liste partagée nécessite un accord ciblé et ne reçoit aucune nouvelle colonne privée',()=>{
  const {l,run,writes}=fixture([{type:'user',role:'owner'},{type:'anyone',role:'reader'}]);
  const op=operation('Coordonnées',{email:'change@example.org'});
  assert.equal(run(op,true).publication,true);assert.equal(run(op).ok,false);
  assert.equal(run({...operation('Coordonnées',{adresse:'Adresse privée'}),publishExisting:true}).ok,false);
  assert.equal(writes.length,0);
  assert.ok(run({...op,publishExisting:true}).ok);assert.equal(l[1][8],op.after.email);
});

function detachedContact(){
  const f=fixture([{type:'anyone',role:'reader'}]),{l,c,sheets}=f;
  const listing={nom:'Moulin',prenom:'Léa'},contacts={nom:'Moulin du Pont',prenom:'Léa'};
  l[1][4]=listing.nom;l[1][7]='01 99 00 00 00';
  c[1][2]=contacts.nom;c[1][3]=contacts.prenom;c[1][5]=m.email.toUpperCase();c[1][24]=92;
  c[1].fill('',16,23);
  const formulas=sheets.Contacts.formulas;
  for(const key of Object.keys(formulas))delete formulas[key];
  for(const [i,col] of [...'HJKLCFG'].entries())
    formulas['2,'+(17+i)]="=XLOOKUP($Y2;'listing 2026'!$M$2:$M;'listing 2026'!$"+col+"$2:$"+col+';"")&""';
  const before={...m,...contacts,contactId:'92'};
  f.op=operation('Fusion',{...contacts,nom:'MOULIN DU PONT',contactId:'14',telephone:'+33 1 99 00 00 00'},before);
  f.op.relink={from:'92',to:'14',listing,contacts};
  return f;
}

test('Fusion • reprendre les noms de Contacts et la clé du listing, sans autre diffusion ni renumérotation',()=>{
  const {run,l,c,j,a,sheets,writes,op}=detachedContact();
  // Les références de facture et les anciens numéros affichés ne sont pas des clés internes.
  a.push([89,'Exemple','Autre','','','','','',92,'2026-14']);
  j.push(['2026-01-03',89,'Exemple','Autre']);
  const formulas=sheets.Contacts.formulas,expected=structuredClone({l,c,j,a,formulas});
  assert.equal(run(op,true).ok,true);assert.equal(writes.length,0);
  assert.equal(run(op).ids.contactId,'14');
  expected.l[1][3]=c[1][3];expected.l[1][4]=c[1][2];expected.c[1][24]=14;
  assert.deepEqual({l,c,j,a,formulas},expected);
  c[1][16]=l[1][7]; // Les coordonnées suivent la liaison lors du recalcul.
  assert.match(run(op).message,/déjà reliés/);
  assert.deepEqual(writes,[['listing 2026',2,4],['Contacts',2,25]]);
});

test('Fusion • relance quand une seule des deux corrections a été appliquée',()=>{
  for(const renamed of [false,true]){
    const {l,c,run,op,writes}=detachedContact();
    if(renamed){l[1][3]=c[1][3];l[1][4]=c[1][2];}
    else c[1][24]=14;
    assert.ok(run(op).ok);assert.ok(run(op).ok);
    assert.deepEqual(writes,[renamed?['Contacts',2,25]:['listing 2026',2,4]]);
    assert.equal(c[1][24],14);assert.deepEqual(l[1].slice(3,5),[c[1][3],c[1][2]]);
  }
});

test('Fusion • conserver le type de la clé M et accepter le zéro initial affiché sur un téléphone numérique',()=>{
  const {l,c,run,op,sheets}=detachedContact();
  l[1][12]='14';l[1][7]=199000000;
  for(const [key,value] of Object.entries(sheets.Contacts.formulas)){
    sheets.Contacts.formulas[key]=value.replaceAll(';',', ');
  }
  assert.equal(run(op).ok,true);
  assert.equal(c[1][24],'14');assert.equal(l[1][7],199000000);
});

test('Fusion • refuser changement de titulaire, doublon, coordonnées, statut ou historique incompatibles',()=>{
  for(const change of [
    f=>delete f.op.relink,f=>f.op.relink.from='14',f=>f.op.after.contactId='92',
    f=>f.op.after.nom='Tiers',f=>f.op.after.situation='Mutation',f=>f.op.after.actif=false,
    f=>f.op.before.contactId='84',f=>f.c[1][16]='01 99 00 00 12',
    f=>f.op.after.telephone='',f=>f.op.after.email='',
    f=>f.l[1][12]=92,f=>f.c[1][24]=15,f=>f.l[1][0]=0,f=>f.l[1][2]='Lyon',
    f=>f.l[1][4]='Autre',f=>f.c[1][3]='Autre',f=>f.c[1][2]='=Moulin du Pont',
    f=>f.l[1][7]='01 99 00 00 12',f=>f.l[1][8]='',f=>f.c[1][5]='autre@example.org',
    f=>f.l[1][1]='Compagnons',f=>f.c[1][4]='Compagnons',
    f=>f.c.push(['1','2026-01','Autre','Personne','',m.email]),
    f=>f.l.push([1,'Aspirant','PARIS','Léa','Moulin']),f=>f.c.push(['','','Léa','Moulin du Pont']),
    f=>f.l[2][12]=92,f=>f.l[2][12]=14,f=>f.c.push([...Array(24),14]),f=>f.c.push([...Array(24),92]),
    f=>f.a.push([14]),f=>f.a.push(['092']),f=>f.j.push(['',14]),f=>f.j.push(['',92]),
    f=>f.a[0][0]='Ancienne clé'
  ]){
    const f=detachedContact();change(f);
    for(const dry of [true,false])assert.equal(f.run(f.op,dry).ok,false,String(change));
    assert.deepEqual(f.writes,[]);
  }
});

test('Fusion • refuser les cellules calculées ou les recherches personnalisées dépendant de Y',()=>{
  for(const [tab,cols] of [['listing 2026',[1,2,3,4,5,6,7,8,9,10,11,12,13]],['Contacts',[3,4,5,6,17,18,19,20,21,22,23,25]]]){
    for(const col of cols){
      const {sheets,op,run,writes}=detachedContact();
      const formulas=sheets[tab].formulas,k='2,'+col;
      formulas[k]=formulas[k]?.replace('$Y2','$Y3')||'=A1';
      assert.match(run(op).message,/Formule inattendue/,tab+k);assert.equal(writes.length,0);
    }
  }
  const {sheets,run,op,writes}=detachedContact();
  const formulas=sheets.Contacts.formulas;
  formulas['2,17']=formulas['2,18'];
  assert.equal(run(op).ok,false);delete formulas['2,17'];assert.equal(run(op).ok,false);
  assert.equal(writes.length,0);
});

test('Fusion • relire les quatre onglets avant chaque correction, y compris après un renommage partiel',()=>{
  for(const change of [
    f=>f.c[1][24]=90,f=>f.c[1][5]='autre@example.org',f=>f.l[2][12]=92,
    f=>f.sheets.Contacts.formulas['2,25']='=A1',f=>f.a.push([92]),f=>f.j.push(['',14])
  ]){
    for(const when of [2,3]){
      const f=detachedContact(),sheet=f.sheets['listing 2026'],range=sheet.getRange;
      let reads=0;
      sheet.getRange=(...args)=>{
        if(args[0]===1&&++reads===when)change(f);
        return range(...args);
      };
      assert.equal(f.run(f.op).ok,false,String(change));
      assert.deepEqual(f.writes,when===2?[]:[['listing 2026',2,4]]);
    }
  }
});
