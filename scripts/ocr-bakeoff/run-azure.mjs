// Runs Azure Document Intelligence prebuilt-read on fixtures/documents.
// Needs AZURE_DOCINTEL_ENDPOINT and AZURE_DOCINTEL_KEY; otherwise exits 0.
// Prints status codes only, never the key or endpoint.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const endpoint = process.env.AZURE_DOCINTEL_ENDPOINT;
const key = process.env.AZURE_DOCINTEL_KEY;
if (!endpoint || !key) {
  console.log('azure: skipped (no credentials)');
  process.exit(0);
}

const here = path.dirname(fileURLToPath(import.meta.url));
const docsDir = path.resolve(here, '../../fixtures/documents');
const MAX_PAGES = 60;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const manifest = JSON.parse(await readFile(path.join(docsDir, 'manifest.json'), 'utf8'));
const url = `${endpoint.replace(/\/$/, '')}/documentintelligence/documentModels/prebuilt-read:analyze?api-version=2024-11-30`;
const pages = [];

for (const d of manifest.documents.slice(0, MAX_PAGES)) {
  const body = await readFile(path.join(docsDir, d.file));
  const t0 = performance.now();
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Ocp-Apim-Subscription-Key': key, 'Content-Type': d.file.endsWith('.png') ? 'image/png' : 'image/jpeg' },
    body,
  });
  if (res.status !== 202) {
    // Do not retry in a loop: F0 may be refused in this region.
    console.log(`azure: ${d.id} analyze HTTP ${res.status}; stopping`);
    break;
  }
  const op = res.headers.get('operation-location');
  let result = null;
  while (performance.now() - t0 < 60000) {
    await sleep(1000);
    const r = await fetch(op, { headers: { 'Ocp-Apim-Subscription-Key': key } });
    const j = await r.json();
    if (j.status === 'succeeded' || j.status === 'failed') {
      result = j;
      break;
    }
  }
  const seconds = (performance.now() - t0) / 1000;
  const lines = result?.analyzeResult?.pages?.[0]?.lines?.map((l) => ({ text: l.content, polygon: l.polygon })) ?? [];
  pages.push({ id: d.id, seconds, status: result?.status ?? 'timeout', text: lines.map((l) => l.text).join('\n'), lines });
  console.log(`azure: ${d.id} ${result?.status ?? 'timeout'}`);
  await sleep(3000);
}

await mkdir(path.join(here, 'results'), { recursive: true });
await writeFile(path.join(here, 'results', 'azure-prebuilt-read.json'), JSON.stringify({ engine: 'azure', config: { model: 'prebuilt-read', apiVersion: '2024-11-30' }, pages }, null, 1));
