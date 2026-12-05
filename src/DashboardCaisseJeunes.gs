/**
 * Caisse des jeunes dans l'espace Membres : sept indicateurs en lecture seule.
 * À installer dans le projet Présences existant, avec son assertMember_(token).
 * Aucun droit Google, aucune mutation du classeur de caisse et aucun nouveau scope.
 */
const UC_MEMBER_YOUNG_CASH_ = Object.freeze({
  spreadsheetId: '1N5ZOIjBnHg7-iGxEK9B3TjOVC30KHppfkAjm0cq-00w',
  sheetName: 'Dashboard Jeunes',
  sheetId: 723572353,
  range: 'A4:B10',
  maxDisplayLength: 160,
  labels: Object.freeze([
    'Espèces théoriques actuelles',
    'Recettes validées depuis l\'ouverture',
    'Dépenses validées depuis l\'ouverture',
    'Opérations à vérifier',
    'Dernière opération validée',
    'Écart du dernier contrôle',
    'État de la caisse'
  ])
});

/** Seul RPC public de ce fichier ; le seul argument est la session membre existante. */
function getMemberYoungCashDashboard(token) {
  if (typeof token !== 'string' || !token || token.length >= 200) {
    throw new Error('SESSION_EXPIRED: Reconnectez-vous à votre espace membre.');
  }
  // Ne jamais remplacer la session membre par un rôle, un email ou un code client.
  if (typeof assertMember_ !== 'function') throw ucMemberYoungCashUnavailable_();
  const member = assertMember_(token);
  if (!member || typeof member !== 'object' || Array.isArray(member)) {
    throw new Error('SESSION_EXPIRED: Reconnectez-vous à votre espace membre.');
  }

  // Les erreurs d'authentification ci-dessus restent intactes pour l'interface existante.
  // Les erreurs Google ou de structure ci-dessous ne divulguent pas d'identifiant ni de donnée.
  try {
    const book = SpreadsheetApp.openById(UC_MEMBER_YOUNG_CASH_.spreadsheetId);
    if (!book || book.getId() !== UC_MEMBER_YOUNG_CASH_.spreadsheetId) throw ucMemberYoungCashUnavailable_();
    const sheet = book.getSheetByName(UC_MEMBER_YOUNG_CASH_.sheetName);
    if (!sheet || sheet.getSheetId() !== UC_MEMBER_YOUNG_CASH_.sheetId) throw ucMemberYoungCashUnavailable_();
    const display = sheet.getRange(UC_MEMBER_YOUNG_CASH_.range).getDisplayValues();
    const kpis = ucMemberYoungCashKpis_(display);
    return {
      updatedAt: Utilities.formatDate(new Date(), 'Europe/Paris', 'dd/MM/yyyy HH:mm'),
      kpis: kpis
    };
  } catch (error) {
    throw ucMemberYoungCashUnavailable_();
  }
}

/** Liste blanche de sept valeurs affichées ; aucun tableau de mouvements ni de personnes. */
function ucMemberYoungCashKpis_(display) {
  const labels = UC_MEMBER_YOUNG_CASH_.labels;
  if (!Array.isArray(display) || display.length !== labels.length) throw ucMemberYoungCashUnavailable_();
  return labels.map(function (label, index) {
    const row = display[index];
    if (!Array.isArray(row) || row.length !== 2 || row[0] !== label || typeof row[1] !== 'string' ||
        row[1].length > UC_MEMBER_YOUNG_CASH_.maxDisplayLength || /[\x00-\x1f\x7f]/.test(row[1]) ||
        !ucMemberYoungCashDisplayAllowed_(row[1], index)) {
      throw ucMemberYoungCashUnavailable_();
    }
    // Garder les montants, dates et espaces locaux exactement comme dans le tableau.
    // Une cellule vide demeure vide : l'interface affiche « Non renseigné », sans inventer zéro.
    return {label: label, value: row[1]};
  });
}

/** Types d'affichage attendus ; une note libre dans une cellule KPI n'est pas publiée. */
function ucMemberYoungCashDisplayAllowed_(value, index) {
  if (value === '') return true;
  if (index === 0 || index === 1 || index === 2 || index === 5) {
    return /^(?:[+\-−]?\s*\d[\d .,\u00a0\u202f]*(?:\s*(?:€|EUR))?|(?:€|EUR)\s*[+\-−]?\s*\d[\d .,\u00a0\u202f]*)$/.test(value);
  }
  if (index === 3) return /^(?:\d+|[1-9]\d{0,2}(?:[ .,\u00a0\u202f]\d{3})+)$/.test(value);
  if (index === 4) return /^(?:[0-3]?\d[/.-][01]?\d[/.-]\d{4}|\d{4}-[01]\d-[0-3]\d)(?:[ T][0-2]\d:[0-5]\d(?::[0-5]\d)?)?$/.test(value);
  if (index === 6) return ['Opérations à vérifier', 'Sans contrôle', 'Écart de caisse', 'Rapproché — ouverture provisoire'].indexOf(value) >= 0;
  return false;
}

function ucMemberYoungCashUnavailable_() {
  return new Error('Le tableau de bord de la caisse des jeunes est momentanément indisponible. Réessayez plus tard.');
}
