import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM,VirtualConsole} from 'jsdom';

const read=name=>readFileSync(new URL('../src/'+name+'.html',import.meta.url),'utf8');
const page=read('Public').replace(/<\?!= include\('([A-Za-z]+)'\); \?>/g,(_,name)=>read(name));
const start=Date.UTC(2026,11,15,12);
function fixture(t){
  const events=[
    {id:'one',title:'Atelier',date:'15/12/2026',type:'Cours',endsAt:start+30000,agenda:{available:true}},
    {id:'two',title:'Vœux',date:'17/12/2026',type:'Autre',endsAt:start+172800000},
    {id:'three',title:'Repas',date:'19/12/2026',type:'Autre',endsAt:null},
    {id:'closed',title:'Déjà archivée',date:'12/12/2026',finished:true}
  ];
  const old={id:'old',title:'Rencontre',date:'01/12/2026',finished:true,agenda:{available:true}};
  const config={profile:{nom:'Exemple',prenom:'Camille'},activeYear:2026,events,archivedEvents:[old],
    responses:[{eventId:'old',title:old.title,date:old.date,response:'Présent'}],causes:['Travail']};
  const calls=[],queue=[],errors=[],timers=new Map();
  let time=start,counter=0;
  const virtualConsole=new VirtualConsole();
  virtualConsole.on('jsdomError',error=>errors.push(error.message));
  const dom=new JSDOM(page,{url:'https://test.invalid/',runScripts:'dangerously',virtualConsole,beforeParse(w){
    w.Date.now=()=>time;
    w.setTimeout=(fn,delay)=>{timers.set(++counter,{fn,at:time+delay});return counter;};
    w.clearTimeout=id=>timers.delete(id);
    w.sessionStorage.setItem('uc.member.session','FAKE_TOKEN');
    w.open=()=>null;w.URL.createObjectURL=()=> 'blob:https://test.invalid/document';w.URL.revokeObjectURL=()=>{};
    w.google={script:{get run(){
      let success=()=>{};
      const runner=new Proxy({}, {get(_,method){
        if(method==='withSuccessHandler')return callback=>{success=callback;return runner;};
        if(method==='withFailureHandler')return ()=>runner;
        return (...args)=>{calls.push({method,args});queue.push(()=>{
          if(method==='getPublicConfig')success(structuredClone(config));
          else if(method==='getAgapesForMember')success(['one','old','independent'].map(eventId=>({eventId,team:[],endsAt:eventId==='independent'?start+60000:start+30000})));
          else if(method==='getAgendaPdf')success({data:'JVBERi0xLjQ='});
          else success({});
        });};
      }});
      return runner;
    }}};
  }});
  t.after(()=>dom.window.close());
  function flush(){while(queue.length)queue.shift()();assert.deepEqual(errors,[]);}
  function advance(ms){time+=ms;for(const [id,timer] of [...timers])if(timer.at<=time){timers.delete(id);timer.fn();}}
  flush();
  const doc=dom.window.document;
  const find=s=>doc.querySelector(s);
  function choose(id){find('#events [data-event="'+id+'"] [data-field="reponse"][value="Présent"]').click();}
  return {find,choose,advance,flush,calls,dom};
}

test('membre : les archives conservent les réponses et le PDF autorisé en lecture seule',t=>{
  const {find,flush,calls}=fixture(t);
  assert.equal(find('#memberArchiveCount').textContent,'2');
  assert.equal(find('#memberArchive').hidden,false);
  assert.match(find('#memberArchiveList').textContent,/Rencontre.*Présent/);
  assert.match(find('#memberHistory').textContent,/Rencontre/);
  assert.equal(find('[data-edit-event="old"],[data-save-event="closed"],[data-save-agapes="old"]'),null);
  assert.ok(find('[data-save-event="three"]'));
  find('#memberArchiveList [data-agenda-open="old"]').click();flush();
  assert.ok(find('#memberArchiveList a[href^="blob:"]'));
  assert.deepEqual(calls.find(c=>c.method==='getAgendaPdf').args,['old','FAKE_TOKEN']);
  find('#memberLogout').click();flush();
  assert.equal(find('#memberArchiveList').textContent,'');
  assert.equal(find('#memberArchive').hidden,true);
});

test('membre : la fin d’un rendez-vous laisse intacts les autres champs et les agapes indépendantes',t=>{
  const {find,choose,advance,flush,calls}=fixture(t);
  choose('one');choose('two');
  const other=find('#events [data-event="two"] textarea');
  other.focus();
  advance(30000);
  assert.equal(find('[data-save-event="one"],[data-save-agapes="one"]'),null);
  assert.equal(find('#events [data-event="two"] textarea'),other);
  assert.equal(other.ownerDocument.activeElement,other);
  assert.match(find('#memberArchiveList').textContent,/Atelier.*Brouillon non envoyé/);
  assert.ok(find('[data-save-agapes="independent"]'));
  find('#saveAllTop').click();flush();
  const sent=calls.find(c=>c.method==='submitResponses').args[0].answers;
  assert.equal(sent.length,1);assert.equal(sent[0].eventId,'two');
  advance(30000);
  assert.equal(find('[data-save-agapes="independent"]'),null);
  assert.equal(calls.filter(c=>c.method==='getPublicConfig').length,1);
});

test('membre : une réception serveur juste après la clôture conserve la réponse acceptée',t=>{
  const {find,choose,advance,flush}=fixture(t);
  choose('one');find('#saveAllTop').click();advance(30001);flush();
  assert.match(find('#memberArchiveList').textContent,/Atelier.*Présent/);
  assert.doesNotMatch(find('#memberArchiveList').textContent,/Brouillon/);
  assert.equal(find('[data-save-event="one"],[data-edit-event="one"]'),null);
});
