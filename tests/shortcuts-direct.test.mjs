import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {webcrypto as crypto} from 'node:crypto';
import {JSDOM,VirtualConsole} from 'jsdom';
import vm from 'node:vm';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const src=read('outils-compagnons.html');
const direct=read('src/Code.gs').match(/webAppUrl:\s*'([^']+)'/)[1];

test('Les trois liens Bureau des anciens raccourcis et les deux rubriques sont des URL HTML directes',()=>{
 const dom=new JSDOM(src);
 const all=[...dom.window.document.links].map(a=>a.getAttribute('href'));
 assert.equal(all.filter(h=>h===direct+'?page=jeunes').length,2);
 assert.equal(all.filter(h=>h===direct+'?page=admin').length,2);
 assert.ok(!all.some(h=>/bureau(-jeunes)?\.html/.test(h)));
 const template={evaluate(){return this;},addMetaTag(){return this;},setTitle(){return this;},setXFrameOptionsMode(){return this;}};
 const app=vm.createContext({HtmlService:{createTemplateFromFile:name=>{assert.equal(name,'Admin');return template;},XFrameOptionsMode:{ALLOWALL:'all'}}});
 vm.runInContext(read('src/Code.gs'),app);
 for(const vue of ['integrations','agapes']){
   const href=direct+'?page=admin&vue='+vue;
   assert.ok(all.includes(href));
   app.doGet({parameter:Object.fromEntries(new URL(href).searchParams)});
   assert.equal(template.bureauInitialTab,vue);
 }
 for(const vue of ['registre','doublons','doublons-inconnu']){
   app.doGet({parameter:{page:'admin',vue}});
   assert.equal(template.bureauInitialTab,vue==='doublons-inconnu'?'':vue);
 }
 dom.window.close();
});

test('Le raccourci du Bureau des jeunes accepte une année de 2020 à 2100 sans modifier la vue ni les autres espaces',()=>{
 const app=vm.createContext({HtmlService:{
   createTemplateFromFile:name=>({name,evaluate(){return this;},addMetaTag(){return this;},setTitle(){return this;},setXFrameOptionsMode(){return this;}}),
   XFrameOptionsMode:{ALLOWALL:'all'}
 }});
 vm.runInContext(read('src/Code.gs'),app);
 const route=query=>app.doGet({parameter:Object.fromEntries(new URL(direct+'?'+query).searchParams)});
 for(const annee of ['2020','2027','2100']){
   const page=route('page=jeunes&annee='+annee);
   assert.equal(page.name,'Youth');
   assert.equal(page.youthInitialYear,annee);
   assert.equal(page.youthInitialTab,'');
 }
 const past=route('page=jeunes&vue=passes&annee=2027');
 assert.equal(past.youthInitialTab,'past');
 assert.equal(past.youthInitialYear,'2027');
 for(const annee of ['','2019','2101','02027','2027.0','2027abc','2027%22%3E','%202027','2027%0A']){
   assert.equal(route('page=jeunes&annee='+annee).youthInitialYear,'');
 }
 assert.equal(route('page=jeunes').youthInitialYear,'');
 for(const page of ['admin','public','activation-bureau','mot-de-passe-bureau']){
   assert.equal(route('page='+page+'&annee=2027').youthInitialYear,'');
 }
 assert.equal(app.doGet().youthInitialYear,'');
});

test('Le coffre affiche les liens finaux après ouverture sans réécrire les favoris ni détourner les applications personnelles',async t=>{
 const errors=[];
 const page=new JSDOM(src,{runScripts:'dangerously',url:'https://example.test/outils-compagnons.html',
   virtualConsole:new VirtualConsole().on('jsdomError',e=>errors.push(e.message)),
   beforeParse(w){
     Object.assign(w,{TextEncoder,TextDecoder});
     Object.defineProperty(w,'crypto',{value:crypto});
   }});
 t.after(()=>page.window.close());
 const w=page.window;
 const day=JSON.parse(src.match(/const dayDeployments=(\[[^\]]+\])/)[1].replaceAll("'",'"'));
 const base='https://script.google.com/macros/s/';
 const config={caisse:base+day[1]+'/exec?page=accueil',acces:base+day[1]+'/exec?page=acces',inventaire:base+'PERSONNEL/exec?vue=test'};
 const bytes=x=>Buffer.from(x).toString('base64');
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
 const secret='mot de passe de démonstration';
 const seed=await crypto.subtle.importKey('raw',Buffer.from(secret),'PBKDF2',false,['deriveKey']);
 const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},seed,{name:'AES-GCM',length:256},false,['encrypt']);
 const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,Buffer.from(JSON.stringify(config)));
 const original=JSON.stringify({salt:bytes(salt),iv:bytes(iv),data:bytes(data)});
 w.localStorage.setItem('uc-vault-v1-finance',original);
 const vault=w.document.querySelector('[data-vault="finance"]');
 const q=selector=>vault.querySelector(selector);
 q('.password').value=secret;
 q('.unlock').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
 for(let i=0;i<250&&!q('a.open');i++)await new Promise(r=>setTimeout(r,20));
 assert.deepEqual(errors,[]);
 const links=Array.from(vault.querySelectorAll('a.open'),link=>link.href);
 assert.ok(links.includes(base+day[0]+'/exec?page=caisse'));
 assert.ok(links.includes(base+day[0]+'/exec?page=acces'));
 assert.ok(links.includes(config.inventaire));
 assert.equal(w.localStorage.getItem('uc-vault-v1-finance'),original);
 q('.lock').click();
 assert.equal(q('a.open'),null);
});
