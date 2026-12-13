import { build, version as esbuildVersion } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = new URL('../', import.meta.url);
const output = new URL('src/BureauPasswordCrypto.gs', root);
const nobleVersion = '1.8.0';
const pinnedEsbuildVersion = '0.28.2';

// Keep the crypto implementation upstream. Only the Apps Script adapter below
// handles strings; noble receives Uint8Array values, so its optional Web APIs
// (TextEncoder and crypto) are never needed by the exported helpers.
const entry = `
import { pbkdf2 } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, hexToBytes } from '@noble/hashes/utils.js';

const iterationsRequired = 600000;
const maxPasswordBytes = 1024;

export function derive_(password, saltHex, iterations) {
  if (typeof password !== 'string' || password.length === 0 || password.length > maxPasswordBytes) {
    throw new Error('Mot de passe invalide.');
  }
  if (typeof saltHex !== 'string' || !/^(?:[a-fA-F0-9]{32}|[a-fA-F0-9]{64})$/.test(saltHex)) {
    throw new Error('Sel de mot de passe invalide.');
  }
  const cost = iterations === undefined ? iterationsRequired : iterations;
  if (!Number.isSafeInteger(cost) || cost !== iterationsRequired) {
    throw new Error('Coût de dérivation de mot de passe invalide.');
  }
  // Apps Script exposes signed bytes. Uint8Array uses the same byte values
  // unsigned, including multibyte UTF-8 accents and emoji. Do not trim or
  // normalize passwords here: the exact password entered must be verified.
  const raw = Utilities.newBlob(password).getBytes();
  if (raw.length === 0 || raw.length > maxPasswordBytes) {
    raw.fill(0);
    throw new Error('Mot de passe trop long.');
  }
  const passwordBytes = Uint8Array.from(raw, value => value & 255);
  raw.fill(0);
  const saltBytes = hexToBytes(saltHex);
  let derived;
  try {
    derived = pbkdf2(sha256, passwordBytes, saltBytes, { c: cost, dkLen: 32 });
    return bytesToHex(derived);
  } finally {
    passwordBytes.fill(0);
    saltBytes.fill(0);
    if (derived) derived.fill(0);
  }
}

export function equal_(left, right) {
  // Length/format are public. Every valid digest comparison visits all 64
  // hexadecimal characters; no early return depends on a matching prefix.
  // JavaScript engines cannot promise hardware-level constant-time execution.
  if (typeof left !== 'string' || typeof right !== 'string' ||
      !/^[a-fA-F0-9]{64}$/.test(left) || !/^[a-fA-F0-9]{64}$/.test(right)) return false;
  const a = left.toLowerCase(), b = right.toLowerCase();
  let difference = 0;
  for (let i = 0; i < 64; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}
`;

const header = `/**
 * GENERATED FILE: npm run build:bureau-password-crypto
 * Source adapter: scripts/build-bureau-password-crypto.mjs
 * Pinned implementation: @noble/hashes ${nobleVersion}; esbuild ${pinnedEsbuildVersion}.
 *
 * PBKDF2-HMAC-SHA256, 600,000 iterations, dkLen 32; a separate 16- or
 * 32-byte random salt must be generated for each stored password by the caller.
 * The helper accepts 1-1024 UTF-8 bytes; password policy belongs to the caller.
 * The work factor cannot be lowered through the production helper.
 *
 * Apps Script V8 has no crypto/SubtleCrypto or TextEncoder. The adapter passes
 * only byte arrays to noble via Utilities.newBlob(value).getBytes(). Neither
 * Node APIs, asynchronous crypto, timers, nor runtime downloads are required.
 * Only the private namespace and the two private GAS helpers are global.
 * Local Node tests are not a benchmark of the Google Apps Script runtime.
 *
 * Primary references:
 * https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
 * https://developers.google.com/apps-script/guides/v8-runtime
 * https://developers.google.com/apps-script/reference/utilities/utilities
 * https://github.com/paulmillr/noble-hashes/releases/tag/${nobleVersion}
 * https://github.com/evanw/esbuild/releases/tag/v${pinnedEsbuildVersion}
 */
`;

const footer = `
/** Private server helper: no client-side google.script.run access. */
function bureauPasswordDerive_(password, saltHex, iterations) {
  return UC_BUREAU_PASSWORD_CRYPTO_.derive_(password, saltHex, iterations);
}

/** Fixed-work comparison for two valid 32-byte hexadecimal digests. */
function bureauPasswordEqual_(left, right) {
  return UC_BUREAU_PASSWORD_CRYPTO_.equal_(left, right);
}
`;

export async function buildBureauPasswordCrypto() {
  const pkg = JSON.parse(await readFile(new URL('node_modules/@noble/hashes/package.json', root), 'utf8'));
  if (pkg.version !== nobleVersion || esbuildVersion !== pinnedEsbuildVersion) {
    throw new Error('Versions crypto inattendues. Utilisez npm ci avec le verrou de dépendances.');
  }
  const license = await readFile(new URL('node_modules/@noble/hashes/LICENSE', root), 'utf8');
  const result = await build({
    stdin: {
      contents: entry,
      resolveDir: fileURLToPath(root),
      sourcefile: 'bureau-password-adapter.js',
      loader: 'js'
    },
    bundle: true,
    write: false,
    format: 'iife',
    globalName: 'UC_BUREAU_PASSWORD_CRYPTO_',
    platform: 'browser',
    target: 'es2019',
    charset: 'ascii',
    treeShaking: true,
    legalComments: 'inline',
    minify: false,
    logLevel: 'silent'
  });
  return header + result.outputFiles[0].text + footer + '\n/*\n' + license.trim() + '\n*/\n';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const generated = await buildBureauPasswordCrypto();
  if (process.argv.includes('--check')) {
    if (await readFile(output, 'utf8') !== generated) {
      throw new Error('BureauPasswordCrypto.gs doit être régénéré : npm run build:bureau-password-crypto');
    }
    console.log('Bundle crypto identique aux dépendances épinglées.');
  } else {
    await writeFile(output, generated);
    console.log('src/BureauPasswordCrypto.gs généré avec les dépendances épinglées.');
  }
}
