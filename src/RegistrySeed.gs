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
        nom:r[last],prenom:r[first],statut:regRole_(r[role]),email:(r[email]||'').toLowerCase(),
        telephone:r[phone]||'',source:source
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
  register('dg',[1,2,3,7,6],r=>({situation:r[4],cayenne:r[8],active:['ACTIF','REINTEGRE'].includes(regNorm_(r[4]))}));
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
  register('external',[4,3,1,8],r=>({cayenne:r[2],active:r[0]==='1'}));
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
    for(const src of order)if(r[src]&&r[src][key])return r[src][key];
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
    ['presence','Présences',attends],['young','1er en ville',member.jeune],['contacts','Contacts',post]
  ];
  const divergentEmails=[],divergentRoles=[],divergentActivity=[],divergentPhones=[],divergentProfiles=[];
  sources.forEach(function(entry){
    const [key,label,expected]=entry,s=r[key];
    if(!s)return;
    if(!review&&s.active!==undefined&&s.active!==expected)divergentActivity.push(label);
    if(expected&&s.statut&&s.statut!==member.statut)divergentRoles.push(label);
    if((expected||s.active)&&s.email&&s.email!==String(member.email||'').toLowerCase()){
      if(!(key==='presence'&&member.separateEmail&&s.ref===member.presenceKey))divergentEmails.push(label);
    }
    if(!expected||key==='dg'||key==='external')return;
    if(s.telephone&&member.telephone&&regSeedPhone_(s.telephone)!==regSeedPhone_(member.telephone))divergentPhones.push(label);
    if(['adresse','cp','ville','secteur','metier','province'].some(field=>s[field]&&member[field]&&
        regNorm_(s[field])!==regNorm_(member[field])))divergentProfiles.push(label);
  });
  if(divergentRoles.length)issues.add('Écart de rang dans '+divergentRoles.join(', ')+'.');
  if(divergentEmails.length)issues.add('E-mail différent ou à vérifier dans '+divergentEmails.join(', ')+'.');
  if(divergentActivity.length)issues.add('Écart d’activité dans '+divergentActivity.join(', ')+'.');
  if(divergentPhones.length)issues.add('Téléphone différent dans '+divergentPhones.join(', ')+'.');
  if(divergentProfiles.length)issues.add('Adresse, secteur, métier ou province à vérifier dans '+divergentProfiles.join(', ')+'.');
  if((member.youngId&&r.young&&member.youngId!==r.young.ref)||
     (member.contactId&&r.listing&&member.contactId!==r.listing.ref)||
     (member.presenceKey&&r.presence&&member.presenceKey!==r.presence.ref))
    issues.add('Identifiant permanent modifié. Contrôler les liaisons avant intervention.');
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
