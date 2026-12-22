/*
 * Le lien est M (listing) = Y (Contacts). A et B de Contacts dépendent de la
 * position des lignes. Ne jamais trier/supprimer une ligne pour une sortie.
 * Le contrôle des droits et le verrou sont assurés par le registre.
 */
function registryContacts_(book,op,dryRun) {
  function stop(message){return {ok:false,message:message};}
  function str(v){return v==null?'':String(v).trim();}
  function email(v){return str(v).toLowerCase();}
  function role(v){return regRole_(str(v));}
  const expected={'listing 2026':922757281,Contacts:1275803827,Mouvements:1930041201,Archives:1930041202};
  function table(name,header) {
    const sheet=book.getSheetByName(name);
    if(!sheet||sheet.getSheetId()!==expected[name])return null;
    const length=sheet.getLastRow();
    if(length<1||length>6000)return null;
    const range=sheet.getRange(1,1,length,header.length);
    // Pour une réparation, vérifier les clés réelles même si un format masque la valeur.
    const rows=op.type==='Fusion'?range.getValues():range.getDisplayValues();
    if(header.some(function(h,i){return h&&str(rows[0][i])!==h;}))return null;
    return {sheet:sheet,rows:rows.slice(1).map(function(v,i){return {row:i+2,v:v};}),reload:()=>table(name,header)};
  }
  const listing=table('listing 2026',['Actif (1/0)','Statut','Cayenne','Prénom','Nom','Nom de province','Métier','Téléphone','Email','Adresse','Code postal','Ville','N Mat (liaison)','Ordre de classement','N Mat','N Fact']);
  const contacts=table('Contacts',['N Mat','N Fact','Nom','Prénom','Statut','Email','Paiement','Type d’envoi','Envoyer','Appel à cotisation envoyé','Relance envoyée','Reçu fiscal envoyé','Template Key','Envoyé le','Erreur','Note','Téléphone','Adresse','Code postal','Ville','Cayenne','Nom de province','Métier','Ordre de classement','Identifiant membre interne','N Fact avant renumérotation']);
  const m=op.after, prior=op.before||{}, fields=op.fields||[], sync=op.type==='Synchronisation';
  const name=regName_(m.nom,m.prenom), reverse=regName_(m.prenom,m.nom), marker='[Registre '+op.id+']';
  const known=str(m.contactId||prior.contactId);
  if(!op.id||!regNorm_(m.nom)||!regNorm_(m.prenom)||(op.type!=='Fusion'&&prior.contactId&&str(prior.contactId)!==known)||typeof m.actif!=='boolean'||(known&&!/^[1-9]\d{0,8}$/.test(known)))return stop('Identité ou identifiant du publipostage à vérifier.');
  if(op.type==='Coordonnées'||op.type==='Annulation'&&op.contactEdit===true){
    // L'historique de cette correction est dans le registre. Aucun mouvement de
    // sortie ou d'entrée, aucune création, aucune action de publipostage.
    const cols={province:[5,21],metier:[6,22],telephone:[7,16],email:[8,5],adresse:[9,17],cp:[10,18],ville:[11,19]};
    if(!op.before||!m.id||['id','nom','prenom','contactId','statut','situation','actif','cayenne'].some(k=>prior[k]!==m[k])||
       fields.some(k=>k!=='secteur'&&!Object.prototype.hasOwnProperty.call(cols,k)))
      return stop('La correction doit conserver l’identité, la situation et le matricule de la fiche.');
    const keys=Object.keys(cols).filter(k=>fields.includes(k)&&str(prior[k])!==str(m[k]));
    if(!keys.length)return {ok:true,message:'Aucun champ de publipostage concerné.'};
    if(!listing||!contacts)return stop('Structure du publipostage à vérifier avant toute modification.');
    const addresses=keys.includes('email')?[email(prior.email),email(m.email)].filter(Boolean):[];
    const targets=[{tab:listing,id:12,nom:4,prenom:3,mail:8},{tab:contacts,id:24,nom:2,prenom:3,mail:5}];
    const phone=v=>str(v).replace(/\D/g,'').replace(/^(?:0033|33)(?=\d{9}$)/,'0')||str(v);
    const patches=[];
    function candidatesFor(t,values){
      return values.filter(r=>(known&&str(r.v[t.id])===known)||
        [name,reverse].includes(regName_(r.v[t.nom],r.v[t.prenom]))||addresses.includes(email(r.v[t.mail])));
    }
    function followsListing(formula,row,key){
      const lookup=letter=>"XLOOKUP($Y"+row+";'listing 2026'!$M$2:$M;'listing 2026'!$"+letter+"$2:$"+letter+';"")';
      const source=lookup(String.fromCharCode(65+cols[key][0]));
      const allowed=['='+source,'='+source+'&""'];
      if(key==='email')allowed.push('=IF('+lookup('A')+'=1;'+source+'&"";"")','=IF('+lookup('A')+'=1;'+source+';"")',
        '=REGEXREPLACE('+source+';"^\\s+|\\s+$";"")');
      const compact=f=>f.toUpperCase().replace(/,/g,';').replace(/\s*(\$|[();=!&])\s*/g,'$1');
      return allowed.some(f=>compact(f)===compact(formula));
    }
    for(const [i,t] of targets.entries()){
      const matches=candidatesFor(t,t.tab.rows),hit=matches[0];
      if(!hit&&(!known||i===1))continue;
      if(!known||matches.length!==1||str(hit.v[t.id])!==known||regName_(hit.v[t.nom],hit.v[t.prenom])!==name)
        return stop('Vérifier le nom, les doublons d’adresse et le lien M/Y entre le listing et Contacts.');
      t.hit=hit;
      t.formulas=t.tab.sheet.getRange(hit.row,1,1,t.id+1).getFormulas()[0];
      for(const key of keys){
        const index=cols[key][i],current=str(hit.v[index]),value=str(m[key]),formula=t.formulas[index];
        const compare=key==='email'?email:key==='telephone'?phone:str;
        if(current&&compare(current)!==compare(prior[key])&&compare(current)!==compare(value))
          return stop('Une coordonnée diffère déjà dans '+(i?'Contacts':'le listing')+'. Vérifier la fiche avant de la remplacer.');
        if(i&&formula){
          if(!followsListing(formula,hit.row,key))return stop('Une formule personnalisée de Contacts doit être vérifiée.');
          continue;
        }
        // Un contact désactivé peut volontairement avoir une adresse vide.
        if(i&&key==='email'&&!current&&str(targets[0].hit.v[0])!=='1')continue;
        if(current===value)continue;
        if(formula)return stop('Une cellule du listing à modifier est calculée. Vérifier la formule.');
        patches.push({sheet:t.tab.sheet,row:hit.row,col:index+1,value:regSafe_(value),existing:!!current&&!!str(prior[key])});
      }
    }
    if(!known)return {ok:true,message:'Aucune fiche de publipostage liée. Aucun ajout.'};
    const shared=patches.some(p=>p.value)&&!registryMailPrivate_(book);
    if(shared){
      // Aucun ajout dans une cellule vide d’un fichier dont le partage privé n’est pas établi.
      if(!m.actif||str(targets[0].hit.v[0])!=='1'||patches.some(p=>p.value&&!p.existing))
        return stop('Partage privé du publipostage non vérifié. Aucun ajout de coordonnées dans ce classeur.');
      if(op.publishExisting!==true)return {ok:false,publication:true,
        message:'Le publipostage peut être partagé par lien. Les valeurs déjà renseignées ne seront remplacées qu’avec votre accord.'};
    }
    const result={ok:true,ids:{contactId:known},message:!patches.length?'Coordonnées déjà à jour dans le publipostage.':
      targets[1].hit?'Correction des coordonnées dans le listing et Contacts.':'Correction du listing sans créer de contact.'};
    if(!targets[1].hit&&m.actif&&m.statut!=='Visiteur'){
      result.incomplete=true;
      result.message+=' Contact lié manquant. Vérifier la liaison M/Y avant de synchroniser.';
    }
    if(dryRun||!patches.length)return result;
    // Refuser une modification concurrente, y compris un changement de formule
    // ou un nouveau doublon sur une ligne qui existait déjà au premier contrôle.
    for(const [i,t] of targets.entries()){
      const sheet=t.tab.sheet,hit=t.hit;
      if(sheet.getLastRow()!==t.tab.rows.length+1)return stop('Le publipostage vient de changer. Relancer la correction.');
      const rows=sheet.getRange(1,1,t.tab.rows.length+1,t.id+1).getDisplayValues().slice(1).map((v,n)=>({row:n+2,v}));
      const matches=candidatesFor(t,rows);
      if(!hit&&!matches.length)continue;
      if(!hit||matches.length!==1||matches[0].row!==hit.row||
         [0,t.id,t.nom,t.prenom,t.mail,...keys.map(k=>cols[k][i])].some(j=>matches[0].v[j]!==hit.v[j]))
        return stop('La fiche du publipostage vient de changer. Relancer la correction.');
      const formulas=sheet.getRange(hit.row,1,1,t.id+1).getFormulas()[0];
      if(keys.some(k=>formulas[cols[k][i]]!==t.formulas[cols[k][i]]))return stop('Une formule du publipostage vient de changer.');
    }
    patches.forEach(p=>p.sheet.getRange(p.row,p.col).setValue(p.value));
    return result;
  }
  const journal=table('Mouvements',["Date d'effet",'N Mat','Nom','Prénom','Mouvement','Ancien statut','Nouveau statut','Cayenne destination','Observations','Traitement','Date de traitement','Email','Erreur de traitement']);
  const archive=table('Archives',['N Mat','Nom','Prénom','Dernier statut','Date de sortie','Motif','Cayenne destination','Observations','Historique - N Mat','Historique - N Fact','Historique - Nom','Historique - Prénom','Historique - Statut','Historique - Email','Historique - Paiement','Historique - Type d’envoi','Historique - Envoyer','Historique - Appel à cotisation envoyé','Historique - Relance envoyée','Historique - Reçu fiscal envoyé','Historique - Template Key','Historique - Envoyé le','Historique - Erreur','Historique - Note','Date de réintégration']);
  if(!listing||!contacts||!journal||!archive)return stop('Structure du publipostage à vérifier avant toute modification.');
  if(op.type==='Fusion'){
    // Le serveur a vérifié la sélection et recueille l’accord de partage.
    // Les seules valeurs recopiées proviennent des deux lignes du même classeur.
    const link=op.relink||{},from=str(link.from),to=str(link.to),short=link.listing||{},full=link.contacts||{};
    const address=email(m.email);
    // getValues peut perdre le zéro initial d’un numéro affiché sur dix chiffres.
    const phone=v=>typeof v==='number'&&/^[1-9]\d{8}$/.test(str(v))?'0'+v:
      str(v).replace(/\D/g,'').replace(/^(?:0033|33)(?=\d{9}$)/,'0');
    const validName=v=>typeof v==='string'&&regNorm_(v)&&
      !/^[\s]*[=+@’'-]|[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/.test(v);
    if(![from,to].every(v=>/^[1-9]\d{0,8}$/.test(v))||from===to||str(m.contactId)!==to||
       ![short.nom,short.prenom,full.nom,full.prenom].every(validName)||regName_(full.nom,full.prenom)!==name||
       prior.contactId&&![from,to].includes(str(prior.contactId))||
       !m.actif||m.situation!=='Actif'||!['Sociétaire','Aspirant'].includes(m.statut)||
       !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(address)||!/^0[1-9]\d{8}$/.test(phone(m.telephone)))
      return stop('La réparation nécessite deux clés distinctes et une fiche active avec identité, rang, téléphone et e-mail vérifiés.');
    const original=regName_(short.nom,short.prenom);
    const names=[original,regName_(short.prenom,short.nom),name,reverse];
    const linked=v=>[from,to].includes(str(v).replace(/^0+(?=\d)/,''));
    function find(tab,key,last,mail){
      return tab.rows.filter(({v})=>linked(v[key])||names.includes(regName_(v[last],v[3]))||email(v[mail])===address);
    }
    function follows(formula,row,source){
      const lookup="=XLOOKUP($Y"+row+";'listing 2026'!$M$2:$M;'listing 2026'!$"+source+"$2:$"+source+';"")';
      const compact=f=>f.toUpperCase().replace(/,/g,';').replace(/\s*(\$|[();=!&])\s*/g,'$1');
      return [compact(lookup),compact(lookup)+'&""'].includes(compact(formula));
    }
    const tabs=[listing,contacts,journal,archive];
    function check([l,c,j,a]){
      if(!l||!c||!j||!a)return stop('Structure du publipostage modifiée. Relancer le contrôle.');
      if(j.rows.some(r=>linked(r.v[1]))||a.rows.some(r=>linked(r.v[0])))
        return stop('Un des deux identifiants est référencé dans Mouvements ou Archives. Vérifier son historique avant de les réunir.');
      const ls=find(l,12,4,8),cs=find(c,24,2,5),lr=ls[0],cr=cs[0];
      if(ls.length!==1||cs.length!==1||str(lr.v[12])!==to||![from,to].includes(str(cr.v[24])))
        return stop('Liaison M/Y ambiguë. Vérifier les clés réattribuées, les homonymes et les adresses en double dans le listing et Contacts.');
      const lv=lr.v,cv=cr.v;
      if(![lv[3],lv[4],cv[2],cv[3]].every(validName)||![original,name].includes(regName_(lv[4],lv[3]))||regName_(cv[2],cv[3])!==name)
        return stop('L’identité du listing ou de Contacts diffère des fiches sélectionnées. Relancer le contrôle.');
      if(str(lv[0])!=='1'||regNorm_(lv[2])!=='PARIS'||role(lv[1])!==m.statut||role(cv[4])!==m.statut)
        return stop('Activité, cayenne ou rang différent dans le listing ou Contacts. Vérifier les deux fiches.');
      if(email(lv[8])!==address||email(cv[5])!==address||phone(lv[7])!==phone(m.telephone)||
         str(cv[16])&&phone(cv[16])!==phone(m.telephone))
        return stop('Vérifier les deux adresses e-mail et le téléphone du listing. Les coordonnées ne concordent plus.');
      const lf=l.sheet.getRange(lr.row,1,1,13).getFormulas()[0],cf=c.sheet.getRange(cr.row,1,1,25).getFormulas()[0];
      if(lf.some(Boolean)||[2,3,4,5,24].some(i=>cf[i])||[...'HJKLCFG'].some((source,i)=>!follows(cf[16+i],cr.row,source)))
        return stop('Formule inattendue dans le listing ou Contacts. Vérifier les cellules saisies et les recherches Q à W liées à Y.');
      return {ok:true,listing:lr.row,contact:cr.row,values:[lv.slice(0,13),cv.slice(2,6),str(cv[24])],
        formulas:[lf,cf],lengths:[l,c,j,a].map(t=>t.rows.length)};
    }
    const state=check(tabs);
    if(!state.ok)return state;
    const [lv,cv,key]=state.values,rename=lv[3]!==cv[1]||lv[4]!==cv[0],relink=key!==to;
    const result={ok:true,ids:{contactId:to},message:!rename&&!relink?'Le listing et Contacts sont déjà reliés au même identifiant.':
      'Identité reprise de Contacts et liaison Y sur la clé M du listing. Aucun changement de facture, d’envoi ou d’historique.'};
    if(dryRun||(!rename&&!relink))return result;
    // Relire aussi les autres lignes avant chaque écriture. Un second essai
    // accepte une première étape terminée, sans toucher à une autre personne.
    function unchanged(){return JSON.stringify(check(tabs.map(t=>t.reload())))===JSON.stringify(state);}
    if(!unchanged())return stop('Le publipostage vient de changer. Relancer la vérification des deux fiches.');
    if(rename){
      listing.sheet.getRange(state.listing,4,1,2).setValues([[cv[1],cv[0]]]);
      lv[3]=cv[1];lv[4]=cv[0];
      if(!unchanged())return stop('Le listing a été renommé, puis le publipostage a changé. Vérifier la liaison Y avant de relancer.');
    }
    if(relink)contacts.sheet.getRange(state.contact,25).setValue(lv[12]);
    return result;
  }
  if(op.before&&(op.type==='Identité'||op.type==='Annulation'&&(prior.nom!==m.nom||prior.prenom!==m.prenom))){
    // Corriger uniquement les cellules de nom. Pas de création, de réactivation,
    // de changement de matricule ni de réécriture des mouvements historiques.
    const oldName=regName_(prior.nom,prior.prenom), keys=[oldName,regName_(prior.prenom,prior.nom),name,reverse];
    const address=email(prior.email), patches=[];
    if(!regNorm_(prior.nom)||!regNorm_(prior.prenom)||prior.id!==m.id||str(prior.contactId)!==str(m.contactId)||
       [m.nom,m.prenom].some(v=>/^[=+@-]/.test(str(v))))return stop('Identité ou liaison du publipostage invalide.');
    const targets=[
      {tab:listing,id:12,mail:8,first:3,fields:['prenom','nom']},
      {tab:contacts,id:24,mail:5,first:2,fields:['nom','prenom']}
    ];
    for(const t of targets){
      const rows=t.tab.rows.filter(function(r){
        return (known&&str(r.v[t.id])===known)||keys.includes(regName_(r.v[t.first],r.v[t.first+1]))||
          (address&&email(r.v[t.mail])===address);
      });
      if(!rows.length&&(!known||t.tab===contacts))continue;
      if(!known||rows.length!==1||str(rows[0].v[t.id])!==known)
        return stop('Identité ambiguë ou liaison M/Y introuvable. Vérifier le listing et Contacts.');
      const hit=rows[0], row=hit.v, formulas=t.tab.sheet.getRange(hit.row,t.first+1,1,2).getFormulas()[0];
      if(address&&email(row[t.mail])&&email(row[t.mail])!==address)
        return stop('Adresse différente dans le publipostage. Vérifier le rattachement de la fiche.');
      const currentName=t.tab===listing?regName_(row[4],row[3]):regName_(row[2],row[3]);
      if((t.tab===listing||!formulas.some(Boolean))&&currentName!==oldName&&currentName!==name)
        return stop('L’identité du publipostage ne correspond ni à la fiche initiale ni à la correction.');
      const pending=[];
      for(let i=0;i<2;i++){
        const key=t.fields[i],current=str(row[t.first+i]),formula=formulas[i];
        if(formula&&t.tab===contacts){
          const column=key==='nom'?'E':'D';
          const expected="=XLOOKUP($Y"+hit.row+";'listing 2026'!$M$2:$M;'listing 2026'!$"+column+"$2:$"+column+';"")';
          const compact=f=>f.toUpperCase().replace(/,/g,';').replace(/\s/g,'');
          if(![compact(expected),compact(expected)+'&""'].includes(compact(formula)))
            return stop('Formule de nom personnalisée dans Contacts. Vérifier la liaison au listing.');
          // Une formule liée au listing suit sa correction, y compris en cas de relance.
          if(![regNorm_(prior[key]),regNorm_(m[key])].includes(regNorm_(current)))
            return stop('Le nom affiché par Contacts diffère de la fiche liée.');
          continue;
        }
        if(regNorm_(current)!==regNorm_(prior[key])&&current!==str(m[key]))
          return stop('Le nom du publipostage diffère de la fiche. Vérifier la correspondance.');
        if(prior[key]===m[key]||current===str(m[key]))continue;
        if(formula)return stop('Une cellule de nom du listing est calculée. Vérifier la formule.');
        pending.push({column:t.first+i+1,value:regSafe_(m[key])});
      }
      if(pending.length)patches.push({tab:t.tab,row:hit.row,column:pending[0].column,values:pending.map(p=>p.value)});
      t.hit=hit;t.formulas=formulas;
    }
    if(!known)return {ok:true,message:'Aucune fiche de publipostage liée. Aucun ajout.'};
    if(patches.length&&!registryMailPrivate_(book))
      return stop('Partage privé du publipostage non vérifié. Contrôler le nom dans cette liste.');
    const result={ok:true,ids:{contactId:known},message:patches.length?
      (targets[1].hit?'Correction du nom dans le listing et Contacts.':'Correction du nom dans le listing sans créer de contact.'):'Identité déjà à jour dans le publipostage.'};
    if(!targets[1].hit&&m.actif&&m.statut!=='Visiteur'){
      result.incomplete=true;
      result.message+=' Contact lié manquant. Vérifier la liaison M/Y avant de synchroniser.';
    }
    if(dryRun||!patches.length)return result;
    // Recontrôler les deux lignes avant la première écriture, notamment après la vérification Drive.
    for(const t of targets){
      const sheet=t.tab.sheet,hit=t.hit;
      if(sheet.getLastRow()!==t.tab.rows.length+1)return stop('Le publipostage vient de changer. Relancer la correction.');
      if(!hit)continue;
      const row=sheet.getRange(hit.row,1,1,t.id+1).getDisplayValues()[0];
      const formulas=sheet.getRange(hit.row,t.first+1,1,2).getFormulas()[0];
      if([t.id,t.mail,t.first,t.first+1].some(i=>row[i]!==hit.v[i])||formulas.some((f,i)=>f!==t.formulas[i]))
        return stop('La fiche du publipostage vient de changer. Relancer la correction.');
    }
    patches.forEach(p=>p.tab.sheet.getRange(p.row,p.column,1,p.values.length).setValues([p.values]));
    return result;
  }
  if(!m.actif&&['À confirmer','Mutation à dater'].includes(m.situation))return stop('Confirmer la situation avant de répercuter la fiche sur le publipostage.');
  const ranks={'Mère / Dh':['Mère / Dh','Mère',1],'Sociétaire':['Sociétaire','Sociétaire',3],
    'Aspirant':['Aspirant','Aspirant',4],'Compagnon':['Compagnons','Compagnons',5],
    'Compagnon vétéran':['Compagnons vétéran','Compagnons vétéran',7],'Visiteur':['Visiteur','',99]};
  const rank=ranks[m.statut];
  if(!Array.isArray(rank))return stop('Statut non reconnu dans le publipostage.');
  const active=m.actif&&m.statut!=='Visiteur', exit=!m.actif, beforeActive=prior.actif&&prior.statut!=='Visiteur';
  if(active&&regNorm_(m.cayenne)!=='PARIS')return stop('L’affectation du membre à Paris doit être confirmée.');
  const recorded=journal.rows.filter(function(r){return str(r.v[8]).startsWith(marker);});
  if(recorded.length){
    const row=recorded[0].v;
    if(recorded.length!==1||regName_(row[2],row[3])!==name||(known&&str(row[1])!==known))return stop('Écriture en double ou mouvement incohérent dans le publipostage.');
    if(!sync)return {ok:true,message:'Mouvement déjà inscrit au publipostage.',ids:{contactId:str(row[1])}};
  }
  function candidates(tab,index,last,first,id) {
    return tab.rows.filter(function(r){
      const k=regName_(r.v[last],r.v[first]);
      return (id&&str(r.v[index])===id)||k===name||k===reverse;
    });
  }
  const matches=candidates(listing,12,4,3,known);
  const rec=matches[0];
  if(matches.length>1||(rec&&(regName_(rec.v[4],rec.v[3])!==name||known&&str(rec.v[12])!==known))||(!rec&&known))
    return stop('Identité ambiguë ou identifiant M différent dans le listing. Rapprochement nécessaire.');
  const stored=rec?str(rec.v[12]):'';
  if(rec&&(!/^[1-9]\d{0,8}$/.test(stored)||listing.rows.filter(function(x){return str(x.v[12])===stored;}).length!==1))
    return stop('Identifiant M absent ou dupliqué dans le listing.');
  const links=candidates(contacts,24,2,3,stored), contact=links[0];
  if(links.length>1||(contact&&(!stored||str(contact.v[24])!==stored||regName_(contact.v[2],contact.v[3])!==name)))
    return stop('Contact sans liaison certaine avec le listing. Vérifier les colonnes M et Y.');
  if(!rec&&exit)return {ok:true,message:'Aucune fiche de publipostage à désactiver.'};
  const admission=op.type==='Admission',confirmation=op.type==='Confirmation';
  if(!rec&&!admission&&!confirmation&&!sync&&op.type!=='Réintégration')return stop('Fiche absente du listing. Vérifier son identité avant synchronisation.');
  if(rec&&admission&&listing.sheet.getRange(rec.row,13).getNote()!==marker)
    return stop('Une fiche existe déjà dans le listing. Vérifier la réintégration.');
  const old=rec?rec.v:[],nom=old[4]||m.nom,prenom=old[3]||m.prenom;
  if(rec&&(!['0','1'].includes(str(old[0]))||(!known&&email(old[8])&&email(old[8])!==email(prior.email)&&email(old[8])!==email(m.email))))
    return stop('L’activité ou l’adresse de la fiche existante doit être vérifiée.');
  if(active&&!contact&&!admission&&!sync&&op.type!=='Réintégration'&&beforeActive)
    return stop('Fiche sans contact lié. Vérifier puis synchroniser le membre.');
  const flags=sync||admission||confirmation||exit||beforeActive!==active||op.type==='Réintégration';
  const rankChange=active&&(flags||fields.includes('statut')||op.type==='Changement de rang')||m.statut==='Visiteur'&&!exit;
  if(rec&&rankChange&&!sync&&!admission&&!confirmation&&role(old[1])!==prior.statut&&role(old[1])!==m.statut)
    return stop('Le rang du listing diffère du registre. Vérifier la fiche avant synchronisation.');
  if(rec&&!flags&&active!==(str(old[0])==='1'))return stop('Activité différente dans le listing. Vérifier la fiche avant synchronisation.');
  if(rec&&active&&str(old[0])==='0'&&beforeActive&&!sync&&!admission)return stop('La fiche est inactive dans le listing. Vérifier la réintégration.');
  const ids=listing.rows.map(function(x){return x.v[12];}).concat(contacts.rows.map(function(x){return x.v[24];}),archive.rows.map(function(x){return x.v[0];}));
  const next=ids.reduce(function(n,x){return /^\d+$/.test(str(x))?Math.max(n,Number(x)):n;},0)+1;
  if(!rec&&(!Number.isSafeInteger(next)||next>999999999))return stop('Vérifier le prochain identifiant interne du listing.');
  const id=stored||String(next), cid=Number(id);
  const changes={}, edits={};
  if(flags)changes[1]=active?1:0;
  if(rankChange){changes[2]=rank[0];changes[14]=rank[2];}
  if(!rec){changes[4]=m.prenom;changes[5]=m.nom;changes[13]=cid;}
  const columns={cayenne:3,province:6,metier:7,telephone:8,email:9,adresse:10,cp:11,ville:12};
  const issues=[],held=new Set();
  const linked={3:5,4:4,5:2,6:9,17:8,18:10,19:11,20:12,21:3,22:6,23:7};
  const labels={cayenne:'cayenne',province:'province',metier:'métier',telephone:'téléphone',email:'e-mail',adresse:'adresse',cp:'code postal',ville:'ville'};
  if(sync&&rec){
    // Une synchronisation peut combler un vide, mais n'arbitre pas entre des
    // données différentes du registre, du listing et du contact de facturation.
    const phone=v=>str(v).replace(/[^0-9]/g,'').replace(/^(?:0033|33)(?=\d{9}$)/,'0').replace(/^([1-9]\d{8})$/,'0$1')||str(v);
    for(const [key,col] of Object.entries(columns)){
      const peer=Object.keys(linked).find(c=>linked[c]===col);
      const normalize=key==='email'?email:key==='telephone'?phone:key==='cayenne'?regNorm_:str;
      const values=[old[col-1],contact&&contact.v[peer-1],key==='cayenne'&&exit?'':m[key]];
      if(new Set(values.filter(v=>str(v)).map(normalize)).size>1){
        held.add(col);issues.push(labels[key]);
      }
    }
    // Ne jamais réactiver ou masquer une adresse litigieuse via une formule
    // conditionnelle, ni s'en servir pour créer un nouveau contact.
    if(held.has(9)&&(str(old[0])!==(active?'1':'0')||active&&!contact))
      return stop('E-mail contradictoire. Vérifier le listing et Contacts avant de modifier la diffusion.');
  }
  Object.keys(columns).forEach(function(key){
    if(held.has(columns[key]))return;
    if(!rec||(!exit&&((sync&&str(m[key]))||(!sync&&fields.includes(key))))||
      (key==='cayenne'&&(op.type==='Réintégration'||fields.includes('cayenne')))){
      const current=str(old[columns[key]-1]);
      changes[columns[key]]=sync&&current?current:key==='cayenne'?str(m.cayenne||'Paris').toUpperCase():str(m[key]);
    }
  });
  // Ne pas diffuser d'identités ni de coordonnées inédites à un dossier public.
  const discloses=!rec||[6,7,8,9,10,11,12].some(function(col){return str(changes[col])&&str(changes[col])!==str(old[col-1]);});
  if(discloses&&!registryMailPrivate_(book)){
    if(!sync||!rec)return stop('Accès restreint au publipostage non vérifié. Réserver le classeur aux personnes nommées puis relancer, ou vérifier manuellement les coordonnées.');
    for(const col of [6,7,8,9,10,11,12])if(str(changes[col])&&!str(old[col-1]))delete changes[col];
    issues.push('partage privé non vérifié, coordonnées non ajoutées');
  }
  const targetMail=email(9 in changes?changes[9]:old[8]);
  if(targetMail&&(targetMail!==email(old[8])||active&&(!contact||str(old[0])!=='1'))&&
    (listing.rows.some(x=>x!==rec&&email(x.v[8])===targetMail)||contacts.rows.some(x=>x!==contact&&email(x.v[5])===targetMail)))
    return stop('Cette adresse email existe sur une autre fiche du publipostage.');
  const formulas=rec?listing.sheet.getRange(rec.row,1,1,14).getFormulas()[0]:[];
  if(Object.keys(changes).some(function(col){return formulas[col-1]&&str(old[col-1])!==str(changes[col]);}))
    return stop('Une donnée du listing à modifier est calculée. Vérifier la formule.');
  const last=listing.rows[listing.rows.length-1];
  if(!rec&&last&&!/^=SUM\(A2:A\d+\)$/i.test(listing.sheet.getRange(last.row,1).getFormula()))
    return stop('Ligne de total du listing introuvable. Insertion suspendue.');
  const archives=archive.rows.filter(function(x){return !x.v[24]&&(str(x.v[0])===id||regName_(x.v[1],x.v[2])===name);});
  const previous=archives[0];
  if((flags||active&&!contact)&&(archives.length>1||previous&&(str(previous.v[0])!==id||regName_(previous.v[1],previous.v[2])!==name)))
    return stop('Archive de publipostage ambiguë. Vérifier le matricule et le nom.');
  const lrow=rec?rec.row:(last?last.row:2), crow=contact?contact.row:contacts.rows.length+2;
  const cf=contact?contacts.sheet.getRange(crow,1,1,26).getFormulas()[0]:[];
  const adjustMail=flags&&(!sync||!held.has(9)&&(!active||!str(contact&&contact.v[5])));
  if(contact&&Object.keys(linked).some(function(col){
    if(col==='6'&&!adjustMail&&sync)return false;
    if(!(linked[col] in changes)&&!(col==='6'&&adjustMail))return false;
    const f=cf[col-1];
    if(f){
      const target=String.fromCharCode(64+linked[col]);
      return !f.includes("'listing 2026'!$"+target+"$2:$"+target)||!f.toUpperCase().replace(/,/g,';').replace(/\s/g,'').includes('XLOOKUP($Y'+crow+';');
    }
    if(col==='6'&&flags)return false;
    if(col==='5'){if(rankChange)edits[5]=rank[1];}
    else if(!sync||!str(contact.v[col-1]))edits[col]=changes[linked[col]];
    return false;
  }))return stop('Une formule personnalisée de Contacts doit être vérifiée.');
  if(contact&&rankChange){
    if(cf[23]&&str(contact.v[23])!==str(rank[2]))return stop('Ordre de classement calculé à vérifier.');
    if(!cf[23])edits[24]=rank[2];
  }
  if(contact&&!active&&cf[8])return stop('Sélection d’envoi calculée. Vérifier la désactivation du contact.');
  if((!contact&&active&&crow>contacts.sheet.getMaxRows())||journal.rows.length+2>journal.sheet.getMaxRows()||
    (exit&&contact&&!previous&&archive.rows.length+2>archive.sheet.getMaxRows()))
    return stop('Agrandir les onglets du publipostage avant de relancer le mouvement.');
  const date=regDate_(op.date);
  const result={ok:true,ids:{contactId:id},message:active?
    (contact?'Listing et contact lié. Factures conservées.':'Ajout en fin de Contacts sans renuméroter les autres fiches.') :
    (exit?'Désactivation du publipostage. Historique conservé.':'Visiteur hors publipostage. Fiche du listing conservée.')};
  if(issues.length){
    result.incomplete=true;
    result.message='Écarts conservés dans le listing ou Contacts : '+issues.join(', ')+'. '+result.message;
  }
  if(dryRun)return result;
  // Les scripts historiques du publipostage peuvent avoir déplacé des fiches pendant la lecture.
  if([listing,contacts,journal,archive].some(function(t){return t.sheet.getLastRow()!==t.rows.length+1;})||
      rec&&str(listing.sheet.getRange(lrow,13).getDisplayValue())!==id||
      contact&&str(contacts.sheet.getRange(crow,25).getDisplayValue())!==id)
    return stop('Le publipostage vient de changer. Relancer le mouvement.');
  if(sync){
    // La clé M/Y ne suffit pas si un éditeur a saisi une autre valeur entre-temps.
    for(const [tab,hit,original] of [[listing,rec,formulas],[contacts,contact,cf]]){
      if(!hit)continue;
      const range=tab.sheet.getRange(hit.row,1,1,original.length);
      if(range.getDisplayValues()[0].some((v,i)=>v!==hit.v[i])||
         range.getFormulas()[0].some((f,i)=>f!==original[i]))
        return stop('La fiche du publipostage vient de changer. Relancer la synchronisation.');
    }
  }

  // N’utiliser dans les formules que les positions calculées par le serveur.
  function lookup(col){return "XLOOKUP($Y"+crow+";'listing 2026'!$M$2:$M;'listing 2026'!$"+col+"$2:$"+col+';"")';}
  const mail='=IF('+lookup('A')+'=1;'+lookup('I')+'&"";"")';
  function put(sheet,row,patch,current){
    Object.keys(patch).forEach(function(c){
      if(str(current[c-1])!==str(patch[c]))sheet.getRange(row,Number(c)).setValue(regSafe_(patch[c]));
    });
  }
  if(exit&&contact&&!previous){
    const history=contacts.sheet.getRange(crow,1,1,16).getValues()[0].map(regSafe_);
    history[1]=regSafe_(contact.v[1]);
    const target=archive.rows.length+2;
    archive.sheet.getRange(target,10).setNumberFormat('@');
    archive.sheet.getRange(target,1,1,24).setValues([[cid,regSafe_(nom),regSafe_(prenom),regSafe_(contact.v[4]),date,
      regSafe_(m.situation||op.type),regSafe_(op.destination||''),marker].concat(history)]);
  }
  if(contact&&!active)contacts.sheet.getRange(crow,9).clearContent();
  if(contact&&adjustMail&&cf[5]!==mail)contacts.sheet.getRange(crow,6).setFormula(mail);
  if(!rec){
    if(last){
      listing.sheet.insertRowsBefore(lrow,1);
      listing.sheet.getRange(lrow+1,1).setFormula('=SUM(A2:A'+lrow+')');
    }
    const row=Array(16).fill('');
    Object.keys(changes).forEach(function(c){row[c-1]=regSafe_(changes[c]);});
    row[14]='=IF(M'+lrow+'="";"";XLOOKUP(M'+lrow+';Contacts!$Y$2:$Y;Contacts!$A$2:$A;""))';
    row[15]=row[14].replace('!$A$2:$A','!$B$2:$B');
    listing.sheet.getRange(lrow,13).setNote(marker);
    listing.sheet.getRange(lrow,1,1,16).setValues([row]);
  }else put(listing.sheet,lrow,changes,old);
  if(!contact&&active){
    const row=Array(26).fill('');
    row[0]='=IF(Y'+crow+'="";"";COUNTIF($Y$2:Y'+crow+';"<>"))';
    row[1]='=IF(A'+crow+'="";"";"2026-"&TEXT(A'+crow+';"00"))';
    Object.keys(linked).forEach(function(c){row[c-1]='='+lookup(String.fromCharCode(64+linked[c]))+'&""';});
    row[4]='=SWITCH('+lookup('B')+';"Compagnon";"Compagnons";"Mère / Dh";"Mère";'+lookup('B')+')';
    row[5]=mail;
    if(previous){
      const historical=archive.sheet.getRange(previous.row,9,1,16).getValues()[0];
      [6,7,9,10,11,13,14,15].forEach(function(i){row[i]=regSafe_(historical[i]);});
      row[25]=regSafe_(previous.v[9]);
      contacts.sheet.getRange(crow,26).setNumberFormat('@');
    }
    row[12]='=IF(OR(E'+crow+'="";H'+crow+'="");"";E'+crow+'&"|"&H'+crow+')';
    row[23]=rank[2];row[24]=cid;
    contacts.sheet.getRange(crow,1,1,26).setValues([row]);
  }else if(contact)put(contacts.sheet,crow,edits,contact.v);
  if(active&&previous&&flags)archive.sheet.getRange(previous.row,25).setValue(date);

  // L'onglet historique valide ses types et statuts par listes déroulantes.
  const movement=admission||confirmation?'Nouvelle inscription':exit&&['Mutation','Démission','Décès'].includes(m.situation)?m.situation:
    active&&prior.actif===false?'Réintégration':rankChange&&prior.statut!==m.statut?'Changement de rang':'Modification coordonnées';
  const former=ranks[prior.statut];
  if(!recorded.length)journal.sheet.getRange(journal.rows.length+2,1,1,13).setValues([[date,cid,regSafe_(nom),regSafe_(prenom),movement,
    former?former[1]:'',active?rank[1]:'',regSafe_(op.destination||''),marker+' '+op.type,
    op.type==='Annulation'?'Annulé':'Validé',new Date(),regSafe_(9 in changes?changes[9]:old[8]||''),'']]);
  return result;
}

// Lecture des seuls types de permissions avec la portée drive.file existante.
// Si Drive ne révèle pas les droits de ce fichier, on ne diffuse rien de nouveau.
function registryMailPrivate_(book) {
  try {
    const id=String(book.getId());
    if(!/^[A-Za-z0-9_-]{20,100}$/.test(id))return false;
    const response=UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/'+id+'?fields=id,permissions(type,role,deleted),capabilities(canEdit)',{
      headers:{Authorization:'Bearer '+ScriptApp.getOAuthToken()},followRedirects:false,muteHttpExceptions:true
    });
    if(response.getResponseCode()!==200)return false;
    const info=JSON.parse(response.getContentText()),perms=info.permissions;
    return info.id===id&&info.capabilities&&info.capabilities.canEdit===true&&Array.isArray(perms)&&
      perms.some(function(p){return p.type==='user'&&p.role==='owner'&&!p.deleted;})&&
      perms.every(function(p){return p.type==='user'&&!!p.role;});
  }catch(_){return false;}
}
