import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const read = file=>readFileSync(new URL('../src/'+file+'.html',import.meta.url),'utf8');
const html = read('Youth').replace(/<\?!= include\('([A-Za-z]+)'\); \?>/g,(_,name)=>read(name));
function page(t,rights=['import']){
  const requests=[],dashboards=[];
  let session=0;
  const dom=new JSDOM(html,{url:'https://example.test/',runScripts:'dangerously',beforeParse(win){
    win.HTMLElement.prototype.scrollIntoView=function(){};
    win.confirm=()=>true;
    win.google={script:{get run(){
      let success,failure;
      return {
        withSuccessHandler(fn){success=fn;return this;},
        withFailureHandler(fn){failure=fn;return this;},
        loginYouthBureau(){success({token:'TEST-'+(++session),rights,shared:false,actor:'Prénom privé'});},
        getYouthDashboardData(year,token){dashboards.push(token);success({year:Number(year||2026),calendar:[],events:[],eventTypes:['Cours']});},
        previewYouthEventsImport(token){requests.push({preview:true,token,success,failure});},
        importYouthEventsFromSheet(token){requests.push({preview:false,token,success,failure});},
        logoutAccess(){}
      };
    }}};
  }});
  t.after(()=>dom.window.close());
  const doc=dom.window.document;
  const byId=id=>doc.getElementById(id);
  const login=()=>{
    byId('youthPin').value='TEST';
    byId('youthAccessForm').dispatchEvent(new dom.window.Event('submit',{cancelable:true}));
  };
  return {dom,doc,byId,login,requests,dashboards,nav:doc.querySelector('[data-youth-screen="import"]')};
}

test('Import en masse — accueil et navigation ouvrent directement le bon écran et les deux onglets du tableau',t=>{
  const {byId,nav,login}=page(t,['events','import']);
  assert.ok(nav.hidden);
  login();
  assert.equal(nav.hidden,false);
  assert.equal(byId('youthImportShortcut').hidden,false);
  byId('youthEventTitle').value='Brouillon';
  byId('youthOpenImport').click();
  assert.equal(byId('youthImportPanel').hidden,false);
  assert.equal(byId('youthEventsScreen').hidden,true);
  assert.equal(byId('newYouthEvent').hidden,true);
  assert.equal(nav.getAttribute('aria-current'),'page');
  assert.equal(byId('youthEventTitle').value,'Brouillon');
  for(const [id,gid] of [['youthImportLink','1440531549'],['youthImportExamples','163075121']]){
    assert.equal(byId(id).href,'https://docs.google.com/spreadsheets/d/1I3XwVdrc0K7XXkCtvA9E3rzjnhXIBADkA-oXOF9_eTc/edit#gid='+gid);
    assert.equal(byId(id).target,'_blank');
  }
  nav.click();
  assert.equal(byId('youthImportPanel').hidden,false);
});

test('Import en masse — sans droit les raccourcis sont masqués et aucun appel ne part',t=>{
  const {byId,nav,login,requests}=page(t,['events']);
  login();
  assert.ok(nav.hidden&&byId('youthImportShortcut').hidden&&byId('youthEventsImport').hidden);
  nav.click();byId('youthOpenImport').click();
  byId('youthPreviewImport').click();byId('youthImportEvents').click();
  assert.ok(byId('youthImportPanel').hidden);
  assert.equal(requests.length,0);
});

test('Import en masse — contrôle sans création, lignes sûres, confirmation et actualisation après import',t=>{
  const {dom,byId,nav,login,requests,dashboards}=page(t);
  login();nav.click();
  byId('youthPreviewImport').click();byId('youthImportEvents').click();
  assert.equal(requests.length,1);
  assert.equal(requests[0].preview,true);
  assert.equal(requests[0].token,'TEST-1');
  const rows=['Prêt','Doublon','Déjà importé','Erreur'].map((status,i)=>({line:7+i,status,date:'01/02/2027',title:'<img src=x>',message:'Libellé privé'}));
  requests[0].success({imported:1,skipped:2,errors:1,message:'1 erreur',rows});
  assert.equal(dashboards.length,1);
  const list=byId('youthImportRows');
  assert.equal(list.children.length,4);
  assert.equal(byId('youthYear').value,'2026');
  assert.equal(list.querySelector('img'),null);
  for(const row of rows)assert.ok(list.textContent.includes(row.status));
  assert.match(list.textContent,/Ligne 10/);
  dom.window.confirm=()=>false;
  byId('youthImportEvents').click();
  assert.equal(requests.length,1);
  dom.window.confirm=()=>true;
  byId('youthImportEvents').click();byId('youthImportEvents').click();
  assert.equal(requests.length,2);
  assert.equal(requests[1].preview,false);
  requests[1].success({imported:1,errors:0,message:'Événement privé',rows:[{...rows[0],status:'Importé'}]});
  assert.match(list.textContent,/Importé/);
  assert.equal(byId('youthYear').value,'2027');
  assert.equal(dashboards.length,2);
  assert.equal(byId('youthImportPanel').hidden,false);
  byId('youthLogout').click();
  assert.equal(list.textContent,'');
  assert.equal(byId('youthImportNotice').textContent,'');
  assert.ok(nav.hidden&&byId('youthImportPanel').hidden);
});

test('Import en masse — anciens retours ignorés et nouvelle tentative possible après une erreur',t=>{
  const {byId,nav,login,requests,dashboards}=page(t);
  login();nav.click();byId('youthImportEvents').click();byId('youthLogout').click();
  login();nav.click();byId('youthPreviewImport').click();
  requests[0].success({imported:1,message:'Ancienne session',rows:[]});
  assert.equal(byId('youthImportNotice').textContent,'');
  assert.ok(byId('youthImportEvents').disabled);
  assert.equal(dashboards.length,2);
  requests[1].failure({message:'Tableau indisponible'});
  assert.equal(byId('youthImportEvents').disabled,false);
  assert.match(byId('youthImportNotice').textContent,/Tableau indisponible/);
  byId('youthPreviewImport').click();
  requests[2].failure({message:'SESSION_EXPIRED'});
  assert.equal(byId('youthLogin').hidden,false);
  assert.equal(byId('youthImportNotice').textContent,'');
  assert.ok(nav.hidden);
});

test('Un import sur plusieurs années conserve l’année sélectionnée, les résultats et le choix de l’année',t=>{
  const {byId,nav,login,requests}=page(t);
  login();nav.click();byId('youthImportEvents').click();
  const rows=['2027','2028'].map((year,i)=>({line:7+i,date:'02/01/'+year,status:'Importé',title:'Atelier'}));
  requests[0].success({imported:2,rows});
  assert.equal(byId('youthYear').value,'2026');
  assert.match(byId('youthImportRows').textContent,/2027.*2028/);
  assert.equal(byId('youthImportPanel').hidden,false);
});
