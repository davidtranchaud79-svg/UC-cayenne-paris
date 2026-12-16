import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const app = 'https://script.google.com/macros/s/AKfycbwRbj-nFZWsktiKDQoc_l1dey_IKIe_QVi1ptfQtnHKlCZ3DxuF3EMTNdZbntT_3lTH2w/exec';

test('les deux portes dirigent vers les connexions serveur distinctes', () => {
  const home=read('index.html'),companions=read('bureau.html'),youth=read('bureau-jeunes.html');
  assert.match(home,/id="bureaux"/);
  assert.ok(home.includes('href="'+app+'?page=admin"'));
  assert.ok(home.includes('href="'+app+'?page=jeunes"'));
  assert.ok(companions.includes(app+'?page=admin'));
  assert.ok(youth.includes(app+'?page=jeunes'));
  assert.match(companions,/location\.replace\(destination\+suffix\)/);
  assert.match(youth,/location\.replace\(destination\)/);
  assert.match(companions,/Le code du Bureau principal|le code du Bureau principal/);
  assert.match(youth,/code du Bureau des jeunes/);
  assert.doesNotMatch(companions,/data-vault=/);
  assert.doesNotMatch(youth,/data-vault=/);
  assert.doesNotMatch(youth,/\?page=admin/);
});

test('les anciens favoris sont redirigés vers les bureaux désormais habilités',()=>{
  const companion=read('bureau.html'),youth=read('bureau-jeunes.html');
  assert.match(companion,/location\.hash==='#bureau-jeunes'/);
  assert.match(companion,/location\.replace\('bureau-jeunes\.html'\)/);
  assert.match(companion,/legacySections=\['#finance','#locatif','#premier-en-ville'\]/);
  assert.match(companion,/location\.hash==='#integrations'\?'#integrations':''/);
  assert.match(youth,/location\.hash==='#premier-en-ville'/);
  assert.match(youth,/location\.replace\('bureau\.html#premier-en-ville'\)/);
});

test('les codes des deux Bureaux ne sont pas interchangeables côté serveur',()=>{
  const code=read('src/Code.gs'),access=read('src/Access.gs');
  const fragment=(input,begin,end)=>{
    const start=input.indexOf(begin),finish=input.indexOf(end,start+begin.length);
    assert.ok(start>=0&&finish>start);
    return input.slice(start,finish);
  };
  const ctx=vm.createContext({
    PropertiesService:{getScriptProperties:()=>({getProperty:()=>null})},
    clean_:v=>String(v||'').trim(),
    accessHash_:v=>'hashed:'+v,
    bureauSecretVersion_:role=>role==='bureau'?'verify-compagnons':'verify-jeunes',
    bureauTestHash_:()=>'',
    accessSession_:(token,role)=>{
      if(token==='companion-session'&&role==='bureau')return {role:'bureau',version:'verify-compagnons'};
      if(token==='youth-session'&&role==='youth')return {role:'youth',version:'verify-jeunes',shared:true};
      throw Error('SESSION_EXPIRED: rôle non autorisé');
    }
  });
  const a=fragment(code,'function assertAdmin_(pin) {','function getEventsForYear_(year)');
  const y=fragment(access,'function assertYouthAdmin_(token) {','function getYouthSessionInfo(token)');
  vm.runInContext(a+'\n'+y+'\n'+read('src/BureauProfiles.gs')+'\n'+read('src/BureauInvitations.gs'),ctx);
  assert.equal(ctx.assertAdmin_('companion-session').role,'bureau');
  assert.equal(ctx.assertYouthAdmin_('youth-session').role,'youth');
  assert.throws(()=>ctx.assertAdmin_('youth-session'),/rôle non autorisé/);
  assert.throws(()=>ctx.assertYouthAdmin_('companion-session'),/rôle non autorisé/);
});

test('les raccourcis locaux sont sauvegardés et leurs coffres restent chiffrés',()=>{
  const archived=read('outils-compagnons.html');
  assert.match(archived,/data-vault="finance"/);
  assert.match(archived,/data-vault="locatif"/);
  assert.match(archived,/crypto\.subtle/);
  assert.match(read('src/Admin.html'),/Mes anciens raccourcis chiffrés/);
  assert.match(read('src/Admin.html'),/id="bureauModuleHub"[^>]*hidden/);
});

test('aucune ouverture du hub avant la réussite de la connexion Bureau principal',()=>{
  const admin=read('src/Admin.html');
  assert.match(admin,/renderDashboard\(data\);document\.getElementById\('bureauModuleHub'\)\.hidden=false/);
  assert.match(admin,/function lockSession\(\).*bureauModuleHub'\)\.hidden=true/);
  assert.match(admin,/function renderEmptyState\(\).*bureauModuleHub'\)\.hidden=true/);
  assert.match(read('src/Youth.html'),/id="youthSpace" hidden/);
});

test('le retour Accueil revient au portail général et évite la boucle de codes',()=>{
  const gs=read('src/Code.gs');
  assert.match(gs,/template\.homeUrl = UC_APP\.defaults\.landingPageUrl;/);
  assert.doesNotMatch(gs,/template\.homeUrl = UC_APP\.defaults\.landingPageUrl \+ \(page/);
  assert.match(read('src/Admin.html'),/href="<\?= homeUrl \?>"/);
  assert.match(read('src/Youth.html'),/href="<\?= homeUrl \?>"/);
});

test('les raccourcis PWA maintiennent les accès des deux Bureaux',()=>{
  const manifest=JSON.parse(read('site.webmanifest'));
  const urls=manifest.shortcuts.map(item=>item.url);
  assert.ok(urls.includes('./bureau.html'));
  assert.ok(urls.includes('./bureau-jeunes.html'));
  assert.equal(new Set(urls).size,urls.length);
});
