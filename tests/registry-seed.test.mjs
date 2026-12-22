import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const source=readFileSync(new URL('../src/RegistrySeed.gs',import.meta.url),'utf8');
const regNorm_=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const regRole_=s=>String(s||'').trim().replace('Compagnons','Compagnon').replace(/^Mère$/,'Mère / Dh');
const regName_=(a,b)=>regNorm_(a)+'|'+regNorm_(b);
function server(){
  let id=0;
  const ctx={regNorm_,regName_,regRole_,regUuid_:()=>String(++id)};
  vm.runInNewContext(source,ctx);
  return ctx;
}
function fixture(){
  const mail='test@example.invalid';
  return {
    dg:[['','DURAND','Noé','Aspirant','Actif','menuisier','0601020304',mail,'PARIS']],
    external:[['1','Aspirant','Paris','Noe','DURAND','','menuisier','0601020304',mail,'rue','75001','Paris','9']],
    listing:[['1','Aspirant','Paris','Noé','Durand','','menuisier','0601020304',mail,'rue','75001','Paris','9']],
    contacts:[['','','Durand','Noé','Aspirant',mail,'','','','','','','','','','','0601020304','rue','75001','Paris','Paris','','menuisier','','9']],
    young:[['J-1','Bâtiment','Durand','Noé','menuisier','Aspirant','','','','',mail,'0601020304','','SECRET','','','','']],
    links:[['J-1','9']],
    presence:[['Durand','Noé','Aspirant','Paris',mail,'0601020304','Oui','SECRET','MEM-1','SECRET']],
    moves:[]
  };
}

test('registre initial • rapproche les lettres accentuées, conserve les identifiants, omet les colonnes confidentielles',()=>{
  const data=fixture(),copy=structuredClone(data);
  const seed=server().regSeed_(data);
  assert.deepEqual(data,copy);
  assert.equal(seed.members.length,1);
  const m=seed.members[0];
  assert.ok(m.id.startsWith('UC-')&&m.revision&&m.actif&&m.jeune&&m.suiviJeune);
  assert.equal(m.youngId,'J-1');
  assert.equal(m.contactId,'9');
  assert.equal(m.presenceKey,'MEM-1');
  assert.equal(m.secteur,'Bâtiment');
  assert.equal(m.adresse,'rue');
  assert.equal(m.issues.length,0);
  assert.doesNotMatch(JSON.stringify(seed),/SECRET/);
});

test('registre initial • conserve le suivi des visiteurs à confirmer et les dossiers devenus Compagnons',()=>{
  const data=fixture();
  data.young[0][17]='Archivé — Compagnon';
  data.dg[0][3]='Compagnon';
  data.dg.push(['','Vidal','Léa','Visiteur','À confirmer','','','','Paris']);
  data.young.push(['J-2','Métiers de bouche','Vidal','Léa','pâtissière','Visiteur','','','','','','','','','','','','Situation à confirmer']);
  data.links.push(['J-2','18']);
  data.listing.push(['0','Visiteur','Paris','Léa','Vidal','','','','','','','','18']);
  const {members:[c,v]}=server().regSeed_(data);
  assert.ok(c.actif&&c.suiviJeune&&!c.jeune);
  assert.equal(c.youngId,'J-1');
  assert.match(c.issues.join(' '),/rang/);
  assert.ok(!v.actif&&v.suiviJeune);
  assert.equal(v.youngId,'J-2');
  assert.equal(v.contactId,'18');
  assert.equal(v.situation,'À confirmer');
  assert.match(v.issues.join(' '),/1er en ville/);
  assert.notEqual(c.id,v.id);
});

test('registre initial • les mouvements gardent leur portée et une mutation sans date reste en attente',()=>{
  const data=fixture();
  data.moves=[
    ['','Durand','Noé','Démission','Sociétaire','','02/12/2026','','','Validé','','SECRET'],
    ['','Durand','Noé','Réintégration','Sociétaire','Aspirant','03/12/2026','','','Validé'],
    ['','Martin','Lina','Mutation','Compagnon','Compagnon','','','Nice','Déclaré par le bureau'],
    ['','Simon','Jules','Démission','Sociétaire','','2026-12-03','','','Validé'],
    ['','Marc','Marc','Décès','Compagnon','','31/02/2026','','','Validé']
  ];
  const {members:[first,second,third,fourth],history:h}=server().regSeed_(data);
  assert.equal(h.length,5);
  assert.ok(h.every(item=>item.legacy&&item.id&&item.memberId));
  assert.equal(h[0].memberId,first.id);
  assert.equal(h[1].memberId,first.id);
  assert.equal(h[1].date,'2026-12-03');
  assert.equal(first.actif,true);
  assert.equal(second.situation,'Mutation à dater');
  assert.equal(second.cayenne,'Nice');
  assert.equal(second.actif,false);
  assert.equal(h[2].date,'');
  assert.match(second.issues.join(' '),/date/);
  assert.equal(third.situation,'Démission');
  assert.equal(fourth.situation,'À confirmer');
  assert.equal(h[4].date,'');
  assert.doesNotMatch(JSON.stringify(h),/SECRET/);
});

test('registre initial • les données de diffusion ne remplacent jamais un e-mail personnel ni un identifiant',()=>{
  const data=fixture();
  data.presence[0][4]='compte@example.invalid';
  data.dg[0][7]='public@example.invalid';
  data.external[0][7]='public@example.invalid';
  data.dg.push(['','Rare','Emma','Visiteur','À confirmer','','0601020304','ailleurs@example.invalid','PARIS']);
  data.presence.push(['','incomplet']);
  const {members:[m,solo],members}=server().regSeed_(data);
  assert.equal(members.length,2);
  assert.equal(m.email,'compte@example.invalid');
  assert.match(m.issues.join(' '),/E-mail différent/);
  assert.equal(solo.email,'');
  assert.equal(solo.telephone,'');
  assert.equal(solo.presenceKey,'');
});

test('registre initial • inversion confirmée par e-mail et variante du jeune confirmée par M et deux coordonnées',()=>{
  const data=fixture();
  data.presence[0].splice(0,2,'Noé','Durand');
  const reg=server();
  const result=reg.regSeed_(data);
  assert.equal(result.members.length,1);
  const m=result.members[0];
  assert.equal(m.presenceKey,'MEM-1');
  assert.match(m.issues.join(' '),/Identité/);
  data.presence[0].splice(0,2,'Durand','Noé');
  data.young[0][2]='Durant';
  data.young[0][11]='+33 6 01 02 03 04';
  const variant=reg.regSeed_(data);
  assert.equal(variant.members.length,1);
  assert.equal(variant.members[0].youngId,'J-1');
  data.links[0][1]='33';
  const split=reg.regSeed_(data).members;
  assert.equal(split.length,2);
  assert.ok(split[0].actif&&split[0].ambiguous);
  assert.ok(!split[1].actif&&split[1].ambiguous);
});

test('registre initial • aucun rapprochement par email seul, identifiants en conflit ou noms en double signalés',()=>{
  const data=fixture();
  data.young[0][2]='Autre';
  data.young[0][11]='';
  const reg=server();
  const mismatch=reg.regSeed_(data).members;
  assert.equal(mismatch.length,2);
  assert.equal(mismatch[0].youngId,'');
  assert.ok(mismatch[1].ambiguous);
  const duplicate=fixture();
  duplicate.dg.push([...duplicate.dg[0]]);
  duplicate.moves.push(['','Durand','Noe','Démission','Aspirant','','2026-01-02','','','Validé']);
  const seed=reg.regSeed_(duplicate);
  assert.equal(seed.members.length,2);
  assert.equal(seed.history[0].memberId,'');
  assert.ok(seed.members.every(m=>m.ambiguous&&m.issues.some(i=>i.includes('doublon'))));
});

test('registre • le contrôle recalcule les écarts et ne modifie aucun registre ni aucune source',()=>{
  const data=fixture(),reg=server();
  const {members}=reg.regSeed_(data);
  data.young[0][5]='Sociétaire';
  data.young[0][0]='J-2';
  data.listing[0][0]='0';
  data.presence[0][4]='autre@example.invalid';
  data.young[0][11]='0601020312';
  data.contacts[0][17]='autre rue';
  const before=JSON.stringify([members,data]);
  const [m]=reg.regAudit_(members,data);
  assert.equal(JSON.stringify([members,data]),before);
  assert.equal(m.statut,'Aspirant');
  assert.equal(m.actif,true);
  assert.equal(m.youngId,'J-1');
  assert.equal(m.id,members[0].id);
  assert.equal(m.revision,members[0].revision);
  for(const s of ['Écart de rang','Écart d’activité','E-mail différent','Identifiant permanent','Téléphone différent','Adresse, secteur'])assert.ok(m.issues.join(' ').includes(s));
  assert.equal(reg.regAudit_([m],fixture())[0].issues.length,0);
});

test('registre • les coordonnées manquantes et les liaisons sont signalées par onglet sans divulguer les valeurs',()=>{
  const reg=server(),data=fixture(),{members}=reg.regSeed_(data);
  data.external[0].splice(9,4,'','','','8');
  data.presence[0][5]='';
  data.contacts[0][24]='';
  data.listing[0][8]='';
  data.young[0][1]='';
  data.dg[0][5]='';
  const before=JSON.stringify([members,data]);
  const [m]=reg.regAudit_(members,data),issues=m.issues.join(' ');
  assert.match(issues,/Listing externe 2027 \(adresse, code postal, ville\)/);
  assert.match(issues,/Téléphone absent dans Présences/);
  assert.match(issues,/E-mail absent dans Listing du publipostage/);
  assert.match(issues,/DG 2027 \(métier\)/);
  assert.match(issues,/1er en ville \(secteur\)/);
  assert.match(issues,/M du listing externe 2027 \(différent\)/);
  assert.match(issues,/Y de Contacts \(absent\)/);
  assert.doesNotMatch(issues,/0601020304|75001|@|menuisier|SECRET/);
  assert.equal(JSON.stringify([members,data]),before);
  assert.equal(reg.regAudit_(members,fixture())[0].issues.length,0);
});

test('registre • les valeurs différentes sont détaillées dans les deux listes annuelles et Contacts',()=>{
  const reg=server(),data=fixture(),{members}=reg.regSeed_(data);
  members[0].province='Parisien';
  data.contacts[0][21]='Normand';
  data.listing[0][5]=data.young[0][6]='Parisien';
  data.dg[0].splice(5,3,'boulanger','0612345678','autre@example.invalid');
  data.external[0].splice(5,7,'Angevin','peintre','0677777777','encore@example.invalid','chemin','49000','Angers');
  const [m]=reg.regAudit_(members,data),issues=m.issues.join(' ');
  assert.match(issues,/E-mail différent ou à vérifier dans DG 2027, Listing externe 2027/);
  assert.match(issues,/Téléphone différent dans DG 2027, Listing externe 2027/);
  assert.match(issues,/DG 2027 \(métier\)/);
  assert.match(issues,/Listing externe 2027 \(adresse, code postal, ville, métier, province\)/);
  assert.match(issues,/Contacts \(province\)/);
  assert.equal(m.province,'Parisien');
  assert.equal(m.telephone,'0601020304');
  assert.equal(m.metier,'menuisier');
  assert.doesNotMatch(issues,/49000|0677777777|@|Angevin|peintre/);
});

test('registre • les données de diffusion ne permettent ni fusion ni faux conflit d’identité',()=>{
  const reg=server(),data=fixture();
  for(const key of ['external','dg']){
    const row=data[key][0].slice();
    row[key==='external'?4:1]='Autre';
    data[key].push(row);
  }
  const {members}=reg.regSeed_(data);
  assert.equal(members.length,2);
  const [m,other]=reg.regAudit_(members,data);
  assert.equal(m.ambiguous,false);
  assert.equal(other.ambiguous,false);
  assert.equal(other.contactId,'');
  for(const field of ['email','telephone','metier','adresse','cp','ville'])assert.equal(other[field],'');
  assert.doesNotMatch([m,other].map(v=>v.issues.join(' ')).join(' '),/Même e-mail et téléphone|identifiant technique/);
  const separate=fixture();
  separate.external[0].splice(3,2,'DURAND','Noé');
  assert.equal(reg.regSeed_(separate).members.length,2);
});

test('registre • le zéro initial français n’est rétabli que pour le contrôle et un zéro isolé reste absent',()=>{
  const reg=server(),data=fixture(),{members}=reg.regSeed_(data);
  data.external[0][7]=601020304;
  data.dg[0][6]='0033 6 01 02 03 04';
  data.contacts[0][16]='+33 6 01 02 03 04';
  data.young[0][11]='6 01 02 03 04';
  assert.equal(reg.regAudit_(members,data)[0].issues.length,0);
  data.presence[0][5]='0';
  assert.equal(reg.regSeed_(data).members[0].telephone,'6 01 02 03 04');
  data.young[0][11]=data.listing[0][7]=data.contacts[0][16]=0;
  assert.equal(reg.regSeed_(data).members[0].telephone,'');
  data.external[0][7]='0';
  assert.match(reg.regAudit_(members,data)[0].issues.join(' '),/Téléphone absent dans .*Listing externe 2027/);
});

test('registre • pas d’alerte de coordonnées hors périmètre ni pour un e-mail de connexion distinct et lié',()=>{
  const reg=server(),data=fixture(),{members:[m]}=reg.regSeed_(data);
  data.presence[0][4]='connexion@example.invalid';
  m.separateEmail=true;
  assert.equal(reg.regAudit_([m],data)[0].issues.length,0);
  data.presence[0][8]='MEM-2';
  assert.match(reg.regAudit_([m],data)[0].issues.join(' '),/E-mail différent/);
  m.actif=false;m.situation='Mutation';m.jeune=false;
  data.external[0].splice(5,8,'','','','','','','','');
  data.dg[0][6]='0600000000';
  data.young[0][4]='';
  data.contacts[0][17]='';
  const issues=reg.regAudit_([m],data)[0].issues.join(' ');
  assert.match(issues,/Écart d’activité/);
  assert.doesNotMatch(issues,/Téléphone|E-mail|Champs non renseignés|Adresse, secteur|M du listing externe/);
});

test('registre fusionné • la DG avec les prénoms complets reste associée sans masquer les écarts de rang',()=>{
  const reg=server(),data=fixture();
  const [m]=reg.regSeed_(data).members;
  m.dgNom='DURAND';m.dgPrenom='Noé Paul Henri';
  data.dg[0][2]=m.dgPrenom;data.dg[0][7]=m.email.toUpperCase();
  const before=JSON.stringify([m,data]);
  const [view]=reg.regAudit_([m],data);
  assert.equal(view.issues.length,0);
  assert.equal(view.prenom,'Noé');
  assert.equal(view.youngId,'J-1');assert.equal(view.presenceKey,'MEM-1');assert.equal(view.contactId,'9');
  assert.equal(JSON.stringify([m,data]),before);
  data.dg[0][3]='Sociétaire';
  assert.match(reg.regAudit_([m],data)[0].issues.join(' '),/Écart de rang dans DG/);
});

test('registre fusionné • un doublon de nom ou de courriel, ou une correspondance non vérifiée, reste signalé',()=>{
  const reg=server();
  for(const mutate of [
    (d,m)=>{d.dg[0][7]='';m.email='';},
    d=>{d.dg[0][7]='autre@example.invalid';},
    d=>{d.dg[0][2]='Noé Autre';},
    d=>{d.dg.push([...d.dg[0]]);},
    d=>{const r=d.dg[0].slice();r[2]='Noé';r[7]='autre@example.invalid';d.dg.push(r);},
    d=>{const r=d.dg[0].slice();r[2]='Luc';d.dg.push(r);},
    (d,m,list)=>{list.push({...m,id:'autre',nom:'Autre',dgNom:'Autre'});}
  ]){
    const data=fixture(),members=reg.regSeed_(data).members,m=members[0];
    m.dgNom='DURAND';m.dgPrenom='Noé Paul Henri';data.dg[0][2]=m.dgPrenom;
    mutate(data,m,members);
    const before=JSON.stringify([members,data]);
    assert.match(reg.regAudit_(members,data)[0].issues.join(' '),/Identité DG à vérifier après fusion/);
    assert.equal(JSON.stringify([members,data]),before);
  }
});
