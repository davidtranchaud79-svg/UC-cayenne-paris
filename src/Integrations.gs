/**
 * Pilotage des applications Cayenne.
 * Lecture seule et protégée par la session du Bureau principal.
 * Le contrôle d'un classeur n'accorde AUCUN accès aux autres applications.
 * Source de configuration : INTEGRATIONS_CAYENNE du classeur Présences.
 */
function getIntegrationsAudit(adminToken) {
  assertAdmin_(adminToken);
  const registry = getSpreadsheet_().getSheetByName('INTEGRATIONS_CAYENNE');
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
      appUrl:integrationSafeUrl_(appUrl),state:'À raccorder',detail:'Classeur de référence non indiqué.',missingTabs:[]};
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
    } catch (error) {
      result.state='Accès à vérifier';
      result.detail='Le compte qui exécute les présences ne peut pas ouvrir ce classeur. Vérifier ses droits sans modifier le partage général.';
    }
    return result;
  });
  return {modules:modules,checkedAt:new Date().toISOString(),
    notice:'Ce diagnostic confirme uniquement la lecture du classeur et ses onglets : il ne teste ni les opérations métier ni les autorisations propres aux autres applications.'};
}

function integrationSafeUrl_(value) {
  const match=String(value||'').trim().match(/^https:\/\/(script\.google\.com|docs\.google\.com)\/(.+)$/);
  if (!match || /[\s"'<>]/.test(value)) return '';
  return String(value).trim();
}
