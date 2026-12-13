import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const read = file => readFileSync(new URL('../src/' + file, import.meta.url), 'utf8');
const files = ['Code.gs', 'Access.gs', 'Reliability.gs', 'Notifications.gs', 'Background.gs', 'Agapes.gs',
  'Integrations.gs', 'BureauDirectories.gs', 'BureauCredentials.gs'];
const token = 'LIMITED_BUREAU_SESSION';

function fixture() {
  const context = vm.createContext({console, Date, Set, Map, JSON});
  vm.runInContext(files.map(read).join('\n'), context);
  const checks = [], touched = [];
  context.assertBureauAccess_ = (supplied, module, level) => {
    checks.push({type:'module', token:supplied, module, level});
    throw new Error('ACCESS_DENIED');
  };
  context.assertAdmin_ = supplied => {
    checks.push({type:'administrator', token:supplied});
    throw new Error('ADMIN_REQUIRED');
  };
  context.assertMailOperator_ = () => {
    checks.push({type:'owner'});
    throw new Error('OWNER_REQUIRED');
  };
  context.accessLocked_ = action => action();
  for (const name of ['getSpreadsheet_', 'setupSystemIfMissing_', 'ensureAuditSchema_',
    'getSettings_', 'getRowsAsObjects_', 'getTableData_', 'calendarRows_',
    'computeDashboard_', 'attendanceRoster_', 'integrationRegistry_',
    'agapesRows_', 'getEventsForYear_', 'withBackgroundLease_', 'generateAllEventSheets_',
    'eventResponseDetails_', 'buildEventRows_']) {
    context[name] = () => {
      touched.push(name);
      throw new Error('DATA_TOUCHED_BEFORE_AUTHORIZATION:' + name);
    };
  }
  return {context, checks, touched};
}

const guarded = [
  ['getAdminConfig', [token], 'presences', 'read'],
  ['getDashboardData', [2026, token], 'presences', 'read'],
  ['getAttendance', ['event-1', token], 'presences', 'read'],
  ['getAgendaPdfAdmin', ['event-1', token], 'presences', 'read'],
  ['createEventFromTemplate', [{}, token], 'presences', 'manage'],
  ['updateEvent', [{}, token], 'presences', 'manage'],
  ['deleteEvent', ['event-1', token], 'presences', 'manage'],
  ['saveAttendance', [{eventId:'event-1', changes:[]}, token], 'presences', 'manage'],
  ['generateEventSheet', ['event-1', token], 'presences', 'manage'],
  ['generateAllEventSheets', [2026, token], 'presences', 'manage'],
  ['saveAgendaPdf', ['event-1', {}, token], 'presences', 'manage'],
  ['deleteAgendaPdf', ['event-1', token], 'presences', 'manage'],
  ['getAgapesBureauData', [2026, token], 'agapes', 'read'],
  ['saveAgapesConfig', [{}, token], 'agapes', 'manage'],
  ['saveAgapesTask', [{}, token], 'agapes', 'manage'],
  ['createAgapesStandardTasks', ['event-1', token], 'agapes', 'manage'],
  ['getBureauDirectory', ['contacts', token], 'contacts', 'read'],
  ['getBureauDirectory', ['dg', token], 'listing_dg', 'read'],
  ['getIntegrationsAudit', [token], 'integrations', 'read'],
  ['getMemberReconciliation', [token], 'integrations', 'read']
];

for (const [name, args, module, level] of guarded) {
  test(name + ' exige ' + module + '/' + level + ' avant les données', () => {
    const {context, checks, touched} = fixture();
    assert.throws(() => context[name](...args), /ACCESS_DENIED/);
    assert.deepEqual(checks, [{type:'module', token, module, level}]);
    assert.deepEqual(touched, [], 'aucune lecture ou écriture métier après le refus');
  });
}

const administrative = [
  ['listMemberAccess', [token]],
  ['listYouthProfiles', [token]],
  ['saveYouthProfile', [{key:'MEM-1', enabled:true, rights:['members']}, token]],
  ['manageMemberCode', ['MEM-1', 'revoke', token]],
  ['createMemberAccess', [{}, token]],
  ['sendAllMemberAccessCodes', [token]],
  ['updateMemberProfile', [{key:'MEM-1', active:false}, token]],
  ['deleteMember', ['MEM-1', token]],
  ['changeBureauCode', ['NOUVEAU_CODE_TEST', token]],
  ['changeYouthBureauCode', ['NOUVEAU_CODE_TEST', token]],
  ['createBureauTestAccess', [token]],
  ['revokeBureauTestAccess', [token]],
  ['getBureauTestStatus', [token]],
  ['getBureauCredentialSecurityStatus', [token]],
  ['listMailDeliveries', [token]]
];

for (const [name, args] of administrative) {
  test(name + ' reste réservé à l’administrateur global', () => {
    const {context, checks, touched} = fixture();
    assert.throws(() => context[name](...args), /ADMIN_REQUIRED/);
    assert.deepEqual(checks, [{type:'administrator', token}]);
    assert.deepEqual(touched, []);
  });
}

for (const source of ['Code.gs', 'Background.gs']) {
  test('les détails confidentiels exigent un administrateur dans ' + source, () => {
    const {context, checks, touched} = fixture();
    // Load each definition independently: Apps Script must not expose a weaker
    // duplicate depending on the project file loading order.
    const text = read(source), start = text.indexOf('function getEventConfidentialDetails(');
    assert.ok(start >= 0, 'la définition doit exister');
    const end = text.indexOf('\nfunction ', start + 1);
    vm.runInContext(text.slice(start, end < 0 ? undefined : end), context);
    context.assertAdmin_ = supplied => {
      checks.push({type:'administrator', token:supplied});
      throw new Error('ADMIN_REQUIRED');
    };
    assert.throws(() => context.getEventConfidentialDetails('event-1', token), /ADMIN_REQUIRED/);
    assert.deepEqual(checks, [{type:'administrator', token}]);
    assert.deepEqual(touched, []);
  });
}

test('l’import du menu exige le propriétaire Google avant toute mutation', () => {
  const {context, checks, touched} = fixture();
  assert.throws(() => context.importEventsFromSheet(), /OWNER_REQUIRED/);
  assert.deepEqual(checks, [{type:'owner'}]);
  assert.deepEqual(touched, []);
});

function dashboardFixture(administrator) {
  const {context} = fixture();
  context.assertBureauAccess_ = () => ({personal:true, administrator,
    actor:'Profil test', key:'MEM-1', modules:{presences:'read'}});
  context.setupSystemIfMissing_ = () => {};
  context.getSettings_ = () => ({annee_active:2026});
  context.computeDashboard_ = () => ({year:2026, members:[{name:'Membre test'}], events:[],
    causes:[{cause:'Confidentiel', count:1}], kpis:{members:1}});
  context.calendarRows_ = () => [];
  context.notificationStatus_ = () => ({enabled:true});
  context.backgroundStatus_ = () => ({error:'Information technique privée'});
  return context;
}

test('la consultation des présences ne transmet ni motifs ni état système administrateur', () => {
  const data = dashboardFixture(false).getDashboardData(2026, token);
  assert.equal(data.year, 2026);
  assert.equal(data.members.length, 1, 'les données du module autorisé restent présentes');
  for (const field of ['causes', 'notifications', 'background']) {
    assert.equal(Object.hasOwn(data, field), false, field + ' doit rester réservé à l’administrateur');
  }
});

test('le tableau de bord administrateur conserve les informations de diagnostic', () => {
  const data = dashboardFixture(true).getDashboardData(2026, token);
  assert.equal(data.causes.length, 1);
  assert.equal(data.notifications.enabled, true);
  assert.equal(data.background.error, 'Information technique privée');
});

for (const [administrator, level, businessCanEdit, expected] of [
  [false, 'read', true, false],
  [false, 'read', false, false],
  [false, 'manage', true, true],
  [false, 'manage', false, false],
  [true, 'manage', true, true],
  [true, 'manage', false, false]
]) {
  test('pointage : admin=' + administrator + ', droit=' + level + ', ouvert=' + businessCanEdit, () => {
    const {context} = fixture();
    context.assertBureauAccess_ = () => ({personal:true, administrator,
      actor:'Profil test', key:'MEM-1', modules:{presences:level}});
    context.attendanceRoster_ = () => ({eventId:'event-1', canEdit:businessCanEdit, members:[]});
    const data = context.getAttendance('event-1', token);
    assert.equal(data.canEdit, expected);
  });
}

function identityFixture(statut = 'Compagnon') {
  const {context} = fixture();
  const member = {ID_Membre:'MEM-1', Cle_Historique:'personne@example.test', Nom:'Exemple',
    Prenom:'Personne', Email:'personne@example.test', Statut:statut, Cayenne:'Paris', Actif:'Oui'};
  const writes = [];
  context.assertAdmin_ = () => ({administrator:true});
  context.assertYouthRight_ = () => ({role:'youth'});
  context.ensureAuditSchema_ = () => {};
  context.getTableData_ = () => ({rows:[member], rowNumbers:[4]});
  context.getRowsAsObjects_ = () => [member];
  context.getOptionList_ = (_, fallback) => fallback;
  context.assertMemberTelephone_ = () => {};
  context.writeRecord_ = (...args) => writes.push({action:'record', args});
  context.queueFollowup_ = () => writes.push({action:'followup'});
  context.sortMembersByRank_ = () => writes.push({action:'sort'});
  context.calendarRows_ = () => [];
  context.deleteBureauAccessForMember_ = () => writes.push({action:'delete-bureau-access'});
  context.PropertiesService = {getScriptProperties:() => ({getProperty:() => null,
    deleteProperty:() => writes.push({action:'delete-property'})})};
  return {context, member, writes};
}

for (const [action, invoke] of [
  ['désactiver', c => c.updateMemberProfile({key:'MEM-1', active:false}, token)],
  ['supprimer', c => c.deleteMember('MEM-1', token)],
  ['révoquer le code de', c => c.manageMemberCode('MEM-1', 'revoke', token)]
]) {
  test('impossible de ' + action + ' le dernier administrateur avant toute mutation', () => {
    const {context, writes} = identityFixture();
    context.assertBureauAdministratorRetained_ = key => {
      assert.equal(key, 'MEM-1');
      throw new Error('LAST_ADMINISTRATOR');
    };
    assert.throws(() => invoke(context), /LAST_ADMINISTRATOR/);
    assert.deepEqual(writes, [], 'les accès, la fiche et les files de traitement sont préservés');
  });
}

test('un gestionnaire jeunesse ne peut changer l’email de récupération d’un profil Bureau', () => {
  const {context, writes} = identityFixture('Aspirant');
  context.bureauMemberHasPrivilegedAccess_ = key => {
    assert.equal(key, 'MEM-1');
    return true;
  };
  assert.throws(() => context.updateYouthMemberProfile({key:'MEM-1', email:'nouvelle@example.test'}, token), /accès Bureau/);
  assert.deepEqual(writes, []);
});

test('la protection des emails Bureau laisse modifier les autres champs d’un jeune autorisé', () => {
  const {context, writes} = identityFixture('Aspirant');
  context.bureauMemberHasPrivilegedAccess_ = () => true;
  const result = context.updateYouthMemberProfile({key:'MEM-1', telephone:'0600000000'}, token);
  assert.equal(result.ok, true);
  const record = writes.find(item => item.action === 'record');
  assert.equal(record.args[2].Email, 'personne@example.test');
  assert.equal(record.args[2].Telephone, '0600000000');
});
