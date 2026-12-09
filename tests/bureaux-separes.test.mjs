import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('le suivi 1er en ville se trouve uniquement dans le Bureau des compagnons',()=>{
  const home=read('index.html'),companions=read('bureau.html'),youth=read('bureau-jeunes.html');
  assert.match(home,/id="bureaux"/);
  assert.match(home,/Bureau des compagnons/);
  assert.match(home,/Bureau des jeunes/);
  assert.match(home,/href="bureau-jeunes.html"/);
  assert.match(companions,/Bureau des compagnons/);
  assert.doesNotMatch(companions,/id="bureau-jeunes"/);
  assert.match(companions,/id="premier-en-ville"/);
  assert.doesNotMatch(companions,/id="youthCashEntry"/);
  assert.match(youth,/id="bureau-jeunes"/);
  assert.doesNotMatch(youth,/id="premier-en-ville"/);
  assert.match(youth,/\?page=jeunes/);
  assert.doesNotMatch(youth,/data-vault="finance"/);
  assert.doesNotMatch(youth,/data-vault="locatif"/);
  assert.doesNotMatch(youth,/page=admin/);
  assert.match(companions,/location\.replace\('bureau-jeunes\.html#bureau-jeunes'\)/);
  assert.match(youth,/location\.replace\('bureau\.html#premier-en-ville'\)/);
  assert.match(companions,/href="#premier-en-ville"/);
});

test('les codes des deux Bureaux ne sont pas interchangeables côté serveur',()=>{
  const code=read('src/Code.gs'),access=read('src/Access.gs');
  const fragment=(input,begin,end)=>{
    const start=input.indexOf(begin),finish=input.indexOf(end,start+begin.length);
    assert.ok(start>=0&&finish>start);
    return input.slice(start,finish);
  };
  const ctx=vm.createContext({
    clean_:v=>String(v||'').trim(),
    accessHash_:v=>'hashed:'+v,
    getSettings_:()=>({admin_pin:'secret-compagnons',jeunes_pin:'secret-jeunes'}),
    bureauTestHash_:()=>'',
    accessSession_:(token,role)=>{
      if(token==='companion-session'&&role==='bureau')return {role:'bureau',version:'hashed:secret-compagnons'};
      if(token==='youth-session'&&role==='youth')return {role:'youth',version:'hashed:secret-jeunes',shared:true};
      throw Error('SESSION_EXPIRED: rôle non autorisé');
    }
  });
  const a=fragment(code,'function assertAdmin_(pin) {','function getEventsForYear_(year)');
  const y=fragment(access,'function assertYouthAdmin_(token) {','function getYouthSessionInfo(token)');
  vm.runInContext(a+'\n'+y,ctx);
  assert.equal(ctx.assertAdmin_('companion-session').role,'bureau');
  assert.equal(ctx.assertYouthAdmin_('youth-session').role,'youth');
  assert.throws(()=>ctx.assertAdmin_('youth-session'),/rôle non autorisé/);
  assert.throws(()=>ctx.assertYouthAdmin_('companion-session'),/rôle non autorisé/);
});

test('un lien de caisse des jeunes antérieurement enregistré reste conservé mais non affiché dans le Bureau compagnon',()=>{
 const companions=read('bureau.html');
 assert.match(companions,/Lien historique de la caisse des jeunes conservé/);
 assert.match(companions,/<label hidden aria-hidden="true">Lien historique/);
 assert.match(companions,/data-id="jeunes"/);
});

test('accueil jeunes lisible sur téléphone et navigation préservée',()=>{
  const youth=read('bureau-jeunes.html');
  assert.match(youth,/\.bureau-jeunes-apps/);
  assert.match(read('bureau.html'),/\.premier-fallback/);
  assert.match(youth,/\.open-chrome/);
  assert.match(youth,/href="bureau.html"/);
  assert.match(youth,/href="installer.html"/);
  assert.match(read('installer.html'),/href="bureau-jeunes.html"/);
});

test('la PWA propose les deux bureaux comme raccourcis distincts',()=>{
  const manifest=JSON.parse(read('site.webmanifest'));
  const urls=manifest.shortcuts.map(item=>item.url);
  assert.ok(urls.includes('./bureau.html'));
  assert.ok(urls.includes('./bureau-jeunes.html'));
  assert.equal(new Set(urls).size,urls.length);
});

test('le retour Accueil de chaque Web App renvoie au bon bureau',()=>{
  const gs=read('src/Code.gs');
  assert.match(gs,/page === 'admin' \? 'bureau\.html'/);
  assert.match(gs,/page === 'jeunes' \? 'bureau-jeunes\.html'/);
  assert.match(read('src/Admin.html'),/href="<\?= homeUrl \?>"/);
  assert.match(read('src/Youth.html'),/href="<\?= homeUrl \?>"/);
});

test('le module 1er en ville conserve ses liens et sa protection propre',()=>{
  const companion=read('bureau.html'),young=read('bureau-jeunes.html'),base='https://docs.google.com/spreadsheets/d/1eRFlMc-1-urOFbI6gVQnCNLpaT0ZGv6higxf4rXAI9I/edit';
  assert.match(companion,/id="premierEnVilleEntry"/);
  assert.match(companion,/id="premierEnVilleChrome"/);
  assert.match(companion,/Accès réservé aux comptes autorisés/);
  assert.ok(companion.includes(base+'#gid=6400300'));
  assert.ok(companion.includes(base+'#gid=6400103'));
  assert.ok(companion.includes(base+'#gid=6400104'));
  for(const gid of ['6400300','6400103','6400104'])assert.ok(!young.includes('#gid='+gid));
  assert.doesNotMatch(young,/id="premierEnVilleEntry"/);
  const manifest=JSON.parse(read('site.webmanifest'));
  assert.match(manifest.shortcuts.find(x=>x.url==='./bureau.html').description,/1er en ville/);
  assert.doesNotMatch(manifest.shortcuts.find(x=>x.url==='./bureau-jeunes.html').description,/1er en ville/);
});
