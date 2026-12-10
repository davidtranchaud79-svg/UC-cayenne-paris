import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const book = 'https://docs.google.com/spreadsheets/d/1TrHORJaW0mznVEPNIz0_dAJE_RVWv3HWm3TdgODd-R8/edit';

test('Comptabilité ouvre directement le vrai classeur sans passer par Pilotage',()=>{
  const html=read('src/Admin.html');
  assert.match(html,/id="bureauAccountingLink"/);
  assert.ok(html.includes('href="'+book+'"'));
  assert.match(html,/Comptabilité — ouvrir le classeur/);
  assert.doesNotMatch(html,/data-go="integrations">Comptabilité,/);
  assert.match(html,/data-go="integrations">Contrôle des autres applications/);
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

test('Un ancien favori #finance ouvre le tableau de bord, pas le diagnostic',()=>{
  const gate=read('bureau.html');
  assert.match(gate,/legacySections=\['#finance','#locatif','#premier-en-ville'\]/);
  assert.match(gate,/location\.hash==='#integrations'\?'#integrations':''/);
  assert.match(gate,/location\.replace\(destination\+suffix\)/);
});
