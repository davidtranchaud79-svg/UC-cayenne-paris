import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM, VirtualConsole} from 'jsdom';

const read = name=>readFileSync(new URL('../src/'+name+'.html',import.meta.url),'utf8');
const page=read('Admin').replace(/<\?!= include\('([A-Za-z]+)'\); \?>/g,(_,name)=>read(name));
const person={id:'M-1',nom:'Martin',prenom:'Éloïse',actif:true,statut:'Aspirant',situation:'Actif',jeune:true,suiviJeune:true,
  secteur:'Métiers de bouche',cayenne:'Paris',email:'exemple@example.test',revision:'v1',issues:[]};
const moved={id:'M-2',nom:'Durand',prenom:'Maxime',actif:false,statut:'Compagnon',situation:'Mutation à dater',suiviJeune:true,
  revision:'v2',issues:['Date à vérifier <img src=x>']};
const pending={...person,id:'M-3',nom:'Bernard',prenom:'Léon',statut:'Visiteur',actif:false,jeune:false,situation:'À confirmer'};
const history=[{id:'H-1',memberId:person.id,nom:person.nom,prenom:person.prenom,date:'2026-03-05',type:'Admission',
  canUndo:true,canRetry:true,results:[{label:'1er en ville',ok:false,message:'Contrôle demandé'}]}];

function fixture(t,opts={}){
  const login={token:'TEST',personal:true,administrator:true,actor:'Bureau',modules:{},...opts.login};
  const data={drafts:opts.drafts,members:opts.members||[person,moved,pending],history:opts.history||history,canWrite:opts.canWrite!==false,
    canMerge:opts.canMerge,mergeAvailable:opts.mergeAvailable,checkedAt:'2026-03-05T05:10:00Z',focusId:opts.focusId};
  const calls=[],queue=[],errors=[];
  const virtualConsole=new VirtualConsole();
  virtualConsole.on('jsdomError',e=>errors.push(e.message));
  const html=page.replace('<?= bureauInitialTab ?>',opts.initial??'registre').replace('<?= registryState ?>','ready');
  const dom=new JSDOM(html,{url:'https://test.invalid/',runScripts:'dangerously',virtualConsole,beforeParse(w){
    w.HTMLElement.prototype.scrollIntoView=()=>{};
    w.google={script:{get run(){
      let ok=()=>{},fail=()=>{};
      const api=new Proxy({},{get(_,method){
        if(method==='withSuccessHandler')return callback=>{ok=callback;return api;};
        if(method==='withFailureHandler')return callback=>{fail=callback;return api;};
        return (...args)=>{
          calls.push([method,...structuredClone(args)]);
          queue.push({method,run(){
            const results={
              loginBureau:login,getBootstrapConfig:{activeYear:2026,eventTypes:[],eventTemplates:[],statuses:[],cayennes:[],urls:{}},
              getDashboardData:{year:2026,kpis:{},events:[],calendar:[],members:opts.dashboardMembers||[],monthly:[],causes:[]},
              listMemberAccess:[],getBureauCredentialSecurityStatus:{codes:{}},logoutAccess:{},
              getBureauDirectory:{rows:opts.directoryRows||[]},
              getMemberRegistry:data,
              previewRegistryMovement:{summary:opts.summary||'Vérifiez <script> la saisie',impacts:opts.impacts||['1er en ville','Présences'],
                confirmation:'SIMULATION',warnings:['Alerte <img>'],blocked:opts.blocked,publication:opts.publication,annualTargets:opts.annualTargets,relink:opts.relink},
              applyRegistryMovement:{message:'Une liste à contrôler',partial:true}
            };
            assert.ok(Object.hasOwn(results,method),'API inconnue '+String(method));
            if(opts.fail===method)fail(new Error(opts.error||'SESSION_EXPIRED'));
            else ok(structuredClone(results[method]));
          }});
        };
      }});
      return api;
    }}};
  }});
  t.after(()=>{dom.window.close();assert.deepEqual(errors,[]);});
  const doc=dom.window.document;
  const q=selector=>doc.querySelector(selector);
  function flush(stop){while(queue.length&&queue[0].method!==stop)queue.shift().run();}
  function fill(selector,value){
    const field=q(selector);
    field.value=value;
    field.dispatchEvent(new dom.window.Event(field.tagName==='SELECT'?'change':'input',{bubbles:true}));
  }
  function click(selector){assert.ok(q(selector),selector);q(selector).click();}
  const requests=method=>calls.filter(row=>row[0]===method);
  flush();
  fill('#adminPin','EXEMPLE');
  q('#accessForm').dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true}));
  flush(opts.stop);
  return {q,click,fill,flush,requests};
}

test('Registre · lien direct, recherche, 1er en ville, archives et historique bornés à la session',t=>{
  const {q,click,fill,requests,flush}=fixture(t);
  assert.equal(q('.screen.active').id,'screen-registre');
  assert.equal(q('#registryNew').hidden,false);
  assert.equal(q('#refreshDashboard').hidden,true);
  assert.equal(requests('getMemberRegistry').length,1);
  click('[data-filter=young]');
  assert.equal(q('#registryCount').textContent,'3 fiches');
  assert.match(q('#registryYoungSummary').textContent,/3 dossiers liés · 0 à relier.*1 en suivi, 1 à confirmer et 1 ancien dossier/);
  fill('#registrySearch','eloi');
  assert.match(q('#registryList').textContent,/Éloïse/);
  fill('#registrySearch','');
  click('[data-filter=archive]');
  click('[data-member="M-2"]');
  assert.match(q('#registryPanel').textContent,/Dossier conservé/);
  assert.equal(q('#registryPanel img'),null);
  click('[data-operation="Mutation"]');
  assert.equal(q('#registryField-date').value,'');
  fill('#registryField-date','2026-01-02');
  fill('#registryField-destination','Nice');
  click('#registryPreview');flush();
  const [,payload]=requests('previewRegistryMovement')[0];
  assert.equal(payload.destination,'Nice');
  assert.equal(payload.revision,'v2');
  assert.equal(q('#registryPanel img, #registryPanel script'),null);
  click('#lockSession');flush();
  assert.doesNotMatch(q('#screen-registre').textContent,/Éloïse|Durand|Nice/);
  assert.equal(q('#registryPanel').textContent,'');
  assert.equal(requests('applyRegistryMovement').length,0);
});

test('Registre · aucun accès hors habilitation, écriture personnelle uniquement',t=>{
  const limited=fixture(t,{login:{administrator:false,modules:{contacts:'read',mouvements:'open',premier_en_ville:'open'}}});
  assert.equal(limited.q('#hubRegistry').hidden,true);
  assert.equal(limited.q('.screen.active').id,'screen-applications');
  assert.equal(limited.requests('getMemberRegistry').length,0);
  for(const opts of [{login:{personal:false}},{login:{test:true}}]){
    const a=fixture(t,opts);
    assert.equal(a.q('#hubRegistry').hidden,true);
    assert.equal(a.q('#registryNew').hidden,true);
    a.click('#registryNew');
    assert.equal(a.q('#registryForm'),null);
    assert.equal(a.requests('getMemberRegistry').length,0);
    a.click('#registryLogin');a.flush();
    assert.equal(a.q('#accessPanel').hidden,false);
  }
  const viewer=fixture(t,{canWrite:false});
  viewer.click('[data-member="M-1"]');
  assert.equal(viewer.q('[data-operation]'),null);
});

test('Registre · admission, secteur des jeunes, vérification sans écriture et confirmation unique',t=>{
  const {q,click,fill,requests,flush}=fixture(t,{initial:''});
  click('#hubRegistry');flush();
  click('#registryNew');
  fill('#registryField-prenom','Camille');
  fill('#registryField-nom','Dupré');
  fill('#registryField-statut','Sociétaire');
  assert.equal(q('#registryField-secteur').required,true);
  click('#registryPreview');flush();
  assert.equal(requests('previewRegistryMovement').length,0);
  fill('#registryField-secteur','Bâtiment');
  click('#registryPreview');flush();
  const [,payload,token]=requests('previewRegistryMovement')[0];
  assert.equal(token,'TEST');
  assert.equal(payload.type,'Admission');
  assert.deepEqual(payload.changes,{prenom:'Camille',nom:'Dupré',statut:'Sociétaire',secteur:'Bâtiment'});
  assert.equal(Object.hasOwn(payload,'id'),false);
  assert.equal(requests('applyRegistryMovement').length,0);
  assert.match(q('#registryPanel').textContent,/1er en ville/);
  click('#registryConfirm');click('#registryConfirm');
  assert.deepEqual(requests('applyRegistryMovement'),[['applyRegistryMovement',{...payload,confirmation:'SIMULATION'},token]]);
  flush();
  assert.equal(requests('getMemberRegistry').length,2);
  assert.match(q('#registryNotice').textContent,/Une liste à contrôler/);
  assert.equal(q('[data-filter=history]').getAttribute('aria-pressed'),'true');
});

test('Registre · vérifier un dossier incertain, bloquer une validation et préserver les champs saisis',t=>{
  const {q,click,requests,flush}=fixture(t,{blocked:true});
  click('[data-filter=issues]');click('[data-member="M-3"]');
  assert.equal(q('[data-operation="Synchronisation"]'),null);
  click('[data-operation="Confirmation"]');
  assert.equal(q('#registryField-secteur').value,'Métiers de bouche');
  click('#registryPreview');flush();
  assert.deepEqual(requests('previewRegistryMovement')[0][1].changes,{statut:'Visiteur',secteur:'Métiers de bouche'});
  assert.equal(q('#registryConfirm'),null);
  assert.match(q('#registryPanel').textContent,/À confirmer/);
  click('#registryBack');
  assert.equal(q('#registryField-statut').value,'Visiteur');
  assert.equal(requests('applyRegistryMovement').length,0);
});

test('Registre · changement de coordonnées minimal, relance et annulation liées au mouvement',t=>{
  const {click,fill,requests,flush}=fixture(t);
  click('[data-member="M-1"]');click('[data-operation="Coordonnées"]');
  fill('#registryField-telephone','0100000000');
  click('#registryPreview');flush();
  assert.deepEqual(requests('previewRegistryMovement')[0][1].changes,{telephone:'0100000000'});
  click('#registryBack');click('#registryBack');
  click('[data-operation="Relance"]');click('#registryPreview');flush();
  assert.equal(requests('previewRegistryMovement')[1][1].eventId,'H-1');
  click('#registryBack');click('#registryBack');
  click('[data-operation="Annulation"]');click('#registryPreview');flush();
  assert.equal(requests('previewRegistryMovement').length,2);
  fill('#registryField-reason','Erreur de fiche');
  click('#registryPreview');flush();
  assert.equal(requests('previewRegistryMovement')[2][1].eventId,'H-1');
  assert.equal(requests('applyRegistryMovement').length,0);
});

test('Registre · réponses tardives écartées après verrouillage et expiration',t=>{
  const a=fixture(t,{stop:'getMemberRegistry'});
  a.click('#lockSession');a.flush();
  assert.doesNotMatch(a.q('#screen-registre').textContent,/Éloïse/);
  const b=fixture(t,{fail:'previewRegistryMovement'});
  b.click('[data-member="M-1"]');b.click('[data-operation="Synchronisation"]');b.click('#registryPreview');b.flush();
  assert.equal(b.q('#accessPanel').hidden,false);
  assert.doesNotMatch(b.q('#screen-registre').textContent,/Éloïse/);
});

test('Registre · dossier sans lien, homonyme et changement de rang vers le 1er en ville',t=>{
  const members=[{...person,ambiguous:true},{...pending,actif:true,situation:'Actif',jeune:true,suiviJeune:false},
    {...moved,situation:'Actif',actif:true,secteur:'',suiviJeune:false}];
  const {q,click,fill,requests,flush}=fixture(t,{members});
  click('[data-filter=young]');
  assert.match(q('#registryYoungSummary').textContent,/1 dossier lié · 1 à relier/);
  assert.match(q('[data-member="M-3"]').textContent,/À relier/);
  click('[data-member="M-1"]');
  assert.match(q('#registryPanel').textContent,/Plusieurs identités/);
  assert.equal(q('[data-operation]'),null);
  click('#registryBack');click('[data-filter=active]');click('[data-member="M-2"]');
  click('[data-operation="Changement de rang"]');
  fill('#registryField-statut','Aspirant');
  assert.equal(q('#registryField-secteur').required,true);
  click('#registryPreview');
  assert.equal(requests('previewRegistryMovement').length,0);
  fill('#registryField-secteur','Métiers de bouche');
  click('#registryPreview');flush();
  assert.deepEqual(requests('previewRegistryMovement')[0][1].changes,{statut:'Aspirant',secteur:'Métiers de bouche'});
});

test('Registre · profil consultation seule par lien direct, même si le serveur annonce une écriture',t=>{
  const {q,click,requests,flush}=fixture(t,{login:{administrator:false,modules:{registre:'read'}}});
  assert.equal(q('.screen.active').id,'screen-registre');
  assert.equal(q('#hubRegistry').hidden,false);
  assert.equal(q('[data-screen="access-admin"]').hidden,true);
  assert.equal(q('#registryNew').hidden,true);
  assert.match(q('#registrySummary').textContent,/Consultation seule/);
  click('#registryNew');assert.equal(q('#registryForm'),null);
  click('[data-filter=young]');click('[data-member="M-1"]');
  assert.match(q('#registryPanel').textContent,/Éloïse/);
  assert.equal(q('[data-operation]'),null);
  click('#registryBack');click('[data-filter=history]');
  assert.equal(q('[data-operation]'),null);
  click('[data-screen="access-admin"]');flush();
  assert.equal(q('.screen.active').id,'screen-registre');
  for(const name of ['getDashboardData','listMemberAccess','listBureauAccessProfiles','previewRegistryMovement','applyRegistryMovement'])assert.equal(requests(name).length,0,name);
  click('[data-screen="applications"]');flush();
  assert.doesNotMatch(q('#screen-registre').textContent,/Éloïse|Durand/);
});

test('Registre · un gestionnaire peut saisir un mouvement depuis sa carte sans administrer les accès',t=>{
  const {q,click,fill,requests,flush}=fixture(t,{initial:'',login:{administrator:false,modules:{registre:'manage'}}});
  assert.equal(q('#hubRegistry').hidden,false);
  assert.equal(q('[data-screen="access-admin"]').hidden,true);
  assert.equal(requests('getMemberRegistry').length,0);
  click('#hubRegistry');flush();
  assert.equal(q('.screen.active').id,'screen-registre');
  assert.equal(q('#registryNew').hidden,false);
  click('#registryNew');assert.ok(q('#registryField-email'));click('#registryBack');
  click('[data-member="M-1"]');
  assert.equal(q('[data-operation="Coordonnées"]').textContent,'Modifier les coordonnées');
  click('[data-operation="Coordonnées"]');
  assert.equal(q('#registryField-email').value,person.email);
  assert.match(q('#registryPanel').textContent,/récupérer son compte/);
  assert.equal(q('#registryField-statut, #registryField-nom, #registryField-prenom'),null);
  fill('#registryField-email','  autre@example.test  ');
  fill('#registryField-telephone','0100000000');click('#registryPreview');flush();
  const [,payload]=requests('previewRegistryMovement')[0];
  assert.deepEqual(payload.changes,{email:'autre@example.test',telephone:'0100000000'});
  assert.match(q('#registryPanel').textContent,/exemple@example.test → autre@example.test/);
  assert.equal(requests('applyRegistryMovement').length,0);
  click('#registryConfirm');flush();
  assert.equal(requests('applyRegistryMovement').length,1);
  assert.equal(requests('getMemberRegistry').length,2);
  for(const name of ['getDashboardData','listMemberAccess','listBureauAccessProfiles'])assert.equal(requests(name).length,0,name);
});

test('Registre · gérer les huit coordonnées sur une fiche protégée et conserver la saisie après retour',t=>{
  const {q,click,fill,requests,flush}=fixture(t,{login:{administrator:false,modules:{registre:'manage'}},
    members:[{...person,protectedEmail:true}]});
  click('[data-member="M-1"]');click('[data-operation="Coordonnées"]');
  assert.match(q('#registryPanel').textContent,/adresse de récupération du Bureau reste inchangée/);
  click('#registryPreview');
  assert.equal(requests('previewRegistryMovement').length,0);
  fill('#registryField-email','erreur');
  click('#registryPreview');assert.equal(requests('previewRegistryMovement').length,0);
  const changes={email:'contact@example.test',telephone:'0100000001',adresse:'<img src=x>',cp:'01234',ville:'Lyon',
    metier:'Menuisier',secteur:'Bâtiment',province:'Ma province'};
  for(const [field,value] of Object.entries(changes))fill('#registryField-'+field,value);
  click('#registryPreview');flush();
  const [,payload]=requests('previewRegistryMovement')[0];
  assert.equal(payload.type,'Coordonnées');assert.deepEqual(payload.changes,changes);
  assert.match(q('#registryPanel').textContent,/exemple@example.test → contact@example.test/);
  assert.match(q('#registryPanel').textContent,/adresse de récupération du Bureau reste inchangée/);
  assert.equal(q('#registryPanel img, #registryPanel script'),null);
  click('#registryBack');
  for(const [field,value] of Object.entries(changes))assert.equal(q('#registryField-'+field).value,value);
  fill('#registryField-email','');click('#registryPreview');flush();
  assert.match(q('#registryPanel').textContent,/exemple@example.test → Effacer l’adresse/);
  assert.deepEqual(requests('previewRegistryMovement')[1][1].changes,{...changes,email:''});
  click('#lockSession');flush();
  assert.doesNotMatch(q('#screen-registre').textContent,/exemple@example.test|contact@example.test|Ma province/);
  assert.equal(requests('applyRegistryMovement').length,0);
});

test('Registre · une adresse importée incomplète ne bloque pas une autre correction',t=>{
  const {q,click,fill,requests,flush}=fixture(t,{login:{administrator:false,modules:{registre:'manage'}},
    members:[{...person,email:'incomplet@'}]});
  click('[data-member="M-1"]');click('[data-operation="Coordonnées"]');
  fill('#registryField-telephone','0100000000');click('#registryPreview');flush();
  assert.deepEqual(requests('previewRegistryMovement')[0][1].changes,{telephone:'0100000000'});
  click('#registryBack');fill('#registryField-email','autre@');click('#registryPreview');flush();
  assert.equal(requests('previewRegistryMovement').length,1);
  assert.equal(q('#registryField-email').validity.typeMismatch,true);
});

test('Registre · un gestionnaire peut corriger une fiche en attente, en mutation ou archivée sans changer sa situation',t=>{
  const members=[pending,moved,{...person,id:'M-4',actif:false,situation:'Démission'},
    {...person,id:'M-5',actif:false,situation:'Décès'},{...person,id:'M-6',ambiguous:true}];
  const {q,click,fill,requests,flush}=fixture(t,{login:{administrator:false,modules:{registre:'manage'}},members,blocked:true});
  for(const m of members){
    click('[data-member="'+m.id+'"]');
    if(m.ambiguous){assert.equal(q('[data-operation="Coordonnées"]'),null);continue;}
    click('[data-operation="Coordonnées"]');
    assert.equal(q('#registryField-statut, #registryField-destination'),null);
    fill('#registryField-email','autre@example.test');click('#registryPreview');flush();
    const [,payload]=requests('previewRegistryMovement').at(-1);
    assert.equal(payload.id,m.id);assert.equal(payload.type,'Coordonnées');
    assert.deepEqual(payload.changes,{email:'autre@example.test'});
    assert.equal(q('#registryConfirm'),null);
    click('#registryBack');click('#registryBack');click('#registryBack');
  }
  assert.equal(requests('applyRegistryMovement').length,0);
});

test('Registre · un gestionnaire corrige le nom ou le prénom sur la même fiche après vérification',t=>{
  const {q,click,fill,requests,flush}=fixture(t,{login:{administrator:false,modules:{registre:'manage'}}});
  click('[data-member="M-1"]');
  assert.equal(q('#registryActions button').textContent,'Modifier le nom et le prénom');
  click('[data-operation="Identité"]');
  assert.equal(q('#registryField-nom').value,person.nom);
  assert.equal(q('#registryField-prenom').value,person.prenom);
  assert.equal(q('#registryField-nom').required,true);
  assert.equal(q('#registryField-prenom').required,true);
  assert.equal(q('#registryField-email, #registryField-statut'),null);
  click('#registryPreview');
  assert.match(q('#registryNotice').textContent,/Modifiez le nom ou le prénom/);
  fill('#registryField-nom','   ');click('#registryPreview');
  assert.match(q('#registryNotice').textContent,/champs obligatoires/);
  assert.equal(requests('previewRegistryMovement').length,0);
  fill('#registryField-nom','  Martìn-Dupré  ');
  fill('#registryField-date','2026-03-15');
  fill('#registryField-reason','Correction orthographique');
  click('#registryPreview');flush();
  const [,payload,token]=requests('previewRegistryMovement')[0];
  assert.deepEqual(payload,{type:'Identité',id:'M-1',revision:'v1',date:'2026-03-15',
    reason:'Correction orthographique',changes:{nom:'Martìn-Dupré'}});
  assert.match(q('#registryPanel').textContent,/Nom · Martin → Martìn-Dupré/);
  assert.equal(requests('applyRegistryMovement').length,0);
  click('#registryBack');
  assert.equal(q('#registryField-nom').value,'Martìn-Dupré');
  assert.equal(q('#registryField-reason').value,payload.reason);
  fill('#registryField-prenom','Éloïse-Anne');click('#registryPreview');flush();
  const changed={...payload,changes:{nom:'Martìn-Dupré',prenom:'Éloïse-Anne'}};
  assert.deepEqual(requests('previewRegistryMovement')[1][1],changed);
  assert.match(q('#registryPanel').textContent,/Prénom · Éloïse → Éloïse-Anne/);
  click('#registryConfirm');click('#registryConfirm');flush();
  assert.deepEqual(requests('applyRegistryMovement'),[['applyRegistryMovement',{...changed,confirmation:'SIMULATION'},token]]);
  assert.equal(requests('getMemberRegistry').length,2);
  assert.equal(requests('listMemberAccess').length,0);
  assert.match(q('#registryNotice').textContent,/Une liste à contrôler/);
  assert.equal(q('#registryDirectory').hidden,false);
});

test('Membres · correction directe sur ordinateur et mobile pour un gestionnaire du registre',t=>{
  const options={initial:'',login:{administrator:false,modules:{registre:'manage',presences:'read'}},
    dashboardMembers:[{key:'MEM-12',nom:'Martin',prenom:'Éloïse',cayenne:'Paris',statut:'Aspirant'}],focusId:person.id};
  const {q,click,fill,flush,requests}=fixture(t,options);
  click('[data-screen="members"]');flush();
  assert.ok(q('.mobile-members [data-rename-member]'));
  click('.member-table [data-rename-member]');flush();
  assert.equal(q('.screen.active').id,'screen-registre');
  assert.deepEqual(requests('getMemberRegistry')[0],['getMemberRegistry','TEST','MEM-12']);
  assert.equal(q('#registryField-nom').value,'Martin');
  fill('#registryField-nom','Martinot');click('#registryPreview');flush();click('#registryConfirm');flush();
  assert.equal(requests('getDashboardData').length,2);
  assert.equal(requests('listMemberAccess').length,0);
  assert.match(q('#registryNotice').textContent,/Une liste à contrôler/);
  const missing=fixture(t,{...options,focusId:''});
  missing.click('[data-screen="members"]');missing.click('.mobile-members [data-rename-member]');missing.flush();
  assert.equal(missing.q('#registryForm'),null);
  assert.match(missing.q('#registryNotice').textContent,/liaison/);
  const reader=fixture(t,{...options,login:{administrator:false,modules:{registre:'read',presences:'manage'}}});
  reader.click('[data-screen="members"]');reader.flush();
  assert.equal(reader.q('[data-rename-member], [data-contact-member]'),null);
});

test('Membres · ouverture des coordonnées par clé, puis actualisation du tableau après confirmation',t=>{
  const {q,click,fill,flush,requests}=fixture(t,{initial:'',login:{administrator:false,modules:{registre:'manage',presences:'read'}},
    dashboardMembers:[{key:'MEM-12',nom:'Martin',prenom:'Éloïse',cayenne:'Paris',statut:'Aspirant'}],focusId:person.id});
  click('[data-screen="members"]');flush();
  assert.ok(q('.member-table [data-contact-member]'));
  click('.mobile-members [data-contact-member]');flush();
  assert.deepEqual(requests('getMemberRegistry')[0],['getMemberRegistry','TEST','MEM-12']);
  assert.equal(q('#registryField-email').value,person.email);
  assert.equal(q('#registryField-nom'),null);
  fill('#registryField-email','nouveau@example.test');click('#registryPreview');flush();click('#registryConfirm');flush();
  assert.deepEqual(requests('applyRegistryMovement')[0][1].changes,{email:'nouveau@example.test'});
  assert.equal(requests('getDashboardData').length,2);
  assert.equal(requests('listMemberAccess').length,0);
});

test('Listes · modifier les coordonnées par rapprochement serveur puis vider les anciens répertoires',t=>{
  const row={nom:person.nom,prenom:person.prenom,email:person.email};
  const opts={initial:'',login:{administrator:false,modules:{registre:'manage',listing_dg:'read',contacts:'read'}},
    directoryRows:[{...row,statut:'Aspirant',paiement:'Confidentiel'}],focusId:person.id};
  for(const [screen,directory] of [['listing-dg','dg'],['listing-publipostage','contacts']]){
    const {q,click,fill,flush,requests}=fixture(t,opts);
    click('[data-go="'+screen+'"]');flush();
    click('.directory-person [data-directory-edit="'+directory+'"]');flush();
    assert.deepEqual(requests('getMemberRegistry')[0],['getMemberRegistry','TEST',{directory,...row}]);
    assert.equal(q('#registryField-email').value,person.email);
    assert.equal(q('#registryField-nom'),null);
    fill('#registryField-email','autre@example.test');click('#registryPreview');flush();click('#registryConfirm');flush();
    assert.equal(q('.directory-person'),null);
    assert.equal(requests('getMemberRegistry').length,2);
    assert.equal(requests('getDashboardData').length,0);
  }
  const missing=fixture(t,{...opts,focusId:''});
  missing.click('[data-go="listing-dg"]');missing.flush();
  missing.click('[data-directory-edit]');missing.flush();
  assert.equal(missing.q('#registryForm'),null);
  assert.match(missing.q('#registryNotice').textContent,/liaison entre cette liste et le registre/);
  assert.doesNotMatch(missing.q('#registryNotice').textContent,/Présences/);
  const reader=fixture(t,{...opts,login:{administrator:false,modules:{registre:'read',contacts:'read'}}});
  reader.click('[data-go="listing-publipostage"]');reader.flush();
  assert.equal(reader.q('[data-directory-edit]'),null);
});

test('Registre · corriger les identités en attente et archivées sans changer leur situation',t=>{
  const archive={...moved,id:'M-4',situation:'Décès'};
  const {q,click,fill,requests,flush}=fixture(t,{members:[pending,moved,archive],blocked:true});
  for(const m of [pending,moved,archive]){
    click('[data-member="'+m.id+'"]');click('[data-operation="Identité"]');
    assert.equal(q('#registryField-destination, #registryField-statut'),null);
    fill('#registryField-prenom','François');click('#registryPreview');flush();
    const [,payload]=requests('previewRegistryMovement').at(-1);
    assert.equal(payload.id,m.id);assert.equal(payload.type,'Identité');
    assert.deepEqual(payload.changes,{prenom:'François'});
    assert.equal(q('#registryConfirm'),null);
    click('#registryBack');click('#registryBack');click('#registryBack');
  }
  assert.equal(requests('applyRegistryMovement').length,0);
});

test('Registre · refus du serveur pendant la vérification, purge des données de la session',t=>{
  const {q,click,requests,flush}=fixture(t,{login:{administrator:false,modules:{registre:'manage'}},
    fail:'previewRegistryMovement',error:'Accès non autorisé à cette fonction. Contactez un administrateur.'});
  click('[data-member="M-1"]');click('[data-operation="Synchronisation"]');click('#registryPreview');flush();
  assert.equal(q('#accessPanel').hidden,false);
  assert.match(q('#adminNotice').textContent,/droits sur le registre/);
  assert.doesNotMatch(q('#screen-registre').textContent,/Éloïse|Durand/);
  assert.equal(requests('applyRegistryMovement').length,0);
});

const mergeMembers=[
  {...person,mergeGroup:'A',links:{presence:true},ambiguous:true},
  {...person,id:'M-2',revision:'v2',mergeGroup:'A',prenom:'Éloïse Marie',email:'',links:{dg:true}},
  {...person,id:'M-3',revision:'v3',mergeGroup:'A',nom:'Martinot',links:{young:true,contacts:true,external:true}},
  {...person,id:'M-4',mergeGroup:'B',prenom:'Homonyme'},
  {...person,id:'M-5',prenom:'Autre personne'}
];
test('Fusion · fiche ambiguë, comparaison des liens, aucune présélection, aperçu modifiable et confirmation unique',t=>{
  const {q,click,fill,flush,requests}=fixture(t,{canMerge:true,members:mergeMembers});
  click('[data-member="M-1"]');
  assert.equal(q('[data-operation="Identité"]'),null);
  assert.equal(q('[data-operation="Fusion"]').textContent,'Fusionner les doublons');
  click('[data-operation="Fusion"]');
  assert.equal(q('#registryForm input:checked'),null);
  assert.equal(q('#registryForm').querySelectorAll('input[name=duplicate]').length,2);
  for(const label of ['Éloïse Marie','Présences','1er en ville','Publipostage','Listing DG','Listing externe']){
    assert.ok(q('#registryPanel').textContent.includes(label));
  }
  assert.doesNotMatch(q('#registryPanel').textContent,/Homonyme|Autre personne/);
  click('#registryPreview');assert.equal(requests('previewRegistryMovement').length,0);
  click('input[name=duplicate][value="0"]');click('input[name=duplicate][value="1"]');
  fill('#registryField-nom',' Martin-Dupré ');
  click('#registryPreview');flush();
  const [,payload,token]=requests('previewRegistryMovement')[0];
  assert.match(payload.date,/^\d{4}-\d{2}-\d{2}$/);
  assert.equal(token,'TEST');
  assert.deepEqual(payload,{type:'Fusion',id:'M-1',revision:'v1',duplicates:[{id:'M-2',revision:'v2'},{id:'M-3',revision:'v3'}],
    reason:'',date:payload.date,changes:{nom:'Martin-Dupré',prenom:'Éloïse'}});
  assert.equal(requests('applyRegistryMovement').length,0);
  assert.match(q('#registryPanel').textContent,/Éloïse Martin-Dupré/);
  assert.equal(q('#registryConfirm').textContent,'Confirmer la fusion');
  assert.equal(q('#registryPanel script, #registryPanel img'),null);
  click('#registryBack');
  assert.equal(q('#registryField-nom').value,'Martin-Dupré');
  assert.equal(q('#registryForm').querySelectorAll('input:checked').length,2);
  click('#registryPreview');flush();
  click('#registryConfirm');click('#registryConfirm');flush();
  assert.deepEqual(requests('applyRegistryMovement'),[['applyRegistryMovement',{...payload,confirmation:'SIMULATION'},token]]);
  assert.equal(requests('getDashboardData').length,2);
  assert.equal(requests('getMemberRegistry').length,2);
  assert.equal(q('[data-filter=history]').getAttribute('aria-pressed'),'true');
});

test('Fusion · une autre référence réinitialise la sélection et un blocage ne permet aucune écriture',t=>{
  const {q,click,flush,requests}=fixture(t,{canMerge:true,members:mergeMembers,blocked:true,relink:true});
  click('[data-member="M-1"]');click('[data-operation="Fusion"]');
  click('input[name=duplicate]');click('[data-merge-reference="0"]');
  assert.equal(q('#registryField-prenom').value,'Éloïse Marie');
  assert.equal(q('#registryForm input:checked'),null);
  click('input[name=duplicate]');click('#registryPreview');flush();
  assert.equal(requests('previewRegistryMovement')[0][1].id,'M-2');
  assert.equal(q('#registryConfirm'),null);
  assert.equal(q('#registryConfirmRelink'),null);
  assert.equal(requests('applyRegistryMovement').length,0);
});

test('Fusion · repli sur e-mail sans groupe, limite de trois et refus du nom seul',t=>{
  const members=[person,...[2,3,4,5].map(i=>({...person,id:'M-'+i,prenom:'Prénom '+i,email:' EXEMPLE@EXAMPLE.TEST '})),
    {...person,id:'M-6',email:''}];
  const {q,click,flush,requests}=fixture(t,{canMerge:true,members});
  click('[data-member="M-6"]');click('[data-operation="Fusion"]');
  assert.equal(q('#registryForm'),null);assert.match(q('#registryPanel').textContent,/nom seul/);
  click('#registryBack');click('#registryBack');
  click('[data-member="M-1"]');click('[data-operation="Fusion"]');
  const boxes=q('#registryForm').querySelectorAll('input[name=duplicate]');
  assert.equal(boxes.length,4);boxes.forEach(b=>b.click());click('#registryPreview');
  assert.equal(requests('previewRegistryMovement').length,0);
  boxes[3].click();click('#registryPreview');flush();
  assert.equal(requests('previewRegistryMovement')[0][1].duplicates.length,3);
  click('#lockSession');flush();
  assert.equal(q('#registryConfirm'),null);
  assert.equal(requests('applyRegistryMovement').length,0);
});

const readerWithMerge={canWrite:false,canMerge:true,login:{administrator:false,modules:{registre:'read',fusion_registre:'manage'}}};
test('Fusion · recopier une identité sans changer le numéro ni la sélection et corriger après une erreur',t=>{
  const options={...readerWithMerge,members:mergeMembers,fail:'previewRegistryMovement',error:'Error: Error: Vérifiez les deux matricules.'};
  const {q,click,flush,requests}=fixture(t,options);
  click('[data-member="M-1"]');click('[data-operation=Fusion]');
  assert.equal(q('#registryPanel').querySelectorAll('[data-merge-identity]').length,3);
  click('[data-merge-identity="0"]');
  assert.equal(q('#registryField-prenom').value,'Éloïse Marie');
  assert.equal(q('#registryForm input:checked'),null);
  click('input[name=duplicate][value="0"]');click('input[name=duplicate][value="1"]');
  click('[data-merge-identity="1"]');
  assert.equal(q('#registryField-prenom').value,'Éloïse');
  assert.equal(q('#registryField-nom').value,'Martinot');
  assert.equal(requests('previewRegistryMovement').length,0);
  click('#registryPreview');flush();
  assert.equal(q('#registryNotice').textContent.trim(),'Vérifiez les deux matricules.');
  assert.equal(q('#registryForm').querySelectorAll('input:checked').length,2);
  assert.equal(q('#registryPreview').disabled,false);
  options.fail=null;
  click('[data-merge-identity=reference]');
  assert.equal(q('#registryField-nom').value,'Martin');
  assert.equal(q('#registryField-prenom').value,'Éloïse');
  click('[data-merge-identity="0"]');click('#registryPreview');flush();
  const payloads=requests('previewRegistryMovement').map(row=>row[1]);
  assert.equal(payloads[0].id,'M-1');
  assert.deepEqual(payloads[1],{...payloads[0],changes:{nom:'Martin',prenom:'Éloïse Marie'}});
  assert.equal(q('#registryConfirmRelink'),null);
  assert.ok(q('#registryConfirm'));
  assert.equal(requests('applyRegistryMovement').length,0);
});

test('Fusion · corriger deux matricules exige un nouvel accord après chaque retour ou modification',t=>{
  const {q,click,flush,requests}=fixture(t,{...readerWithMerge,members:mergeMembers,relink:true,
    summary:'Conserver le matricule 1234',impacts:['Contacts · le matricule 9876 sera rattaché à 1234']});
  click('[data-member="M-1"]');click('[data-operation=Fusion]');
  click('input[name=duplicate][value="0"]');click('input[name=duplicate][value="1"]');
  click('#registryPreview');flush();
  const consent='#registryConfirmRelink',oldConfirm=q('#registryConfirm');
  assert.match(q('#registryPanel').textContent,/Conserver le matricule 1234.*9876 sera rattaché à 1234/s);
  assert.match(q('#registryRelinkNote').textContent,/publipostage peut être partagé.*formules.*coordonnées/);
  assert.match(q(consent).parentElement.textContent,/Je confirme qu’il s’agit de la même personne et j’autorise la correction du lien entre le listing et Contacts\./);
  assert.equal(q(consent).required,true);
  assert.equal(q(consent).checked,false);
  assert.equal(oldConfirm.disabled,true);
  click('#registryConfirm');
  click(consent);assert.equal(oldConfirm.disabled,false);
  click(consent);assert.equal(oldConfirm.disabled,true);
  click('#registryConfirm');click(consent);click('#registryBack');
  oldConfirm.click();
  assert.equal(requests('applyRegistryMovement').length,0);
  click('[data-merge-identity="0"]');click('#registryPreview');flush();
  assert.equal(q(consent).checked,false);
  assert.equal(q('#registryConfirm').disabled,true);
  assert.equal(requests('previewRegistryMovement').some(([,payload])=>'confirmRelink' in payload),false);
  click(consent);click('#registryConfirm');click('#registryConfirm');flush();
  const [,previewPayload]=requests('previewRegistryMovement')[1];
  assert.deepEqual(requests('applyRegistryMovement'),[['applyRegistryMovement',
    {...previewPayload,confirmation:'SIMULATION',confirmRelink:true},'TEST']]);
});

test('Fusion · une relance qui corrige le lien Contacts impose le même accord',t=>{
  const {q,click,flush,requests}=fixture(t,{...readerWithMerge,relink:true,history:[{...history[0],type:'Fusion'}]});
  click('[data-filter=history]');click('[data-operation=Relance]');click('#registryPreview');flush();
  assert.equal(q('#registryConfirmRelink').checked,false);
  click('#registryConfirm');
  assert.equal(requests('applyRegistryMovement').length,0);
  click('#registryConfirmRelink');click('#registryConfirm');flush();
  const [,payload]=requests('applyRegistryMovement')[0];
  assert.equal(payload.type,'Relance');
  assert.equal(payload.eventId,'H-1');
  assert.equal(payload.confirmRelink,true);
});

test('Fusion · un indicateur de correction sur un autre mouvement ne peut pas valider le lien',t=>{
  const {q,click,flush,requests}=fixture(t,{canMerge:true,relink:true});
  click('[data-filter=history]');click('[data-operation=Relance]');click('#registryPreview');flush();
  assert.equal(q('#registryConfirmRelink'),null);
  assert.equal(q('#registryConfirm'),null);
  assert.equal(requests('applyRegistryMovement').length,0);
});

test('Fusion · le lien direct ouvre le filtre autorisé après connexion sans présélection ni écriture',t=>{
  for(const opt of [{canMerge:true},readerWithMerge,{...readerWithMerge,canMerge:false}]){
    const {q,requests}=fixture(t,{...opt,initial:'doublons',members:mergeMembers});
    assert.equal(q('.screen.active').id,'screen-registre');
    assert.equal(q('[data-filter][aria-pressed=true]').dataset.filter,opt.canMerge?'duplicates':'all');
    assert.equal(!!q('[data-filter=duplicates]'),opt.canMerge);
    assert.equal(q('#registryForm'),null);
    assert.equal(requests('getMemberRegistry').length,1);
    assert.equal(requests('previewRegistryMovement').length,0);
    assert.equal(requests('applyRegistryMovement').length,0);
  }
});
test('Fusion · aucun filtre, aucune fusion ni relance sans le droit nominatif et la validation serveur',t=>{
  for(const opt of [{},{canMerge:true,canWrite:false,login:{administrator:false,modules:{registre:'read'}}},
    {canMerge:true,login:{administrator:false,modules:{registre:'manage'}}},
    {canMerge:true,login:{administrator:false,modules:{registre:'manage',fusion_registre:'read'}}},
    {...readerWithMerge,canMerge:false},{canMerge:true}]){
    const {q,click}=fixture(t,{...opt,history:[{...history[0],type:'Fusion'}]});
    const allowed=opt.canMerge===true&&!opt.login;
    assert.equal(!!q('[data-filter=duplicates]'),allowed);
    click('[data-member="M-1"]');
    assert.equal(!!q('[data-operation=Fusion]'),allowed);
    assert.equal(!!q('[data-operation=Relance]'),allowed);
    assert.equal(q('[data-operation=Annulation]'),null);
  }
});

test('Fusion · en lecture, accès aux seuls groupes proposés et à la fusion sans les autres mouvements',t=>{
  const {q,click,flush,requests}=fixture(t,{...readerWithMerge,members:mergeMembers});
  assert.equal(q('#registryNew').hidden,true);
  click('#registryNew');assert.equal(q('#registryForm'),null);
  assert.equal(q('[data-filter=duplicates] strong').textContent,'3');
  click('[data-filter=duplicates]');
  assert.match(q('#registryMergeSummary').textContent,/fiche à conserver.*Fusionner les doublons/);
  assert.equal(q('#registryList').querySelectorAll('[data-member]').length,3);
  assert.match(q('[data-member="M-2"]').textContent,/Groupe 1/);
  assert.equal(q('[data-member="M-4"], [data-member="M-5"]'),null);
  click('[data-member="M-2"]');
  assert.equal(q('#registryActions').querySelectorAll('button').length,1);
  click('[data-operation=Fusion]');click('input[name=duplicate]');
  click('#registryPreview');flush();
  assert.equal(requests('previewRegistryMovement')[0][1].id,'M-2');
  click('#registryConfirm');flush();
  assert.equal(requests('applyRegistryMovement')[0][1].type,'Fusion');
  assert.equal(q('#registryNew').hidden,true);
  assert.equal(q('[data-operation]'),null);
});

test('Fusion · le gestionnaire habilité conserve les mouvements et voit la fusion en premier depuis Doublons',t=>{
  const {q,click}=fixture(t,{canMerge:true,login:{administrator:false,modules:{registre:'manage',fusion_registre:'manage'}},
    members:[...mergeMembers,{...person,id:'M-6',mergeGroup:'B',nom:'Autre'}]});
  assert.equal(q('#registryNew').hidden,false);
  click('[data-filter=duplicates]');
  assert.equal(q('[data-filter=duplicates] strong').textContent,'5');
  const rows=Array.from(q('#registryList').querySelectorAll('[data-member]'),m=>m.dataset.member);
  assert.equal(Math.abs(rows.indexOf('M-6')-rows.indexOf('M-4')),1);
  click('[data-member="M-2"]');
  assert.equal(q('#registryActions button').dataset.operation,'Fusion');
  assert.ok(q('[data-operation="Identité"]'));
  click('[data-operation=Fusion]');
  assert.equal(q('#registryForm').querySelectorAll('input[name=duplicate]').length,2);
});

test('Fusion · la lecture avec droit de fusion ne permet de relancer que les fusions autorisées',t=>{
  const {q,click,flush,requests}=fixture(t,{...readerWithMerge,history:[...history,
    {...history[0],id:'H-2',type:'Fusion'},{...history[0],id:'H-3',type:'Fusion',canRetry:false}]});
  click('[data-filter=history]');
  assert.equal(q('#registryList').querySelectorAll('[data-operation]').length,1);
  click('[data-operation=Relance]');click('#registryPreview');flush();
  assert.equal(requests('previewRegistryMovement')[0][1].eventId,'H-2');
  click('#registryConfirm');flush();
  const [,payload]=requests('applyRegistryMovement')[0];
  assert.equal(payload.eventId,'H-2');
  assert.equal(payload.type,'Relance');
  assert.equal(q('#registryNew').hidden,true);
});

test('Fusion · distinguer un contrôle sans doublon et une liste indisponible',t=>{
  const empty=fixture(t,{...readerWithMerge,members:mergeMembers.map(m=>({...m,mergeGroup:''}))});
  empty.click('[data-filter=duplicates]');
  assert.equal(empty.q('[data-filter=duplicates] strong').textContent,'0');
  assert.match(empty.q('#registryMergeSummary').textContent,/Aucun doublon proposé.*nom seul/);
  empty.click('[data-filter=all]');empty.click('[data-member="M-1"]');empty.click('[data-operation=Fusion]');
  assert.equal(empty.q('input[name=duplicate]'),null);
  const missing=fixture(t,{...readerWithMerge,mergeAvailable:false,members:mergeMembers,history:[{...history[0],memberId:'M-2',type:'Fusion'}]});
  missing.click('[data-filter=duplicates]');
  assert.equal(missing.q('[data-filter=duplicates] strong').textContent,'—');
  assert.match(missing.q('#registryMergeSummary').textContent,/indisponible.*Contrôler les listes/);
  missing.click('[data-filter=all]');missing.click('[data-member="M-2"]');
  assert.match(missing.q('#registryPanel').textContent,/Fusion indisponible/);
  assert.equal(missing.q('[data-operation]'),null);
});

test('Fusion · révocation entre aperçu et confirmation, verrouillage et purge des groupes',t=>{
  const {q,click,flush,requests}=fixture(t,{...readerWithMerge,members:mergeMembers,
    fail:'applyRegistryMovement',error:'Accès non autorisé à cette fonction.'});
  click('[data-filter=duplicates]');click('[data-member="M-1"]');click('[data-operation=Fusion]');
  click('input[name=duplicate]');click('#registryPreview');flush();
  click('#registryConfirm');flush();
  assert.equal(requests('applyRegistryMovement').length,1);
  assert.equal(q('#accessPanel').hidden,false);
  assert.match(q('#adminNotice').textContent,/droits sur le registre/);
  assert.equal(q('[data-filter=duplicates], #registryConfirm'),null);
  assert.doesNotMatch(q('#screen-registre').textContent,/Éloïse|Martinot|Groupe 1/);
});

test('Coordonnées · confirmation de diffusion explicite et décochée par défaut',t=>{
  for(const approve of [false,true]){
    const {q,click,fill,flush,requests}=fixture(t,{publication:true,login:{administrator:false,modules:{registre:'manage'}}});
    click('[data-member="M-1"]');click('[data-operation="Coordonnées"]');
    fill('#registryForm [name=email]','nouvelle@example.test');click('#registryPreview');flush();
    assert.equal(q('#registryPublishExisting').checked,false);
    if(approve)click('#registryPublishExisting');
    click('#registryConfirm');flush();
    assert.equal(requests('applyRegistryMovement')[0][1].publishExisting===true,approve);
  }
});

test('Bureau · deux propositions distinctes, date vide obligatoire et aucune écriture à l’ouverture',t=>{
  const drafts=[{id:pending.id,type:'Confirmation',statut:'Sociétaire',secteur:'Métiers de bouche'},
    {id:person.id,type:'Mutation',destination:'Rennes'}];
  for(const d of drafts){
    const {q,click,requests,flush,fill}=fixture(t,{drafts,annualTargets:['dg']});
    assert.equal(q('#registryDrafts').hidden,false);
    click('[data-draft="'+d.id+'"]');
    assert.equal(q('#registryField-date').value,'');
    if(d.type==='Mutation')assert.equal(q('#registryField-destination').value,d.destination);
    else assert.equal(q('#registryField-statut').value,d.statut);
    click('#registryPreview');flush();assert.equal(requests('previewRegistryMovement').length,0);
    fill('#registryField-date','2026-03-01');click('#registryPreview');flush();
    assert.equal(requests('applyRegistryMovement').length,0);
    assert.equal(q('#registryPublishAnnual').checked,false);
    click('#registryPublishAnnual');click('#registryConfirm');flush();
    assert.equal(requests('applyRegistryMovement')[0][1].publishAnnual,true);
    click('#lockSession');flush();assert.equal(q('#registryDrafts').textContent,'');
  }
  assert.equal(fixture(t,{canWrite:false,drafts}).q('[data-draft]'),null);
});

test('Bureau · contrôle manuel des numéros réservé aux gestionnaires',t=>{
  const {click,flush,requests}=fixture(t);
  click('#registryCheck');flush();
  assert.deepEqual(requests('getMemberRegistry').at(-1),['getMemberRegistry','TEST',null,true]);
  const r=fixture(t,{canWrite:false});r.click('#registryCheck');r.flush();
  assert.deepEqual(r.requests('getMemberRegistry').at(-1),['getMemberRegistry','TEST']);
});
