import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {randomUUID,createHash} from 'node:crypto';

function fixture(){
  const props=new Map([['uc.participation.schema','2']]),cache=new Map(),sheets=new Map(),writes=[],formats=[],sent=[],driveFiles=new Map();let driveSeq=0;
  let locked=false,failWrite=null;
  function makeSheet(name,grid=[]){
    const sheet={grid,getName:()=>name,getSheetId:()=>Array.from(sheets.keys()).indexOf(name)+1,
      getLastRow:()=>grid.length,getLastColumn:()=>Math.max(1,...grid.map(r=>r.length)),getMaxColumns:()=>50,getMaxRows:()=>1000,
      insertColumnsAfter(){},insertRowsAfter(){},deleteRow(row){grid.splice(row-1,1);},setFrozenRows(){},setHiddenGridlines(){},autoResizeColumns(){},setConditionalFormatRules(){},setColumnWidth(){},setRowHeight(){},
      clear(){grid.length=0;},clearContents(){grid.length=0;},getRange(row,col=1,n=1,m=1){
        if(typeof row==='string'){
          const match=row.match(/^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/);
          const number=s=>[...s].reduce((v,c)=>v*26+c.charCodeAt(0)-64,0);
          col=number(match[1]);row=Number(match[2]);n=match[4]?Number(match[4])-row+1:1;m=match[3]?number(match[3])-col+1:1;
        }
        const range={getValues:()=>Array.from({length:n},(_,i)=>Array.from({length:m},(_,j)=>grid[row-1+i]?.[col-1+j]??'')),
          getFormulas:()=>range.getValues().map(r=>r.map(v=>typeof v==='string'&&v.startsWith('=')?v:'')),
          setValues(values){
            assert.equal(values.length,n);assert.ok(values.every(r=>r.length===m));
            if(failWrite?.({name,row,col,values}))throw Error('Interrupted write');
            writes.push({name,row,col,values:structuredClone(values)});
            values.forEach((r,i)=>r.forEach((v,j)=>{grid[row-1+i]??=[];grid[row-1+i][col-1+j]=v;}));return range;
          },setValue:v=>(n===1&&m===1?range.setValues([[v]]):sheet.getRange(row,col,1,1).setValue(v)),clearContent:()=>range.setValues(Array.from({length:n},()=>Array(m).fill('')))};
        for(const f of ['merge','setFontWeight','setFontColor','setBackground','setFontSize','setNumberFormat','setWrap','setVerticalAlignment','setHorizontalAlignment','setFontStyle','insertCheckboxes','setDataValidation'])range[f]=()=>range;
        range.setNumberFormat=format=>{formats.push({name,row,col,n,m,format});return range;};
        return range;
      }
    };sheets.set(name,sheet);return sheet;
  }
  const ss={getSheetByName:name=>sheets.get(name),getSheets:()=>Array.from(sheets.values()),insertSheet:makeSheet,getUrl:()=> 'https://docs.google.com/spreadsheets/d/TEST/edit'};
  const c=vm.createContext({console,Date,Set,Map,JSON,
    PropertiesService:{getScriptProperties:()=>({getProperties:()=>Object.fromEntries(props),getProperty:k=>props.get(k)||null,setProperty:(k,v)=>props.set(k,v),setProperties:values=>{Object.entries(values).forEach(([k,v])=>props.set(k,String(v)));},deleteProperty:k=>props.delete(k)})},
    CacheService:{getScriptCache:()=>({get:k=>cache.get(k)||null,put:(k,v)=>cache.set(k,v),remove:k=>cache.delete(k)})},
    LockService:{getScriptLock:()=>({waitLock(){assert.equal(locked,false);locked=true;},releaseLock(){locked=false;}})},
    Utilities:{getUuid:randomUUID,computeDigest:(_,s)=>Array.from(createHash('sha256').update(s).digest()),DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},formatDate:(d,z,p)=>{const parts=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:z,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(d).map(p=>[p.type,p.value]));return p.replace(/yyyy|MM|dd|HH|mm/g,k=>parts[{yyyy:'year',MM:'month',dd:'day',HH:'hour',mm:'minute'}[k]]);},base64Decode:s=>Array.from(Buffer.from(s,'base64')),base64Encode:b=>Buffer.from(Array.from(b)).toString('base64'),newBlob:(bytes,type,name)=>({getBytes:()=>Array.from(bytes),getContentType:()=>type,getName:()=>name})},
    Session:{getScriptTimeZone:()=> 'Europe/Paris'},SpreadsheetApp:{flush(){},newDataValidation:()=>({requireValueInList(){return this;},setAllowInvalid(){return this;},build(){return {};}})},
    ScriptApp:{getService:()=>({getUrl:()=> 'https://script.google.com/macros/s/TEST/exec'}),getProjectTriggers:()=>[],newTrigger:()=>({timeBased(){return this;},everyMinutes(){return this;},create(){}})},
    MailApp:{getRemainingDailyQuota:()=>100,sendEmail:m=>{assert.equal(locked,false);sent.push(m);}},
    DriveApp:{
      createFolder:()=>({getId:()=> 'AGENDA_FOLDER',createFile:blob=>{const id='AGENDA-'+(++driveSeq),file={trashed:false,getId:()=>id,getName:()=>blob.getName(),getBlob:()=>blob,setDescription(){return file;},setTrashed(v){file.trashed=v;return file;}};driveFiles.set(id,file);return file;}}),
      getFolderById:()=>({getId:()=> 'AGENDA_FOLDER',createFile:blob=>{const id='AGENDA-'+(++driveSeq),file={trashed:false,getId:()=>id,getName:()=>blob.getName(),getBlob:()=>blob,setDescription(){return file;},setTrashed(v){file.trashed=v;return file;}};driveFiles.set(id,file);return file;}}),
      getFileById:id=>{const file=driveFiles.get(id);if(!file||file.trashed)throw Error('File not found');return file;}
    }
  });
  vm.runInContext(['Code.gs','Access.gs','Notifications.gs','Reliability.gs','Background.gs','BureauProfiles.gs','BureauInvitations.gs','PastEvents.gs'].map(f=>readFileSync(new URL('../src/'+f,import.meta.url),'utf8')).join('\n'),c);
  c.eventClockMs_=()=>Date.parse('2026-09-10T12:00:00Z'); // Ces scénarios ont lieu avant les réunions de septembre.
  const headers=vm.runInContext('UC_APP.headers',c),names=vm.runInContext('UC_APP.sheets',c);
  for(const [key,h] of Object.entries(headers))makeSheet(names[key],[['Titre conservé'],[],Array.from(h)]);
  const members=sheets.get('MEMBRES'),calendar=sheets.get('CALENDRIER'),responses=sheets.get('REPONSES');
  members.grid.push(['Exemple','Camille','Compagnon','Paris','camille@example.test','','Oui','NOTE_ORIGINALE']);
  members.grid.push(['Autre','Alex','Aspirant','Autre','alex@example.test','','Oui','']);
  calendar.grid.push(['EVT-1',2026,new Date('2026-09-22T12:00:00Z'),'Réunion','Réunion compagnon','19:00','','Paris','Paris','Réunion','Oui','','Standard']);
  function appendResponse(values={}){
    const r={ID_Reponse:randomUUID(),Horodatage:new Date('2026-09-20T12:00:00Z'),ID_Evenement:'EVT-1',Annee:2026,Cle_Personne:'camille@example.test',Reponse:'Présent',Nom:'Exemple',Prenom:'Camille',Email:'camille@example.test',...values};
    responses.grid.push(headers.reponses.map(h=>r[h]??''));return r;
  }
  appendResponse();
  const settings={admin_pin:'bureau-test-code',jeunes_pin:'jeunes-test-code',annee_active:2026};
  c.getSpreadsheet_=()=>ss;c.getSettings_=()=>settings;c.getOptionList_=(_,fallback)=>fallback;
  // Les tests de migration des secrets sont dans bureau-credentials.test.mjs.
  c.bureauSecretCheck_=(kind,entered)=>{
    const value=kind==='bureau'?settings.admin_pin:settings.jeunes_pin;
    return value&&String(entered).trim()===value?c.accessHash_('fixture:'+kind+':'+value):'';
  };
  c.bureauSecretVersion_=kind=>{
    const value=kind==='bureau'?settings.admin_pin:settings.jeunes_pin;
    return value?c.accessHash_('fixture:'+kind+':'+value):'';
  };
  c.bureauSecretSet_=(kind,value)=>{
    const v=String(value||'').trim();
    if(v.length<8||v.length>80||/^[=+@-]/.test(v))throw new Error('Le code doit contenir 8 à 80 caractères.');
    if(v===(kind==='bureau'?settings.jeunes_pin:settings.admin_pin))throw new Error('Les codes doivent être différents.');
    settings[kind==='bureau'?'admin_pin':'jeunes_pin']=v;return c.bureauSecretVersion_(kind);
  };
  c.bureauSecretRecord_=()=>null;
  const bureau=c.loginBureau('bureau-test-code').token,youth=c.loginYouthBureau('jeunes-test-code').token;
  return {c,props,cache,sheets,members,calendar,responses,headers,writes,formats,sent,driveFiles,bureau,youth,appendResponse,makeSheet,failWrite:fn=>failWrite=fn,locked:()=>locked};
}

test('un email lié à un Bureau se modifie uniquement depuis le Bureau principal',()=>{
  const f=fixture();f.c.ensureAuditSchema_();const member=f.c.getRowsAsObjects_('MEMBRES')[0],key=member.ID_Membre;
  const code=f.c.issueMemberCode_(key,false).code,token=f.c.loginMember(code).token;
  f.props.set(f.c.bureauProfileProperty_(key),JSON.stringify({v:1,enabled:true,administrator:false,modules:{contacts:'read'},revision:'test-grant'}));
  const before=structuredClone(f.members.grid);
  assert.throws(()=>f.c.updateOwnEmail('nouvelle@example.test',token),/administrateur du Bureau principal/);
  assert.deepEqual(f.members.grid,before);assert.equal(f.sent.length,0);
});

test('changer l’email du dernier administrateur uniquement équipé d’un mot de passe Bureau est refusé',()=>{
  const f=fixture();f.c.ensureAuditSchema_();const member=f.c.getRowsAsObjects_('MEMBRES')[0],key=member.ID_Membre;
  f.props.set(f.c.bureauProfileProperty_(key),JSON.stringify({v:1,enabled:true,administrator:true,modules:{},revision:'admin-grant'}));
  f.props.set(f.c.bureauPasswordProperty_(key),JSON.stringify({v:1,algo:'PBKDF2-SHA256',iterations:600000,salt:'a'.repeat(64),hash:'b'.repeat(64),revision:'admin-password',email:member.Email}));
  f.props.set(f.c.bureauEnrollmentProperty_(key),'1');
  const before=structuredClone(f.members.grid);
  assert.throws(()=>f.c.updateMemberProfile({key,email:'nouvelle@example.test'},f.bureau),/administrateur/);
  assert.deepEqual(f.members.grid,before);assert.equal(f.sent.length,0);
});

test('corriger une adresse par le Bureau principal annule l’invitation envoyée à l’ancienne adresse',()=>{
  const f=fixture();f.c.ensureAuditSchema_();const member=f.c.getRowsAsObjects_('MEMBRES')[0],key=member.ID_Membre;
  f.props.set(f.c.bureauProfileProperty_(key),JSON.stringify({v:1,enabled:true,administrator:false,modules:{contacts:'read'},revision:'operator-grant'}));
  const record={v:1,key,id:'invite-test',revision:'invite-rev',state:'sent',at:Date.now(),expiresAt:Date.now()+3600000,address:member.Email,hash:'c'.repeat(64),grants:f.c.bureauGrantFingerprint_(key),credentials:f.c.bureauCredentialFingerprint_(member)};
  f.props.set(f.c.bureauInvitationProperty_(key),JSON.stringify(record));f.props.set(f.c.bureauInvitationIndex_(record.hash),key);
  f.c.updateMemberProfile({key,email:'nouvelle@example.test'},f.bureau);
  assert.equal(f.c.bureauInvitationRecord_(key).state,'cancelled');assert.equal(f.props.has(f.c.bureauInvitationIndex_(record.hash)),false);assert.equal(f.sent.length,0);
});

test('un membre ou le Bureau des jeunes ne peut rendre ambiguë l’adresse d’un administrateur',()=>{
  const f=fixture();f.c.ensureAuditSchema_();const rows=f.c.getRowsAsObjects_('MEMBRES'),admin=rows[0],member=rows[1],key=member.ID_Membre;
  const code=f.c.issueMemberCode_(key,false).code,token=f.c.loginMember(code).token;
  const before=structuredClone(f.members.grid);
  assert.throws(()=>f.c.updateOwnEmail(' CAMILLE@EXAMPLE.TEST ',token),/déjà utilisée/);
  assert.throws(()=>f.c.updateYouthMemberProfile({key,email:' CAMILLE@EXAMPLE.TEST '},f.youth),/déjà utilisée/);
  assert.deepEqual(f.members.grid,before);assert.equal(f.sent.length,0);
});

test('une suppression en attente du verrou revérifie l’autorisation administrateur avant toute mutation',()=>{
  const f=fixture();f.c.ensureAuditSchema_();const key=f.c.getRowsAsObjects_('MEMBRES')[1].ID_Membre,before=structuredClone(f.members.grid),original=f.c.accessLocked_;
  f.c.accessLocked_=action=>original(()=>{f.c.logoutAccess(f.bureau);return action();});
  assert.throws(()=>f.c.deleteMember(key,f.bureau),/SESSION_EXPIRED/);assert.deepEqual(f.members.grid,before);
});

test('additive migration keeps row-three validation headers, original cells and history; interrupted ID assignment is recoverable',()=>{
  const f=fixture(),before=structuredClone(f.responses.grid),original=structuredClone(f.members.grid);
  f.failWrite(({name,row,col})=>name==='MEMBRES'&&row===4&&col===9);
  assert.throws(()=>f.c.ensureAuditSchema_(),/Interrupted/);
  assert.equal(f.members.grid[3][9],'camille@example.test','historical identity saved before identifier');
  f.failWrite(null);f.c.ensureAuditSchema_();
  const id=f.c.getRowsAsObjects_('MEMBRES')[0].ID_Membre;assert.match(id,/^MEM-/);
  f.c.ensureAuditSchema_();assert.equal(f.c.getRowsAsObjects_('MEMBRES')[0].ID_Membre,id);
  assert.deepEqual(structuredClone(f.responses.grid),before);assert.equal(f.responses.grid[2][12],'Statut');
  assert.deepEqual(f.members.grid.slice(0,3).map(r=>r.slice(0,8)),original.slice(0,3));
  assert.deepEqual(f.members.grid[3].slice(0,8),original[3]);
  assert.equal(f.props.get('uc.audit.schema'),'1');assert.equal(f.c.backgroundStatus_().pending,2);
});

test('ambiguous legacy members stop migration without guessing or rewriting historical identities',()=>{
  const f=fixture();f.members.grid.push([...f.members.grid[3]]);
  assert.throws(()=>f.c.ensureAuditSchema_(),/identité de membre en double/);
  assert.ok(f.members.grid.slice(3).every(r=>!r[8]));assert.equal(f.responses.grid.length,4);
});

test('legacy code and remembered session survive migration and email correction; reset revokes both old and new sessions',()=>{
  const f=fixture(),code='1234567890ABCDEF',hash=f.c.accessHash_(code);
  f.sheets.get('POINTAGES').grid.push(['POINTAGE-LEGACY',new Date('2026-09-22T12:00:00Z'),'EVT-1','camille@example.test','Présent']);
  f.props.set('uc.code.'+hash,'camille@example.test');f.props.set(f.c.memberAccessKey_('camille@example.test'),hash);
  const legacy=f.c.createAccessSession_({role:'member',key:'camille@example.test',version:hash},true);
  f.c.ensureAuditSchema_();const member=f.c.getRowsAsObjects_('MEMBRES')[0],key=member.ID_Membre;
  const login=f.c.loginMember(code,true);assert.equal(f.c.assertMember_(legacy).ID_Membre,key);
  f.c.updateMemberProfile({key,previousEmail:'camille@example.test',email:'nouvelle@example.test'},f.bureau);
  assert.equal(f.c.assertMember_(legacy).Email,'nouvelle@example.test');assert.equal(f.c.assertMember_(login.token).ID_Membre,key);
  assert.equal(f.c.loginMember(code).profile.email,'nouvelle@example.test');
  assert.equal(f.c.memberResponses_(f.c.assertMember_(login.token),2026).length,1);
  assert.equal(f.c.buildEventRows_('EVT-1').filter(r=>r.reponse==='Présent').length,1);
  const dashboard=f.c.computeDashboard_(2026);assert.equal(dashboard.kpis.presents,1);assert.equal(dashboard.members.find(m=>m.key===key).presents,1);
  assert.equal(dashboard.attendance.members.find(m=>m.key===key).present,1);
  assert.equal(f.members.grid[3][7],'NOTE_ORIGINALE');
  f.c.manageMemberCode(key,'reset',f.bureau);
  assert.throws(()=>f.c.assertMember_(legacy),/SESSION_EXPIRED/);assert.throws(()=>f.c.assertMember_(login.token),/SESSION_EXPIRED/);
  assert.throws(()=>f.c.loginMember(code),/incorrect/);
});

test('calendar event writes keep ISO dates and HH:mm text, even when modifying legacy Date cells',()=>{
  const f=fixture();
  const start=f.c.createYouthEvent({
    date:'2026-11-02',title:'Nouvel événement à 19 heures',type:'Réunion des jeunes',
    start:'19:00',end:'20:00',place:'Cayenne de Paris',cayenne:'Paris',modalites:'Standard'
  },f.youth);
  const event=f.c.calendarRows_().find(x=>x.ID_Evenement===start.event.id);
  assert.equal(event.Date,'2026-11-02');
  assert.equal(event.Heure_Debut,'19:00');
  assert.equal(event.Heure_Fin,'20:00');
  const edited=f.c.updateYouthEvent({
    ...start.event, id:start.event.id,date:'2026-11-03',title:'Nouvel événement décalé',
    type:'Réunion des jeunes',start:'19:00',end:'20:00',place:'Cayenne de Paris',cayenne:'Paris',modalites:'Standard',comment:''
  },f.youth);
  assert.equal(edited.ok,true);
  const updated=f.c.calendarRows_().find(x=>x.ID_Evenement===start.event.id);
  assert.equal(updated.Date,'2026-11-03');
  assert.equal(updated.Heure_Debut,'19:00');
  assert.equal(updated.Heure_Fin,'20:00');
  assert.equal(f.c.formatEventForClient_(updated).start,'19:00');

  // Existing time-only cells previously yielded Paris's historic +9 min.
  const legacy=new Date('1899-12-30T19:00:00.000Z');
  assert.equal(f.c.formatEventTime_(legacy),'19:00');
  assert.equal(f.sent.length,0);
});

test('time-only spreadsheet values keep the exact entered hour and minute',()=>{
  const f=fixture();
  const sheetTime=new Date('1899-12-30T19:00:00.000Z');
  assert.equal(f.c.formatEventTime_(sheetTime),'19:00');
  f.calendar.grid[3][5]=sheetTime;
  assert.equal(f.c.formatEventForClient_(f.c.calendarRows_()[0]).start,'19:00');
});

test('event moved to another year remains one event across member history, dashboard, monthly totals and report',()=>{
  const f=fixture();f.c.ensureAuditSchema_();const m=f.c.getRowsAsObjects_('MEMBRES')[0],event=f.c.formatEventForClient_(f.c.calendarRows_()[0]);
  const responseBefore=structuredClone(f.responses.grid),oldName=f.c.makeCrSheetName_(f.c.calendarRows_()[0]);
  const payload={...event,date:'2027-02-04',title:'Réunion reportée',active:true};
  assert.throws(()=>f.c.updateEvent({...payload,date:'2027-02-31'},f.bureau),/Date et titre/);
  f.c.updateEvent(payload,f.bureau);
  assert.deepEqual(structuredClone(f.responses.grid),responseBefore,'immutable original receipt');
  assert.equal(f.c.computeDashboard_(2026).kpis.presents,0);
  const d=f.c.computeDashboard_(2027);assert.equal(d.kpis.presents,1);assert.equal(d.monthly[0].month,2);
  const history=f.c.memberResponses_(m,2027);assert.equal(history.length,1);assert.equal(history[0].title,'Réunion reportée');assert.equal(history[0].date,'2027-02-04');
  assert.equal(f.c.buildEventRows_('EVT-1')[0].reponse,'Présent');assert.equal(f.c.makeCrSheetName_(f.c.calendarRows_()[0]),oldName);
  assert.throws(()=>f.c.updateEvent(payload,f.bureau),/modifié/);
  const current=f.c.formatEventForClient_(f.c.calendarRows_()[0]);f.c.updateEvent({...current,active:false},f.bureau);
  assert.equal(f.c.computeDashboard_(2027).kpis.events,0);assert.equal(f.c.memberResponses_(m,2027)[0].cancelled,true);
});

test('deleting an event also deletes linked responses, attendance and mail rows',()=>{
  const f=fixture();f.c.ensureAuditSchema_();
  f.sheets.get('POINTAGES').grid.push(['P1',new Date('2026-09-22T12:00:00Z'),'EVT-1','camille@example.test','Présent']);
  f.sheets.get('JOURNAL_MAILS').grid.push(['N1','CONFIRMATION','EVT-1',f.responses.grid[3][0],'camille@example.test','camille@example.test','ENVOYE',new Date(),new Date(),'']);
  const result=f.c.deleteEvent('EVT-1',f.bureau);
  assert.equal(result.deletedResponses,1);assert.equal(result.deletedAttendance,1);assert.equal(result.deletedMails,1);
  assert.equal(f.c.getRowsAsObjects_('CALENDRIER').length,0);
  assert.equal(f.c.getRowsAsObjects_('REPONSES').length,0);
  assert.equal(f.c.getRowsAsObjects_('POINTAGES').length,0);
  assert.equal(f.c.getRowsAsObjects_('JOURNAL_MAILS').length,0);
  assert.match(result.message,/1 réponse/);
});
test('audience controls visibility, missing counts, reports, pointage and save authorization; stale event form is rejected',()=>{
  const f=fixture();f.c.ensureAuditSchema_();const all=f.c.getRowsAsObjects_('MEMBRES'),event=f.c.formatEventForClient_(f.c.calendarRows_()[0]);
  f.c.updateEvent({...event,statuses:['Compagnon'],cayennes:['Paris']},f.bureau);
  const d=f.c.computeDashboard_(2026);assert.equal(d.kpis.noResponse,0);assert.equal(d.members[1].noResponse,0);
  assert.equal(f.c.buildEventRows_('EVT-1').length,1);assert.equal(f.c.getAttendance('EVT-1',f.bureau).members.length,1);
  const payload={requestId:randomUUID(),answers:[{eventId:'EVT-1',reponse:'Présent'}]};
  assert.throws(()=>f.c.submitMemberResponses_(payload,all[1]),/ne concerne plus/);
  assert.throws(()=>f.c.submitMemberResponses_({...payload,answers:[{...payload.answers[0],eventVersion:event.version}]},all[0]),/modifié/);
  const code=f.c.manageMemberCode(all[1].ID_Membre,'issue',f.bureau).code,token=f.c.loginMember(code).token;
  assert.equal(f.c.getPublicConfig(token,2026).events.length,0);
});

test('request receipts keep their original time on retry and an immediate synthesis failure cannot erase saved answers',()=>{
  const f=fixture();f.c.ensureAuditSchema_();const key=f.c.getRowsAsObjects_('MEMBRES')[0].ID_Membre;
  const token=f.c.loginMember(f.c.manageMemberCode(key,'issue',f.bureau).code).token;
  f.c.refreshDashboardSheet_=()=>{assert.equal(f.locked(),false);throw Error('Quota synthèse');};
  f.c.generateEventSheet_=()=>{assert.equal(f.locked(),false);throw Error('Quota synthèse');};
  const payload={requestId:randomUUID(),answers:[{eventId:'EVT-1',reponse:'Absent'}]};
  const first=f.c.submitResponses(payload,token),retry=f.c.submitResponses(payload,token);
  assert.equal(first.receipts[0].savedAt,retry.receipts[0].savedAt);assert.equal(f.responses.grid.length,5);
  assert.equal(f.c.backgroundStatus_().pending,2);assert.match(f.c.backgroundStatus_().error,/Quota synthèse/);
  f.c.refreshDashboardSheet_=()=>{};f.c.generateEventSheet_=()=>{};
  f.c.withBackgroundLease_(()=>f.c.processFollowups_());assert.equal(f.c.backgroundStatus_().pending,0);
  assert.equal(f.responses.grid.length,5);
});

test('background lease prevents overlapping workers and does not delete a newer job queued during a calculation',()=>{
  const f=fixture();f.c.ensureAuditSchema_();let calls=0;
  f.c.refreshDashboardSheet_=()=>{assert.equal(f.locked(),false);calls++;f.c.queueFollowup_(['EVT-1']);assert.equal(f.c.withBackgroundLease_(()=>assert.fail('overlap')).busy,true);};
  f.c.generateEventSheet_=()=>{assert.equal(f.locked(),false);calls++;};
  f.c.withBackgroundLease_(()=>f.c.processFollowups_());assert.equal(calls,2);assert.equal(f.c.backgroundStatus_().pending,2,'newer jobs remain queued');
  f.c.refreshDashboardSheet_=()=>{};f.c.withBackgroundLease_(()=>f.c.processFollowups_());assert.equal(f.c.backgroundStatus_().pending,0);
  assert.equal(f.props.has('uc.worker.lease'),false);
});

test('shareable report excludes private reasons and comments; confidential details and mail history require bureau access',()=>{
  const f=fixture();f.appendResponse({Horodatage:new Date('2026-09-21T12:00:00Z'),Reponse:'Absent excusé',Causes:'PRIVATE_CAUSE',Precision:'PRIVATE_DETAIL',Commentaire:'PRIVATE_COMMENT'});
  f.c.ensureAuditSchema_();f.c.colorResponseColumn_=()=>{};
  const result=f.c.generateEventSheet('EVT-1',f.bureau),report=f.sheets.get(result.sheetName);
  assert.doesNotMatch(JSON.stringify(report.grid),/PRIVATE_|Précision|Commentaire/);
  const details=f.c.getEventConfidentialDetails('EVT-1',f.bureau);assert.equal(details[0].precision,'PRIVATE_DETAIL');
  const key=f.c.getRowsAsObjects_('MEMBRES')[0].ID_Membre,token=f.c.loginMember(f.c.manageMemberCode(key,'issue',f.bureau).code).token;
  assert.throws(()=>f.c.getEventConfidentialDetails('EVT-1',token),/SESSION_EXPIRED/);assert.throws(()=>f.c.listMailDeliveries(token),/SESSION_EXPIRED/);
  assert.notEqual(f.c.makeCrSheetName_({...f.c.calendarRows_()[0],ID_Evenement:'SECOND'}),result.sheetName,'same date/type never shares a report');
  const legacy=f.makeSheet('CR_OLD',[...Array.from({length:9},()=>[]),['Nom','Prénom','Cause','Précision','Commentaire'],['Exemple','Camille','PRIVATE_CAUSE','PRIVATE_DETAIL','PRIVATE_COMMENT']]);
  f.c.redactLegacyReports_();assert.doesNotMatch(JSON.stringify(legacy.grid),/PRIVATE_/);assert.equal(f.c.getEventConfidentialDetails('EVT-1',f.bureau)[0].precision,'PRIVATE_DETAIL');
});


test('agenda PDFs stay private: companion meetings are readable only by Compagnons while youth agendas follow event audience',()=>{
  const f=fixture();f.c.ensureAuditSchema_();const members=f.c.getRowsAsObjects_('MEMBRES');
  const companion=members.find(m=>m.Statut==='Compagnon'),aspirant=members.find(m=>m.Statut==='Aspirant');
  const companionCode=f.c.manageMemberCode(companion.ID_Membre,'issue',f.bureau).code;
  const aspirantCode=f.c.manageMemberCode(aspirant.ID_Membre,'issue',f.bureau).code;
  const companionToken=f.c.loginMember(companionCode).token,aspirantToken=f.c.loginMember(aspirantCode).token;
  const pdf=Buffer.from('%PDF-1.4\nAGENDA');
  const saved=f.c.saveAgendaPdf('EVT-1',{name:'odj.pdf',mimeType:'application/pdf',data:pdf.toString('base64')},f.bureau);
  assert.equal(saved.agenda.restrictedToCompanions,true);
  assert.equal(f.c.getPublicConfig(companionToken,2026).events[0].agenda.available,true);
  assert.equal(f.c.getPublicConfig(aspirantToken,2026).events[0].agenda,null);
  assert.throws(()=>f.c.getAgendaPdf('EVT-1',aspirantToken),/réservé aux Compagnons/);
  assert.equal(Buffer.from(f.c.getAgendaPdf('EVT-1',companionToken).data,'base64').toString(),pdf.toString());
  f.calendar.grid[3][4]='Réunion des jeunes';
  assert.equal(f.c.getPublicConfig(aspirantToken,2026).events[0].agenda,null,'changing the meeting type cannot widen access to a formerly companion-only PDF');
  f.c.deleteAgendaPdf('EVT-1',f.bureau);
  f.c.saveAgendaPdf('EVT-1',{name:'jeunes.pdf',mimeType:'application/pdf',data:pdf.toString('base64')},f.bureau);
  assert.equal(f.c.getPublicConfig(aspirantToken,2026).events[0].agenda.available,true);
  assert.equal(Buffer.from(f.c.getAgendaPdf('EVT-1',aspirantToken).data,'base64').toString(),pdf.toString());
});

test('bureau can edit, deactivate and permanently delete a member with linked records',()=>{
  const f=fixture();f.c.ensureAuditSchema_();const member=f.c.getRowsAsObjects_('MEMBRES')[0],key=member.ID_Membre;
  const issued=f.c.manageMemberCode(key,'issue',f.bureau);assert.ok(issued.code);
  const updated=f.c.updateMemberProfile({key,previousEmail:'camille@example.test',prenom:'Camille',nom:'Exemple',statut:'Compagnon',cayenne:'Paris',email:'new@example.test',telephone:'0600000000',active:false},f.bureau);
  assert.match(updated.message,/accès personnel a été révoqué/);assert.equal(f.c.getRowsAsObjects_('MEMBRES')[0].Email,'new@example.test');assert.equal(f.c.getRowsAsObjects_('REPONSES').length,1);
  assert.throws(()=>f.c.loginMember(issued.code),/incorrect|désactivé/);
  f.c.updateMemberProfile({key,previousEmail:'new@example.test',prenom:'Camille',nom:'Exemple',statut:'Compagnon',cayenne:'Paris',email:'new@example.test',telephone:'0600000000',active:true},f.bureau);
  f.sheets.get('POINTAGES').grid.push(['P1',new Date(),'EVT-1',key,'Présent']);
  f.sheets.get('JOURNAL_MAILS').grid.push(['N1','CONFIRMATION','EVT-1','',key,'new@example.test','ENVOYE',new Date(),new Date(),'']);
  const result=f.c.deleteMember(key,f.bureau);assert.equal(result.deletedResponses,1);assert.equal(result.deletedAttendance,1);assert.equal(result.deletedMails,1);
  assert.equal(f.c.getRowsAsObjects_('MEMBRES').some(m=>m.ID_Membre===key),false);
});

test('deactivation survives partial edits, retains history and invalidates recovery codes before reactivation',()=>{
  const f=fixture();f.c.ensureAuditSchema_();const member=f.c.getRowsAsObjects_('MEMBRES')[0],key=member.ID_Membre;
  const issued=f.c.manageMemberCode(key,'issue',f.bureau);
  const remembered=f.c.loginMember(issued.code,true),short=f.c.loginMember(issued.code,false);
  f.c.requestMemberPasswordReset(member.Email);
  const recovery=f.sent.at(-1).body.match(/Votre code de récupération : ([A-F0-9-]+)/)[1];
  assert.ok([...f.props.keys()].some(k=>k.startsWith('uc.password.reset.token.')));
  const history=structuredClone(f.responses.grid),sentBefore=f.sent.length;
  f.c.updateMemberProfile({key,active:false},f.bureau);
  f.c.updateMemberProfile({key,telephone:'+33 6 00 00 00 00'},f.bureau);
  assert.equal(f.c.getRowsAsObjects_('MEMBRES').find(m=>m.ID_Membre===key).Actif,'Non','editing a contact field does not restore access');
  assert.deepEqual(structuredClone(f.responses.grid),history);
  assert.throws(()=>f.c.assertMember_(remembered.token),/SESSION_EXPIRED/);
  assert.throws(()=>f.c.assertMember_(short.token),/SESSION_EXPIRED/);
  assert.equal([...f.props.keys()].some(k=>k.startsWith('uc.password.reset.token.')),false);
  const restored=f.c.updateMemberProfile({key,active:true},f.bureau);
  assert.equal(restored.requiresNewCode,true);assert.match(restored.message,/nouveau code d’accès/);
  assert.throws(()=>f.c.loginMember(issued.code),/incorrect|désactivé/);
  assert.throws(()=>f.c.confirmMemberPasswordReset(member.Email,recovery,'nouveau-mot-de-passe','nouveau-mot-de-passe',false),/invalide ou expiré/);
  assert.equal(f.sent.length,sentBefore,'deactivation, editing and reactivation do not send mail');
  assert.deepEqual(structuredClone(f.responses.grid),history);
  assert.equal(f.c.computeDashboard_(2026).members.find(m=>m.key===key).presents,1,'reactivation reconnects the same historical identity');
  const newCode=f.c.manageMemberCode(key,'issue',f.bureau).code;
  assert.equal(f.c.loginMember(newCode).profile.email,member.Email);
});

test('profile edits reject email or identity collisions with inactive records before writing',()=>{
  const f=fixture();f.c.ensureAuditSchema_();const member=f.c.getRowsAsObjects_('MEMBRES')[0],key=member.ID_Membre;
  const other=f.c.getRowsAsObjects_('MEMBRES')[1];
  f.c.updateMemberProfile({key:other.ID_Membre,active:false},f.bureau);
  const original=structuredClone(f.members.grid),history=structuredClone(f.responses.grid);
  assert.throws(()=>f.c.updateMemberProfile({key,email:' ALEX@EXAMPLE.TEST '},f.bureau),/autre fiche/);
  assert.deepEqual(structuredClone(f.members.grid),original);assert.deepEqual(structuredClone(f.responses.grid),history);
  f.c.updateMemberProfile({key:other.ID_Membre,email:''},f.bureau);
  const beforeNames=structuredClone(f.members.grid);
  assert.throws(()=>f.c.updateMemberProfile({key,email:'',prenom:'Alex',nom:'Autre'},f.bureau),/autre fiche/);
  assert.deepEqual(structuredClone(f.members.grid),beforeNames);
});

test('an existing duplicate can be deactivated but cannot be reactivated with an ambiguous email',()=>{
  const f=fixture();f.c.ensureAuditSchema_();const member=f.c.getRowsAsObjects_('MEMBRES')[0],key=member.ID_Membre;
  const table=f.c.getTableData_('MEMBRES');
  f.c.writeRecord_('MEMBRES',table.rowNumbers[0],{Email:'alex@example.test'});
  f.c.updateMemberProfile({key,active:false},f.bureau);
  assert.equal(f.c.getRowsAsObjects_('MEMBRES').find(m=>m.ID_Membre===key).Actif,'Non');
  assert.throws(()=>f.c.updateMemberProfile({key,active:true},f.bureau),/autre fiche/);
  assert.equal(f.c.getRowsAsObjects_('MEMBRES').find(m=>m.ID_Membre===key).Actif,'Non');
});

test('permanent deletion removes personal recovery and youth grants while preserving another member',()=>{
  const f=fixture();f.c.ensureAuditSchema_();const people=f.c.getRowsAsObjects_('MEMBRES');
  const member=people.find(m=>m.Email==='alex@example.test'),other=people.find(m=>m.Email==='camille@example.test'),key=member.ID_Membre;
  f.c.saveYouthProfile({key,enabled:true,rights:['members']},f.bureau);
  const issued=f.c.manageMemberCode(key,'issue',f.bureau),personal=f.c.loginMember(issued.code,true),youth=f.c.loginYouthBureau(issued.code);
  f.c.requestMemberPasswordReset(member.Email);
  const recovery=f.sent.at(-1).body.match(/Votre code de récupération : ([A-F0-9-]+)/)[1];
  f.c.requestMemberPasswordReset(other.Email);
  f.appendResponse({Cle_Personne:member.Cle_Historique,Nom:member.Nom,Prenom:member.Prenom,Email:member.Email});
  const result=f.c.deleteMember(key,f.bureau);
  assert.equal(result.deletedResponses,1);assert.equal(f.c.getRowsAsObjects_('REPONSES').length,1);
  assert.equal(f.c.getRowsAsObjects_('MEMBRES').some(m=>m.ID_Membre===key),false);
  assert.throws(()=>f.c.assertMember_(personal.token),/SESSION_EXPIRED/);
  assert.throws(()=>f.c.assertYouthAdmin_(youth.token),/SESSION_EXPIRED/);
  assert.throws(()=>f.c.confirmMemberPasswordReset(member.Email,recovery,'nouveau-mot-de-passe','nouveau-mot-de-passe',false),/invalide ou expiré/);
  for(const alias of f.c.memberAliases_(member)){
    assert.equal(f.props.has(f.c.youthGrantKey_(alias)),false);
    assert.equal(f.props.has(f.c.passwordResetRateKey_(alias)),false);
  }
  const remainingResetTokens=[...f.props.entries()].filter(([k])=>k.startsWith('uc.password.reset.token.')).map(([,v])=>JSON.parse(v));
  assert.equal(remainingResetTokens.length,1);assert.equal(remainingResetTokens[0].key,other.ID_Membre);
  assert.ok(f.props.has(f.c.passwordResetRateKey_(other.ID_Membre)));
});

test('member rows automatically follow rank then alphabetical order after a promotion',()=>{
  const f=fixture();
  f.members.grid.push(['Aardvark','Zoé','Sociétaire','Paris','zoe@example.test','','Oui','']);
  f.c.ensureAuditSchema_();f.c.sortMembersByRank_();
  let rows=f.c.getRowsAsObjects_('MEMBRES');
  assert.equal(Array.from(rows,m=>m.Statut).join('|'),'Compagnon|Aspirant|Sociétaire');
  const zoe=rows.find(m=>m.Email==='zoe@example.test');
  assert.throws(()=>f.c.updateYouthMemberProfile({key:rows.find(m=>m.Statut==='Compagnon').ID_Membre,statut:'Aspirant'},f.youth),/pas accessible/);
  assert.throws(()=>f.c.updateYouthMemberProfile({key:rows.find(m=>m.Statut==='Aspirant').ID_Membre,statut:'Compagnon'},f.youth),/Sociétaires et Aspirants/);
  f.c.updateMemberProfile({key:zoe.ID_Membre,previousEmail:'zoe@example.test',nom:'Aardvark',prenom:'Zoé',statut:'Aspirant',cayenne:'Paris',email:'zoe@example.test',telephone:'',active:true},f.bureau);
  rows=f.c.getRowsAsObjects_('MEMBRES');
  assert.equal(Array.from(rows,m=>m.Statut).join('|'),'Compagnon|Aspirant|Aspirant');
  assert.equal(Array.from(rows.filter(m=>m.Statut==='Aspirant'),m=>m.Nom).join('|'),'Aardvark|Autre');
});

test('Youth Bureau overview and events contain only Sociétaires/Aspirants and exclude companion meetings',()=>{
  const f=fixture();
  f.calendar.grid.push(['EVT-YOUTH',2026,new Date('2026-10-07T12:00:00Z'),'Réunion des jeunes','Réunion des jeunes','19:00','22:00','Cayenne de Paris','Paris','Réunion','Oui','','Standard']);
  f.appendResponse({ID_Evenement:'EVT-YOUTH',Cle_Personne:'alex@example.test',Nom:'Autre',Prenom:'Alex',Email:'alex@example.test',Reponse:'Présent'});
  f.c.ensureAuditSchema_();
  const d=f.c.getYouthDashboardData(2026,f.youth);
  assert.equal(d.kpis.members,1);
  assert.equal(d.kpis.events,1);
  assert.equal(d.kpis.presents,1);
  assert.equal(d.calendar.length,1);
  assert.equal(d.calendar[0].id,'EVT-YOUTH');
  assert.equal(d.events.length,1);
  assert.equal(d.events[0].id,'EVT-YOUTH');
  assert.equal(d.members.every(m=>m.statut==='Aspirant'||m.statut==='Sociétaire'),true);
  assert.equal(d.calendar.some(e=>e.type==='Réunion compagnon'),false);
  assert.throws(()=>f.c.getYouthDashboardData(2026,f.bureau),/SESSION_EXPIRED/);
});

test('Youth Bureau pointage is limited to Aspirants and Sociétaires and keeps status order',()=>{
  const f=fixture();
  f.members.grid.push(['Zed','Zoé','Sociétaire','Paris','zoe@example.test','','Oui','']);
  f.calendar.grid.push(['EVT-YOUTH-POINTAGE',2020,new Date('2020-10-07T12:00:00Z'),'Événement jeunes','Réunion des jeunes','19:00','21:00','Cayenne de Paris','Paris','Réunion','Oui','','Standard']);
  f.appendResponse({ID_Evenement:'EVT-YOUTH-POINTAGE',Cle_Personne:'alex@example.test',Nom:'Autre',Prenom:'Alex',Email:'alex@example.test',Reponse:'Présent'});
  f.appendResponse({ID_Evenement:'EVT-YOUTH-POINTAGE',Cle_Personne:'zoe@example.test',Nom:'Zed',Prenom:'Zoé',Email:'zoe@example.test',Reponse:'Présent'});
  f.appendResponse({ID_Evenement:'EVT-YOUTH-POINTAGE',Cle_Personne:'camille@example.test',Nom:'Exemple',Prenom:'Camille',Email:'camille@example.test',Reponse:'Présent'});
  f.c.ensureAuditSchema_();
  const roster=f.c.getYouthAttendance('EVT-YOUTH-POINTAGE',f.youth);
  assert.deepEqual(Array.from(roster.members,m=>m.statut),['Aspirant','Sociétaire']);
  assert.equal(roster.members.some(m=>m.statut==='Compagnon'),false);
  const details=f.c.getYouthEventResponseDetails('EVT-YOUTH-POINTAGE',f.youth);
  assert.deepEqual(Array.from(details,m=>m.statut),['Aspirant','Sociétaire']);
  assert.equal(details.some(m=>m.statut==='Compagnon'),false);
  const alex=roster.members.find(m=>m.statut==='Aspirant');
  f.c.saveYouthAttendance({eventId:'EVT-YOUTH-POINTAGE',changes:[{key:alex.key,version:alex.version,actual:'Présent'}]},f.youth);
  assert.equal(f.c.getYouthAttendance('EVT-YOUTH-POINTAGE',f.youth).members.find(m=>m.key===alex.key).actual,'Présent');
  const companion=f.c.getRowsAsObjects_('MEMBRES').find(m=>m.Statut==='Compagnon');
  assert.throws(()=>f.c.saveYouthAttendance({eventId:'EVT-YOUTH-POINTAGE',changes:[{key:f.c.memberKey_(companion),version:'',actual:'Présent'}]},f.youth),/introuvable/);
});

test('Youth Bureau can create and modify youth events but never companion meetings or event audience',()=>{
  const f=fixture();f.c.ensureAuditSchema_();
  assert.throws(()=>f.c.createYouthEvent({date:'2026-10-07',title:'Interdit',type:'Réunion compagnon',cayenne:'Paris'},f.youth),/ne peut pas créer/);
  const created=f.c.createYouthEvent({date:'2026-10-07',title:'Réunion jeunes créée',type:'Réunion des jeunes',start:'19:00',end:'21:00',place:'Cayenne de Paris',cayenne:'Paris',modalites:'Standard',comment:'Test'},f.youth);
  const id=created.event.id;
  let row=f.c.calendarRows_().find(e=>e.ID_Evenement===id);
  assert.equal(row.Public_Statuts,'Sociétaire ; Aspirant ; Compagnon');
  assert.equal(row.Public_Cayennes,'');
  const formatted=f.c.formatEventForClient_(row);
  f.c.updateYouthEvent({...formatted,title:'Réunion jeunes modifiée',type:'Autre',date:'2026-10-08',cayenne:'Paris',modalites:'Standard'},f.youth);
  row=f.c.calendarRows_().find(e=>e.ID_Evenement===id);
  assert.equal(row.Titre,'Réunion jeunes modifiée');
  assert.equal(row.Public_Statuts,'Sociétaire ; Aspirant ; Compagnon');
  assert.equal(row.Public_Cayennes,'');
  const current=f.c.formatEventForClient_(row);
  assert.throws(()=>f.c.updateYouthEvent({...current,type:'Réunion compagnon'},f.youth),/ne peut ni créer ni modifier/);
  assert.throws(()=>f.c.updateYouthEvent({id:'EVT-1',version:f.c.eventVersion_(f.c.calendarRows_().find(e=>e.ID_Evenement==='EVT-1')),date:'2026-09-22',title:'Compagnons',type:'Réunion des jeunes',cayenne:'Paris',modalites:'Standard'},f.youth),/ne sont pas accessibles/);
});

test('Youth Bureau can delete only events in its management scope and cleans linked records',()=>{
  const f=fixture();f.c.ensureAuditSchema_();
  const created=f.c.createYouthEvent({date:'2026-10-09',title:'Cours à supprimer',type:'Autre',cayenne:'Paris'},f.youth);
  const id=created.event.id;
  f.appendResponse({ID_Evenement:id,Cle_Personne:'alex@example.test',Nom:'Autre',Prenom:'Alex',Email:'alex@example.test'});
  f.sheets.get('POINTAGES').grid.push(['PY',new Date('2026-10-09T12:00:00Z'),id,'alex@example.test','Présent']);
  f.sheets.get('JOURNAL_MAILS').grid.push(['NY','CONFIRMATION',id,'','alex@example.test','alex@example.test','ENVOYE',new Date(),new Date(),'']);
  const result=f.c.deleteYouthEvent(id,f.youth);
  assert.equal(result.deletedResponses,1);assert.equal(result.deletedAttendance,1);assert.equal(result.deletedMails,1);
  assert.equal(f.c.calendarRows_().some(e=>e.ID_Evenement===id),false);
  assert.equal(f.c.responseRows_().some(r=>r.ID_Evenement===id),false);
  assert.throws(()=>f.c.deleteYouthEvent('EVT-1',f.youth),/Compagnons/);
});

test('personal Youth profiles authenticate with member credentials and enforce granted rights server-side',()=>{
  const f=fixture();f.c.ensureAuditSchema_();
  const alex=f.c.getRowsAsObjects_('MEMBRES').find(m=>m.Statut==='Aspirant'),key=f.c.memberKey_(alex);
  const issued=f.c.manageMemberCode(key,'issue',f.bureau);
  f.c.saveYouthProfile({key,enabled:true,rights:['attendance']},f.bureau);
  const login=f.c.loginYouthBureau(issued.code);
  assert.equal(login.shared,false);assert.deepEqual(Array.from(login.rights),['attendance']);assert.match(login.actor,/Alex/);
  const created=f.c.createYouthEvent({date:'2026-10-20',title:'Cours profil jeunes',type:'Autre',cayenne:'Paris'},f.youth);
  assert.ok(f.c.getYouthAttendance(created.event.id,login.token));
  assert.throws(()=>f.c.createYouthEvent({date:'2026-10-21',title:'Interdit',type:'Autre',cayenne:'Paris'},login.token),/Droit insuffisant/);
  f.c.saveYouthProfile({key,enabled:true,rights:['attendance','events']},f.bureau);
  assert.equal(f.c.createYouthEvent({date:'2026-10-21',title:'Autorisé',type:'Autre',cayenne:'Paris'},login.token).ok,true);
  f.c.saveYouthProfile({key,enabled:false,rights:[]},f.bureau);
  assert.throws(()=>f.c.getYouthDashboardData(2026,login.token),/SESSION_EXPIRED/);
});

test('bureau test profile has the same admin rights but can be revoked independently',()=>{
  const f=fixture();
  const created=f.c.createBureauTestAccess(f.bureau);
  assert.match(created.code,/^[A-F0-9]{4}(?:-[A-F0-9]{4}){3}$/);
  const login=f.c.loginBureau(created.code);assert.equal(login.test,true);
  assert.ok(f.c.getDashboardData(2026,login.token));
  f.c.revokeBureauTestAccess(f.bureau);
  assert.throws(()=>f.c.getDashboardData(2026,login.token),/SESSION_EXPIRED/);
  assert.ok(f.c.getDashboardData(2026,f.bureau),'main bureau session remains valid');
});

test('Youth Bureau can attach agenda and report PDFs only to meetings',()=>{
  const f=fixture();f.c.ensureAuditSchema_();
  const created=f.c.createYouthEvent({date:'2026-10-07',title:'Réunion jeunes documents',type:'Réunion des jeunes',cayenne:'Paris'},f.youth);
  const id=created.event.id,pdf=Buffer.from('%PDF-1.4\nTEST').toString('base64'),payload={name:'document.pdf',mimeType:'application/pdf',data:pdf};
  const agenda=f.c.saveYouthAgendaPdf(id,payload,f.youth);assert.equal(agenda.agenda.available,true);
  const report=f.c.saveYouthReportPdf(id,payload,f.youth);assert.equal(report.report.available,true);
  assert.match(f.c.getYouthAgendaPdf(id,f.youth).name,/^ODJ_/);
  assert.match(f.c.getYouthReportPdf(id,f.youth).name,/^CR_/);
  const other=f.c.createYouthEvent({date:'2026-10-08',title:'Cours jeunes',type:'Autre',cayenne:'Paris'},f.youth);
  assert.throws(()=>f.c.saveYouthAgendaPdf(other.event.id,payload,f.youth),/réservés aux réunions/);
  assert.throws(()=>f.c.saveYouthReportPdf(other.event.id,payload,f.youth),/réservés aux réunions/);
  assert.throws(()=>f.c.getYouthAgendaPdf(other.event.id,f.youth),/réservés aux réunions/);
  assert.throws(()=>f.c.getYouthReportPdf(other.event.id,f.youth),/réservés aux réunions/);
  assert.throws(()=>f.c.saveYouthAgendaPdf('EVT-1',payload,f.youth),/Compagnons/);
  assert.throws(()=>f.c.saveYouthReportPdf('EVT-1',payload,f.youth),/Compagnons/);
  assert.equal(f.c.deleteYouthAgendaPdf(id,f.youth).deleted,true);
  assert.equal(f.c.deleteYouthReportPdf(id,f.youth).deleted,true);
});


test('mass event import applies templates, audience and duplicate protection without sending mail',()=>{
  const f=fixture();
  f.c.Session.getActiveUser=()=>({getEmail:()=> 'owner@example.test'});
  f.c.Session.getEffectiveUser=()=>({getEmail:()=> 'owner@example.test'});
  const headers=f.c.eventImportHeaders_();
  const importSheet=f.makeSheet('IMPORT_EVENEMENTS',[
    ['IMPORT MASSIF DES ÉVÉNEMENTS'],[],[],[],[],headers,
    [true,'Réunion des jeunes — 19 h à confirmer','2026-10-08','Réunion importée','','','','','','','',true,true,true,false,false,'Import test','Oui','','','','']
  ]);
  const first=f.c.importEventsFromSheet();
  assert.equal(first.imported,1);assert.equal(first.errors,0);assert.equal(f.sent.length,0);
  const created=f.c.calendarRows_().find(e=>e.Titre==='Réunion importée');
  assert.ok(created);assert.equal(f.c.formatEventTime_(created.Heure_Debut),'19:00');assert.equal(created.Type_Evenement,'Réunion des jeunes');
  assert.equal(created.Public_Statuts,'Sociétaire ; Aspirant ; Compagnon');assert.equal(created.Public_Cayennes,'');
  importSheet.grid[6][0]=true;importSheet.grid[6][20]='';
  const retry=f.c.importEventsFromSheet();
  assert.equal(retry.imported,0);assert.equal(retry.skipped,1);assert.equal(f.c.calendarRows_().filter(e=>e.Titre==='Réunion importée').length,1);
  assert.equal(f.sent.length,0);
});

test('Youth bulk event import mirrors the Youth event form, enforces permissions and writes only to the main calendar',()=>{
  const f=fixture(),headers=f.c.youthEventImportHeaders_();
  const external=f.makeSheet('IMPORT_JEUNES',[
    ['IMPORT ÉVÉNEMENTS — BUREAU DES JEUNES'],[],[],[],[],headers,
    [true,'Réunion des jeunes — 19 h à confirmer','2026-10-09','Réunion jeunes importée','','','','','','','Depuis le fichier jeunes','','','',''],
    [true,'','2026-10-10','Réunion interdite','19:00','','Cayenne de Paris','Standard','Réunion compagnon','Paris','','','','','']
  ]);
  f.c.getYouthImportSheet_=()=>external;
  const result=f.c.importYouthEventsFromSheet(f.youth);
  assert.equal(result.imported,1);assert.equal(result.errors,1);assert.equal(f.sent.length,0);
  const created=f.c.calendarRows_().find(e=>e.Titre==='Réunion jeunes importée');
  assert.ok(created);assert.equal(f.c.formatEventTime_(created.Heure_Debut),'19:00');assert.equal(created.Type_Evenement,'Réunion des jeunes');
  assert.equal(created.Public_Statuts,'Sociétaire ; Aspirant ; Compagnon');assert.equal(created.Public_Cayennes,'');
  assert.equal(f.c.calendarRows_().some(e=>e.Titre==='Réunion interdite'),false);
  assert.match(external.grid[7][12],/Bureau des jeunes/);
  assert.deepEqual(Array.from(headers.slice(2,11)),['Date','Nom de l’événement','Début','Fin','Lieu','Choix proposés aux membres','Type','Cayenne','Commentaire']);
});


test('profile updates accept +33, preserve legacy telephone text and still reject expressions',()=>{
  const f=fixture();f.c.ensureAuditSchema_();const member=f.c.getRowsAsObjects_('MEMBRES')[0],key=member.ID_Membre;
  const history=structuredClone(f.responses.grid);
  for(const telephone of ['+33 6 12 34 56 78','0612345678','à demander','']){
    const result=f.c.updateMemberProfile({key,telephone},f.bureau);
    assert.equal(result.ok,true);
    const updated=f.c.getRowsAsObjects_('MEMBRES').find(m=>m.ID_Membre===key);
    assert.equal(updated.Telephone,telephone);
    assert.equal(updated.Email,member.Email);
    assert.equal(updated.Notes,'NOTE_ORIGINALE');
  }
  for(const telephone of ['=1+1','@SUM(1,2)','+SUM(1,2)','+1+2']){
    const before=structuredClone(f.members.grid),writesBefore=f.writes.length;
    assert.throws(()=>f.c.updateMemberProfile({key,telephone},f.bureau),/Téléphone invalide/);
    assert.deepEqual(f.members.grid,before);assert.equal(f.writes.length,writesBefore);
  }
  assert.deepEqual(structuredClone(f.responses.grid),history);
  assert.equal(f.sent.length,0);
});

test('member telephone writes use plain text and leave other cells, formulas and unrelated formats intact',()=>{
  const f=fixture();f.c.ensureAuditSchema_();
  f.members.grid[3][7]='=6*7';
  for(const telephone of ['+33612345678','0612345678','']){
    const before=structuredClone(f.members.grid[3]),formatStart=f.formats.length;
    f.c.writeRecord_('MEMBRES',4,{Telephone:telephone});
    before[5]=telephone;
    assert.deepEqual(f.members.grid[3],before);
    assert.deepEqual(f.formats.slice(formatStart),[{name:'MEMBRES',row:4,col:6,n:1,m:1,format:'@'}]);
  }
  const before=structuredClone(f.members.grid[3]),formatStart=f.formats.length;
  f.c.writeRecord_('MEMBRES',4,{Email:'changed@example.test'});
  before[4]='changed@example.test';
  assert.deepEqual(f.members.grid[3],before);
  assert.equal(f.formats.length,formatStart);
});

function youthImportFixture(rows) {
  const f=fixture();
  f.c.setupSystemIfMissing_();
  const external=f.makeSheet('IMPORT_JEUNES',[['Import des jeunes'],[],[],[],[],Array.from(f.c.youthEventImportHeaders_()),...rows]);
  let reads=0;
  f.c.SpreadsheetApp.openById=id=>{
    assert.equal(id,vm.runInContext('UC_APP.defaults.youthImportSpreadsheetId',f.c));
    reads++;
    return {getSheetByName:name=>name==='IMPORT_JEUNES'?external:null};
  };
  f.writes.length=0;
  f.formats.length=0;
  return {...f,external,reads:()=>reads};
}
function youthImportRow(title,date='2027-01-19',extra={}) {
  const row=[true,'',date,title,'18:30','21:00','Cayenne de Paris','Repas et aide','Cours en Cayenne','Paris','Cours du soir','','','',''];
  return Object.assign(row,extra);
}

test('Import jeunes • la prévisualisation est sans écriture et respecte les cases, les dates françaises et les doublons',()=>{
  const f=youthImportFixture([
    youthImportRow('Cours du soir','19/01/2027'),
    youthImportRow('Ignoré','2027-01-20',{0:false,10:'=1+2'}),
    youthImportRow('Cours du soir'),
    youthImportRow('Déjà traité','2027-01-21',{13:'EVT-DEJA'}),
    youthImportRow(''),
    youthImportRow('Date impossible','31/02/2027'),
    youthImportRow('Réunion non autorisée','2027-02-01',{8:'Réunion compagnon'})
  ]);
  const before=structuredClone(f.external.grid),calendar=structuredClone(f.calendar.grid);
  const preview=f.c.previewYouthEventsImport(f.youth);
  assert.deepEqual(Array.from(preview.rows,r=>[r.line,r.status]),[
    [7,'Prêt'],[9,'Doublon'],[10,'Déjà importé'],[11,'Erreur'],[12,'Erreur'],[13,'Erreur']
  ]);
  assert.equal(preview.errors,3);assert.equal(preview.skipped,2);
  assert.equal(preview.rows[0].title,'Cours du soir');
  assert.equal(preview.rows[0].date,'19/01/2027');
  assert.ok(preview.rows.filter(r=>r.status==='Erreur').every(r=>r.message));
  assert.deepEqual(f.external.grid,before);assert.deepEqual(structuredClone(f.calendar.grid),calendar);
  assert.equal(f.writes.length,0);assert.equal(f.formats.length,0);assert.equal(f.sent.length,0);
});

test('Import jeunes • la validation ne modifie que les colonnes de suivi des lignes cochées et reste idempotente',()=>{
  const f=youthImportFixture([
    youthImportRow('Cours du soir','19/01/2027',{15:'=1+1'}),
    youthImportRow('Pas de sélection','2027-01-20',{0:false,10:'=A7',12:'À conserver'}),
    youthImportRow('Cours du soir'),
    youthImportRow('Déjà traité','2027-01-21',{13:'EVT-DEJA'}),
    youthImportRow('Horaire impossible','2027-02-02',{4:'24:10'})
  ]);
  const before=structuredClone(f.external.grid);
  const result=f.c.importYouthEventsFromSheet(f.youth);
  assert.equal(result.imported,1);assert.equal(result.skipped,2);assert.equal(result.errors,1);
  assert.deepEqual(Array.from(result.rows,r=>r.status),['Importé','Doublon','Déjà importé','Erreur']);
  const created=f.c.calendarRows_().filter(e=>e.Titre==='Cours du soir');
  assert.equal(created.length,1);assert.equal(f.c.formatDate_(created[0].Date),'2027-01-19');
  assert.equal(created[0].Modalites,'Repas et aide');
  assert.equal(created[0].Public_Statuts,'Sociétaire ; Aspirant ; Compagnon');assert.equal(created[0].Public_Cayennes,'');
  assert.equal(f.external.grid[6][0],false);assert.equal(f.external.grid[6][13],created[0].ID_Evenement);
  assert.equal(f.external.grid[6][15],'=1+1');
  assert.deepEqual(f.external.grid[7],before[7]);
  assert.equal(f.external.grid[9][13],'EVT-DEJA');
  assert.equal(f.external.grid[10][11],'ERREUR');
  for(const w of f.writes.filter(w=>w.name==='IMPORT_JEUNES')) {
    assert.ok(w.row>=7);
    w.values.forEach((v,i)=>{
      assert.equal(before[w.row+i-1][0],true);
      assert.ok((w.col===1&&v.length===1)||(w.col>=12&&w.col+v.length<=16));
    });
  }
  f.external.grid.push(youthImportRow('Cours du soir'));
  const again=f.c.importYouthEventsFromSheet(f.youth);
  assert.equal(again.imported,0);assert.ok(again.rows.some(r=>r.line===12&&r.status==='Doublon'));
  assert.equal(f.c.calendarRows_().filter(e=>e.Titre==='Cours du soir').length,1);
  assert.equal(f.sent.length,0);
});

test('Import jeunes • le droit de créer seul ne donne ni accès à la prévisualisation ni au traitement',()=>{
  const f=youthImportFixture([youthImportRow('À autoriser')]);
  const key=f.c.memberKey_(f.c.getRowsAsObjects_('MEMBRES').find(m=>m.Statut==='Aspirant'));
  const issued=f.c.manageMemberCode(key,'issue',f.bureau);
  f.c.saveYouthProfile({key,enabled:true,rights:['events']},f.bureau);
  const {token}=f.c.loginYouthBureau(issued.code);
  assert.throws(()=>f.c.previewYouthEventsImport(token),/Droit insuffisant/);
  assert.throws(()=>f.c.importYouthEventsFromSheet(token),/Droit insuffisant/);
  assert.equal(f.reads(),0);
  f.c.saveYouthProfile({key,enabled:true,rights:['import']},f.bureau);
  assert.equal(f.c.previewYouthEventsImport(token).rows[0].status,'Prêt');
  f.c.saveYouthProfile({key,enabled:true,rights:['events']},f.bureau);
  assert.throws(()=>f.c.importYouthEventsFromSheet(token),/Droit insuffisant/);
  assert.equal(f.external.grid[6][0],true);
});

test('Import jeunes • un en-tête déplacé bloque la lecture et la validation sans réparer automatiquement le tableau',()=>{
  const f=youthImportFixture([youthImportRow('Ne pas publier')]);
  f.external.grid[5][2]='Autre colonne';
  const before=structuredClone(f.external.grid);
  assert.throws(()=>f.c.previewYouthEventsImport(f.youth));
  assert.throws(()=>f.c.importYouthEventsFromSheet(f.youth));
  assert.deepEqual(f.external.grid,before);assert.equal(f.writes.length,0);
});

test('Import jeunes • modèle seul, sélection vide et résultats successifs sur des lignes voisines',()=>{
  const f=youthImportFixture([
    youthImportRow('','2027-01-21',{0:false,1:'Réunion des jeunes — 19 h à confirmer',4:'',5:'',8:''}),
    youthImportRow('','2027-01-22',{0:false}),
    youthImportRow('Archivé','2027-01-23',{0:false,13:'EVT-ARCHIVE'}),
    youthImportRow('Atelier','2027-01-24',{0:false,13:false})
  ]);
  assert.equal(f.c.previewYouthEventsImport(f.youth).rows.length,0);
  assert.equal(f.c.importYouthEventsFromSheet(f.youth).imported,0);
  assert.equal(f.writes.filter(w=>w.name==='IMPORT_JEUNES').length,0);
  for(const row of f.external.grid.slice(6)) row[0]=true;
  const preview=f.c.previewYouthEventsImport(f.youth);
  assert.equal(preview.ready,2);assert.equal(preview.imported,0);
  assert.ok(preview.rows[0].title);assert.match(preview.rows[0].message,/19:00/);
  const result=f.c.importYouthEventsFromSheet(f.youth);
  assert.equal(result.imported,2);
  assert.deepEqual(f.external.grid.slice(6).map(row=>row[0]),[false,true,false,false]);
  assert.equal(f.external.grid[7][11],'ERREUR');
  assert.equal(f.external.grid[8][13],'EVT-ARCHIVE');
  assert.equal(f.sent.length,0);
});

test('Caisse jeunes — le serveur ne transmet les liens directs qu’au profil personnel habilité et relit le droit à chaque actualisation',()=>{
  const f=fixture();f.c.ensureAuditSchema_();
  const key=f.c.memberKey_(f.c.getRowsAsObjects_('MEMBRES').find(m=>m.Statut==='Aspirant'));
  const issued=f.c.manageMemberCode(key,'issue',f.bureau);
  const before=f.sent.length; // L’émission du code membre est simulée par la fixture.
  const save=rights=>f.c.saveYouthProfile({key,enabled:true,rights},f.bureau);
  save(['attendance']);
  const login=f.c.loginYouthBureau(issued.code);
  const dashboard=()=>f.c.getYouthDashboardData(2026,login.token);
  assert.equal(dashboard().youthCashLinks,undefined);
  assert.equal(f.c.getYouthDashboardData(2026,f.youth).youthCashLinks,undefined);
  save(['caisse_jeunes']);
  const d=dashboard(),base=f.c.bureauLaunchTargets_().caisse_jeunes.split('?')[0];
  assert.deepEqual(Array.from(d.youthRights),['caisse_jeunes']);
  assert.deepEqual(Object.keys(d.youthCashLinks).sort(),['comptage','mouvements']);
  assert.equal(d.youthCashLinks.mouvements,base+'?page=mouvements');
  assert.equal(d.youthCashLinks.comptage,base+'?page=comptage');
  assert.equal(JSON.stringify(d.youthCashLinks).includes(login.token),false);
  assert.equal(JSON.stringify(d.youthCashLinks).includes('?page=acces'),false);
  save([]);
  assert.equal(dashboard().youthCashLinks,undefined);
  assert.equal(f.sent.length,before);
});

test('Clôture automatique — les réponses et le bilan restent consultables, les nouvelles inscriptions sont refusées sans effacer l’historique',()=>{
  const f=fixture();f.c.ensureAuditSchema_();
  const m=f.c.getRowsAsObjects_('MEMBRES')[0],issue=f.c.issueMemberCode_(f.c.memberKey_(m),false);
  const token=f.c.loginMember(issue.code).token;
  f.c.eventClockMs_=()=>Date.parse('2026-09-22T21:59:59Z');
  const current=f.c.getPublicConfig(token,2026);
  assert.equal(current.events.length,1);assert.equal(current.archivedEvents.length,0);
  assert.equal(current.events[0].endsAt,Date.parse('2026-09-22T22:00:00Z'));
  const payload={requestId:randomUUID(),eventIds:['EVT-1'],reponse:'Présent',participation:'Agapes : Oui'};
  f.c.submitMemberResponses_(payload,m);
  const before=structuredClone(f.responses.grid);
  f.c.eventClockMs_=()=>Date.parse('2026-09-22T22:00:00Z');
  const config=f.c.getPublicConfig(token,2026);
  assert.equal(config.events.length,0);assert.equal(config.archivedEvents[0].id,'EVT-1');
  assert.equal(config.archivedEvents[0].finished,true);assert.equal(config.responses.length,1);
  assert.equal(config.dashboard.kpis.events,1);
  assert.equal(f.c.computeDashboard_(2026).followUps.length,0);
  assert.equal(f.c.calendarRows_()[0].Actif,'Oui');
  assert.throws(()=>f.c.submitMemberResponses_({...payload,requestId:randomUUID()},m),/terminé/);
  assert.doesNotThrow(()=>f.c.submitMemberResponses_(payload,m));
  assert.deepEqual(structuredClone(f.responses.grid),before);
  assert.equal(f.sent.length,0);
});

function pastFixture(type='Réunion des jeunes'){
  const f=fixture(),c=f.c;
  f.calendar.grid[3][4]=type;
  f.calendar.grid[3][6]='21:00';
  c.ensureAuditSchema_();
  c.eventClockMs_=()=>Date.parse('2026-09-22T19:00:00Z'); // 21 h à Paris
  const [companion,aspirant]=c.getRowsAsObjects_('MEMBRES');
  function login(member,temporary=false){
    const code=c.issueMemberCode_(member.ID_Membre,false).code;
    const token=c.loginMember(code).token;
    if(temporary)return token;
    const password=randomUUID();
    return c.setMemberPassword(password,password,token).token;
  }
  const bureauPage=(role='admin',token=role==='admin'?f.bureau:f.youth)=>c.getBureauPastEvent('EVT-1',role,token);
  const publish=(revision,summary,role='admin',token=role==='admin'?f.bureau:f.youth)=>c.savePastEventSummary({eventId:'EVT-1',revision,summary},role,token);
  const history=token=>c.getMemberPastEvent('EVT-1',token);
  return {...f,companion,aspirant,login,bureauPage,publish,history};
}

test('Événements passés — seul le dernier pointage enregistré fait foi, même après migration',()=>{
  const f=pastFixture(),token=f.login(f.aspirant),marks=f.sheets.get('POINTAGES').grid;
  f.appendResponse({Causes:'MOTIF_PRIVE',Precision:'DETAIL_PRIVE',Commentaire:'NOTE_PRIVEE'});
  assert.deepEqual(structuredClone(f.history(token)),{eventId:'EVT-1',present:[],summary:''});
  assert.deepEqual(structuredClone(f.bureauPage('youth').groups),{present:[],absent:[],excused:[],unmarked:['Alex Autre']});
  marks.push(['p1',new Date(),'EVT-1','camille@example.test','Présent'],['p2',new Date(),'EVT-2','alex@example.test','Présent']);
  assert.deepEqual(Array.from(f.history(token).present),['Camille Exemple']);
  assert.deepEqual(Array.from(f.bureauPage('youth').groups.present),[]);
  f.c.saveAttendance({eventId:'EVT-1',changes:[{key:f.companion.ID_Membre,version:'p1',actual:'Excusé'}]},f.bureau);
  f.c.saveYouthAttendance({eventId:'EVT-1',changes:[{key:f.aspirant.ID_Membre,version:'',actual:'Présent'}]},f.youth);
  assert.deepEqual(structuredClone(f.history(token)),{eventId:'EVT-1',present:['Alex Autre'],summary:''});
  const result=f.bureauPage();
  assert.deepEqual(structuredClone(result.groups),{present:['Alex Autre'],absent:[],excused:['Camille Exemple'],unmarked:[]});
  assert.doesNotMatch(JSON.stringify(result),/example\.test|PRIVE|NOTE_ORIGINALE|MEM-/);
  const alex=f.c.getYouthAttendance('EVT-1',f.youth).members[0];
  f.c.saveYouthAttendance({eventId:'EVT-1',changes:[{key:alex.key,version:alex.version,actual:'Absent'}]},f.youth);
  assert.deepEqual(Array.from(f.bureauPage('youth').groups.absent),['Alex Autre']);
  assert.deepEqual(Array.from(f.history(token).present),[]);
});

test('Événements passés — la clôture est vérifiée côté serveur, les codes provisoires et les événements annulés sont exclus',()=>{
  const f=pastFixture(),temporary=f.login(f.aspirant,true),member=f.login(f.companion);
  assert.throws(()=>f.history(temporary),/mot de passe/i);
  assert.throws(()=>f.history(f.bureau),/SESSION_EXPIRED/);
  assert.throws(()=>f.bureauPage('admin',member),/SESSION_EXPIRED/);
  assert.throws(()=>f.bureauPage('admin',f.youth),/SESSION_EXPIRED/);
  assert.throws(()=>f.bureauPage('youth',f.bureau),/SESSION_EXPIRED/);
  const revision=f.bureauPage().revision,end=f.c.eventClockMs_();
  f.c.eventClockMs_=()=>end-1;
  function checkDenied(){
    assert.throws(()=>f.history(member),/indisponible pour ce profil/);
    assert.throws(()=>f.bureauPage(),/indisponible pour ce profil/);
    assert.throws(()=>f.publish(revision,'Non publié'),/indisponible pour ce profil/);
  }
  checkDenied();
  f.c.eventClockMs_=()=>end;
  assert.equal(f.history(member).eventId,'EVT-1');
  f.calendar.grid[3][10]='Non';
  checkDenied();
  assert.equal(f.calendar.grid[2].includes('Resume_Membres'),false);
});

test('Événements passés — une réunion compagnon demeure restreinte même si le public du calendrier est vide',()=>{
  const f=pastFixture('Réunion compagnon'),companion=f.login(f.companion),aspirant=f.login(f.aspirant);
  const summary='Décisions des compagnons';
  f.publish(f.bureauPage().revision,summary);
  assert.equal(f.history(companion).summary,summary);
  assert.throws(()=>f.history(aspirant),/indisponible pour ce profil/);
  assert.throws(()=>f.bureauPage('youth'),/indisponible pour ce profil/);
  assert.throws(()=>f.publish(f.bureauPage().revision,'Remplacement','youth'),/indisponible pour ce profil/);
  assert.equal(f.history(companion).summary,summary);
  assert.equal(JSON.stringify(f.c.getPublicConfig(aspirant,2026)).includes(summary),false);
  f.calendar.grid[3][4]='Réunion des jeunes';
  assert.equal(f.history(aspirant).summary,'');
});

test('Événements passés — un changement de public ne diffuse jamais l’ancien résumé',()=>{
  for(const [field,value] of [['Public_Statuts','Compagnon'],['Public_Cayennes','Paris']]){
    const f=pastFixture(),member=f.login(f.aspirant),index=f.calendar.grid[2].indexOf(field);
    assert.notEqual(index,-1);
    f.calendar.grid[3][index]=value;
    const saved=f.publish(f.bureauPage().revision,'Résumé restreint');
    assert.throws(()=>f.history(member),/indisponible pour ce profil/);
    assert.throws(()=>f.bureauPage('youth'),/indisponible pour ce profil/);
    f.calendar.grid[3][index]='';
    assert.equal(f.history(member).summary,'');
    assert.throws(()=>f.publish(saved.revision,'Ancienne édition'),/modifié/);
  }
});

test('Événements passés — publication et retrait explicites, édition concurrente et suppression du rendez-vous',()=>{
  const f=pastFixture(),member=f.login(f.aspirant);
  const summary='Atelier et démonstration.\nProchaine visite en décembre.';
  f.c.saveYouthReportPdf('EVT-1',{name:'cr-interne.pdf',mimeType:'application/pdf',data:Buffer.from('%PDF-1.4\nINTERNE').toString('base64')},f.youth);
  const first=f.bureauPage('youth');
  assert.equal(first.canPublish,true);
  assert.deepEqual(structuredClone(f.history(member)),{eventId:'EVT-1',present:[],summary:''});
  assert.equal(f.calendar.grid[2].includes('Resume_Membres'),false);
  const before=structuredClone(f.calendar.grid),responses=structuredClone(f.responses.grid);
  const saved=f.publish(first.revision,summary,'youth');
  assert.equal(saved.summary,summary);assert.notEqual(saved.revision,first.revision);
  assert.equal(f.bureauPage().revision,saved.revision);
  assert.deepEqual(structuredClone(f.history(member)),{eventId:'EVT-1',present:[],summary});
  assert.throws(()=>f.publish(first.revision,'Brouillon concurrent'),/modifié/);
  assert.equal(f.history(member).summary,summary);
  const removed=f.publish(saved.revision,'');
  assert.equal(f.history(member).summary,'');
  assert.throws(()=>f.publish(first.revision,'Brouillon périmé'),/modifié/);
  f.publish(removed.revision,summary);
  assert.equal(f.calendar.grid[2].filter(name=>name==='Resume_Membres').length,1);
  assert.deepEqual(f.calendar.grid.map((row,i)=>row.slice(0,before[i].length)),before);
  assert.deepEqual(structuredClone(f.responses.grid),responses);
  assert.equal(f.sent.length,0);
  f.c.deleteYouthEvent('EVT-1',f.youth);
  assert.equal(JSON.stringify(f.calendar.grid).includes('démonstration'),false);
  assert.throws(()=>f.history(member),/indisponible pour ce profil/);
});

test('Événements passés — les permissions sont relues à chaque consultation et publication',()=>{
  const f=pastFixture(),key=f.aspirant.ID_Membre;
  const code=f.c.issueMemberCode_(key,false).code;
  const grant=(modules,rights)=>f.c.saveBureauAccessProfile({
    key,version:f.c.bureauProfileVersion_(f.c.bureauFindMember_(key)),
    bureau:{enabled:true,administrator:false,modules},youth:{enabled:true,rights}
  },f.bureau);
  grant({presences:'read'},['attendance']);
  const admin=f.c.loginBureau(code).token,youth=f.c.loginYouthBureau(code).token;
  for(const [role,token] of [['admin',admin],['youth',youth]]){
    const page=f.bureauPage(role,token);
    assert.equal(page.canPublish,false);
    assert.throws(()=>f.publish(page.revision,'Refusé',role,token),/autorisé|insuffisant|droit/i);
  }
  assert.equal(f.calendar.grid[2].includes('Resume_Membres'),false);
  grant({presences:'manage'},['attendance','documents']);
  const saved=f.publish(f.bureauPage('admin',admin).revision,'Décisions','admin',admin);
  const latest=f.publish(saved.revision,'Décisions validées','youth',youth);
  grant({contacts:'read'},['documents']);
  assert.throws(()=>f.bureauPage('admin',admin),/autorisé/i);
  assert.throws(()=>f.bureauPage('youth',youth),/insuffisant/i);
  assert.throws(()=>f.publish(latest.revision,'','youth',youth),/insuffisant/i);
  assert.equal(f.bureauPage().summary,'Décisions validées');
});

test('Événements passés — la révocation pendant l’attente du verrou interdit la publication',()=>{
  const f=pastFixture(),revision=f.bureauPage().revision,lock=f.c.accessLocked_;
  f.c.accessLocked_=action=>lock(()=>{f.c.logoutAccess(f.bureau);return action();});
  assert.throws(()=>f.publish(revision,'Interdit'),/SESSION_EXPIRED/);
  assert.equal(f.calendar.grid[2].includes('Resume_Membres'),false);
});

test('Événements passés — une identité inactive, un événement en double et un rôle inconnu ne permettent aucune divulgation',()=>{
  const f=pastFixture(),token=f.login(f.aspirant);
  f.sheets.get('POINTAGES').grid.push(['p',new Date(),'EVT-1',f.companion.ID_Membre,'Présent']);
  assert.deepEqual(Array.from(f.history(token).present),['Camille Exemple']);
  f.members.grid[3][6]='Non';
  assert.deepEqual(Array.from(f.history(token).present),[]);
  const revision=f.bureauPage().revision;
  assert.throws(()=>f.bureauPage('member',f.bureau),/non autorisé/);
  assert.throws(()=>f.publish(revision,'Erreur','member',f.bureau),/non autorisé/);
  assert.throws(()=>f.publish(revision,'x'.repeat(4001)),/limité/);
  f.calendar.grid.push([...f.calendar.grid[3]]);
  assert.throws(()=>f.bureauPage(),/indisponible pour ce profil/);
  assert.throws(()=>f.history(token),/indisponible pour ce profil/);
  assert.throws(()=>f.publish(revision,'Erreur'),/indisponible pour ce profil/);
  assert.equal(f.calendar.grid[2].includes('Resume_Membres'),false);
});
