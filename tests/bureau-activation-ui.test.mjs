import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {JSDOM,VirtualConsole} from 'jsdom';

const root=new URL('../',import.meta.url),read=path=>readFileSync(new URL(path,root),'utf8');
const fakeToken='a'.repeat(64),fakePassword='Une phrase de test Bureau 2026';
function fixture(options={}){
  const calls=[],queue=[],history=[],errors=[];
  const html=read('src/BureauActivation.html').replace(/<\?!= include\('([A-Za-z]+)'\); \?>/g,(_,name)=>read('src/'+name+'.html'))
    .replaceAll('<?= adminUrl ?>','https://script.google.com/macros/s/TEST/exec?page=admin').replaceAll('<?= youthUrl ?>','https://script.google.com/macros/s/TEST/exec?page=jeunes')
    .replaceAll('<?= homeUrl ?>','https://example.test/').replaceAll('<?= appVersion ?>','2026.12.16.4').replaceAll('<?= bureauCredentialFlow ?>',options.reset?'reset':'activation');
  const virtual=new VirtualConsole();virtual.on('jsdomError',error=>errors.push(error));
  const dom=new JSDOM(html,{url:'https://script.google.com/activation-test',runScripts:'dangerously',virtualConsole:virtual,beforeParse(window){
    window.google={script:{url:{getLocation(callback){callback({hash:options.fragment===undefined?(options.reset?'reset=':'invite=')+fakeToken:options.fragment});}},history:{replace(...args){history.push(args);}},get run(){
      let success=()=>{},failure=()=>{};const runner=new Proxy({}, {get(_,method){
        if(method==='withSuccessHandler')return callback=>{success=callback;return runner;};
        if(method==='withFailureHandler')return callback=>{failure=callback;return runner;};
        return(...args)=>{calls.push({method,args});queue.push(()=>{try{
          const result=options[method]?options[method](...args):['getBureauInvitationInfo','getBureauPasswordResetInfo'].includes(method)?{ok:true,prenom:'Camille',emailHint:'c***@example.test',expiresAt:'2026-12-17T17:00:00Z',bureauEnabled:true,youthEnabled:true}:{ok:true,message:'Accès activé.',bureauEnabled:true,youthEnabled:false};
          success(result);
        }catch(error){failure(error);}});};
      }});return runner;
    }}};
  }});
  const doc=dom.window.document;
  function flush(){while(queue.length)queue.shift()();assert.equal(errors.length,0,errors.map(e=>e.message).join('\n'));}
  function fill(password=fakePassword,confirmation=password){doc.getElementById('bureauActivationEmail').value='camille@example.test';doc.getElementById('bureauActivationPassword').value=password;doc.getElementById('bureauActivationConfirmation').value=confirmation;}
  function submit(){doc.getElementById('bureauActivationForm').dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true}));}
  return {dom,doc,calls,queue,history,flush,fill,submit};
}

test('sans invitation ou fragment malformé, aucune requête ni création',()=>{
  for(const fragment of ['', 'invite=short', 'invite='+fakeToken+'&invite='+fakeToken, 'invite='+fakeToken+'0']){
    const f=fixture({fragment});f.flush();assert.equal(f.calls.length,0);assert.equal(f.doc.getElementById('bureauActivationForm').hidden,true);assert.match(f.doc.getElementById('bureauActivationStatus').textContent,/lien complet/);assert.equal(f.history[0][2],'');f.dom.window.close();
  }
});

test('la lecture seule valide le lien sans activer et retire le fragment de l’historique',()=>{
  const f=fixture();f.flush();assert.equal(f.calls.length,1);assert.equal(f.calls[0].method,'getBureauInvitationInfo');assert.equal(f.calls[0].args[0],fakeToken);
  assert.equal(f.doc.getElementById('bureauActivationForm').hidden,false);assert.match(f.doc.getElementById('bureauActivationRights').textContent,/Bureau principal et Bureau des jeunes/);
  assert.equal(f.doc.body.textContent.includes(fakeToken),false);assert.equal(f.doc.querySelector('input[value="'+fakeToken+'"]'),null);
  assert.equal(f.dom.window.localStorage.length,0);assert.equal(f.dom.window.sessionStorage.length,0);assert.deepEqual(JSON.parse(JSON.stringify(f.history)),[[{},{page:'activation-bureau'},'']]);
  assert.equal(f.doc.querySelector('meta[name=referrer]').content,'no-referrer');assert.equal(f.doc.querySelectorAll('script[src]').length,0);f.dom.window.close();
});

test('mot de passe trop court ou confirmation différente : aucun appel d’activation',()=>{
  const f=fixture();f.flush();f.fill('court');f.submit();assert.match(f.doc.getElementById('bureauActivationStatus').textContent,/15 à 128/);
  f.fill(fakePassword,'Une autre phrase de confirmation');f.submit();assert.match(f.doc.getElementById('bureauActivationStatus').textContent,/ne correspondent pas/);
  assert.equal(f.calls.length,1);f.dom.window.close();
});

test('activation volontaire unique, nettoyage des champs et liens limités aux Bureaux autorisés',()=>{
  const f=fixture({completeBureauInvitation:()=>({ok:true,message:'Accès activé.',bureauEnabled:false,youthEnabled:true,adminUrl:'https://untrusted.invalid/secret',youthUrl:'https://untrusted.invalid/secret'})});
  f.flush();f.fill();f.submit();f.submit();assert.equal(f.calls.filter(c=>c.method==='completeBureauInvitation').length,1);assert.equal(f.doc.getElementById('bureauActivationSubmit').disabled,true);
  assert.deepEqual(f.calls[1].args,[fakeToken,'camille@example.test',fakePassword,fakePassword]);f.flush();
  assert.equal(f.doc.getElementById('bureauActivationForm').hidden,true);assert.equal(f.doc.getElementById('bureauActivationSuccess').hidden,false);
  for(const id of ['bureauActivationPassword','bureauActivationConfirmation','bureauActivationEmail'])assert.equal(f.doc.getElementById(id).value,'');
  assert.equal(f.doc.body.textContent.includes(fakePassword),false);assert.equal(f.doc.getElementById('bureauActivationMainLink').hidden,true);assert.equal(f.doc.getElementById('bureauActivationYouthLink').hidden,false);
  assert.equal(f.doc.getElementById('bureauActivationYouthLink').href,'https://script.google.com/macros/s/TEST/exec?page=jeunes');
  f.submit();assert.equal(f.calls.length,2);f.dom.window.close();
});

test('invitation expirée ou révoquée : formulaire fermé, aucune auto-inscription',()=>{
  const f=fixture({getBureauInvitationInfo:()=>{throw Error('Invitation invalide ou expirée.');}});f.flush();
  assert.equal(f.doc.getElementById('bureauActivationForm').hidden,true);assert.equal(f.doc.getElementById('bureauActivationSupport').hidden,false);assert.match(f.doc.getElementById('bureauActivationStatus').textContent,/expirée/);f.fill();f.submit();assert.equal(f.calls.length,1);f.dom.window.close();
});

test('échec de création et réponse tardive ne conservent ni mot de passe ni accès affiché',()=>{
  const f=fixture({completeBureauInvitation:()=>{throw Error('Les droits ont changé. Demandez une nouvelle invitation.');}});f.flush();f.fill();f.doc.getElementById('bureauActivationShowPassword').click();assert.equal(f.doc.getElementById('bureauActivationPassword').type,'text');f.submit();f.flush();
  assert.equal(f.doc.getElementById('bureauActivationPassword').value,'');assert.equal(f.doc.getElementById('bureauActivationPassword').type,'password');assert.equal(f.doc.getElementById('bureauActivationSuccess').hidden,true);assert.equal(f.doc.getElementById('bureauActivationSubmit').disabled,false);f.dom.window.close();
  const late=fixture();late.flush();late.fill();late.submit();late.dom.window.dispatchEvent(new late.dom.window.Event('pagehide'));late.flush();assert.equal(late.doc.getElementById('bureauActivationSuccess').hidden,true);assert.equal(late.doc.getElementById('bureauActivationPassword').value,'');late.dom.window.close();
});

test('la route publique sert seulement le formulaire, sans copier un token dans le HTML serveur',()=>{
  let templateName,template,title;
  const output={addMetaTag(){return this;},setTitle(value){title=value;return this;},setXFrameOptionsMode(){return this;}};
  const context=vm.createContext({HtmlService:{createTemplateFromFile(name){templateName=name;template={evaluate(){return output;}};return template;},XFrameOptionsMode:{ALLOWALL:'all'}}});
  vm.runInContext(read('src/Code.gs'),context);
  context.doGet({parameter:{page:'admin',vue:'acces'}});
  assert.equal(templateName,'Admin');assert.equal(template.bureauInitialTab,'access-admin');
  context.doGet({parameter:{page:'admin',vue:fakeToken}});
  assert.equal(template.bureauInitialTab,'');assert.equal(Object.values(template).includes(fakeToken),false);
  context.doGet({parameter:{page:'activation-bureau',invite:fakeToken}});
  assert.equal(templateName,'BureauActivation');assert.match(title,/Créer mon accès Bureau/);assert.equal(Object.values(template).includes(fakeToken),false);assert.match(template.appVersion,/^\d{4}\.\d{2}\.\d{2}\.\d+$/);assert.equal(template.appVersion,vm.runInContext('UC_APP.version',context));assert.equal(template.bureauCredentialFlow,'activation');
  context.doGet({parameter:{page:'mot-de-passe-bureau',reset:fakeToken}});assert.equal(templateName,'BureauActivation');assert.match(title,/Réinitialiser mon mot de passe Bureau/);assert.equal(template.bureauCredentialFlow,'reset');assert.equal(Object.values(template).includes(fakeToken),false);
});

test('réinitialisation : lecture et soumission utilisent seulement les endpoints de récupération',()=>{
  const f=fixture({reset:true,completeBureauPasswordReset:()=>({ok:true,message:'Mot de passe remplacé.',bureauEnabled:true,youthEnabled:false})});f.flush();
  assert.deepEqual(f.calls.map(c=>c.method),['getBureauPasswordResetInfo']);assert.match(f.doc.getElementById('bureauActivationTitle').textContent,/Réinitialiser/);
  assert.equal(f.history[0][1].page,'mot-de-passe-bureau');assert.equal(f.history[0][2],'');assert.match(f.doc.getElementById('bureauActivationIntro').textContent,/droits restent inchangés/);
  f.fill();f.submit();f.submit();f.flush();assert.deepEqual(f.calls.map(c=>c.method),['getBureauPasswordResetInfo','completeBureauPasswordReset']);
  assert.deepEqual(f.calls[1].args,[fakeToken,'camille@example.test',fakePassword,fakePassword]);assert.equal(f.doc.getElementById('bureauActivationPassword').value,'');
  assert.match(f.doc.getElementById('bureauActivationTitle').textContent,/réinitialisé/);assert.equal(f.doc.getElementById('bureauActivationSuccess').hidden,false);assert.equal(f.doc.getElementById('bureauActivationYouthLink').hidden,true);
  assert.equal(f.dom.window.localStorage.length,0);assert.equal(f.dom.window.sessionStorage.length,0);assert.equal(f.doc.body.textContent.includes(fakeToken),false);f.dom.window.close();
});

test('les liens invitation et récupération ne sont pas interchangeables dans le formulaire',()=>{
  for(const options of [{reset:true,fragment:'invite='+fakeToken},{reset:false,fragment:'reset='+fakeToken},{reset:true,fragment:'reset='+fakeToken+'&reset='+fakeToken}]){
    const f=fixture(options);f.flush();assert.equal(f.calls.length,0);assert.equal(f.doc.getElementById('bureauActivationForm').hidden,true);f.dom.window.close();
  }
});

test('récupération expirée : retour à la demande de lien, sans création d’accès ni connexion',()=>{
  const f=fixture({reset:true,getBureauPasswordResetInfo:()=>{throw Error('Lien de réinitialisation invalide ou expiré.');}});f.flush();
  assert.equal(f.doc.getElementById('bureauActivationForm').hidden,true);assert.match(f.doc.getElementById('bureauActivationSupport').textContent,/Mot de passe oublié/);assert.equal(f.doc.getElementById('bureauResetLoginLinks').hidden,false);
  f.fill();f.submit();assert.equal(f.calls.length,1);f.dom.window.close();
});

test('un échec ou une réponse tardive de réinitialisation ne conserve pas le nouveau mot de passe',()=>{
  const f=fixture({reset:true,completeBureauPasswordReset:()=>{throw Error('Les droits ont changé.');}});f.flush();f.fill();f.submit();f.flush();
  assert.equal(f.doc.getElementById('bureauActivationPassword').value,'');assert.equal(f.doc.getElementById('bureauActivationSuccess').hidden,true);assert.equal(f.doc.getElementById('bureauActivationSubmit').disabled,false);f.dom.window.close();
  const late=fixture({reset:true});late.flush();late.fill();late.submit();late.dom.window.dispatchEvent(new late.dom.window.Event('pagehide'));late.flush();assert.equal(late.doc.getElementById('bureauActivationSuccess').hidden,true);assert.equal(late.doc.getElementById('bureauActivationPassword').value,'');late.dom.window.close();
});
