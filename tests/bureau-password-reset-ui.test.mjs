import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM,VirtualConsole} from 'jsdom';

const src=new URL('../src/',import.meta.url);
const read=name=>readFileSync(new URL(name,src),'utf8');
const generic='Demande prise en compte. Si cette adresse correspond à un accès Bureau actif et qu’un envoi est possible, vous recevrez un lien de récupération. Vérifiez votre boîte de réception et vos courriers indésirables.';
function render(file){return read(file).replace(/<\?!= include\('([A-Za-z]+)'\); \?>/g,(_,name)=>read(name+'.html')).replaceAll('<?= appVersion ?>','LOCAL_TEST').replaceAll('<?= publicUrl ?>','https://script.google.com/macros/s/TEST/exec').replaceAll('<?= adminUrl ?>','https://script.google.com/macros/s/TEST/exec?page=admin').replaceAll('<?= youthUrl ?>','https://script.google.com/macros/s/TEST/exec?page=jeunes').replaceAll('<?= homeUrl ?>','https://example.test/');}
const pages=[
  {file:'Admin.html',loginForm:'accessForm',email:'adminEmail',password:'adminPin',login:'loginBureauWithPassword',lock:'lockSession'},
  {file:'Youth.html',loginForm:'youthAccessForm',email:'youthEmail',password:'youthPin',login:'loginYouthBureauWithPassword',lock:'youthLogout'}
];
function fixture(spec,options={}){
  const calls=[],queue=[],errors=[],virtual=new VirtualConsole();virtual.on('jsdomError',error=>errors.push(error));
  function response(method,args){
    if(options[method])return options[method](...args);
    if(method==='getBootstrapConfig')return {activeYear:2026,statuses:['Compagnon','Aspirant','Sociétaire'],cayennes:['Paris'],eventTypes:[],eventTemplates:[],urls:{}};
    if(method==='requestBureauPasswordReset')return {ok:true,message:generic,token:'PRIVATE_RESET_TOKEN',url:'https://example.test/#reset=PRIVATE_RESET_TOKEN',password:'PRIVATE_RESET_PASSWORD'};
    if(method==='loginBureauWithPassword')return {token:'ORDINARY-BUREAU-SESSION',personal:true,administrator:false,actor:'Camille Exemple',key:'MEM-ONE',modules:{},youthEnabled:true};
    if(method==='loginYouthBureauWithPassword')return {token:'ORDINARY-YOUTH-SESSION',shared:false,actor:'Camille Exemple',rights:[]};
    if(method==='getYouthDashboardData')return {year:2026,kpis:{},events:[],calendar:[],followUps:[],members:[],cayennes:['Paris'],eventTypes:[]};
    if(method==='logoutAccess')return {ok:true};
    throw Error('Unexpected API '+method);
  }
  const dom=new JSDOM(render(spec.file),{url:'https://preview.invalid/',runScripts:'dangerously',virtualConsole:virtual,beforeParse(window){
    window.HTMLElement.prototype.scrollIntoView=function(){};
    window.google={script:{get run(){let success=()=>{},failure=()=>{};const runner=new Proxy({}, {get(_,method){
      if(method==='withSuccessHandler')return callback=>{success=callback;return runner;};
      if(method==='withFailureHandler')return callback=>{failure=callback;return runner;};
      return (...args)=>{calls.push({method,args});queue.push({method,run(){let result;try{result=response(method,args);}catch(error){failure(error);return;}success(result);}});};
    }});return runner;}}};
  }});
  const doc=dom.window.document;
  const check=()=>assert.equal(errors.length,0,errors.map(error=>error.message).join('\n'));
  function flush(){while(queue.length)queue.shift().run();check();}
  function flushMethod(method){const index=queue.findIndex(item=>item.method===method);assert.ok(index>=0,'pending '+method);queue.splice(index,1)[0].run();check();}
  function fill(id,value){doc.getElementById(id).value=value;doc.getElementById(id).dispatchEvent(new dom.window.Event('input',{bubbles:true}));}
  function submit(id='bureauResetForm'){doc.getElementById(id).dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true}));check();}
  function open(email=''){fill(spec.email,email);doc.getElementById('bureauResetOpen').click();check();}
  flush();return {dom,doc,calls,queue,flush,flushMethod,fill,submit,open};
}
function assertNoSecrets(a){assert.doesNotMatch(a.doc.body.textContent,/PRIVATE_RESET_TOKEN|PRIVATE_RESET_PASSWORD|PRIVATE_ERROR_DETAIL/);assert.equal(Array.from(a.doc.querySelectorAll('input'),input=>input.value).some(value=>/PRIVATE_RESET_TOKEN|PRIVATE_RESET_PASSWORD|PRIVATE_ERROR_DETAIL/.test(value)),false);assert.equal(a.dom.window.localStorage.length,0);assert.equal(a.dom.window.sessionStorage.length,0);}
function assertClosed(a,spec){assert.equal(a.doc.getElementById('bureauResetPanel').hidden,true);assert.equal(a.doc.getElementById('bureauResetEmail').value,'');assert.equal(a.doc.getElementById('bureauResetNotice').hidden,true);assert.equal(a.doc.getElementById('bureauResetNotice').textContent,'');assert.equal(a.doc.getElementById('bureauResetSubmit').disabled,false);assert.equal(a.doc.getElementById('bureauResetEmail').disabled,false);assert.equal(a.doc.getElementById(spec.loginForm).hidden,false);assert.equal(a.doc.getElementById('bureauResetOpen').getAttribute('aria-expanded'),'false');}

for(const spec of pages){
  test(spec.file+' : récupération publique, préremplissage, validation et unique envoi explicite',()=>{
    const a=fixture(spec);assert.equal(a.doc.getElementById('bureauResetOpen').hidden,false);assert.match(a.doc.getElementById('bureauResetOpen').textContent,/Mot de passe oublié/);a.open(' camille@example.test ');
    assert.equal(a.doc.getElementById('bureauResetPanel').hidden,false);assert.equal(a.doc.getElementById('bureauResetEmail').value,'camille@example.test');assert.equal(a.doc.activeElement.id,'bureauResetEmail');assert.equal(a.doc.getElementById('bureauResetEmail').maxLength,200);assert.equal(a.doc.getElementById('bureauResetEmail').autocomplete,'email');assert.equal(a.doc.getElementById('bureauResetOpen').getAttribute('aria-expanded'),'true');
    assert.match(a.doc.getElementById('bureauResetHelp').textContent,/mot de passe Bureau personnel.*30 minutes.*une seule fois/);assert.match(a.doc.getElementById('bureauResetCodeHelp').textContent,/code commun.*pas encore été activé.*administrateur/);
    assert.equal(a.calls.some(call=>call.method==='requestBureauPasswordReset'),false);
    for(const email of ['', 'adresse-invalide', 'a'.repeat(201)+'@example.test']){a.fill('bureauResetEmail',email);a.submit();assert.equal(a.calls.some(call=>call.method==='requestBureauPasswordReset'),false);assert.match(a.doc.getElementById('bureauResetNotice').textContent,/adresse e-mail valide/);assert.equal(a.doc.getElementById('bureauResetNotice').getAttribute('role'),'alert');}
    a.fill('bureauResetEmail',' inconnu@example.test ');a.submit();a.submit();assert.equal(a.calls.filter(call=>call.method==='requestBureauPasswordReset').length,1);assert.deepEqual(a.calls.find(call=>call.method==='requestBureauPasswordReset').args,['inconnu@example.test']);assert.equal(a.doc.getElementById('bureauResetSubmit').disabled,true);assert.equal(a.doc.getElementById('bureauResetSubmit').getAttribute('aria-busy'),'true');assert.equal(a.doc.getElementById('bureauResetEmail').disabled,true);
    a.flush();assert.equal(a.doc.getElementById('bureauResetSubmit').disabled,false);assert.equal(a.doc.getElementById('bureauResetNotice').textContent,generic);assert.equal(a.doc.getElementById('bureauResetNotice').getAttribute('role'),'status');assert.equal(a.doc.getElementById('bureauResetNotice').getAttribute('aria-live'),'polite');
    assert.equal(a.calls.some(call=>/^(login|saveBureauAccessProfile|listBureauAccessProfiles|listMemberAccess)/.test(call.method)),false);assertNoSecrets(a);a.dom.window.close();
  });

  test(spec.file+' : réponse absente et erreur réseau restent neutres, sans révéler de secret ou l’existence du compte',()=>{
    let attempts=0;const a=fixture(spec,{requestBureauPasswordReset:()=>{if(attempts++===0)return undefined;throw Error('Adresse inconnue PRIVATE_ERROR_DETAIL');}});a.open('inconnu@example.test');a.submit();a.flush();assert.equal(a.doc.getElementById('bureauResetNotice').textContent,generic);assert.equal(a.doc.getElementById('bureauResetNotice').classList.contains('info'),true);
    a.submit();a.flush();assert.equal(a.doc.getElementById('bureauResetNotice').textContent,'La demande n’a pas pu être confirmée. Réessayez dans quelques instants.');assert.equal(a.doc.getElementById('bureauResetNotice').classList.contains('warning'),true);assert.equal(a.doc.getElementById('bureauResetEmail').disabled,false);assert.equal(a.doc.getElementById('bureauResetSubmit').disabled,false);assertNoSecrets(a);a.dom.window.close();
  });

  test(spec.file+' : fermer efface les données et un ancien retour ne remplace pas une nouvelle demande',()=>{
    const a=fixture(spec);a.open('premier@example.test');a.submit();a.doc.getElementById('bureauResetClose').click();assertClosed(a,spec);assert.equal(a.doc.activeElement.id,'bureauResetOpen');
    a.open('second@example.test');a.submit();a.flushMethod('requestBureauPasswordReset');assert.equal(a.doc.getElementById('bureauResetSubmit').disabled,true);assert.equal(a.doc.getElementById('bureauResetEmail').value,'second@example.test');assert.equal(a.doc.getElementById('bureauResetNotice').textContent,'Traitement de votre demande…');a.flushMethod('requestBureauPasswordReset');assert.equal(a.doc.getElementById('bureauResetNotice').textContent,generic);
    a.doc.getElementById('bureauResetClose').click();assertClosed(a,spec);assertNoSecrets(a);a.dom.window.close();
  });

  test(spec.file+' : verrouillage et connexion invalident les retours tardifs, sans connexion automatique ni changement de droits',()=>{
    const a=fixture(spec);a.open('camille@example.test');a.submit();a.doc.getElementById(spec.lock).click();a.flush();assertClosed(a,spec);assert.equal(a.calls.some(call=>call.method===spec.login),false);
    a.open('camille@example.test');a.submit();a.fill(spec.email,'camille@example.test');a.fill(spec.password,'Mot de passe local de test');a.submit(spec.loginForm);a.flushMethod(spec.login);a.flush();assertClosed(a,spec);assert.equal(a.doc.getElementById(spec.email).value,'');assert.equal(a.doc.getElementById(spec.password).value,'');
    const requested=a.calls.filter(call=>call.method==='requestBureauPasswordReset').length;a.doc.getElementById('bureauResetOpen').click();a.fill('bureauResetEmail','autre@example.test');a.submit();assert.equal(a.calls.filter(call=>call.method==='requestBureauPasswordReset').length,requested);assert.equal(a.doc.getElementById('bureauResetPanel').hidden,true);
    assert.equal(a.calls.some(call=>/saveBureauAccessProfile|sendBureauAccessInvitation|listBureauAccessProfiles|listMemberAccess/.test(call.method)),false);assertNoSecrets(a);a.dom.window.close();
  });
}
