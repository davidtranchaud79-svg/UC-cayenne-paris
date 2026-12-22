// Journal DG en ajout seul, sous le verrou du registre. La note sert à
// reconnaître une relance sans exposer la clé du mouvement ni celle du membre.
function regDGLog_(book,op,dryRun){
  const done=message=>({ok:true,message:message}),stop=message=>({ok:false,message:message});
  const skip=()=>done('Aucun historique DG à ajouter.');
  const kinds=['Mutation','Démission','Décès','Admission','Confirmation','Réintégration','Changement de rang'];
  const undo=op&&op.type==='Annulation';
  if(!op||op.legacy||(!undo&&!kinds.includes(op.type)))return skip();
  const shape='Vérifier la structure de l’onglet Mouvements de la DG.';
  const conflict='Historique DG ambigu ou déjà renseigné ce jour. Vérifier la ligne avant de relancer.';
  const unsafe='Historique DG suspendu. Vérifier le partage nominatif et les droits.';
  const bad='Vérifier l’identité, la date et les rangs avant de compléter l’historique DG.';
  const marker=id=>{
    if(typeof id!=='string'||!id.trim()||typeof accessHash_!=='function')return '';
    const hash=accessHash_(JSON.stringify(['dg.mouvement',id]));
    return /^[a-f0-9]{64}$/.test(hash)?'Mouvement du registre · '+hash:'';
  };
  const expected=['','Nom','Prénom','Mouvement','Ancien statut','Nouveau statut','Date d’effet enregistrée',
    'Horodatage source','Destination','Traitement','Portée actuelle','Observations','Source'];
  const source='Registre du Bureau',ranks=['Visiteur','Sociétaire','Aspirant','Compagnon','Compagnon vétéran','Mère / Dh'];
  try{
    const mark=marker(op.id),original=undo?marker(op.reverses):'';
    const a=op.after,b=op.before;
    if(!mark||undo&&(!original||mark===original)||!a||a.ambiguous||typeof a.actif!=='boolean'||
       (op.type==='Admission'?!!b:(!b||b.ambiguous||b.id!==a.id||!ranks.includes(b.statut)))||
       !ranks.includes(a.statut)||!/^\d{4}-\d\d-\d\d$/.test(op.date))return stop(bad);
    const date=regDate_(op.date);
    if(regDay_(date)!==op.date)return stop(bad);
    const nom=a.dgNom||a.nom,prenom=a.dgPrenom||a.prenom;
    const valid=s=>typeof s==='string'&&s.trim()===s&&s.length<=115&&!!regNorm_(s)&&
      !/^[=+@’'-]|[\x00-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/.test(s);
    if(!valid(nom)||!valid(prenom)||!!a.dgNom!==!!a.dgPrenom)return stop(bad);
    const secure=()=>typeof registryMailPrivate_==='function'&&registryMailPrivate_(book)===true;
    if(!secure())return stop(unsafe);
    const sheet=book.getSheetByName('Mouvements');
    if(!sheet||sheet.getSheetId()!==506151768)return stop(shape);
    const last=sheet.getLastRow(),width=sheet.getMaxColumns();
    if(last<6||last>5000||width<13||width>200)return stop(shape);
    const table=sheet.getRange(6,1,last-5,13),tags=sheet.getRange(6,2,last-5,1);
    const rows=table.getValues(),notes=tags.getNotes(),formulas=table.getFormulas();
    if(expected.some((s,i)=>s!==rows[0][i]||formulas[0][i]))return stop(shape);
    const key=regName_(nom,prenom),aliases=[key,regName_(a.nom,a.prenom)];
    const same=r=>aliases.includes(regName_(r[1],r[2]))||aliases.includes(regName_(r[2],r[1]));
    const day=value=>{
      if(value&&typeof value.getTime==='function')return regDay_(value);
      const text=String(value||'').trim();
      const m=text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
      return m?m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0'):/^\d{4}-\d\d-\d\d$/.test(text)?text:'';
    };
    const after=a.actif?'Actif à Paris':'Inactif à Paris';
    // Seule la destination validée d’une mutation alimente la colonne I.
    const destination=op.type==='Mutation'?op.destination:'';
    if(op.type==='Mutation'&&(!valid(destination)||destination!==a.cayenne||regNorm_(destination)==='PARIS'))
      return stop('Destination de mutation à vérifier.');
    const values=[nom,prenom,op.type,b?b.statut:'',a.statut,date,'',destination,'Validé',after,'',source];
    const equal=r=>values.every((v,i)=>i===5?day(r[6])===op.date:r[i+1]===v);
    const find=tag=>notes.map(([n],i)=>n===tag?i:-1).filter(i=>i>0);
    const prior=undo?find(original):[],hits=find(mark);
    if(hits.length>1||prior.length>1)return stop(conflict);
    if(undo){
      if(!prior.length)return hits.length?stop(conflict):skip();
      const r=rows[prior[0]];
      if(regName_(r[1],r[2])!==key||!kinds.includes(r[3])||r[9]!=='Validé'||r[12]!==source||
         r[5]!==b.statut||r[4]&&r[4]!==a.statut||!day(r[6])||formulas[prior[0]].some(Boolean))return stop(conflict);
    }
    const hit=hits[0];
    const reserved=hit&&hit===rows.length-1&&rows[hit].every(v=>v==='');
    if(hit&&!reserved&&(!equal(rows[hit])||formulas[hit].some(Boolean)))return stop(conflict);
    if(rows.some((r,i)=>i>0&&i!==hit&&i!==prior[0]&&same(r)&&(!day(r[6])||day(r[6])===op.date)))return stop(conflict);
    if(hit&&!reserved)return done('Mouvement DG déjà enregistré.');
    const next=reserved?last:last+1;
    if(next>sheet.getMaxRows())return stop('Aucune ligne disponible dans les mouvements DG.');
    const target=sheet.getRange(next,1,1,width),cell=sheet.getRange(next,2);
    const blank=()=>!target.isPartOfMerge()&&target.getValues()[0].every(v=>v==='')&&
      !target.getFormulas()[0].some(Boolean)&&target.getNotes()[0].every((v,i)=>!v||i===1&&v===mark);
    if(!blank())return stop(conflict);
    if(dryRun!==false)return done('Ajout prévu dans les mouvements DG avec nom, prénom, mouvement, rangs et date.'+(destination?' Destination de la mutation incluse.':''));
    if(!secure())return stop(unsafe);
    const unchanged=(range,method,old)=>JSON.stringify(range[method]())===JSON.stringify(old);
    if(sheet.getLastRow()!==last||!unchanged(table,'getValues',rows)||!unchanged(table,'getFormulas',formulas)||
       !unchanged(tags,'getNotes',notes)||!blank())return stop(conflict);
    if(cell.getNote()!==mark)cell.setNote(mark);
    if(!blank()||cell.getNote()!==mark)return stop(conflict);
    sheet.getRange(next,7).setNumberFormat('dd/mm/yyyy');
    sheet.getRange(next,2,1,12).setValues([values]);
    SpreadsheetApp.flush();
    if(cell.getNote()!==mark||!equal(target.getValues()[0]))return stop(conflict);
    return done('Mouvement enregistré dans la DG.');
  }catch(_){return stop('Historique DG non confirmé. Vérifier la dernière ligne et les droits avant de relancer.');}
}
