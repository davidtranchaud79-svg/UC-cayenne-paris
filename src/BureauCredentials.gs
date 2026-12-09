/**
 * Codes des Bureaux : version 2, hors du classeur partagé.
 * Les codes historiques sont migrés côté serveur vers ScriptProperties avec sel.
 * Ne jamais afficher, retourner ni journaliser les codes ou leurs empreintes.
 */
const UC_BUREAU_SECRET_CFG = Object.freeze({
  bureau:{name:'admin_pin',property:'uc.auth.bureau.v2',cleaned:'uc.auth.bureau.cleaned'},
  jeunes:{name:'jeunes_pin',property:'uc.auth.jeunes.v2',cleaned:'uc.auth.jeunes.cleaned'}
});
function bureauSecretRow_(kind) {
  const cfg=UC_BUREAU_SECRET_CFG[kind];
  if(!cfg)throw new Error('Type de bureau invalide.');
  const sheet=getSpreadsheet_().getSheetByName(UC_APP.sheets.parametres);
  if(!sheet)throw new Error('Paramètres des bureaux introuvables.');
  const n=Math.min(50,Math.max(1,sheet.getLastRow()));
  const rows=sheet.getRange(1,1,n,1).getValues();
  const index=rows.findIndex(function(row){return clean_(row[0])===cfg.name;});
  if(index<0)throw new Error('Configuration de '+kind+' introuvable.');
  return sheet.getRange(index+1,2);
}
function bureauSecretDigest_(kind,salt,code) {
  return accessHash_('UC_BUREAU_AUTH_V2:'+kind+':'+salt+':'+String(code));
}
function bureauSecretRecord_(kind) {
  const cfg=UC_BUREAU_SECRET_CFG[kind];
  if(!cfg)throw new Error('Type de bureau invalide.');
  const props=PropertiesService.getScriptProperties();
  const raw=props.getProperty(cfg.property);
  let record=null;
  if(raw){
    try{record=JSON.parse(raw);}catch(_){throw new Error('Configuration privée du Bureau illisible.');}
    if(!record||record.v!==2||typeof record.s!=='string'||!/^[a-f0-9]{64}$/.test(record.h||'')||
       !/^[A-Za-z0-9-]{36,100}$/.test(record.s)||Object.keys(record).some(function(k){return !['v','s','h'].includes(k);})){
      throw new Error('Configuration privée du Bureau invalide : accès bloqué.');
    }
  }else{
    const code=clean_(bureauSecretRow_(kind).getValue());
    if(!code)return null;
    const salt=Utilities.getUuid().replace(/-/g,'')+Utilities.getUuid().replace(/-/g,'');
    record={v:2,s:salt,h:bureauSecretDigest_(kind,salt,code)};
    const serialized=JSON.stringify(record);
    props.setProperty(cfg.property,serialized);
    if(props.getProperty(cfg.property)!==serialized)throw new Error('Sauvegarde privée du code impossible.');
  }
  // Contrôler à chaque lecture : un ancien script ou une restauration peut remettre
  // un code en clair, même si le marqueur "cleaned" est déjà à 1.
  // L'empreinte privée est vérifiée AVANT de toucher la cellule publique.
  const cell=bureauSecretRow_(kind);
  if(clean_(cell.getValue())){
    cell.clearContent();
    if(clean_(cell.getValue()))throw new Error('Effacement du code historique non confirmé.');
  }
  if(props.getProperty(cfg.cleaned)!=='1')props.setProperty(cfg.cleaned,'1');
  return record;
}
function bureauSecretVersion_(kind) {
  const record=bureauSecretRecord_(kind);
  return record?record.h:'';
}
function bureauSecretCheck_(kind,code) {
  // Première connexion : sécuriser les deux codes, même si un seul Bureau ouvre sa session.
  const companion=bureauSecretRecord_('bureau');
  const youth=bureauSecretRecord_('jeunes');
  const record=kind==='bureau'?companion:kind==='jeunes'?youth:null;
  if(!record)return '';
  return bureauSecretDigest_(kind,record.s,clean_(code))===record.h?record.h:'';
}
function bureauSecretSet_(kind,code) {
  const cfg=UC_BUREAU_SECRET_CFG[kind],value=clean_(code);
  if(!cfg)throw new Error('Type de bureau invalide.');
  if(value.length<8||value.length>80||/^[=+@-]/.test(value))throw new Error('Le code doit contenir 8 à 80 caractères et ne pas commencer par un signe de formule.');
  const other=kind==='bureau'?'jeunes':'bureau';
  if(bureauSecretCheck_(other,value))throw new Error('Les codes du Bureau des jeunes et des compagnons doivent être différents.');
  const salt=Utilities.getUuid().replace(/-/g,'')+Utilities.getUuid().replace(/-/g,'');
  const record={v:2,s:salt,h:bureauSecretDigest_(kind,salt,value)};
  const props=PropertiesService.getScriptProperties();
  const serialized=JSON.stringify(record);
  props.setProperty(cfg.property,serialized);
  if(props.getProperty(cfg.property)!==serialized)throw new Error('Sauvegarde du nouveau code impossible.');
  props.deleteProperty(cfg.cleaned);
  bureauSecretRecord_(kind);
  return record.h;
}

/**
 * Diagnostic sans aucune valeur de code/empreinte. Visible uniquement au Bureau principal.
 * Un statut "privé" n'atteste pas que les anciens codes n'ont jamais été exposés :
 * il faut les renouveler depuis Réglages.
 */
function getBureauCredentialSecurityStatus(token) {
  assertAdmin_(token);
  const props=PropertiesService.getScriptProperties();
  const result={};
  [['bureau','compagnons'],['jeunes','jeunes']].forEach(function(pair) {
    const kind=pair[0],name=pair[1],cfg=UC_BUREAU_SECRET_CFG[kind];
    const record=bureauSecretRecord_(kind);
    const cell=bureauSecretRow_(kind);
    const sheetEmpty=!clean_(cell.getValue());
    result[name]={privateConfigured:!!record,sharedSheetEmpty:sheetEmpty,
      safe:!!record&&sheetEmpty&&props.getProperty(cfg.cleaned)==='1'};
  });
  return {codes:result,canRotate:true,
    notice:'La sécurisation du stockage ne remplace pas le renouvellement des anciens codes, qui ont pu être consultés avant migration.'};
}
