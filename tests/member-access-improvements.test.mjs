import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('le Bureau distingue les comptes sans accès, erreurs e-mail, codes temporaires et mots de passe',()=>{
  const html=read('src/Admin.html');
  assert.match(html,/id="memberAccessSummary"/);
  assert.match(html,/id="accessMemberCredentialFilter"/);
  for(const kind of ['no_access','temporary','password','no_email','delivery_issue']){
    assert.ok(html.includes('value="'+kind+'"'),'Filtre manquant '+kind);
  }
  assert.match(html,/Certaines alertes peuvent concerner le même membre/);
  const a=html.indexOf('  function memberCredentialFlag_(m,filter){');
  const b=html.indexOf('  function renderMemberAccess(){',a);
  assert.ok(a>=0&&b>a);
  const c=vm.createContext({});
  vm.runInContext(html.slice(a,b),c);
  const bad={active:true,hasCode:false,email:'',delivery:{state:'error'}};
  assert.equal(c.memberCredentialFlag_(bad,'no_access'),true);
  assert.equal(c.memberCredentialFlag_(bad,'no_email'),true);
  assert.equal(c.memberCredentialFlag_(bad,'delivery_issue'),true);
  assert.equal(c.memberCredentialFlag_({active:true,hasCode:true,hasPassword:true,email:'ok@example.fr'},'password'),true);
  assert.equal(c.memberCredentialFlag_({active:true,hasCode:true,hasPassword:false,email:'ok@example.fr'},'temporary'),true);
  assert.equal(c.memberCredentialFlag_({active:false,hasCode:false,email:''},'no_access'),false);
});

test('la création du mot de passe est accompagnée et les anciens mots de passe restent utilisables',()=>{
  const html=read('src/Public.html');
  const server=read('src/Access.gs');
  for(const id of ['memberCode','memberNewPassword','memberNewPasswordConfirm','memberResetPassword','memberResetPasswordConfirm']){
    assert.ok(html.includes('data-password-toggle="'+id+'"'),'Bouton afficher/masquer absent pour '+id);
  }
  for(const id of ['memberNewPassword','memberNewPasswordConfirm','memberResetPassword','memberResetPasswordConfirm']){
    assert.match(html,new RegExp('id="'+id+'"[^>]*minlength="12"'));
  }
  assert.match(html,/value\.length<12/);
  assert.match(server,/password\.length < 12/);
  assert.match(server,/function credentialCandidates_/);
  assert.match(server,/const candidates = \[passwordHash_\(raw\)\]/);
});

test('le formulaire de récupération accepte seize chiffres hexadécimaux et les anciens codes courts encore valides',()=>{
  const html=read('src/Public.html'),access=read('src/Access.gs');
  assert.match(html,/id="memberResetCode"[^>]*maxlength="19"/);
  assert.match(html,/XXXX-XXXX-XXXX-XXXX/);
  assert.match(access,/slice\(0, 16\)\.toUpperCase/);
  assert.match(access,/\[A-F0-9\]\{12\}\|\[A-F0-9\]\{16\}/);
});

test('les mots de passe réapparaissent masqués après déconnexion ou modification',()=>{
  const html=read('src/Public.html');
  assert.match(html,/function hideMemberPasswords_\(\)/);
  assert.match(html,/function lockMember\(revoke\)\{hideMemberPasswords_\(\)/);
  assert.match(html,/memberPasswordForm'\)\.reset\(\);hideMemberPasswords_\(\)/);
  assert.match(html,/memberResetConfirmForm'\)\.reset\(\);hideMemberPasswords_\(\)/);
});
