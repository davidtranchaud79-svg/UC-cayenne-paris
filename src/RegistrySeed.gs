/**
 * Rapprochement local uniquement. Les données de diffusion (DG et fichier
 * externe) ne fournissent ni identifiants de connexion ni coordonnées.
 * Les index sont ceux des onglets d'origine, hors en-têtes.
 */
function regSeedText_(v) {
  return v == null ? '' : String(v).trim();
}

function regSeedPhone_(value) {
  return String(value||'').replace(/\D/g,'').replace(/^(?:0033|33)(?=\d{9}$)/,'0');
}

// Le format de cellule peut masquer le zéro initial. Ne le restituer que
// pour la comparaison, jamais dans la fiche ni comme preuve de fusion.
function regAuditPhone_(value) {
  const phone=regSeedPhone_(value);
  if(!phone||/^0+$/.test(phone))return '';
  return /^[1-9]\d{8}$/.test(phone)?'0'+phone:phone;
}

function regSeedContactText_(value) {
  const text=regSeedText_(value);
  return /^0+$/.test(text)?'':text;
}

function regSeedDate_(text) {
  const match=/^(?:(\d{2})\/(\d{2})\/(\d{4})|(\d{4})-(\d{2})-(\d{2}))$/.exec(regSeedText_(text));
  if(!match)return '';
  const iso=match[4]?match[0]:[match[3],match[2],match[1]].join('-');
  const d=new Date(iso+'T12:00:00Z');
  return isFinite(d.getTime())&&d.toISOString().slice(0,10)===iso?iso:'';
}

function regSeedIndex_(data) {
  const groups=[],names=new Map(),emails=new Map(),technical=new Map(),links=new Map(),moves=[];
  function append(map,key,value) {
    if(!key)return;
    if(!map.has(key))map.set(key,[]);
    map.get(key).push(value);
  }
  function clean(r){return r.map(regSeedText_);}
  function groupFor(nom,prenom) {
    const key=regName_(nom,prenom);
    if(!names.has(key)){
      const group={key:key,rows:{},aliases:[key],issues:new Set(),moves:[],ambiguous:false};
      names.set(key,group);
      groups.push(group);
    }
    return names.get(key);
  }
  function block(g,reason){g.ambiguous=true;g.issues.add(reason);}
  function register(source,columns,extra){
    (data[source]||[]).forEach(function(raw){
      const r=clean(raw);
      const [last,first,role,email,phone]=columns;
      if(!regNorm_(r[last])||!regNorm_(r[first]))return;
      const record=Object.assign({
        nom:r[last],prenom:r[first],statut:regRole_(r[role]),email:regSeedContactText_(r[email]).toLowerCase(),
        telephone:regSeedContactText_(r[phone]),source:source
      },extra(r));
      let group=groupFor(record.nom,record.prenom);
      if(group.rows[source]){
        // Deux homonymes dans un même fichier restent deux identités distinctes.
        const reason='Homonymie ou doublon dans la même liste. Rapprochement manuel requis.';
        block(group,reason);
        group={key:group.key,rows:{},aliases:[group.key],issues:new Set([reason]),moves:[],ambiguous:true};
        groups.push(group);
      }
      group.rows[source]=record;
      append(emails,record.email,group);
      if(record.ref)append(technical,source+'|'+record.ref,group);
    });
  }
  (data.links||[]).map(clean).forEach(function(r){if(r[0]&&r[1])append(links,r[0],r[1]);});
  // Les coordonnées de diffusion et le M externe restent hors des index
  // de rapprochement (courriel, téléphone et identifiants techniques).
  register('dg',[1,2,3],r=>({
    situation:r[4],cayenne:r[8],active:['ACTIF','REINTEGRE'].includes(regNorm_(r[4])),
    diffusion:{metier:r[5],telephone:r[6],email:r[7]}
  }));
  register('young',[2,3,5,10,11],r=>({
    ref:r[0],secteur:r[1],metier:r[4],province:r[6],situation:r[17],active:!/^ARCHIVE/.test(regNorm_(r[17]))
  }));
  function listing(r){
    return {ref:r[12],cayenne:r[2],province:r[5],metier:r[6],adresse:r[9],cp:r[10],ville:r[11],active:r[0]==='1'};
  }
  register('listing',[4,3,1,8,7],listing);
  register('contacts',[2,3,4,5,16],r=>({
    ref:r[24],adresse:r[17],cp:r[18],ville:r[19],cayenne:r[20],province:r[21],metier:r[22]
  }));
  register('presence',[0,1,2,4,5],r=>({ref:r[8],cayenne:r[3],active:!['NON','FALSE','0'].includes(regNorm_(r[6]))}));
  register('external',[4,3,1],r=>({
    cayenne:r[2],active:r[0]==='1',
    diffusion:Object.assign(listing(r),{telephone:r[7],email:r[8]})
  }));
  technical.forEach(function(arr){
    if(arr.length>1)arr.forEach(g=>block(g,'Un identifiant technique désigne plusieurs fiches.'));
  });

  // L'inversion nom/prénom doit être confirmée par le même e-mail, sans
  // tiers ni doublon. Une variante orthographique du jeune exige en plus
  // le téléphone et le lien permanent Jeunes → M du listing.
  function join(a,b) {
    const keys=Object.keys(b.rows);
    if(a.ambiguous||b.ambiguous||keys.some(k=>a.rows[k]))return false;
    Object.assign(a.rows,b.rows);
    b.aliases.forEach(k=>{names.set(k,a);a.aliases.push(k);});
    b.issues.forEach(v=>a.issues.add(v));
    a.issues.add('Nom ou prénom différent selon les listes. Identité à contrôler.');
    b.joined=true;
    return true;
  }
  emails.forEach(function(hits,email){
    const unique=Array.from(new Set(hits.map(g=>names.get(g.key))));
    if(unique.length<2)return;
    if(unique.length===2){
      const a=unique[0],b=unique[1];
      if(a.key===b.key.split('|').reverse().join('|')&&join(a,b))return;
      const src=a.rows.listing?a:b,other=src===a?b:a;
      const l=src.rows.listing,j=other.rows.young,ref=j&&links.get(j.ref);
      if(l&&j&&l.email===email&&j.email===email&&ref&&ref.length===1&&ref[0]===l.ref&&
        regNorm_(l.prenom)===regNorm_(j.prenom)&&regSeedPhone_(l.telephone)&&
        regSeedPhone_(l.telephone)===regSeedPhone_(j.telephone)&&join(src,other))return;
    }
    unique.forEach(g=>g.issues.add('Adresse e-mail commune à plusieurs identités. Vérifier la correspondance.'));
    const byPhone=new Map();
    unique.forEach(function(g){
      Object.values(g.rows).filter(r=>r.email===email&&r.telephone).forEach(r=>append(byPhone,regSeedPhone_(r.telephone),g));
    });
    byPhone.forEach(function(arr){
      if(new Set(arr).size>1)arr.forEach(g=>block(g,'Même e-mail et téléphone sous des noms distincts. Aucune fusion automatique.'));
    });
  });
  (data.moves||[]).map(clean).forEach(function(r){
    if(!regNorm_(r[1])||!regNorm_(r[2])||!r[3])return;
    const g=groupFor(r[1],r[2]);
    const m={nom:r[1],prenom:r[2],type:r[3],date:regSeedDate_(r[6]),destination:r[8]||'',
      statut:regRole_(r[5]||r[4]),valid:regNorm_(r[9])==='VALIDE',group:g};
    moves.push(m);
    g.moves.push(m);
  });
  const retained=groups.filter(g=>!g.joined);
  retained.forEach(function(g){
    const r=g.rows;
    if(r.listing&&r.contacts&&r.listing.ref&&r.contacts.ref&&r.listing.ref!==r.contacts.ref)
      g.issues.add('Les identifiants M du listing et Y de Contacts diffèrent. Vérifier la liaison.');
    if(r.young){
      const ref=links.get(r.young.ref)||[];
      if(!r.young.ref||!ref.length)g.issues.add('Liaison 1er en ville à compléter.');
      else if(ref.length>1||!r.listing||ref[0]!==r.listing.ref)
        block(g,'Le lien du 1er en ville ne correspond pas à une fiche unique du listing.');
    }
    // Une même clé M/Y ne doit jamais pointer vers deux personnes différentes.
    if(r.listing&&r.listing.ref){
      (technical.get('contacts|'+r.listing.ref)||[]).forEach(function(hit){
        const owner=names.get(hit.key);
        if(owner!==g){
          const msg='Une même clé du publipostage correspond à deux identités.';
          block(g,msg);block(owner,msg);
        }
      });
    }
  });
  return {groups:retained,names:names,moves:moves};
}

function regSeedProfile_(group) {
  const r=group.rows;
  const last=group.moves[group.moves.length-1];
  const base=r.dg||r.young||r.listing||r.presence||r.contacts||r.external||last;
  const situationInitiale=r.dg&&r.dg.situation;
  let situation='À confirmer',cayenne='Paris';
  // Un conflit d'identité suspend les mouvements, pas l'inscription DG d'origine.
  if(r.dg&&r.dg.active&&regNorm_(r.dg.cayenne)==='PARIS')situation='Actif';
  else if(!group.ambiguous){
    if(last&&last.type==='Mutation'&&!last.date)situation='Mutation à dater';
    else if(last&&last.valid&&last.date&&['Démission','Mutation','Décès'].includes(last.type))situation=last.type;
    else if(['Démission','Mutation','Décès','Inactif'].includes(situationInitiale))situation=situationInitiale;
    if(last&&/^Mutation/.test(situation)&&last.destination)cayenne=last.destination;
  }
  const actif=situation==='Actif',statut=base.statut;
  function pick(key,order) {
    for(const src of order){
      if(!r[src])continue;
      const value=key==='ref'?r[src][key]:regSeedContactText_(r[src][key]);
      if(value)return value;
    }
    return '';
  }
  const contactOrder=['presence','young','listing','contacts'],postalOrder=['listing','contacts'];
  return {
    id:'UC-'+regUuid_(),revision:regUuid_(),nom:base.nom,prenom:base.prenom,statut:statut,actif:actif,
    email:pick('email',contactOrder),telephone:pick('telephone',contactOrder),
    adresse:pick('adresse',postalOrder),cp:pick('cp',postalOrder),ville:pick('ville',postalOrder),
    metier:pick('metier',contactOrder),secteur:pick('secteur',['young']),province:pick('province',contactOrder),
    cayenne:cayenne,situation:situation,jeune:actif&&['Visiteur','Sociétaire','Aspirant'].includes(statut),
    suiviJeune:!!r.young,youngId:pick('ref',['young']),contactId:pick('ref',postalOrder),
    presenceKey:pick('ref',['presence']),ambiguous:group.ambiguous
  };
}

function regSeedIssues_(member,group) {
  const issues=new Set(group?group.issues:[]),r=group?group.rows:{};
  const active=member.actif,review=member.situation==='À confirmer';
  const attends=active&&['Sociétaire','Aspirant','Compagnon'].includes(member.statut);
  const post=active&&member.statut!=='Visiteur';
  if(member.ambiguous&&!group?.ambiguous)issues.add('Rapprochement initial à valider avant tout mouvement.');
  if(review)issues.add('Situation à confirmer par le bureau.');
  if(member.situation==='Mutation à dater')issues.add('Mutation déclarée sans date d’effet. Confirmer la date avant diffusion.');
  if(!r.dg&&active)issues.add('Fiche absente du listing DG 2027.');
  if(!r.listing&&active)issues.add('Fiche absente du listing de publipostage.');
  if(!r.contacts&&post)issues.add('Fiche absente de Contacts.');
  if(!r.external&&post)issues.add('Fiche absente du listing 2027 externe.');
  if(!r.presence&&attends)issues.add('Fiche absente de Présences.');
  if(!r.young&&(member.jeune||member.suiviJeune))issues.add('Fiche absente du 1er en ville.');
  if(r.young&&regNorm_(r.young.situation)==='SITUATIONACONFIRMER')issues.add('Situation à confirmer dans le 1er en ville.');
  const sources=[
    ['dg','DG 2027',active],['listing','Listing du publipostage',post],['external','Listing externe 2027',post],
    ['presence','Présences',attends],['young','1er en ville',active&&member.jeune],['contacts','Contacts',post]
  ];
  const divergentEmails=[],divergentRoles=[],divergentActivity=[],divergentPhones=[],divergentProfiles=[];
  const missingEmails=[],missingPhones=[],missingProfiles=[],divergentLinks=[];
  const labels={adresse:'adresse',cp:'code postal',ville:'ville',secteur:'secteur',metier:'métier',province:'province'};
  const links={
    listing:['contactId','M du listing de publipostage'],contacts:['contactId','Y de Contacts'],
    external:['contactId','M du listing externe 2027'],young:['youngId','1er en ville'],presence:['presenceKey','Présences']
  };
  sources.forEach(function(entry){
    const [key,label,expected]=entry,row=r[key];
    if(!row)return;
    const s=row.diffusion?Object.assign({},row,row.diffusion):row;
    if(!review&&s.active!==undefined&&s.active!==expected)divergentActivity.push(label);
    if(links[key]){
      const [id,source]=links[key];
      if(member[id]&&member[id]!==s.ref&&(expected||['listing','young','presence'].includes(key)))
        divergentLinks.push(source+(s.ref?' (différent)':' (absent)'));
    }
    if(!expected)return;
    if(s.statut!==member.statut)divergentRoles.push(label);
    const email=regSeedContactText_(s.email).toLowerCase(),target=regSeedContactText_(member.email).toLowerCase();
    const login=key==='presence'&&member.separateEmail&&member.presenceKey&&s.ref===member.presenceKey;
    if(!email&&target)missingEmails.push(label);
    else if(email&&email!==target&&!login)divergentEmails.push(label);
    const phone=regAuditPhone_(s.telephone),targetPhone=regAuditPhone_(member.telephone);
    if(targetPhone&&!phone)missingPhones.push(label);
    else if(targetPhone&&phone!==targetPhone)divergentPhones.push(label);
    // Chaque onglet n'expose qu'une partie des champs. Une cellule vide
    // n'est pas une autorisation de publier la donnée privée correspondante.
    const different=[],missing=[];
    Object.keys(labels).forEach(function(field){
      if(!Object.prototype.hasOwnProperty.call(s,field)||!regSeedContactText_(member[field]))return;
      if(!regSeedContactText_(s[field]))missing.push(labels[field]);
      else if(regNorm_(s[field])!==regNorm_(member[field]))different.push(labels[field]);
    });
    if(different.length)divergentProfiles.push(label+' ('+different.join(', ')+')');
    if(missing.length)missingProfiles.push(label+' ('+missing.join(', ')+')');
  });
  if(divergentRoles.length)issues.add('Écart de rang dans '+divergentRoles.join(', ')+'.');
  if(divergentEmails.length)issues.add('E-mail différent ou à vérifier dans '+divergentEmails.join(', ')+'.');
  if(missingEmails.length)issues.add('E-mail absent dans '+missingEmails.join(', ')+'.');
  if(divergentActivity.length)issues.add('Écart d’activité dans '+divergentActivity.join(', ')+'.');
  if(divergentPhones.length)issues.add('Téléphone différent dans '+divergentPhones.join(', ')+'.');
  if(missingPhones.length)issues.add('Téléphone absent dans '+missingPhones.join(', ')+'.');
  if(divergentProfiles.length)issues.add('Adresse, secteur, métier ou province à vérifier dans '+divergentProfiles.join(', ')+'.');
  if(missingProfiles.length)issues.add('Champs non renseignés dans '+missingProfiles.join(', ')+'.');
  if(divergentLinks.length)issues.add('Identifiant permanent modifié. Contrôler les liaisons '+divergentLinks.join(', ')+'.');
  return Array.from(issues);
}

function regSeed_(data) {
  const index=regSeedIndex_(data);
  const members=index.groups.map(function(group){
    const member=regSeedProfile_(group);
    group.memberId=member.id;
    member.issues=regSeedIssues_(member,group);
    return member;
  });
  const history=index.moves.map(function(move){
    const parts=[];
    if(move.type==='Mutation'&&move.destination)parts.push('Vers '+move.destination);
    if(!move.date)parts.push('Date d’effet à confirmer');
    if(!move.valid)parts.push('Déclaration à valider');
    return {id:regUuid_(),memberId:move.group.ambiguous?'':move.group.memberId,nom:move.nom,prenom:move.prenom,
      type:move.type,date:move.date,actor:'Import du registre DG',reason:parts.join(' · '),legacy:true};
  });
  return {members:members,history:history};
}

// Seuls les constats sont recalculés. Aucun changement dans les objets fournis,
// aucun transfert de droits ni réécriture des sources pendant le contrôle.
function regAudit_(members,data) {
  // Une fusion vérifiée peut avoir gardé les prénoms complets dans la DG.
  // Réunir les libellés seulement pour cet audit, avant le contrôle des doublons.
  const rows=data.dg||[],dg=rows.slice(),conflicts=new Set();
  const address=v=>regSeedText_(v).toLowerCase();
  members.forEach(function(m){
    if(!m.dgNom&&!m.dgPrenom)return;
    const email=address(m.email),alias=regName_(m.dgNom,m.dgPrenom);
    const names=[alias,regName_(m.dgPrenom,m.dgNom),regName_(m.nom,m.prenom),regName_(m.prenom,m.nom)];
    const positions=[];
    rows.forEach(function(row,i){
      if(names.includes(regName_(row[1],row[2]))||email&&address(row[7])===email)positions.push(i);
    });
    const index=positions[0],source=rows[index];
    const linked=source&&address(source[7]);
    if(!linked||!regNorm_(m.dgNom)||!regNorm_(m.dgPrenom)||positions.length!==1||
       regName_(source[1],source[2])!==alias||
       (linked!==email&&!(m.dgProof&&typeof regDgMailMatches_==='function'&&regDgMailMatches_(m,linked)))||
       rows.some((r,i)=>i!==index&&address(r[7])===linked)||
       members.some(other=>other!==m&&(email&&address(other.email)===email||address(other.email)===linked||
         names.includes(regName_(other.nom,other.prenom))||names.includes(regName_(other.dgNom,other.dgPrenom))))){
      conflicts.add(m);return;
    }
    dg[index]=source.slice();
    dg[index][1]=m.nom;dg[index][2]=m.prenom;
  });
  const index=regSeedIndex_(Object.assign({},data,{dg:dg}));
  return members.map(function(m){
    const group=index.names.get(regName_(m.nom,m.prenom));
    const issues=regSeedIssues_(m,group);
    if(conflicts.has(m))issues.push('Identité DG à vérifier après fusion. Contrôlez le nom complet, les doublons et l’adresse e-mail.');
    return Object.assign({},m,{issues:issues});
  });
}
