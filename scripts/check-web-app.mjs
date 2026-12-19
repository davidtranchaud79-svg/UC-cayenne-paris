import { pathToFileURL } from 'node:url';

export async function checkWebApp(deploymentId, request = fetch, expectedVersion = '') {
  if (!/^AKfy[A-Za-z0-9_-]+$/.test(deploymentId || '')) throw new Error('Identifiant public invalide.');
  const base = 'https://script.google.com/macros/s/' + deploymentId + '/exec';
  const pages = [];
  for (const [name, suffix, marker] of [
    ['membre', '', 'memberLoginForm'],
    ['bureau', '?page=admin', 'accessForm'],
    ['doublons', '?page=admin&vue=doublons', 'accessForm'],
    ['bureau jeunes', '?page=jeunes', 'youthAccessForm'],
    ['agenda jeunes 2027', '?page=jeunes&annee=2027', 'youthAccessForm'],
    ['activation bureau', '?page=activation-bureau', 'bureauActivationForm'],
    ['récupération bureau', '?page=mot-de-passe-bureau', 'bureauActivationForm']
  ]) {
    try {
      const response = await request(base + suffix, { redirect: 'follow', signal: AbortSignal.timeout(30000) });
      const body = await response.text();
      const version = (body.match(/Version\s+(\d{4}\.\d{2}\.\d{2}\.\d+)/) || [])[1] || '';
      const accessible = response.ok && body.includes(marker) &&
        (name !== 'doublons' || /data-bureau-view.{1,24}doublons\b/.test(body)) &&
        (name !== 'agenda jeunes 2027' || /data-youth-year.{1,24}2027\b/.test(body));
      // Indicateur d'installation statique. Aucune identité ni donnée de membre.
      const registry = name==='bureau' ? body.match(/ucReg(Ready|Manual|Waiting|Start|Read|Match|Private|Store|Views|Verify|Backup|Create|Drive|SaveId|Open|Owner|Sharing|Editors|Readers|Tabs|Headers|Format|CheckBase|Compress|Snapshot)(?:Access|Limit|Method|Range|Service)?\b/)?.[0]?.slice(5) : '';
      pages.push({ name, registry, status: response.status, accessible, version, ok: accessible && (!expectedVersion || version === expectedVersion) });
    } catch {
      pages.push({ name, status: 'réseau', ok: false });
    }
  }
  return { ok: pages.every(page => page.ok), pages };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await checkWebApp(process.env.CLASP_DEPLOYMENT_ID, fetch, process.env.EXPECTED_APP_VERSION || '');
  for (const page of result.pages) console.log(`${page.name} : HTTP ${page.status}, formulaire ${page.accessible ? 'accessible' : 'non confirmé'}, version ${page.version || 'non identifiée'}${page.accessible && !page.ok ? ' (publication attendue)' : ''}.`);
  const registry = result.pages.find(page=>page.name==='bureau')?.registry;
  if(registry) console.log('Registre central et contrôle initial • '+registry);
  if (!result.ok) process.exitCode = 1;
}
