import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const source = ['Code.gs','Access.gs','Reliability.gs','EventArchives.gs']
  .map(file => readFileSync(new URL('../src/'+file,import.meta.url),'utf8')).join('\n');

function sheet(name,id) {
  const cells=[], notes={}, links={};
  let rows=1000, cols=26;
  const chain=function(){return this;};
  return {
    cells,notes,links,getSheetId:()=>id,getName:()=>name,getLastRow:()=>cells.length,
    getMaxRows:()=>rows,getMaxColumns:()=>cols,deleteColumns:(_,n)=>{cols-=n;},
    deleteRows:(_,n)=>{rows-=n;},insertRowsAfter:(_,n)=>{rows+=n;},
    setHiddenGridlines:chain,setFrozenRows:chain,setColumnWidth:chain,setRowHeights:chain,autoResizeRows:chain,
    getRange(r,c,h=1,w=1){
      assert.ok(r>=1 && c>=1 && r+h-1<=rows && c+w-1<=cols);
      const key=[r,c].join(',');
      return {
        merge:chain,setBackground:chain,setFontColor:chain,setFontWeight:chain,setFontSize:chain,
        setVerticalAlignment:chain,setWrap:chain,setNumberFormat:chain,
        getNote:()=>notes[key]||'',setNote(value){notes[key]=value;return this;},
        getValues:()=>Array.from({length:h},(_,i)=>Array.from({length:w},(_,j)=>cells[r-1+i]?.[c-1+j]??'')),
        getValue(){return this.getValues()[0][0];},
        setValues(data) {
          assert.equal(data.length,h);
          data.forEach((line,i)=>{
            assert.equal(line.length,w);
            line.forEach((value,j)=>{
              (cells[r-1+i]??=[])[c-1+j]=value;
              delete links[[r+i,c+j].join(',')];
            });
          });
          return this;
        },
        setValue(value){return this.setValues([[value]]);},
        clearContent(){return this.setValues(Array.from({length:h},()=>Array(w).fill('')));},
        setRichTextValue({label,url}){this.setValue(label);links[key]=url;return this;}
      };
    }
  };
}

function fixture() {
  const data={
    CALENDRIER:[{ID_Evenement:'E1',Date:'2026-07-14',Titre:'Atelier',Actif:true,Heure_Fin:'13:00',Commentaire:'secret-event'}],
    MEMBRES:[{ID_Membre:'P1',Cle_Historique:'secret@example.test',Nom:'Petit',Prenom:'Alex',Telephone:'secret-tel',Notes:'secret-note'}],
    REPONSES:[
      {ID_Evenement:'E1',Cle_Personne:'P1',Horodatage:'2026-07-11',Reponse:'Présent',Email:'secret@example.test',Causes:'secret-cause',Precision:'secret-precision',Commentaire:'secret-commentaire'},
      {ID_Evenement:'E1',Cle_Personne:'P1',Horodatage:'2026-07-10',Reponse:'Absent excusé'}
    ],
    POINTAGES:[]
  };
  const faults={},opened=[];
  const app=vm.createContext({
    Date:class extends Date {static now(){return Date.parse('2026-07-14T12:00:00Z');}},
    Session:{getScriptTimeZone:()=> 'Europe/Paris'},
    Utilities:{
      computeDigest:(_,s)=>Array.from(createHash('sha256').update(s).digest()),
      DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},
      formatDate(date,timeZone,pattern){
        const values=new Intl.DateTimeFormat('en-GB',{timeZone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(date);
        const parts=Object.fromEntries(values.map(({type,value})=>[type,value]));
        return pattern.replace(/yyyy|MM|dd|HH|mm/g,k=>parts[{yyyy:'year',MM:'month',dd:'day',HH:'hour',mm:'minute'}[k]]);
      }
    },
    SpreadsheetApp:{
      openById(id){opened.push(id);if(faults.denied)throw Error('Accès refusé');return book;},
      flush(){if(faults.interrupt)throw Error('Interruption');},
      newRichTextValue:()=>({
        setText(label){this.label=label;return this;},setLinkUrl(url){this.url=url;return this;},
        build(){return this;}
      })
    }
  });
  vm.runInContext(source,app);
  const [bookId,indexId,sourceId]=vm.runInContext('[EVENT_ARCHIVE_BOOK_,EVENT_ARCHIVE_INDEX_,UC_APP.spreadsheetId]',app);
  const index=sheet('Registre',indexId),sheets=[index];
  index.getRange(4,12,1,2).setValues([['ID événement','Empreinte']]);
  const book={
    getId:()=>bookId,getUrl:()=> 'https://example.test/registre#gid=1',
    getSheets:()=>sheets,getSheetByName:name=>sheets.find(tab=>tab.getName()===name),
    insertSheet(name){
      assert.ok(!this.getSheetByName(name));
      const tab=sheet(name,sheets.length+1);sheets.push(tab);return tab;
    }
  };
  Object.assign(app,{
    getRowsAsObjects_:key=>data[key],agendaMeta_:()=>({fileId:'agenda_1'}),reportMeta_:()=>null
  });
  return {sync:()=>app.processEventArchives_(),data,index,sheets,faults,book,bookId,sourceId,opened};
}

test('Registre — uniquement les événements actifs terminés, sans toucher aux données sources ni exporter de motifs ou coordonnées',()=>{
  const {sync,index,data,sheets,opened,bookId}=fixture();
  const finished=data.CALENDRIER.pop();
  data.CALENDRIER.push(
    {...finished,ID_Evenement:'E2',Heure_Fin:'16:00'},
    {...finished,ID_Evenement:'E3',Actif:'Non'},
    {...finished,ID_Evenement:'E4',Date:''}
  );
  assert.equal(sync(),0);
  assert.deepEqual(opened,[]);
  data.CALENDRIER.push(finished);
  const original=structuredClone(data);
  assert.equal(sync(),1);
  assert.deepEqual(opened,[bookId]);
  assert.deepEqual(data,original);
  assert.equal(sheets.length,2);
  assert.equal(index.cells[4][11],'E1');
  assert.deepEqual(index.cells[4].slice(7,10),[1,0,0]);
  assert.deepEqual(sheets[1].cells[6].slice(0,6),['Petit','Alex','','','Présent','Non pointé']);
  assert.match(index.links['5,11'],/#gid=2$/);
  assert.match(sheets[1].links['5,3'],/agenda_1$/);
  assert.doesNotMatch(JSON.stringify(sheets),/secret|@example|E2|E3|E4/);
});

test('Registre — un pointage tardif met à jour la même fiche et la même ligne, sans double comptage',()=>{
  const {sync,data,index,sheets}=fixture();
  assert.equal(sync(),1);
  const firstDigest=index.cells[4][12],tab=sheets[1];
  assert.ok(firstDigest);
  assert.equal(sync(),0);
  data.POINTAGES.push({ID_Evenement:'E1',Cle_Personne:'secret@example.test',Presence_Reelle:'Présent'});
  assert.equal(sync(),1);
  assert.notEqual(index.cells[4][12],firstDigest);
  assert.equal(sync(),0);
  assert.equal(index.getLastRow(),5);
  assert.equal(sheets.length,2);
  assert.equal(sheets[1],tab);
  assert.equal(tab.getLastRow(),7);
  assert.equal(tab.cells[6][5],'Présent');
  assert.deepEqual(index.cells[4].slice(7,10),[1,0,1]);
  assert.doesNotMatch(JSON.stringify(sheets),/secret/);
});

test('Registre — reprise après interruption entre la fiche et la validation de son empreinte',()=>{
  const {sync,index,sheets,faults}=fixture();
  faults.interrupt=true;
  assert.throws(sync,/reprises/);
  assert.ok(!index.cells[4]?.[12]);
  faults.interrupt=false;
  assert.equal(sync(),1);
  assert.equal(sync(),0);
  assert.equal(sheets.length,2);
  assert.equal(index.getLastRow(),5);
  assert.equal(index.cells[4][11],'E1');
  assert.ok(index.cells[4][12]);
});

test('Registre — en cas de refus, de cible erronée ou de structure inconnue, aucune écriture',()=>{
  for(const damage of [
    f=>{f.faults.denied=true;},
    f=>{f.book.getId=()=>f.sourceId;},
    f=>{f.book.getId=()=> 'autre';},
    f=>{f.index.getSheetId=()=>0;},
    f=>{f.index.cells[3][11]='autre';},
    f=>{f.index.getRange(5,12,2,1).setValues([['E1'],['E1']]);}
  ]){
    const f=fixture();
    damage(f);
    const before=JSON.stringify([f.data,f.sheets]);
    assert.throws(f.sync,/refusé|introuvable|non reconnu|double/);
    assert.equal(JSON.stringify([f.data,f.sheets]),before);
  }
});

test('Registre — les droits Sheets suffisent et le périmètre Drive reste limité à drive.file',()=>{
  const {oauthScopes}=JSON.parse(readFileSync(new URL('../src/appsscript.json',import.meta.url),'utf8'));
  assert.ok(oauthScopes.includes('https://www.googleapis.com/auth/spreadsheets'));
  assert.deepEqual(oauthScopes.filter(scope=>scope.includes('/auth/drive')),['https://www.googleapis.com/auth/drive.file']);
});

test('Registre — le traitement reprend au lot suivant sans recopier les fiches déjà validées',()=>{
  const {sync,index,sheets,data}=fixture();
  for(let n=2;n<=9;n++)data.CALENDRIER.push({...data.CALENDRIER[0],ID_Evenement:'E'+n});
  assert.equal(sync(),8);
  assert.equal(sync(),1);
  assert.equal(sync(),0);
  assert.equal(index.getLastRow(),13);
  assert.equal(new Set(index.cells.slice(4).map(row=>row[11])).size,9);
  assert.equal(sheets.length,10);
});

test('Registre — une fiche sans la bonne note d’identification ne doit pas être écrasée',()=>{
  const {sync,data,sheets}=fixture();
  assert.equal(sync(),1);
  sheets[1].getRange(1,1).setNote('autre événement');
  const before=JSON.stringify(sheets);
  data.CALENDRIER[0].Titre='Titre corrigé';
  assert.throws(sync,/reprises/);
  assert.equal(JSON.stringify(sheets),before);
});

function clockFixture(owner='owner@example.test'){
  const props=new Map(),clocks=[],notes=[],lock={tryLock:()=>true,waitLock(){},releaseLock(){}};
  const context=vm.createContext({
    Date, Utilities:{formatDate(){return '16/12/2026 07:15';},computeDigest:(_,s)=>Array.from(createHash('sha256').update(s).digest()),DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'}},
    Session:{getEffectiveUser:()=>({getEmail:()=> 'owner@example.test'})},
    PropertiesService:{getScriptProperties:()=>({
      getProperty:k=>props.get(k)||null,setProperty:(k,v)=>props.set(k,v),deleteProperty:k=>props.delete(k)
    })},
    SpreadsheetApp:{openById:()=>({
      getOwner:()=>({getEmail:()=>owner}),getSheetByName:()=>({
        getSheetId:()=>vm.runInContext('EVENT_ARCHIVE_INDEX_',context),
        getRange:()=>({getNote:()=>notes.at(-1),setNote:x=>notes.push(x)})
      })
    })},
    LockService:{getScriptLock:()=>lock},
    ScriptApp:{getProjectTriggers:()=>clocks,newTrigger:name=>({
      timeBased(){return this;},everyMinutes(n){assert.equal(n,5);return this;},after(n){assert.equal(n,60000);return this;},
      create(){clocks.push({getHandlerFunction:()=>name});}
    })}
  });
  vm.runInContext(source,context);
  return {context,props,clocks,notes};
}

test('Horloge privée — le serveur installe un passage initial et une seule horloge, sans traiter de données à l’ouverture',()=>{
  const {context,props,clocks}=clockFixture();
  let called=0;context.processEventArchives_=()=>{called++;return 1;};
  context.ensureArchiveClock_();context.ensureArchiveClock_();props.delete('uc.archive.checkAfter.v3');context.ensureArchiveClock_();
  assert.equal(called,0);
  assert.deepEqual(clocks.map(x=>x.getHandlerFunction()),['runEventArchives_','firstEventArchive_']);
  context.firstEventArchive_();assert.equal(called,1);
  assert.ok(props.get('uc.archive.lastRun'));
  assert.ok(!props.has('uc.archive.lease'));
  assert.ok(!props.has('uc.mail.enabled'));
});

test('Horloge privée — propriétaire distinct ou passage déjà en cours',()=>{
  const {context,props,clocks}=clockFixture('autre@example.test');
  context.ensureArchiveClock_();assert.equal(clocks.length,0);assert.ok(props.has('uc.archive.error'));
  props.set('uc.archive.lease',String(Date.now()+300000));
  let called=0;context.processEventArchives_=()=>{called++;};
  context.runEventArchives_();assert.equal(called,0);
});

test('Horloge privée — une erreur ne divulgue aucune donnée et libère la prochaine exécution',()=>{
  const {context,props,notes}=clockFixture();
  context.processEventArchives_=()=>{throw new Error('test-confidentiel');};context.runEventArchives_();
  assert.ok(props.has('uc.archive.error'));assert.doesNotMatch(notes.at(-1),/test-confidentiel/);
  context.processEventArchives_=()=>0;context.runEventArchives_();
  assert.equal(props.has('uc.archive.error'),false);assert.match(notes.at(-1),/réussie/);
});

test('Horloge — le compte de la Cayenne doit déjà pouvoir modifier le registre et ne reçoit aucun partage automatique',()=>{
  for (const canWrite of [false,true]) {
    const {context,props,clocks}=clockFixture('proprietaire@example.test');
    const fakeHash=vm.runInContext("ensureArchiveClock_.toString().match(/[0-9a-f]{64}/)[0]",context);
    context.accessHash_=()=>fakeHash;
    const index={getSheetId:()=>vm.runInContext('EVENT_ARCHIVE_INDEX_',context),getRange:()=>({getNote:()=>'',setNote(){},canEdit:()=>canWrite})};
    context.SpreadsheetApp.openById=()=>({getOwner:()=>({getEmail:()=> 'proprietaire@example.test'}),getSheetByName:()=>index});
    assert.equal(context.ensureArchiveClock_(),canWrite);
    assert.equal(clocks.length,canWrite?2:0);
    assert.equal(props.has('uc.archive.error'),!canWrite);
  }
});

test('Le menu du propriétaire permet de conserver un registre privé sans dépendre du compte du site',()=>{
  const {context,props,clocks}=clockFixture();
  let called=0;
  context.assertMailOperator_=()=>{};
  context.getSpreadsheet_=()=>({toast(){}});context.processEventArchives_=()=>{called++;return 1;};
  props.set('uc.archive.checkAfter.v3',String(Date.now()+900000));
  context.activerArchivesPrivees_();
  assert.equal(clocks.length,2);
  assert.equal(called,1);
  assert.ok(props.get('uc.archive.lastRun'));
  assert.ok(!props.has('uc.mail.enabled'));
  const other=clockFixture('autre@example.test');
  other.context.assertMailOperator_=()=>{};
  assert.throws(()=>other.context.activerArchivesPrivees_(),/propriétaire/);
  assert.equal(other.clocks.length,0);
});
