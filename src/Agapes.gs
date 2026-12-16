/* Organisation des agapes — Cayenne de Paris.
   Tables indépendantes des réponses de présence : aucune absence automatique.
   Droits : membre connecté pour ses inscriptions, bureau principal pour la production.
*/
const AGAPES_SCHEMA = Object.freeze({
  config: {name:'AGAPES', headers:['ID_Evenement','Actif','Date_Preparation','Heure_Debut','Heure_Fin','Entree','Plat','Dessert','Allergenes','Notes','Effectif_Souhaite','Modifie_Le']},
  volunteers: {name:'AGAPES_VOLONTAIRES', headers:['ID_Evenement','Cle_Personne','Choix','Arrivee','Depart','Poste_Souhaite','Horodatage']},
  tasks: {name:'AGAPES_TACHES', headers:['ID_Tache','ID_Evenement','Libelle','Responsable','Heure','Etat','Modifie_Le']}
});

function agapesTable_(kind){
  const cfg=AGAPES_SCHEMA[kind];
  if(!cfg)throw new Error('Table agapes inconnue.');
  const ss=getSpreadsheet_(),sheet=ss.getSheetByName(cfg.name)||ss.insertSheet(cfg.name);
  if(sheet.getLastRow()===0){
    sheet.getRange(1,1,1,cfg.headers.length).setValues([cfg.headers]);
    sheet.setFrozenRows(1);
    sheet.getRange(1,1,1,cfg.headers.length).setBackground('#762337').setFontColor('#ffffff').setFontWeight('bold');
  }else{
    const heads=sheet.getRange(1,1,1,cfg.headers.length).getValues()[0].map(clean_);
    if(cfg.headers.some(function(h,i){return h!==heads[i];})){
      throw new Error('Colonnes de '+cfg.name+' différentes du modèle. Aucune donnée n’a été modifiée.');
    }
  }
  return sheet;
}
function agapesRows_(kind){
  const sheet=agapesTable_(kind);
  if(sheet.getLastRow()<2)return [];
  const heads=AGAPES_SCHEMA[kind].headers;
  const data=sheet.getRange(2,1,sheet.getLastRow()-1,heads.length).getValues();
  return data.map(function(values,i){
    const row={_row:i+2};
    heads.forEach(function(h,j){row[h]=values[j];});
    return row;
  }).filter(function(row){return heads.some(function(h){return row[h]!==''&&row[h]!==null;});});
}
function agapesWrite_(kind,rowIndex,row){
  const cfg=AGAPES_SCHEMA[kind],sheet=agapesTable_(kind);
  const values=cfg.headers.map(function(h){return sheetLiteral_(row[h]==null?'':row[h]);});
  const range=sheet.getRange(rowIndex||sheet.getLastRow()+1,1,1,values.length);
  range.setNumberFormat('@');
  range.setValues([values]);
}
function agapesText_(value,max,label){
  const text=clean_(value);
  if(text.length>max || /[\u0000-\u001f]/.test(text))throw new Error((label||'Texte')+' trop long ou invalide.');
  if(/^[=+@-]/.test(text))throw new Error((label||'Texte')+' ne peut pas commencer par un signe de formule.');
  return text;
}
function agapesTime_(value,required){
  const text=value instanceof Date
    ?Utilities.formatDate(value,'GMT','HH:mm'):clean_(value);
  if(!text&&!required)return '';
  if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(text))throw new Error('Horaire invalide (HH:MM).');
  return text;
}
function agapesMonday_(event){
  const date=asDate_(event.Date);
  if(!date||isNaN(date.getTime()))throw new Error('Date de l’événement invalide.');
  const result=new Date(date.getFullYear(),date.getMonth(),date.getDate());
  result.setDate(result.getDate()-((result.getDay()+6)%7));
  return Utilities.formatDate(result,Session.getScriptTimeZone(),'yyyy-MM-dd');
}
function agapesEvent_(id){
  return calendarRows_().find(function(e){return clean_(e.ID_Evenement)===clean_(id);});
}
function agapesConfig_(id){
  return agapesRows_('config').find(function(r){return clean_(r.ID_Evenement)===clean_(id);})||null;
}
function agapesConfigForClient_(r,event){
  return {
    eventId:clean_(r.ID_Evenement),
    eventTitle:clean_(event&&event.Titre),
    eventDate:event?formatDate_(event.Date):'',
    active:clean_(r.Actif)==='Oui',
    preparationDate:formatDate_(r.Date_Preparation)||clean_(r.Date_Preparation),
    start:agapesTime_(r.Heure_Debut,false)||'18:00',
    end:agapesTime_(r.Heure_Fin,false),
    entree:clean_(r.Entree),
    plat:clean_(r.Plat),
    dessert:clean_(r.Dessert),
    allergenes:clean_(r.Allergenes),
    notes:clean_(r.Notes),
    target:Number(r.Effectif_Souhaite)||0
  };
}
function agapesConfigValid_(event,payload){
  if(!event||!isActive_(event.Actif))throw new Error('Événement inexistant ou inactif.');
  payload=payload||{};
  const date=clean_(payload.preparationDate)||agapesMonday_(event);
  const parsed=parseInputDate_(date);
  if(!parsed)throw new Error('Date de préparation invalide.');
  if(date>formatDate_(event.Date))throw new Error('La préparation doit avoir lieu au plus tard le jour de l’événement.');
  const start=agapesTime_(payload.start||'18:00',true);
  const end=agapesTime_(payload.end,false);
  if(end && end<=start)throw new Error('La fin doit être après le début de préparation.');
  const n=payload.target==null||payload.target===''?6:Number(payload.target);
  if(!Number.isInteger(n)||n<1||n>80)throw new Error('Effectif souhaité : entre 1 et 80.');
  return {
    ID_Evenement:clean_(event.ID_Evenement),
    Actif:payload.active===false?'Non':'Oui',
    Date_Preparation:date,
    Heure_Debut:start,
    Heure_Fin:end,
    Entree:agapesText_(payload.entree,350,'Entrée'),
    Plat:agapesText_(payload.plat,350,'Plat'),
    Dessert:agapesText_(payload.dessert,350,'Dessert'),
    Allergenes:agapesText_(payload.allergenes,650,'Allergènes'),
    Notes:agapesText_(payload.notes,1600,'Consignes'),
    Effectif_Souhaite:n,
    Modifie_Le:new Date().toISOString()
  };
}
function agapesUpsertConfig_(event,payload){
  const row=agapesConfigValid_(event,payload);
  const existing=agapesConfig_(event.ID_Evenement);
  agapesWrite_('config',existing?existing._row:null,row);
  return agapesConfigForClient_(row,event);
}
function agapesLatestVolunteers_(){
  const latest={};
  agapesRows_('volunteers').forEach(function(row){
    const id=clean_(row.ID_Evenement),key=clean_(row.Cle_Personne);
    if(id&&key)latest[id+'|'+key]=row;
  });
  return latest;
}
function agapesPeople_(eventId){
  const latest=agapesLatestVolunteers_();
  const members=getRowsAsObjects_(UC_APP.sheets.membres).filter(function(m){
    return m.Nom&&m.Prenom&&isActive_(m.Actif);
  });
  return members.map(function(member){
    const r=latest[clean_(eventId)+'|'+memberKey_(member)];
    if(!r)return null;
    return {
      key:memberKey_(member),
      name:clean_(member.Prenom+' '+member.Nom),
      statut:clean_(member.Statut),
      choix:clean_(r.Choix),
      arrivee:agapesTime_(r.Arrivee,false),
      depart:agapesTime_(r.Depart,false),
      poste:clean_(r.Poste_Souhaite)
    };
  }).filter(Boolean).sort(function(a,b){
    const order={'Oui':1,'Peut-être':2,'Non':3};
    return (order[a.choix]||4)-(order[b.choix]||4)||a.name.localeCompare(b.name,'fr');
  });
}
function getAgapesForMember(year,token){
  const member=assertMember_(token);
  if(memberCredentialKind_(member)!=='password')throw new Error('Choisissez votre mot de passe personnel pour consulter les agapes.');
  setupSystemIfMissing_();
  const target=Number(year||getSettings_().annee_active||UC_APP.defaults.activeYear);
  if(!Number.isInteger(target)||target<2020||target>2100)throw new Error('Année invalide.');
  const eventMap={};
  getEventsForYear_(target).forEach(function(e){if(!eventWindow_(e).finished)eventMap[e.ID_Evenement]=e;});
  const latest=agapesLatestVolunteers_(),key=memberKey_(member);
  return agapesRows_('config').filter(function(r){
    return clean_(r.Actif)==='Oui'&&eventMap[clean_(r.ID_Evenement)];
  }).map(function(r){
    const event=eventMap[clean_(r.ID_Evenement)];
    const people=agapesPeople_(r.ID_Evenement),mine=latest[clean_(r.ID_Evenement)+'|'+key];
    const publicEvent=eventForMember_(event,member)?event:{
      Titre:'Agapes de la Cayenne',Date:event.Date
    };
    return Object.assign(agapesConfigForClient_(r,publicEvent),{
      endsAt:eventWindow_(event).endsAt,
      myChoice:mine?clean_(mine.Choix):'',
      myStart:mine?agapesTime_(mine.Arrivee,false):'',
      myEnd:mine?agapesTime_(mine.Depart,false):'',
      myRole:mine?clean_(mine.Poste_Souhaite):'',
      team:people.filter(function(p){return p.choix==='Oui';}).map(function(p){
        return {name:p.name,poste:p.poste};
      }),
      teamCount:people.filter(function(p){return p.choix==='Oui';}).length
    });
  });
}
function saveAgapesRegistration(payload,token){
  const member=assertMember_(token);
  if(memberCredentialKind_(member)!=='password')throw new Error('Choisissez votre mot de passe personnel pour vous inscrire.');
  return accessLocked_(function(){
    setupSystemIfMissing_();
    payload=payload||{};
    const id=clean_(payload.eventId),event=agapesEvent_(id);
    if(!event||!isActive_(event.Actif))throw new Error('Préparation des agapes introuvable.');
    if(eventWindow_(event).finished)throw new Error('Cet événement est terminé. Les inscriptions sont closes.');
    const config=agapesConfig_(id);
    if(!config||clean_(config.Actif)!=='Oui')throw new Error('Les inscriptions à cette préparation ne sont pas ouvertes.');
    const choice=clean_(payload.choice);
    if(!['Oui','Non','Peut-être'].includes(choice))throw new Error('Choisissez Oui, Non ou Peut-être.');
    const start=choice==='Oui'?agapesTime_(payload.start||config.Heure_Debut,true):'';
    const end=choice==='Oui'?agapesTime_(payload.end,false):'';
    if(end&&end<=start)throw new Error('L’heure de départ doit être après l’arrivée.');
    const role=choice==='Oui'?agapesText_(payload.role,100,'Poste souhaité'):'';
    const record={
      ID_Evenement:id,
      Cle_Personne:memberKey_(member),
      Choix:choice,
      Arrivee:start,
      Depart:end,
      Poste_Souhaite:role,
      Horodatage:new Date().toISOString()
    };
    // Historique append-only : la dernière ligne est la réponse courante.
    agapesWrite_('volunteers',null,record);
    return {ok:true,eventId:id,choice:choice,message:'Inscription à la préparation des agapes enregistrée.'};
  });
}
function getAgapesBureauData(year,adminPin){
  assertBureauAccess_(adminPin, 'agapes', 'read');
  setupSystemIfMissing_();
  const target=Number(year||getSettings_().annee_active||UC_APP.defaults.activeYear);
  if(!Number.isInteger(target)||target<2020||target>2100)throw new Error('Année invalide.');
  const calendar=getEventsForYear_(target);
  const configById={};
  agapesRows_('config').forEach(function(r){configById[clean_(r.ID_Evenement)]=r;});
  const allTasks=agapesRows_('tasks');
  return {
    year:target,
    events:calendar.map(function(event){
      const timing=eventWindow_(event);
      const config=configById[event.ID_Evenement];
      const people=config?agapesPeople_(event.ID_Evenement):[];
      const tasks=allTasks.filter(function(r){return clean_(r.ID_Evenement)===clean_(event.ID_Evenement);});
      return {
        id:event.ID_Evenement,
        finished:timing.finished, endsAt:timing.endsAt,
        title:clean_(event.Titre),
        date:formatDate_(event.Date),
        type:clean_(event.Type_Evenement),
        defaultMonday:agapesMonday_(event),
        config:config?agapesConfigForClient_(config,event):null,
        volunteers:people,
        tasks:tasks.map(function(t){return {
          id:clean_(t.ID_Tache),label:clean_(t.Libelle),person:clean_(t.Responsable),
          hour:agapesTime_(t.Heure,false),status:clean_(t.Etat)
        };})
      };
    })
  };
}
function saveAgapesConfig(payload,adminPin){
  assertBureauAccess_(adminPin, 'agapes', 'manage');
  return accessLocked_(function(){
    assertBureauAccess_(adminPin, 'agapes', 'manage');
    setupSystemIfMissing_();
    payload=payload||{};
    const event=agapesEvent_(payload.eventId);
    if(!event||!isActive_(event.Actif))throw new Error('Événement introuvable ou inactif.');
    const config=agapesUpsertConfig_(event,payload);
    return {ok:true,config:config,message:'Menu et organisation des agapes enregistrés.'};
  });
}
function saveAgapesTask(payload,adminPin){
  assertBureauAccess_(adminPin, 'agapes', 'manage');
  return accessLocked_(function(){
    assertBureauAccess_(adminPin, 'agapes', 'manage');
    setupSystemIfMissing_();
    payload=payload||{};
    const id=clean_(payload.eventId),event=agapesEvent_(id);
    if(!event||!isActive_(event.Actif)||!agapesConfig_(id))throw new Error('Configurez d’abord les agapes de cet événement.');
    const title=agapesText_(payload.label,220,'Tâche');
    if(!title)throw new Error('Libellé de la tâche obligatoire.');
    const key=agapesText_(payload.person,200,'Membre affecté');
    if(key){
      const registered=agapesPeople_(id).some(function(p){return p.key===key&&p.choix==='Oui';});
      if(!registered)throw new Error('Le responsable affecté doit être inscrit comme volontaire.');
    }
    const hour=agapesTime_(payload.hour,false);
    const status=clean_(payload.status||'À faire');
    if(!['À faire','En cours','Terminé'].includes(status))throw new Error('État de la tâche invalide.');
    let taskId=clean_(payload.id),existing=null;
    if(taskId){
      existing=agapesRows_('tasks').find(function(r){return clean_(r.ID_Tache)===taskId&&clean_(r.ID_Evenement)===id;});
      if(!existing)throw new Error('Tâche à modifier introuvable.');
    }else taskId='AT-'+Utilities.getUuid();
    agapesWrite_('tasks',existing?existing._row:null,{
      ID_Tache:taskId,ID_Evenement:id,Libelle:title,Responsable:key,
      Heure:hour,Etat:status,Modifie_Le:new Date().toISOString()
    });
    return {ok:true,message:'Tâche de préparation enregistrée.'};
  });
}

/**
 * Installe le planning générique du lundi sans écraser les tâches existantes.
 * Déclenchement manuel depuis le Bureau principal, opération idempotente.
 */
function createAgapesStandardTasks(eventId,adminToken) {
  assertBureauAccess_(adminToken, 'agapes', 'manage');
  return accessLocked_(function() {
    assertBureauAccess_(adminToken, 'agapes', 'manage');
    setupSystemIfMissing_();
    const id=clean_(eventId),event=agapesEvent_(id),config=agapesConfig_(id);
    if (!event || !isActive_(event.Actif) || !config) {
      throw new Error('Choisissez un événement actif avec des agapes déjà configurées.');
    }
    const templates=[
      ['Accueil de l’équipe, consignes et hygiène','18:00'],
      ['Contrôle des produits, quantités et allergènes','18:10'],
      ['Épluchage, lavage et taillage des légumes','18:20'],
      ['Mise en place et préparations culinaires','18:45'],
      ['Cuissons, contrôle et dressage','19:30'],
      ['Nettoyage, plonge et rangement','21:00']
    ];
    const existing=new Set(agapesRows_('tasks').filter(function(r){
      return clean_(r.ID_Evenement)===id;
    }).map(function(r){return memberSortText_(r.Libelle);}));
    let created=0;
    templates.forEach(function(spec) {
      if(existing.has(memberSortText_(spec[0])))return;
      agapesWrite_('tasks',null,{
        ID_Tache:'AT-'+Utilities.getUuid(),ID_Evenement:id,
        Libelle:spec[0],Responsable:'',Heure:spec[1],Etat:'À faire',
        Modifie_Le:new Date().toISOString()
      });
      existing.add(memberSortText_(spec[0]));
      created++;
    });
    return {ok:true,created:created,message:created
      ?created+' tâches types ajoutées au planning. Attribuez-les ensuite aux volontaires.'
      :'Les tâches types sont déjà présentes. Aucune duplication.'};
  });
}
