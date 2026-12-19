import assert from 'node:assert/strict';
import test from 'node:test';
import { checkWebApp } from '../scripts/check-web-app.mjs';

test('accessible old pages do not pass a check for the new published version',async()=>{
 for(const version of ['', '2026.09.22.1', '2026.09.23.2']){
   const result=await checkWebApp('AKfy-test',async url=>({ok:true,status:200,text:async()=>'<form id="'+(url.includes('page=admin')?'accessForm':url.includes('page=jeunes')?'youthAccessForm':/page=(activation-bureau|mot-de-passe-bureau)/.test(url)?'bureauActivationForm':'memberLoginForm')+'">'+(url.endsWith('vue=doublons')?'data-bureau-view="doublons"':url.endsWith('annee=2027')?'data-youth-year="2027"':'')+'Version '+version}), '2026.09.23.2');
   assert.equal(result.ok,version==='2026.09.23.2');assert.equal(result.pages[0].accessible,true);assert.equal(result.pages[0].version,version);
 }
});

test('a successful deployment API call cannot hide a Google access refusal', async () => {
  for (const status of [200, 403]) {
    const result = await checkWebApp('AKfy-test', async () => ({
      ok: status === 200, status, text: async () => '<title>Accès refusé</title>Une autorisation est nécessaire'
    }));
    assert.equal(result.ok, false);
  }
});

test('confirms the entry and activation forms and rejects a broken bureau page', async () => {
  for (const bureauAvailable of [true, false]) {
    const visited = [];
    const result = await checkWebApp('AKfy-test', async url => {
      visited.push(url);
      return {ok: true, status: 200, text: async () => url.endsWith('vue=doublons') ? '<body data-bureau-view="doublons"><form id="accessForm">' : url.endsWith('?page=admin')
        ? bureauAvailable ? '<form id="accessForm">' : 'Erreur'
        : url.endsWith('?page=jeunes&annee=2027') ? '<body data-youth-year="2027"><form id="youthAccessForm">'
        : url.endsWith('?page=jeunes') ? '<form id="youthAccessForm">' : /page=(activation-bureau|mot-de-passe-bureau)$/.test(url) ? '<form id="bureauActivationForm">' : '<form id="memberLoginForm">'};
    });
    assert.equal(result.ok, bureauAvailable);
    assert.equal(visited.length, 7);
    assert.ok(visited.some(url=>url.endsWith('?page=admin&vue=doublons')));
    assert.ok(visited.some(url=>url.endsWith('?page=jeunes&annee=2027')));
  }
});

test('Un lien Doublons qui ouvre seulement le Bureau ne valide pas la publication',async()=>{
  const result=await checkWebApp('AKfy-test',async()=>({ok:true,status:200,
    text:async()=>'<body data-bureau-view="registre" data-youth-year="2027">accessForm memberLoginForm youthAccessForm bureauActivationForm'}));
  assert.deepEqual(result.pages.filter(p=>!p.ok).map(p=>p.name),['doublons']);
});

test('Agenda jeunes 2027 · vérifie le formulaire et le filtre annuel du lien direct, même échappé',async()=>{
  const other='<body data-bureau-view="doublons">accessForm memberLoginForm youthAccessForm bureauActivationForm';
  for(const [html,expected] of [
    ['<body data-youth-year="2027"><form id="youthAccessForm">',true],
    ['data-youth-year\\u003d\\u00222027\\u0022 youthAccessForm',true],
    ['data-youth-year=\\"2027\\" youthAccessForm',true],
    ['data-youth-year="2027" accessForm',false],
    ['data-youth-year="2026" youthAccessForm',false],
    ['data-youth-year="20270" youthAccessForm',false],
    ['youthAccessForm 2027',false]
  ]){
    const result=await checkWebApp('AKfy-test',async url=>({ok:true,status:200,
      text:async()=>url.endsWith('?page=jeunes&annee=2027')?html:other}));
    assert.equal(result.ok,expected,html);
    assert.deepEqual(result.pages.filter(p=>!p.ok).map(p=>p.name),expected?[]:['agenda jeunes 2027']);
  }
});
