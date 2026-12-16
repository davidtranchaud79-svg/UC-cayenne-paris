import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('Portail membres et bureau accessibles sur Android et ordinateur', () => {
  for (const path of ['index.html', 'bureau.html']) {
    const html = read(path);
    assert.match(html, /<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">/);
    assert.match(html, /<link rel="manifest" href="site.webmanifest">/);
    assert.match(html, /assets\/css\/portail-adaptatif\.css/);
    assert.match(html, /href="installer\.html"/);
  }
});

test('Installation mobile et ordinateur avec option native facultative', () => {
  const page = read('installer.html');
  for (const device of ['Android', 'Windows', 'macOS', 'iPhone']) {
    assert.ok(page.includes(device), 'Mode manquant : ' + device);
  }
  assert.match(page, /beforeinstallprompt/);
  assert.match(page, /addEventListener\('appinstalled'/);
  assert.match(page, /uniquement sur l.appareil utilisé/);
  assert.doesNotMatch(page, /href="bureau(?:-jeunes)?\.html"/);
  const deployed = read('src/Code.gs').match(/webAppUrl:\s*'([^']+)'/)[1];
  for (const role of ['admin','jeunes']) {
    assert.ok(page.includes('href="'+deployed+'?page='+role+'"'));
  }
});

test('Manifeste PWA valide avec identité stable et icônes', () => {
  const manifest = JSON.parse(read('site.webmanifest'));
  assert.equal(manifest.id, './');
  assert.equal(manifest.scope, './');
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.display, 'standalone');
  assert.ok(manifest.icons.some(icon => icon.sizes === '192x192'));
  assert.ok(manifest.icons.some(icon => icon.sizes === '512x512'));
});

test('Styles adaptés au mobile sans toucher aux données', () => {
  const css = read('assets/css/portail-adaptatif.css');
  const appCss = read('src/Styles.html');
  assert.match(css, /@media\(max-width:600px\)/);
  assert.match(css, /@media\(min-width:601px\) and \(max-width:940px\)/);
  assert.match(css, /min-height:44px/);
  assert.match(appCss, /Adaptation multiécran Android \/ ordinateur/);
  assert.match(appCss, /\.member-table-wrap\{width:100%;max-width:100%;overflow-x:auto\}/);
});
