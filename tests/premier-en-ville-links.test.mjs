import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const html=readFileSync(new URL('../bureau.html',import.meta.url),'utf8');
const youthHtml=readFileSync(new URL('../bureau-jeunes.html',import.meta.url),'utf8');

test('le Bureau des compagnons propose les deux accès directs au vrai registre 1er en ville',()=>{
  const base='https://docs.google.com/spreadsheets/d/1eRFlMc-1-urOFbI6gVQnCNLpaT0ZGv6higxf4rXAI9I/edit';
  assert.ok(html.includes(base+'#gid=6400300'));
  assert.ok(html.includes(base+'#gid=6400103'));
  assert.ok(html.includes(base+'#gid=6400104'));
  assert.match(html,/Progressions — Sheet/);
  assert.match(html,/Entretiens — Sheet/);
});

test('les raccourcis ne se présentent pas comme une réparation du HTML déployé',()=>{
  assert.match(html,/Si les boutons ne s’affichent pas dans l’application HTML/);
  assert.match(html,/autorisations Google habituelles/);
  assert.match(html,/premier-fallback-links/);
});

test('la section 1er en ville a été retirée de l’accueil Jeunes, sans casser ses anciens liens',()=>{
  assert.doesNotMatch(youthHtml,/id="premier-en-ville"/);
  assert.match(youthHtml,/location\.replace\('bureau\.html#premier-en-ville'\)/);
});
