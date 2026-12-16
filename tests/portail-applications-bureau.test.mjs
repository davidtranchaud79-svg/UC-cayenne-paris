import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('le Bureau propose les applications en première page après identification',()=>{
  const html=read('src/Admin.html');
  assert.match(html,/data-screen="applications" aria-current="page"/);
  assert.match(html,/id="screen-applications" class="screen active"/);
  assert.match(html,/id="bureauModuleHub" hidden/);
  assert.match(html,/location.hash==='#dashboard'\?'dashboard':location.hash==='#listing-publipostage'/);
  assert.match(html,/location.hash==='#listing-dg'\?'listing-dg':location.hash==='#access-admin'\?'access-admin':'applications'/);
  assert.match(html,/renderDashboard\(data\);document\.getElementById\('bureauModuleHub'\)\.hidden=false;showScreen\(state\.currentScreen\)/);
  assert.match(html,/renderEmptyState\(\);showScreen\('applications'\)/);
  assert.match(html,/id="bureauModuleSearch"/);
  assert.equal((html.match(/data-hub-group/g)||[]).filter(Boolean).length>=5,true);
  assert.match(html,/data-go="access-admin"/);
  assert.equal((html.match(/<[^>]+ data-hub-card /g)||[]).length,23);
  assert.equal((html.match(/data-bureau-launch="premier_en_ville"/g)||[]).length,1);
});

test('la gestion couvre les principaux modules réels sans confondre comptabilité et diagnostic',()=>{
  const html=read('src/Admin.html');
  const required=[
    ['bureauAccountingLink','AKfycbzTS0RWNH3Ll1eLxMFjhZMk6Yh6L9E7hc5CteleoSzptLvojRG0u0k7vkbdLYOUv3Dk'],
    ['bureauCashCompanionLink','AKfycbzTS0RWNH3Ll1eLxMFjhZMk6Yh6L9E7hc5CteleoSzptLvojRG0u0k7vkbdLYOUv3Dk'],
    ['bureauQuittancesLink','AKfycbzVb4kWAjBTGmeYbHpZbSHn53sGkZZuMjMOrivvOTKhrJQx0iGGXngAd22o_Z0jJqX-Ow']
  ];
  for(const [id,url] of required){assert.ok(html.includes('id="'+id+'"'));assert.ok(html.includes(url));}
  for(const module of ['Listing et publipostage','Listing DG 2027','Inventaire des boissons','1er en ville','suivi rapide','Fiches de progression','Entretiens des jeunes','Baux et contrats','Réservations de chambres','Quittances de loyer','Bureau des jeunes']){
    assert.ok(html.includes(module),'Module absent : '+module);
  }
  assert.match(html,/Caisse \/ Jour J/);
  assert.match(html,/Accès Caisse \/ Jour J/);
  assert.doesNotMatch(html,/Raccourci à retrouver|Lien à raccorder|outils-compagnons\.html#finance/);
  for(const key of ['caisse_jourj','caisse_express','acces_caisse'])assert.ok(html.includes('data-destination="'+key+'"'));
  assert.ok(html.includes('href="<?= youthUrl ?>" target="_blank"'));
  assert.ok(html.includes('href="https://script.google.com/macros/s/AKfycbzTS0RWNH3Ll1eLxMFjhZMk6Yh6L9E7hc5CteleoSzptLvojRG0u0k7vkbdLYOUv3Dk/exec?module=sumup"'));
  assert.doesNotMatch(html,/AKfycby_CbMAz/);
  assert.match(html,/data-go="integrations"/);
  assert.match(html,/mes applications/i);
});

test('la recherche masque les cartes et groupes sans effacer de données',()=>{
  const html=read('src/Admin.html');
  const start=html.indexOf('  function filterBureauModules(){');
  const end=html.indexOf('  document.getElementById(\'bureauModuleSearch\').addEventListener',start);
  assert.ok(start>=0&&end>start,'La recherche est déclarée');
  const a={dataset:{hubSearch:'Comptabilité générale BRED'},hidden:false};
  const b={dataset:{hubSearch:'Quittances de loyer'},hidden:false};
  const g1={hidden:false,querySelectorAll:()=>[a]};
  const g2={hidden:false,querySelectorAll:()=>[b]};
  const input={value:'comptabilite'};
  const counter={textContent:''},noMatch={hidden:true};
  const document={
    getElementById(id){return id==='bureauModuleSearch'?input:id==='bureauModuleCount'?counter:id==='hubNoMatches'?noMatch:null;},
    querySelectorAll(){return [g1,g2];}
  };
  const ctx=vm.createContext({document,bureauCardAllowed:()=>true});
  vm.runInContext(html.slice(start,end),ctx);
  ctx.filterBureauModules();
  assert.equal(a.hidden,false);assert.equal(b.hidden,true);
  assert.equal(g1.hidden,false);assert.equal(g2.hidden,true);
  assert.match(counter.textContent,/1 accès affiché/);
  input.value='introuvable';
  ctx.filterBureauModules();
  assert.equal(noMatch.hidden,false);
});

test('les cartes sont adaptées à iPhone, Android et ordinateur',()=>{
  const css=read('src/Styles.html');
  assert.match(css,/\.hub-cards\{display:grid/);
  assert.match(css,/@media\(max-width:700px\)\{/);
  assert.match(css,/\.hub-cards\{grid-template-columns:1fr/);
  assert.match(css,/\.hub-app-card:focus-visible/);
  assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
});
