import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

function fixture() {
  const members=[
    {Nom:'Exemple',Prenom:'Camille',Statut:'Compagnon',Cayenne:'Paris',Email:'camille@example.test',Actif:'Oui'},
    {Nom:'Lenoir',Prenom:'Alex',Statut:'Sociétaire',Cayenne:'Paris',Email:'alex@example.test',Actif:'Oui'},
    {Nom:'Ancien',Prenom:'Alain',Statut:'Aspirant',Cayenne:'Paris',Email:'inactif@example.test',Actif:'Non'},
    {Nom:'Autre',Prenom:'Pat',Statut:'Aspirant',Cayenne:'Autre',Email:'autre@example.test',Actif:'Oui'}
  ];
  const events=[
    {ID_Evenement:'evt-public',Type_Evenement:'Réunion des jeunes',Actif:'Oui'},
    {ID_Evenement:'evt-prive',Type_Evenement:'Réunion compagnon',Actif:'Oui'},
    {ID_Evenement:'evt-ferme',Actif:'Non'}
  ];
  const row=(id,email,response,time)=>({ID_Evenement:id,Cle_Personne:email,Reponse:response,Horodatage:new Date(time),Causes:'Familiale',Commentaire:'Précision privée',Email:email});
  const responses=[
    row('evt-public','camille@example.test','Présent','2026-12-01T10:00:00Z'),
    row('evt-public','camille@example.test','Absent excusé','2026-12-02T10:00:00Z'),
    row('evt-public','alex@example.test','Présent','2026-12-03T10:00:00Z'),
    row('evt-public','inactif@example.test','Présent','2026-12-04T10:00:00Z'),
    row('evt-public','autre@example.test','Présent','2026-12-04T10:00:00Z'),
    row('evt-prive','camille@example.test','Présent','2026-12-04T10:00:00Z')
  ];
  const c=vm.createContext({console,Date,JSON,Set,Map});
  vm.runInContext(read('src/Code.gs'),c);
  c.assertMember_=token=>{if(token==='camille')return members[0];if(token==='alex')return members[1];throw Error('SESSION_EXPIRED');};
  c.memberCredentialKind_=member=>member.Email==='camille@example.test'?'password':'password';
  c.setupSystemIfMissing_=()=>{};
  c.clean_=v=>String(v==null?'':v).trim();
  c.calendarRows_=()=>events;
  c.isActive_=v=>v==='Oui';
  c.eventForMember_=(event,member)=>member.Cayenne==='Paris'&&(event.ID_Evenement!=='evt-prive'||member.Statut==='Compagnon');
  c.getRowsAsObjects_=tab=>tab==='MEMBRES'?members:[];
  c.responseRows_=()=>responses;
  c.memberKey_=member=>member.Email;
  c.personKey_=(nom,prenom,email)=>email;
  c.asDate_=value=>value instanceof Date?value:new Date(value);
  c.memberRankOrder_=v=>({Sociétaire:1,Aspirant:2,Compagnon:3})[v]||9;
  c.memberSortText_=v=>String(v||'').toLowerCase();
  return {c,events,members,responses};
}

test('membre connecté : noms uniquement et dernière réponse effective',()=>{
  const {c}=fixture();
  const result=c.getEventPresentMembers('evt-public','camille');
  assert.equal(result.eventId,'evt-public');
  assert.equal(result.count,1);
  assert.deepEqual(JSON.parse(JSON.stringify(result.members)),[{name:'Alex Lenoir'}]);
  assert.ok(!JSON.stringify(result).includes('Familiale'));
  assert.ok(!JSON.stringify(result).includes('example.test'));
  assert.ok(!JSON.stringify(result).includes('Commentaire'));
});

test('la liste est recalculée et distingue les présences de l’absence corrigée',()=>{
  const {c,responses}=fixture();
  let result=c.getEventPresentMembers('evt-public','camille');
  assert.equal(result.count,1);
  responses.push({ID_Evenement:'evt-public',Cle_Personne:'camille@example.test',Reponse:'Présent',Horodatage:new Date('2026-12-05T10:00:00Z')});
  result=c.getEventPresentMembers('evt-public','camille');
  assert.equal(result.count,2);
  assert.ok(result.members.some(m=>m.name==='Camille Exemple'));
});

test('pas de liste sans connexion, ni événement non autorisé, inactif ou introuvable',()=>{
  const {c}=fixture();
  assert.throws(()=>c.getEventPresentMembers('evt-public','invalide'),/SESSION_EXPIRED/);
  assert.throws(()=>c.getEventPresentMembers('evt-prive','alex'),/ne fait pas partie/);
  assert.throws(()=>c.getEventPresentMembers('evt-ferme','camille'),/ne fait pas partie/);
  assert.throws(()=>c.getEventPresentMembers('evt-inconnu','camille'),/ne fait pas partie/);
  c.memberCredentialKind_=()=> 'temporary';
  assert.throws(()=>c.getEventPresentMembers('evt-public','camille'),/mot de passe personnel/);
});

test('les noms sont affichés directement dans chaque fiche et actualisables',()=>{
  const publicHtml=read('src/Public.html');
  assert.match(publicHtml,/data-load-present/);
  assert.match(publicHtml,/getEventPresentMembers\(eventId,token\)/);
  assert.match(publicHtml,/li\.textContent=row\.name/);
  assert.match(publicHtml,/Présences annoncées, pas pointage réel/);
  assert.match(publicHtml,/Qui sera présent \?/);
  assert.match(publicHtml,/syncPresentPanels\(\)/);
  assert.match(publicHtml,/getMemberPresentLists\(year,token\)/);
  assert.doesNotMatch(publicHtml,/id="attendees-'\+i\+'"[^>]*hidden/);
  assert.match(read('src/Styles.html'),/event-attendees-names/);
});
