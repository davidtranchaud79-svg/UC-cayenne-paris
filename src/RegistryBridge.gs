/**
 * Colonnes dérivées O:P du listing annuel. Les références restent celles
 * de Contacts. Aucune création de ligne ni modification de la numérotation.
 */
function regNumberFormula_(line,id,value) {
  const missing='"À relier"';
  const content=id?'IF(AND($M'+line+'&""="'+id+'";COUNTIF($M$2:$M;$M'+line+')=1);'+value+';'+missing+')':missing;
  return '=IF(AND($A'+line+'&""="1";N("UC-LIAISON")=0);'+content+';"")';
}

// Toute autre formule, même accompagnée du marqueur, reste sous le contrôle
// de l'utilisateur. getFormulas renvoie aussi "" pour une valeur manuelle.
function regNumberOwned_(formula,line,column) {
  if(typeof formula!=='string'||!formula)return false;
  const letter=column===0?'A':'B';
  const legacy='=IF(M'+line+'="";"";XLOOKUP(M'+line+';Contacts!$Y$2:$Y;Contacts!$'+letter+'$2:$'+letter+';""))';
  if(formula===legacy)return true;
  const pos=/^=IF\(AND\(\$A([1-9]\d*)&""="1";N\("UC-LIAISON"\)=0\);/.exec(formula);
  if(!pos||Number(pos[1])<2)return false;
  if(formula===regNumberFormula_(pos[1]))return true;
  const id=/\$M\d+&""="([1-9]\d{0,8})"/.exec(formula);
  const value=/=1\);([^;]+);"À relier"\)/.exec(formula);
  if(!id||!value||!(column===0?/^[1-9]\d{0,8}$/:/^"20\d{2}-\d{2,9}"$/).test(value[1]))return false;
  return formula===regNumberFormula_(pos[1],id[1],value[1]);
}

// Fonction pure. Les quatre plages ne contiennent pas l'en-tête.
function regNumberPlan_(listing,contacts,external,formulas) {
  if(![listing,contacts,external,formulas].every(Array.isArray)||external.length!==formulas.length)
    throw new Error('Plages de numérotation incohérentes.');
  const text=v=>String(v==null?'':v).trim();
  const valid=v=>/^[1-9]\d{0,8}$/.test(v);
  // Un doublon avec zéros initiaux empêche aussi la liaison du numéro valide.
  const key=v=>text(v).replace(/^0+(?=\d+$)/,'');
  const name=(row,contact)=>{
    const last=regNorm_(row[contact?2:4]),first=regNorm_(row[3]);
    return /[A-Z]/.test(last)&&/[A-Z]/.test(first)?last+'|'+first:'';
  };
  function unique(rows,select){
    const map=new Map();
    rows.forEach(function(row){
      const k=select(row);
      if(k)map.set(k,map.has(k)?null:row);
    });
    return map;
  }
  const source=unique(listing,r=>key(r[12])),target=unique(external,r=>key(r[12])),linkedById=unique(contacts,r=>key(r[24]));
  const sourceNames=unique(listing,r=>name(r,false)),targetNames=unique(external,r=>name(r,false)),contactNames=unique(contacts,r=>name(r,true));
  const numbers=unique(contacts,r=>key(r[0])),invoices=unique(contacts,r=>text(r[1]));
  let linked=0,unresolved=0;
  const rows=external.map(function(row,i){
    const line=i+2,existing=formulas[i],id=text(row[12]);
    if(!id&&!text(row[3])&&!text(row[4]))return null; // ligne de total ou vide
    if(!Array.isArray(existing)||!regNumberOwned_(existing[0],line,0)||!regNumberOwned_(existing[1],line,1))return null;
    const active=text(row[0])==='1',identity=name(row,false),original=source.get(id),contact=linkedById.get(id);
    const number=contact&&text(contact[0]),invoice=contact&&text(contact[1]);
    if(active&&valid(id)&&target.get(id)===row&&original&&contact&&text(original[0])==='1'&&
       text(original[12])===id&&text(contact[24])===id&&identity&&targetNames.get(identity)===row&&
       sourceNames.get(identity)===original&&contactNames.get(identity)===contact&&
       valid(number)&&numbers.get(number)===contact&&/^20\d{2}-(?!0+$)\d{2,9}$/.test(invoice)&&invoices.get(invoice)===contact){
      linked++;
      return [regNumberFormula_(line,id,number),regNumberFormula_(line,id,'"'+invoice+'"')];
    }
    if(active)unresolved++;
    const pending=regNumberFormula_(line);
    return [pending,pending];
  });
  return {rows:rows,linked:linked,unresolved:unresolved};
}

// Les livres sont ceux contrôlés par regBooks_ et l'appelant détient déjà
// le verrou du registre. Seules les colonnes utiles à la liaison sont lues.
function regRefreshNumbers_(books) {
  const tab='listing 2026',gid=1769495468;
  const target=books&&books.external&&books.external.getSheetByName(tab);
  const unavailable='Liaison des numéros indisponible. Vérifier les onglets et leurs colonnes.';
  const changed='Les listes ont changé. Relancer le contrôle des numéros.';
  if(!target||target.getSheetId()!==gid||!books.contacts)throw new Error(unavailable);
  const listColumns=[[1,1],[4,2],[13,1]],listHeader={0:'Actif (1/0)',3:'Prénom',4:'Nom',12:'N Mat (liaison)'};
  function read(){
    const listing=regReadSource_(books.contacts,tab,922757281,1,listColumns,listHeader);
    const contacts=regReadSource_(books.contacts,'Contacts',1275803827,1,[[1,4],[25,1]],
      {0:'N Mat',1:'N Fact',2:'Nom',3:'Prénom',24:'Identifiant membre interne'});
    const external=regReadSource_(books.external,tab,gid,1,listColumns,listHeader);
    const labels=target.getRange(1,15,1,2).getDisplayValues()[0];
    if(!listing.length||!contacts.length||!external.length||labels[0]!=='N Mat'||labels[1]!=='N Fact')
      throw new Error(unavailable);
    const formulas=target.getRange(2,15,external.length,2).getFormulas();
    return {listing:listing,contacts:contacts,external:external,formulas:formulas};
  }
  const initial=read(),old=initial.formulas;
  const plan=regNumberPlan_(initial.listing,initial.contacts,initial.external,old);
  const summary={linked:plan.linked,unresolved:plan.unresolved},blocks=[];
  plan.rows.forEach(function(pair,i){
    if(!pair||pair[0]===old[i][0]&&pair[1]===old[i][1])return;
    let block=blocks[blocks.length-1];
    if(!block||block.start+block.values.length!==i){
      block={start:i,values:[]};
      blocks.push(block);
    }
    block.values.push(pair);
  });
  if(!blocks.length)return summary;
  // Relire aussi les sources : un matricule peut avoir été réattribué depuis
  // le premier contrôle. Une ligne manuelle ne fait jamais partie d'un bloc.
  if(JSON.stringify(read())!==JSON.stringify(initial))throw new Error(changed);
  for(const block of blocks){
    const count=block.values.length,range=target.getRange(block.start+2,15,count,2);
    if(target.getLastRow()!==old.length+1||range.isPartOfMerge()||
       JSON.stringify(range.getFormulas())!==JSON.stringify(old.slice(block.start,block.start+count)))
      throw new Error(changed);
    range.setFormulas(block.values);
  }
  SpreadsheetApp.flush();
  const expected=plan.rows.map((pair,i)=>pair||old[i]);
  if(JSON.stringify(target.getRange(2,15,old.length,2).getFormulas())!==JSON.stringify(expected))
    throw new Error('Numéros non confirmés. Relire le listing externe.');
  return summary;
}
