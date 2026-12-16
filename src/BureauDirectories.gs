/**
 * Consultation HTML des répertoires de la Cayenne.
 * Aucune donnée n'est écrite et aucun lien direct vers un Google Sheet n'est retourné.
 * Le Bureau principal doit présenter sa session serveur avant la moindre lecture.
 */
function getBureauDirectory(kind,token) {
  assertBureauAccess_(token, kind === 'dg' ? 'listing_dg' : 'contacts', 'read');
  const defs={
    dg:{module:'Listing DG 2027',sheet:'listing 2027 dg',headers:6,start:7,columns:16},
    contacts:{module:'Listing et publipostage',sheet:'Contacts',headers:1,start:2,columns:25}
  };
  const cfg=defs[String(kind||'')];
  if(!cfg)throw new Error('Répertoire inconnu.');
  const registry=integrationRegistry_();
  const last=Math.min(Math.max(0,registry.getLastRow()-1),40);
  if(!last)throw new Error('Registre des applications vide.');
  const entries=registry.getRange(2,1,last,2).getDisplayValues();
  const match=entries.find(function(row){return String(row[0]).trim()===cfg.module;});
  const id=String(match&&match[1]||'').trim();
  if(!/^[A-Za-z0-9_-]{20,100}$/.test(id))throw new Error('Répertoire non raccordé dans le registre privé.');
  const book=SpreadsheetApp.openById(id);
  const sheet=book.getSheetByName(cfg.sheet);
  if(!sheet)throw new Error('Onglet du répertoire introuvable.');
  const width=sheet.getMaxColumns?Math.min(sheet.getMaxColumns(),cfg.columns):cfg.columns;
  const header=sheet.getRange(cfg.headers,1,1,width).getDisplayValues()[0].map(function(v){return String(v||'').trim();});
  const expected=kind==='dg'?['Nom','Prénom','Statut','Situation 2027']:['Nom','Prénom','Statut','Email'];
  const indices=kind==='dg'?[1,2,3,4]:[2,3,4,5];
  if(expected.some(function(h,i){return header[indices[i]]!==h;}))throw new Error('Structure du répertoire modifiée. Aucune opération effectuée.');
  const available=Math.max(0,sheet.getLastRow()-cfg.start+1);
  const limit=Math.min(250,available);
  const source=limit?sheet.getRange(cfg.start,1,limit,width).getDisplayValues():[];
  const visible=kind==='contacts'?bureauCurrentContacts_(book,sheet,header,source,available):source;
  const result=visible.map(function(row){
    const value=function(i){return String(row[i]||'').trim().slice(0,250);};
    return kind==='dg'?{
      nom:value(1),prenom:value(2),statut:value(3),situation:value(4),
      metier:value(5),email:value(7),cayenne:value(8),mouvement:value(9),
      mutation:value(11)
    }:{
      nom:value(2),prenom:value(3),statut:value(4),email:value(5),
      matricule:value(0),facture:value(1),paiement:value(6)
    };
  }).filter(function(row){return row.nom&&row.prenom;});
  result.sort(function(a,b){
    return (a.statut||'').localeCompare(b.statut||'','fr')||
      (a.nom||'').localeCompare(b.nom||'','fr')||
      (a.prenom||'').localeCompare(b.prenom||'','fr');
  });
  return {kind:kind,label:cfg.module,rows:result,hasMore:available>limit,
    readOnly:true,checkedAt:new Date().toISOString(),
    notice:'Consultation HTML du registre original, sans modification ni accès direct au tableur.'};
}

// Les lignes de facturation restent en place. Ne masquer qu'un contact dont
// l'identifiant permanent est unique des deux côtés et l'identité concordante.
function bureauCurrentContacts_(book,sheet,header,rows,available) {
  if(!rows.length||available>6000||header[24]!=='Identifiant membre interne')return rows;
  const list=book.getSheetByName('listing 2026');
  if(!list||list.getMaxColumns&&list.getMaxColumns()<13)return rows;
  const n=list.getLastRow();
  if(n<2||n>6000)return rows;
  const people=list.getRange(1,1,n,5).getDisplayValues(),links=list.getRange(1,13,n,1).getDisplayValues();
  if(people[0][0]!=='Actif (1/0)'||people[0][3]!=='Prénom'||people[0][4]!=='Nom'||links[0][0]!=='N Mat (liaison)')return rows;
  const keys=new Map(),counts=new Map();
  const cleanId=v=>String(v||'').trim();
  const norm=v=>String(v||'').normalize('NFD').toUpperCase().replace(/[^A-Z0-9]/g,'');
  for(let i=1;i<n;i++){
    const key=cleanId(links[i][0]);
    if(/^[1-9]\d{0,8}$/.test(key))keys.set(key,keys.has(key)?null:people[i]);
  }
  function count(key){counts.set(key,(counts.get(key)||0)+1);}
  rows.forEach(row=>count(cleanId(row[24])));
  if(available>rows.length)sheet.getRange(rows.length+2,25,available-rows.length,1).getDisplayValues()
    .forEach(row=>count(cleanId(row[0])));
  return rows.filter(function(row){
    const key=cleanId(row[24]),person=keys.get(key);
    if(!person||counts.get(key)!==1||String(person[0]).trim()!=='0')return true;
    return !norm(person[4])||!norm(person[3])||norm(person[4])!==norm(row[2])||norm(person[3])!==norm(row[3]);
  });
}
