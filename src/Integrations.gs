/**
 * Pilotage des applications Cayenne.
 * Lecture seule et protégée par la session du Bureau principal.
 * Le contrôle d'un classeur n'accorde AUCUN accès aux autres applications.
 * Le classeur Présences ne conserve qu'un pointeur vers le registre privé.
 */
/**
 * Le registre est hébergé dans un classeur PRIVÉ.
 * La feuille publique de Présences ne contient que son identifiant de référence.
 * Compatibilité transitoire avec l'ancien onglet avant migration.
 */
function integrationRegistry_() {
  const pointer=getSpreadsheet_().getSheetByName('INTEGRATIONS_CAYENNE');
  if(!pointer)throw new Error('Pointeur des intégrations introuvable.');
  if(pointer.getLastRow()<2)return pointer;
  const row=pointer.getRange(2,1,1,2).getDisplayValues()[0];
  if(String(row[0]||'').trim()!=='REGISTRE_PRIVE')return pointer;
  const id=String(row[1]||'').trim();
  if(!/^[a-zA-Z0-9_-]{20,100}$/.test(id))throw new Error('Lien privé du registre invalide.');
  const registry=SpreadsheetApp.openById(id).getSheetByName('INTEGRATIONS_CAYENNE');
  if(!registry)throw new Error('Onglet INTEGRATIONS_CAYENNE absent du registre privé.');
  return registry;
}

function getIntegrationsAudit(adminToken) {
  const access = assertBureauAccess_(adminToken, 'integrations', 'read');
  const registry = integrationRegistry_();
  if (!registry) throw new Error('Registre INTEGRATIONS_CAYENNE introuvable. Contactez le trésorier.');
  const num = Math.min(Math.max(0, registry.getLastRow() - 1), 30);
  if (!num) return {modules:[],checkedAt:new Date().toISOString()};
  const rows = registry.getRange(2, 1, num, 8).getDisplayValues();
  const modules = rows.filter(function(row) { return String(row[0]).trim(); }).map(function(row) {
    const name=String(row[0]||'').trim();
    const sheetId=String(row[1]||'').trim();
    const appUrl=String(row[2]||'').trim();
    const expected=String(row[3]||'').split('|').map(function(x){return x.trim();}).filter(Boolean).slice(0,15);
    const category=String(row[4]||'').trim();
    const priority=String(row[5]||'').trim();
    const remaining=String(row[6]||'').trim();
    const observation=String(row[7]||'').trim();
    const result={name:name,category:category,priority:priority,remaining:remaining,observation:observation,
      appUrl:access.administrator ? integrationSafeUrl_(appUrl) : '',state:'À raccorder',detail:'Classeur de référence non indiqué.',missingTabs:[]};
    if (!sheetId) return result;
    if (!/^[a-zA-Z0-9_-]{20,100}$/.test(sheetId)) {
      result.state='Configuration invalide';
      result.detail='Identifiant Google Sheets mal formé.';
      return result;
    }
    try {
      const connected=SpreadsheetApp.openById(sheetId);
      const tabs=connected.getSheets().map(function(sheet){return sheet.getName();});
      const missing=expected.filter(function(tab){return tabs.indexOf(tab)<0;});
      result.missingTabs=missing;
      result.state=missing.length?'Onglets manquants':'Classeur accessible';
      result.detail=missing.length?missing.length+' onglet(s) à vérifier.':'Accès en lecture et onglets attendus confirmés.';
      if (access.administrator) result.metrics=integrationMetrics_(connected,name);
    } catch (error) {
      result.state='Accès à vérifier';
      result.detail='Le compte qui exécute les présences ne peut pas ouvrir ce classeur. Vérifier ses droits sans modifier le partage général.';
    }
    return result;
  });
  const book=registry.getParent();
  const linkToTab=function(name){
    const sheet=book.getSheetByName(name);
    return sheet?book.getUrl()+'#gid='+sheet.getSheetId():'';
  };
  return {modules:modules,registryUrl:access.administrator ? book.getUrl() : '',
    audit2027Url:access.administrator ? linkToTab('AUDIT_MEMBRES_2027') : '',
    movement2027Url:access.administrator ? linkToTab('MOUVEMENTS_2027_AUDIT') : '',
    accessAuditUrl:access.administrator ? linkToTab('AUDIT_PARTAGES') : '',
    rightsMatrixUrl:access.administrator ? linkToTab('MATRICE_DROITS_CAYENNE') : '',
    checkedAt:new Date().toISOString(),
    notice:'Ce diagnostic confirme uniquement la lecture du classeur et ses onglets : il ne teste ni les opérations métier ni les autorisations propres aux autres applications.'};
}

function integrationSafeUrl_(value) {
  const match=String(value||'').trim().match(/^https:\/\/(script\.google\.com|docs\.google\.com)\/(.+)$/);
  if (!match || /[\s"'<>]/.test(value)) return '';
  return String(value).trim();
}

/** Indicateurs non nominaux, en lecture seule, sans modifier les données métier. */
function integrationMetrics_(ss,moduleName) {
  const name=String(moduleName||'');
  try {
    if(name==='Comptabilité et SumUp') return integrationMoneyAudit_(ss);
    if(name==='Quittances') return integrationQuittanceAudit_(ss);
    if(name==='Présences et excuses') {
      const cfg=ss.getSheetByName('AGAPES'),vol=ss.getSheetByName('AGAPES_VOLONTAIRES'),task=ss.getSheetByName('AGAPES_TACHES');
      return ['Agapes : '+Math.max(0,cfg?cfg.getLastRow()-1:0)+' configuration(s), '+Math.max(0,vol?vol.getLastRow()-1:0)+' réponse(s) historiques, '+Math.max(0,task?task.getLastRow()-1:0)+' tâche(s).'];
    }
    if(name==='Suivi 1er en ville') {
      const sync=ss.getSheetByName('Synchronisation');
      if(!sync||sync.getLastRow()<2)return [];
      const values=sync.getRange(sync.getLastRow(),4,1,5).getDisplayValues()[0];
      return ['Dernière synchronisation : '+String(values[0]||'non renseigné')+' · '+String(values[3]||'0')+' jeunes liés · '+String(values[4]||'0')+' point(s) à vérifier.'];
    }
  } catch(error) {
    return ['Indicateurs complémentaires indisponibles, sans effet sur les données.'];
  }
  return [];
}

/**
 * Rapprochement strictement consultatif entre le listing 2026 et les présences.
 * Identifiants, mots de passe, réponses et ancienneté ne sont jamais modifiés.
 * Les sorties/mutations et le passage en 2027 doivent être validés séparément.
 */
function getMemberReconciliation(adminToken) {
  const access = assertBureauAccess_(adminToken, 'integrations', 'read');
  const registry=integrationRegistry_();
  if(!registry)throw new Error('Registre des intégrations introuvable.');
  const length=Math.min(Math.max(0,registry.getLastRow()-1),30);
  const values=length?registry.getRange(2,1,length,2).getDisplayValues():[];
  const item=values.find(function(r){return String(r[0]).trim()==='Listing et publipostage';});
  const id=item&&String(item[1]||'').trim();
  if(!id||!/^[a-zA-Z0-9_-]{20,100}$/.test(id))throw new Error('Source Listing non configurée.');
  const tab=SpreadsheetApp.openById(id).getSheetByName('listing 2026');
  if(!tab)throw new Error('Onglet listing 2026 introuvable.');
  const max=Math.min(500,Math.max(0,tab.getLastRow()));
  const rows=max?tab.getRange(1,1,max,9).getDisplayValues():[];
  const required=['Actif (1/0)','Statut','Cayenne','Prénom','Nom'];
  if(required.some(function(h,i){return String(rows[0]&&rows[0][i]||'').trim()!==h;})){
    throw new Error('En-têtes du listing modifiés : rapprochement interrompu sans écriture.');
  }
  const normalized=function(value) {
    return String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]/g,'');
  };
  const existing={};
  getRowsAsObjects_(UC_APP.sheets.membres).forEach(function(person) {
    const key=normalized(person.Nom)+'|'+normalized(person.Prenom);
    if(key!=='|')existing[key]=person;
  });
  const result={source:'listing 2026',eligible:0,matched:0,missing:[],emailDifferences:[],statusDifferences:[],duplicates:[],notInSource:0};
  const seen=new Set(),sourceKeys=new Set();
  rows.slice(1).forEach(function(row) {
    const active=String(row[0]||'').trim()==='1';
    const status=String(row[1]||'').trim(),cayenne=String(row[2]||'').trim();
    if(!active||!['SOCIETAIRE','ASPIRANT','COMPAGNON'].includes(normalized(status))||normalized(cayenne)!=='PARIS')return;
    const first=String(row[3]||'').trim(),last=String(row[4]||'').trim(),email=String(row[8]||'').trim().toLowerCase();
    const key=normalized(last)+'|'+normalized(first);
    if(key==='|')return;
    if(seen.has(key)){result.duplicates.push({name:first+' '+last});return;}
    seen.add(key);sourceKeys.add(key);result.eligible++;
    const person=existing[key];
    if(!person){result.missing.push({name:first+' '+last,status:status});return;}
    result.matched++;
    if(normalized(person.Statut)!==normalized(status))result.statusDifferences.push({name:first+' '+last,source:status,presences:String(person.Statut||'')});
    if(String(person.Email||'').trim().toLowerCase()!==email)result.emailDifferences.push({name:first+' '+last});
  });
  result.notInSource=Object.keys(existing).filter(function(key){return !sourceKeys.has(key);}).length;
  result.message='Comparaison en lecture seule. Les personnes hors de ce périmètre et les écarts historiques ne sont pas supprimés. Valider mouvements et source 2027 avant toute synchronisation automatique.';
  return result;
}

/** Indicateurs comptables non nominaux, limités en lecture et jamais édités. */
function integrationMoneyAudit_(ss) {
  const output=[];
  const controls=ss.getSheetByName('CONTROLES');
  if(controls) {
    const n=Math.min(100,Math.max(0,controls.getLastRow()-1));
    const rows=n?controls.getRange(2,1,n,2).getDisplayValues():[];
    const remaining=rows.filter(function(r){return /VÉRIFIER|NON PRODUIT|ERREUR/i.test(String(r[1]||''));}).length;
    output.push(remaining+' contrôle(s) encore à traiter sur '+rows.length+' dans CONTROLES.');
  }
  const bank=ss.getSheetByName('RAPPROCHEMENTS');
  if(bank){
    const n=Math.min(400,Math.max(0,bank.getLastRow()-1));
    const rows=n?bank.getRange(2,1,n,11).getDisplayValues():[];
    const pending=rows.filter(function(r){return /TOTAUX OK.*NON COMPTABILISÉ/i.test(String(r[10]||''));}).length;
    const inconsistent=rows.filter(function(r){
      const amount=String(r[8]||'').replace(/\s/g,'');
      const status=String(r[10]||'');
      return /^[-+]?20(?:[,.]00)?(?:€)?$/.test(amount)&&/COMPTABILISÉ.*ÉCART\s*0/i.test(status);
    }).length;
    output.push(pending+' relevé(s) aux totaux OK encore non comptabilisés.');
    if(inconsistent)output.push(inconsistent+' ligne(s) affichent 20 € d’écart malgré un statut « comptabilisé — écart 0 » : vérification nécessaire.');
  }
  const imports=ss.getSheetByName('SUMUP_IMPORTS');
  if(imports)output.push('SumUp : '+Math.max(0,imports.getLastRow()-1)+' import(s) enregistrés.');
  const rappro=ss.getSheetByName('SUMUP_RAPPROCHEMENTS');
  if(rappro){
    const n=Math.min(100,Math.max(0,rappro.getLastRow()-1));
    const rows=n?rappro.getRange(2,1,n,9).getDisplayValues():[];
    const waiting=rows.filter(function(r){return /EXAMINER|ATTENTE/i.test(String(r[8]||''));}).length;
    if(waiting)output.push('SumUp : '+waiting+' rapprochement(s) à examiner, sans imputation automatique.');
  }
  return output;
}

/** Résultats de l’historique d’envoi, pas des preuves de remise des courriels. */
function integrationQuittanceAudit_(ss) {
  const output=[];
  const sent=ss.getSheetByName('SUIVI_ENVOIS_AUTO');
  if(sent){
    const n=Math.min(700,Math.max(0,sent.getLastRow()-1));
    const rows=n?sent.getRange(2,1,n,10).getDisplayValues():[];
    const seen={},dupes=[];
    rows.forEach(function(r){
      const key=String(r[0]||'').trim();
      if(key){seen[key]=(seen[key]||0)+1;if(seen[key]===2)dupes.push(key);}
    });
    const ok=rows.filter(function(r){return /^ENVOYÉ$/i.test(String(r[9]||'').trim());}).length;
    output.push(ok+' entrée(s) « ENVOYÉ » dans le journal ; remise du courriel non prouvée.');
    if(dupes.length)output.push(dupes.length+' clé(s) de suivi en double à examiner.');
  }
  const journal=ss.getSheetByName('JOURNAL_QUITTANCES');
  if(journal){
    const n=Math.min(700,Math.max(0,journal.getLastRow()-1));
    const rows=n?journal.getRange(2,1,n,8).getDisplayValues():[];
    const ignored=rows.filter(function(r){return String(r[7]||'').trim()==='IGNORE';}).length;
    output.push(ignored+' entrée(s) ignorées dans JOURNAL_QUITTANCES (historique, à qualifier).');
  }
  return output;
}
