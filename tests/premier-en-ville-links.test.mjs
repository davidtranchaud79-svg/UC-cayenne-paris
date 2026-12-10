import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('Progressions et Entretiens sont proposés dans le hub après connexion du Bureau principal',()=>{
  const html=read('src/Admin.html');
  const base='https://docs.google.com/spreadsheets/d/1eRFlMc-1-urOFbI6gVQnCNLpaT0ZGv6higxf4rXAI9I/edit';
  assert.match(html,/id="bureauModuleHub"[^>]*hidden/);
  assert.ok(html.includes(base+'#gid=6400300'));
  assert.ok(html.includes(base+'#gid=6400103'));
  assert.ok(html.includes(base+'#gid=6400104'));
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
  assert.match(read('bureau-jeunes.html'),/location\.replace\('bureau\.html#premier-en-ville'\)/);
});
