import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM,VirtualConsole} from 'jsdom';

const read=name=>readFileSync(new URL('../src/'+name+'.html',import.meta.url),'utf8');
const page=read('Public').replace(/<\?!= include\('([A-Za-z]+)'\); \?>/g,(_,name)=>read(name));

function fixture(t,opts={}){
  const config={
    activeYear:2026, profile:{prenom:'Camille',nom:'Martin',statut:'Aspirant'},
    events:[{id:'next',date:'2026-12-20',title:'Spectacle',type:'Autre'}],
    archivedEvents:[
      {id:'old',date:'2026-01-03',title:'Visite de l’atelier',place:'Musée',finished:true},
      {id:'meeting',date:'2026-02-01',title:'Assemblée',type:'Réunion des jeunes',start:'17:00',end:'19:30',place:'Paris',finished:true},
      {id:'private',date:'2026-02-02',title:'Réservée',type:'Réunion compagnon',finished:true},
      {id:'disabled',date:'2026-02-03',title:'Supprimée',active:false,finished:true}
    ],
    responses:[{eventId:'meeting',date:'2026-02-01',title:'Assemblée',response:'Présent'}],
    presentMembers:{meeting:{eventId:'meeting',members:[{name:'Présence annoncée uniquement'}],count:1}},
    ...opts
  };
  const calls=[],errors=[];
  const virtualConsole=new VirtualConsole();
  virtualConsole.on('jsdomError',e=>errors.push(e.message));
  const dom=new JSDOM(page,{url:'https://test.invalid/',runScripts:'dangerously',virtualConsole,beforeParse(w){
    w.sessionStorage.setItem('uc.member.session','TEST');
    w.google={script:{get run(){
      let success,fail;
      return {
        withSuccessHandler(fn){success=fn;return this;},
        withFailureHandler(fn){fail=fn;return this;},
        getPublicConfig(token,year){
          const result=year===2025?{...config,activeYear:year,events:[],archivedEvents:[],responses:[]}:config;
          calls.push({type:'config',resolve:()=>success(structuredClone(result)),fail});
        },
        getAgapesForMember(){success([]);},
        getMemberPastEvent(id,token){calls.push({type:'detail',id,token,success,fail});},
        logoutAccess(){}
      };
    }}};
  }});
  t.after(()=>{dom.window.close();assert.deepEqual(errors,[]);});
  const find=s=>dom.window.document.querySelector(s);
  calls.shift().resolve();
  find('#memberTabPast').click();
  return {find,calls,fire:(selector,type)=>find(selector).dispatchEvent(new dom.window.Event(type,{bubbles:true}))};
}

test('membre • onglet chronologique, recherche et résumé sur demande sans confondre réponse et présence',t=>{
  const {find,calls,fire}=fixture(t);
  assert.equal(find('#memberPastPanel').hidden,false);
  assert.equal(find('#memberTabPast').getAttribute('aria-selected'),'true');
  assert.equal(find('#memberMainPanel').hidden,true);
  assert.equal(find('#memberYearTools').hidden,false);
  assert.equal(find('#memberArchiveCount').textContent,'2');
  assert.equal(find('.member-past-card h3').textContent,'Assemblée');
  const list=find('#memberArchiveList');
  assert.match(list.textContent,/17:00 – 19:30 · Paris/);
  assert.match(list.textContent,/Ma réponse avant l’événement · Présent/);
  assert.doesNotMatch(list.textContent,/Spectacle|Réservée|Supprimée|Présence annoncée uniquement/);
  assert.equal(calls.length,0);
  const button=find('[data-past-event="meeting"]');
  button.click();
  assert.equal(button.getAttribute('aria-expanded'),'true');
  const detail=find('#'+button.getAttribute('aria-controls'));
  const req=calls.shift();
  assert.deepEqual([req.type,req.id,req.token],['detail','meeting','TEST']);
  req.success({eventId:'meeting',summary:'Une sortie en mai.\n<img src=x>',present:['Léa <b>Martin</b>'],absent:['Privé']});
  assert.match(detail.textContent,/Une sortie en mai\.\n<img src=x>/);
  assert.equal(detail.querySelector('li').textContent,'Léa <b>Martin</b>');
  assert.equal(detail.querySelector('img,b'),null);
  assert.doesNotMatch(detail.textContent,/Privé|Présence annoncée uniquement/);
  find('#memberPastSearch').value='musee';
  fire('#memberPastSearch','input');
  assert.equal(find('#memberArchiveCount').textContent,'1');
  assert.equal(button.closest('article').hidden,true);
  assert.equal(detail.textContent,'');
  find('#memberPastSearch').value='01/02/2026';
  fire('#memberPastSearch','input');
  assert.equal(find('#memberArchiveCount').textContent,'1');
  assert.equal(button.closest('article').hidden,false);
  find('#memberPastSearch').value='inconnu';
  fire('#memberPastSearch','input');
  assert.match(find('#memberPastEmpty').textContent,/Aucun résultat/);
});

test('membre • pas de liste déduite des inscriptions et protection des brouillons',t=>{
  const {find,calls}=fixture(t);
  find('#memberTabMain').click();
  const answer=find('[data-event="next"] [data-field="reponse"][value="Présent"]');
  answer.click();
  find('#memberTabPast').click();
  find('[data-past-event="meeting"]').click();
  calls.shift().success({eventId:'meeting',summary:'',present:[]});
  const detail=find('.member-past-detail');
  assert.match(detail.textContent,/pas encore publié/);
  assert.match(detail.textContent,/Aucune présence confirmée/);
  assert.equal(detail.querySelector('li'),null);
  find('#memberTabMain').click();
  assert.equal(detail.textContent,'');
  assert.equal(answer.checked,true);
  assert.equal(find('#saveAllTop').disabled,false);
});

test('membre • fermeture et réouverture, réponse obsolète, données invalides et changement d’année',t=>{
  const {find,calls,fire}=fixture(t);
  const button=find('[data-past-event="meeting"]'),detail=find('.member-past-detail');
  button.click();button.click();button.click();
  calls.shift().success({eventId:'meeting',summary:'Ancien',present:['Obsolète']});
  assert.doesNotMatch(detail.textContent,/Ancien|Obsolète/);
  calls.shift().success({eventId:'old',summary:'Privé',present:['Autre']});
  assert.match(detail.textContent,/indisponible/);
  assert.doesNotMatch(detail.textContent,/Privé/);
  button.click();button.click();
  find('#memberYear').value='2025';
  fire('#memberYear','change');
  calls.shift().success({eventId:'meeting',summary:'Périmé',present:['Obsolète']});
  assert.equal(detail.textContent,'');
  calls.shift().resolve();
  assert.equal(find('#memberPastPanel').hidden,false);
  assert.equal(find('#memberArchiveList').textContent,'');
  assert.match(find('#memberPastEmpty').textContent,/Aucun événement passé/);
});

test('membre • pas de détail après déconnexion, droits compagnon et première connexion',t=>{
  const {find,calls}=fixture(t,{profile:{prenom:'Luc',nom:'Test',statut:'Compagnon'}});
  find('[data-past-event="private"]').click();
  find('#memberLogout').click();
  calls.shift().success({eventId:'private',summary:'Résumé privé',present:['Obsolète']});
  assert.equal(find('#memberArchiveList').textContent,'');
  const first=fixture(t,{mustChoosePassword:true});
  assert.equal(first.find('#memberTabPast').disabled,true);
  assert.equal(first.find('#memberPastPanel').hidden,true);
  assert.equal(first.find('#memberArchiveList').textContent,'');
  assert.equal(first.calls.length,0);
});

test('membre • déconnexion immédiate en cas de session expirée',t=>{
  const {find,calls}=fixture(t);
  find('[data-past-event="meeting"]').click();
  calls.shift().fail({message:'SESSION_EXPIRED: Session expirée.'});
  assert.equal(find('#memberOverview').hidden,true);
  assert.equal(find('#memberArchiveList').textContent,'');
  assert.match(find('#publicNotice').textContent,/Session expirée/);
});
