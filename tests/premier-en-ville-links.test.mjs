import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('Progressions et Entretiens sont proposés dans le hub après connexion du Bureau principal',()=>{
  const html=read('src/Admin.html');
  const base='https://script.google.com/macros/s/AKfycbye9uOg4jvz2krAct8z6jwXbw3sBYPccwAvoKR00R0iPcVPGVp9SBwPBme5X2U_DCzuWw/exec';
  assert.match(html,/id="bureauModuleHub"[^>]*hidden/);
  assert.ok(html.includes(base));
  assert.doesNotMatch(html.slice(html.indexOf('id="screen-applications"'),html.indexOf('id="screen-dashboard"')),/href="https:\/\/docs\.google\.com\/spreadsheets\/d\//);
  assert.match(html,/Fiches de progression/);
  assert.match(html,/Entretiens des jeunes/);
});

test('la porte publique ne révèle pas les liens du suivi avant le code',()=>{
  const gateway=read('bureau.html');
  const youth=read('bureau-jeunes.html');
  for(const gid of ['6400300','6400103','6400104']) {
    assert.ok(!gateway.includes('#gid='+gid));
    assert.ok(!youth.includes('#gid='+gid));
  }
  assert.ok(gateway.includes('?page=admin'));
  assert.ok(youth.includes('?page=jeunes'));
});

test('les anciennes ancres 1er en ville conduisent à la connexion des compagnons',()=>{
  assert.match(read('bureau.html'),/#premier-en-ville/);
  assert.match(read('bureau.html'),/location\.replace\(destination\+suffix\)/);
  const app = read('src/Code.gs').match(/webAppUrl:\s*'([^']+)'/)[1];
  assert.ok(read('bureau-jeunes.html').includes("if(location.hash==='#premier-en-ville'){location.replace('"+app+"?page=admin')"));
});
