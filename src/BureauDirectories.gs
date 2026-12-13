/**
 * Consultation HTML des répertoires de la Cayenne.
 * Aucune donnée n'est écrite et aucun lien direct vers un Google Sheet n'est retourné.
 * Le Bureau principal doit présenter sa session serveur avant la moindre lecture.
 */
function getBureauDirectory(kind,token) {
  assertBureauAccess_(token, kind === 'dg' ? 'listing_dg' : 'contacts', 'read');
  const defs={
    dg:{module:'Listing DG 2027',sheet:'listing 2027 dg',headers:6,start:7,columns:16},
    contacts:{module:'Listing et publipostage',sheet:'Contacts',headers:1,start:2,columns:22}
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
  const header=sheet.getRange(cfg.headers,1,1,cfg.columns).getDisplayValues()[0].map(function(v){return String(v||'').trim();});
  const expected=kind==='dg'?['Nom','Prénom','Statut','Situation 2027']:['Nom','Prénom','Statut','Email'];
  const indices=kind==='dg'?[1,2,3,4]:[2,3,4,5];
  if(expected.some(function(h,i){return header[indices[i]]!==h;}))throw new Error('Structure du répertoire modifiée. Aucune opération effectuée.');
  const available=Math.max(0,sheet.getLastRow()-cfg.start+1);
  const limit=Math.min(250,available);
  const source=limit?sheet.getRange(cfg.start,1,limit,cfg.columns).getDisplayValues():[];
  const result=source.map(function(row){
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
