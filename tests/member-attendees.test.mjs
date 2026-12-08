import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const server = readFileSync(new URL('../src/Code.gs', import.meta.url), 'utf8');
const publicHtml = readFileSync(new URL('../src/Public.html', import.meta.url), 'utf8');

function attendanceFixture() {
  const members = [
    {ID_Membre:'1',Prenom:'Alice',Nom:'Martin',Actif:'Oui'},
    {ID_Membre:'2',Prenom:'Bruno',Nom:'Dupont',Actif:'Oui'},
    {ID_Membre:'3',Prenom:'Claire',Nom:'Bernard',Actif:'Non'},
    {ID_Membre:'4',Prenom:'Diane',Nom:'Robert',Actif:'Oui'}
  ];
  const responses = [
    {ID_Evenement:'E1',Cle_Personne:'1',Reponse:'Présent',Horodatage:'2026-12-01T10:00:00Z'},
    {ID_Evenement:'E1',Cle_Personne:'1',Reponse:'Absent',Horodatage:'2026-12-02T10:00:00Z'},
    {ID_Evenement:'E1',Cle_Personne:'2',Reponse:'Absent',Horodatage:'2026-12-01T10:00:00Z'},
    {ID_Evenement:'E1',Cle_Personne:'2',Reponse:'Présent',Horodatage:'2026-12-02T10:00:00Z'},
    {ID_Evenement:'E1',Cle_Personne:'3',Reponse:'Présent',Horodatage:'2026-12-02T10:00:00Z'},
    {ID_Evenement:'E1',Cle_Personne:'4',Reponse:'Présent',Horodatage:'2026-12-02T10:00:00Z'},
    {ID_Evenement:'E2',Cle_Personne:'1',Reponse:'Présent',Horodatage:'2026-12-02T10:00:00Z'},
    {ID_Evenement:'E99',Cle_Personne:'2',Reponse:'Présent',Horodatage:'2026-12-02T10:00:00Z'}
  ];
  const context = {
    UC_APP: {sheets:{membres:'MEMBRES'}},
    clean_: value=>String(value??'').trim(),
    memberSortText_: value=>String(value??'').trim().toUpperCase(),
    isActive_: value=>value==='Oui',
    memberKey_: person=>person.ID_Membre,
    getRowsAsObjects_: ()=>members,
    responseRows_: ()=>responses,
    asDate_: value=>new Date(value),
    eventForMember_: (event,person)=>!event.allowed || event.allowed.includes(person.ID_Membre)
  };
  const start = server.indexOf('function presentMemberLists_(events) {');
  const end = server.indexOf('function getPublicConfig(token, requestedYear)',start);
  assert.ok(start>=0&&end>start,'Le calcul nominatif doit exister');
  runInNewContext(server.slice(start,end)+'; this.testPresentMemberLists = presentMemberLists_;',context);
  return {calculate:context.testPresentMemberLists};
}

test('la liste ne révèle que les présents dont la dernière réponse est confirmée',()=>{
  const {calculate}=attendanceFixture();
  const result=calculate([{ID_Evenement:'E1',allowed:['1','2','3']},{ID_Evenement:'E2'}]);
  assert.equal(result.E1.count,1);
  assert.deepEqual(Array.from(result.E1.members, person=>person.name),['Bruno Dupont']);
  assert.equal(result.E2.count,1);
  assert.deepEqual(Array.from(result.E2.members, person=>person.name),['Alice Martin']);
  assert.equal(result.E99,undefined);
});

test('la liste est affichée directement dans les événements côté membre',()=>{
  assert.match(publicHtml,/Qui sera présent ?/);
  assert.match(publicHtml,/syncPresentPanels\(\)/);
  assert.match(publicHtml,/showPresentList\(panel,data,eventId\)/);
  assert.doesNotMatch(publicHtml,/id="attendees-'\+i\+'" role="status" aria-live="polite" hidden/);
  assert.match(publicHtml,/refreshAllPresentMembers\(\)/);
});
