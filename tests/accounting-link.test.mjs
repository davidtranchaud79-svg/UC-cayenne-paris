import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const book = 'https://script.google.com/macros/s/AKfycbzTS0RWNH3Ll1eLxMFjhZMk6Yh6L9E7hc5CteleoSzptLvojRG0u0k7vkbdLYOUv3Dk/exec';

test('Comptabilité ouvre directement l’application HTML sans passer par Pilotage',()=>{
  const html=read('src/Admin.html');
  assert.match(html,/id="bureauAccountingLink"/);
  for(const id of ['bureauAccountingLink','integrationOpenAccounting'])assert.ok(html.includes('id="'+id+'" href="'+book+'"'));
  assert.ok(html.includes('href="'+book+'?module=sumup"'));
  assert.match(html,/Comptabilité générale/);
  assert.doesNotMatch(html,/data-go="integrations">Comptabilité,/);
  assert.match(html,/Pilotage des applications/);
  assert.match(html,/id="integrationOpenAccounting"/);
  assert.match(html,/Ouvrir directement la comptabilité/);
});

test('Le lien comptable n’apparaît que dans le hub après connexion',()=>{
  const admin=read('src/Admin.html'),gate=read('bureau.html');
  assert.match(admin,/id="bureauModuleHub"[^>]*hidden/);
  assert.match(admin,/renderDashboard\(data\);document\.getElementById\('bureauModuleHub'\)\.hidden=false/);
  assert.match(admin,/function lockSession\(\).*bureauModuleHub'\)\.hidden=true/);
  assert.ok(!gate.includes(book));
});

test('Un ancien favori #finance ouvre les applications, pas le diagnostic',()=>{
  const gate=read('bureau.html');
  assert.match(gate,/legacySections=\['#finance','#locatif','#premier-en-ville'\]/);
  assert.match(gate,/location\.hash==='#integrations'\?'&vue=integrations':''/);
  assert.match(gate,/location\.replace\(destination\+suffix\)/);
});
