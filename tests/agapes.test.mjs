import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

function fixture(){
  const sheets=new Map(),event={
    ID_Evenement:'REUNION-2026-12-16',Titre:'Réunion des jeunes',Type_Evenement:'Réunion des jeunes',
    Annee:2026,Date:new Date(2026,11,16),Actif:'Oui'
  };
  const members=[
    {Nom:'Lenoir',Prenom:'Alex',Statut:'Sociétaire',Cayenne:'Paris',Actif:'Oui',Email:'alex@test.invalid',ID_Membre:'soc'},
    {Nom:'Martin',Prenom:'Marie',Statut:'Aspirant',Cayenne:'Paris',Actif:'Oui',Email:'marie@test.invalid',ID_Membre:'asp'},
    {Nom:'Exemple',Prenom:'Camille',Statut:'Compagnon',Cayenne:'Paris',Actif:'Oui',Email:'camille@test.invalid',ID_Membre:'comp'}
  ];
  function sheet(name){
    if(sheets.has(name))return sheets.get(name);
    const data=[];
    const api={
      getLastRow:()=>data.length,
      setFrozenRows(){return this;},
      getRange(row,col,rowCount=1,colCount=1){
        const range={
          getValues(){return Array.from({length:rowCount},(_,i)=>Array.from({length:colCount},(_,j)=>data[row+i-1]?.[col+j-1]??''));},
          setValues(values){
            for(let i=0;i<values.length;i++){
              while(data.length<row+i)data.push([]);
              values[i].forEach((value,j)=>{data[row+i-1][col+j-1]=value;});
            }
            return range;
          },
          setBackground(){return range;},setFontColor(){return range;},setFontWeight(){return range;},setNumberFormat(){return range;}
        };
        return range;
      },
      _data:data
    };
    sheets.set(name,api);
    return api;
  }
  const spreadsheet={
    getSheetByName:name=>sheets.get(name)||null,
    insertSheet:name=>sheet(name)
  };
  const c=vm.createContext({console,Date,JSON,Map,Set,Number,Object,Array,Utilities:{
    getUuid:()=> 'ed2c0f1a-a4e0-4cc7-92fa-101b2c3d4e5f',
    formatDate:date=>date.toISOString().slice(0,10)
  },Session:{getScriptTimeZone:()=> 'Europe/Paris'}});
  vm.runInContext(read('src/Agapes.gs'),c);
  c.eventWindow_=()=>({finished:false,endsAt:Date.parse('2026-12-16T23:00:00Z')});
  c.getSpreadsheet_=()=>spreadsheet;
  c.clean_=x=>String(x==null?'':x).trim();
  c.sheetLiteral_=x=>x;
  c.asDate_=x=>x instanceof Date?x:new Date(x);
  c.formatDate_=x=>c.asDate_(x).toISOString().slice(0,10);
  c.parseInputDate_=x=>{const d=new Date(x+'T00:00:00Z');return /^\d{4}-\d{2}-\d{2}$/.test(x)&&!Number.isNaN(d.getTime())?d:null;};
  c.calendarRows_=()=>[event];
  c.getEventsForYear_=y=>Number(y)===2026?[event]:[];
  c.eventForMember_=(ev,m)=>m.Cayenne==='Paris';
  c.isActive_=x=>x==='Oui';
  c.getRowsAsObjects_=name=>name==='MEMBRES'?members:[];
  c.getSettings_=()=>({annee_active:2026});
  c.setupSystemIfMissing_=()=>{};
  c.memberKey_=m=>m.ID_Membre;
  c.memberCredentialKind_=()=> 'password';
  c.assertMember_=token=>{const m=members.find(x=>x.ID_Membre===token);if(!m)throw Error('SESSION_EXPIRED');return m;};
  c.assertBureauAccess_=token=>{if(token!=='admin')throw Error('SESSION_EXPIRED');};
  c.accessLocked_=fn=>fn();
  c.UC_APP={sheets:{membres:'MEMBRES'}};
  return {c,event,members,sheets};
}

test('la date proposée est le lundi précédent à 18 heures',()=>{
  const {c}=fixture();
  const data=c.getAgapesBureauData(2026,'admin');
  assert.equal(data.events[0].defaultMonday,'2026-12-14');
  assert.equal(data.events[0].config,null);
  assert.throws(()=>c.getAgapesBureauData(2026,'membre'),/SESSION_EXPIRED/);
});

test('enregistrement du menu et des horaires, puis publication aux membres',()=>{
  const {c}=fixture();
  c.saveAgapesConfig({eventId:'REUNION-2026-12-16',entree:'Soupe de légumes',plat:'Volaille',dessert:'Tarte',target:6},'admin');
  const list=c.getAgapesForMember(2026,'soc');
  assert.equal(list.length,1);
  assert.equal(list[0].preparationDate,'2026-12-14');
  assert.equal(list[0].start,'18:00');
  assert.equal(list[0].plat,'Volaille');
  assert.equal(list[0].target,6);
  assert.ok(!JSON.stringify(list[0]).includes('@test.invalid'));
  assert.throws(()=>c.saveAgapesConfig({eventId:'REUNION-2026-12-16',target:5},'soc'),/SESSION_EXPIRED/);
});

test('les trois rangs peuvent aider indépendamment des présences à la réunion',()=>{
  const {c}=fixture();
  c.saveAgapesConfig({eventId:'REUNION-2026-12-16',target:3},'admin');
  for(const token of ['soc','asp','comp']){
    const result=c.saveAgapesRegistration({eventId:'REUNION-2026-12-16',choice:'Oui',start:'18:00',role:'Cuisine chaude'},token);
    assert.equal(result.ok,true);
  }
  const admin=c.getAgapesBureauData(2026,'admin');
  const team=admin.events[0].volunteers;
  assert.equal(team.filter(x=>x.choix==='Oui').length,3);
  assert.deepEqual(team.map(x=>x.statut).sort(),['Aspirant','Compagnon','Sociétaire']);
  const memberView=c.getAgapesForMember(2026,'asp')[0];
  assert.equal(memberView.teamCount,3);
  assert.equal(memberView.team.length,3);
  assert.equal(memberView.myChoice,'Oui');
});

test('les corrections d’inscription ne dupliquent pas l’effectif; fermeture bloque les nouvelles écritures',()=>{
  const {c,sheets}=fixture();
  c.saveAgapesConfig({eventId:'REUNION-2026-12-16'},'admin');
  c.saveAgapesRegistration({eventId:'REUNION-2026-12-16',choice:'Oui'},'soc');
  c.saveAgapesRegistration({eventId:'REUNION-2026-12-16',choice:'Non'},'soc');
  assert.equal(c.getAgapesBureauData(2026,'admin').events[0].volunteers.length,1);
  assert.equal(c.getAgapesForMember(2026,'soc')[0].teamCount,0);
  assert.ok(sheets.get('AGAPES_VOLONTAIRES')._data.length===3);
  c.saveAgapesConfig({eventId:'REUNION-2026-12-16',active:false},'admin');
  assert.equal(c.getAgapesForMember(2026,'soc').length,0);
  assert.throws(()=>c.saveAgapesRegistration({eventId:'REUNION-2026-12-16',choice:'Oui'},'soc'),/pas ouvertes/);
});

test('le responsable ne peut affecter qu’un inscrit confirmé, et les tâches changent de statut',()=>{
  const {c}=fixture();
  c.saveAgapesConfig({eventId:'REUNION-2026-12-16'},'admin');
  assert.throws(()=>c.saveAgapesTask({eventId:'REUNION-2026-12-16',label:'Découpe',person:'soc'},'admin'),/volontaire/);
  c.saveAgapesRegistration({eventId:'REUNION-2026-12-16',choice:'Oui'},'soc');
  const created=c.saveAgapesTask({eventId:'REUNION-2026-12-16',label:'Découper les légumes',person:'soc',status:'À faire',hour:'18:00'},'admin');
  assert.equal(created.ok,true);
  let task=c.getAgapesBureauData(2026,'admin').events[0].tasks[0];
  assert.equal(task.status,'À faire');
  c.saveAgapesTask({id:task.id,eventId:'REUNION-2026-12-16',label:task.label,person:task.person,hour:task.hour,status:'Terminé'},'admin');
  task=c.getAgapesBureauData(2026,'admin').events[0].tasks[0];
  assert.equal(task.status,'Terminé');
});

test('l’aide en cuisine est possible sans accès à la réunion, sans divulguer son titre privé',()=>{
  const {c,members}=fixture();
  c.saveAgapesConfig({eventId:'REUNION-2026-12-16'},'admin');
  members[0].Cayenne='Autre';
  const display=c.getAgapesForMember(2026,'soc');
  assert.equal(display.length,1);
  assert.equal(display[0].eventTitle,'Agapes de la Cayenne');
  assert.equal(c.saveAgapesRegistration({eventId:'REUNION-2026-12-16',choice:'Oui'},'soc').ok,true);
  assert.throws(()=>c.getAgapesForMember(2026,'inconnu'),/SESSION_EXPIRED/);
});

test('le bureau, l’espace membre et les trois feuilles sont bien raccordés',()=>{
  assert.match(read('src/Code.gs'),/agapesUpsertConfig_\(event, payload\.agapes\)/);
  assert.match(read('src/Admin.html'),/include\('AgapesAdmin'\)/);
  assert.match(read('src/Admin.html'),/include\('AgapesAdminJs'\)/);
  assert.match(read('src/Public.html'),/include\('AgapesPublicJs'\)/);
  assert.match(read('src/Public.html'),/id="memberTabAgapes"/);
  assert.match(read('src/AgapesPublicJs.html'),/memberAgapesList/);
  assert.match(read('src/AgapesPublicJs.html'),/saveAgapesRegistration/);
  assert.match(read('src/AgapesAdminJs.html'),/saveAgapesTask/);
});

test('Agapes — la clôture masque la préparation aux membres et conserve la liste du Bureau',()=>{
  const {c}=fixture();
  const eventId='REUNION-2026-12-16';
  c.saveAgapesConfig({eventId,plat:'Potage',target:6},'admin');
  c.saveAgapesRegistration({eventId,choice:'Oui',start:'18:00'},'asp');
  c.eventWindow_=()=>({finished:true,endsAt:Date.parse('2026-12-16T23:00:00Z')});
  assert.equal(c.getAgapesForMember(2026,'asp').length,0);
  assert.throws(()=>c.saveAgapesRegistration({eventId,choice:'Non'},'asp'),/terminé/);
  const past=c.getAgapesBureauData(2026,'admin').events[0];
  assert.equal(past.finished,true);assert.equal(past.volunteers[0].choix,'Oui');
});
