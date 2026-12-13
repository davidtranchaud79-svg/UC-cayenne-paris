import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import { pbkdf2Sync } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { buildBureauPasswordCrypto } from '../scripts/build-bureau-password-crypto.mjs';

const source = await readFile(new URL('../src/BureauPasswordCrypto.gs', import.meta.url), 'utf8');
const salt16 = '00112233445566778899aabbccddeeff';
const salt32 = salt16 + 'ffeeddccbbaa99887766554433221100';

function fixture() {
  const rawBuffers = [];
  const context = vm.createContext({
    Utilities: {
      newBlob(value) {
        // Apps Script Byte[] is signed. Deliberately model that boundary,
        // unlike a mock returning a native Node Buffer directly.
        const bytes = Array.from(Buffer.from(value, 'utf8'), byte => byte > 127 ? byte - 256 : byte);
        rawBuffers.push(bytes);
        return { getBytes: () => bytes };
      }
    }
  });
  for (const key of ['crypto', 'SubtleCrypto', 'TextEncoder', 'TextDecoder', 'fetch', 'require', 'process', 'setTimeout', 'setInterval']) {
    Object.defineProperty(context, key, {
      get() { throw new Error('API absente dans Apps Script : ' + key); },
      configurable: true
    });
  }
  const previous = new Set(Object.getOwnPropertyNames(context));
  vm.runInContext(source, context, { filename: 'BureauPasswordCrypto.gs' });
  return {
    context,
    rawBuffers,
    addedGlobals: Object.getOwnPropertyNames(context).filter(key => !previous.has(key)).sort()
  };
}

test('le bundle crypto enregistré est reproductible avec les versions épinglées', async () => {
  assert.equal(source, await buildBureauPasswordCrypto());
});

test('aucune fonction publique RPC ni primitive crypto globale ne fuit du bundle', () => {
  const f = fixture();
  assert.deepEqual(f.addedGlobals, [
    'UC_BUREAU_PASSWORD_CRYPTO_',
    'bureauPasswordDerive_',
    'bureauPasswordEqual_'
  ]);
  assert.deepEqual(Object.keys(f.context.UC_BUREAU_PASSWORD_CRYPTO_).sort(), ['derive_', 'equal_']);
});

test('le KDF refuse les paramètres invalides avant tout encodage ou calcul coûteux', () => {
  const f = fixture(), derive = f.context.bureauPasswordDerive_;
  for (const password of ['', null, undefined, 123, {}, ['phrase personnelle'], 'x'.repeat(1025)]) {
    assert.throws(() => derive(password, salt16), /Mot de passe invalide/);
  }
  for (const salt of [null, undefined, 42, '', 'aa', 'g'.repeat(32), 'a'.repeat(31), 'a'.repeat(33), 'a'.repeat(63), 'a'.repeat(65), ' ' + salt16]) {
    assert.throws(() => derive('phrase personnelle', salt), /Sel de mot de passe invalide/);
  }
  for (const iterations of [null, '600000', 0, 1, 599999, 600001, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER]) {
    assert.throws(() => derive('phrase personnelle', salt16, iterations), /Coût de dérivation/);
  }
  assert.equal(f.rawBuffers.length, 0);
});

test('la limite de taille porte aussi sur les octets UTF-8 et nettoie leur copie', () => {
  const f = fixture();
  assert.throws(() => f.context.bureauPasswordDerive_('é'.repeat(513), salt16), /trop long/);
  assert.equal(f.rawBuffers.length, 1);
  assert.equal(f.rawBuffers[0].length, 1026);
  assert.ok(f.rawBuffers[0].every(byte => byte === 0));
});

const vectors = [
  { name: 'ASCII, sel de 16 octets et coût par défaut', password: 'Une phrase personnelle de test 42!', salt: salt16 },
  { name: 'accents, emoji et sel de 32 octets', password: 'Crème brûlée, boulangerie 🥐 et clé 🔑', salt: salt32, iterations: 600000 },
  { name: 'espaces exacts et Unicode non normalisé', password: '  Cafe\u0301 de la Cayenne \t ', salt: salt16.toUpperCase(), iterations: 600000 },
  { name: 'mot de passe long à la limite des 1024 octets', password: 'longue-phrase-'.repeat(72) + 'abcdefghijklmnop', salt: salt32, iterations: 600000 }
];

for (const vector of vectors) {
  test('PBKDF2-SHA256 concorde avec node:crypto : ' + vector.name, t => {
    const f = fixture();
    const expected = pbkdf2Sync(vector.password, Buffer.from(vector.salt, 'hex'), 600000, 32, 'sha256').toString('hex');
    const started = performance.now();
    const actual = f.context.bureauPasswordDerive_(vector.password, vector.salt, vector.iterations);
    const durationMs = performance.now() - started;
    assert.equal(actual, expected);
    assert.match(actual, /^[a-f0-9]{64}$/);
    assert.equal(f.rawBuffers.length, 1, 'un seul encodage GAS, sans appel de service dans la boucle PBKDF2');
    assert.ok(f.rawBuffers[0].every(byte => byte === 0));
    t.diagnostic('Benchmark local VM Node, 600 000 itérations : ' + Math.round(durationMs) + ' ms. Ce résultat ne mesure pas Apps Script.');
  });
}

test('la comparaison accepte uniquement des digests hex complets et détecte les écarts en début et fin', () => {
  const { context: f } = fixture();
  const hash = 'a1b2c3d4'.repeat(8);
  assert.equal(f.bureauPasswordEqual_(hash, hash), true);
  assert.equal(f.bureauPasswordEqual_(hash, hash.toUpperCase()), true);
  assert.equal(f.bureauPasswordEqual_('b' + hash.slice(1), hash), false);
  assert.equal(f.bureauPasswordEqual_(hash.slice(0, -1) + '0', hash), false);
  for (const invalid of ['', null, undefined, 42, {}, hash.slice(1), hash + 'a', 'z'.repeat(64)]) {
    assert.equal(f.bureauPasswordEqual_(invalid, hash), false);
    assert.equal(f.bureauPasswordEqual_(hash, invalid), false);
  }
});
