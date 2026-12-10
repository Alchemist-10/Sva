// Scores OCR results against fixtures/documents/manifest.json.
// Usage: node score.mjs --engine tesseract|azure [--json]
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const docsDir = path.resolve(here, '../../fixtures/documents');
const resDir = path.join(here, 'results');
const arg = (k) => {
  const i = process.argv.indexOf(k);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const engine = arg('--engine') ?? 'tesseract';

export const norm = (s) => s.normalize('NFC').replace(/\s+/g, ' ').trim();

export function lev(a, b) {
  const n = a.length;
  const m = b.length;
  let prev = Array.from({ length: m + 1 }, (_, j) => j);
  for (let i = 1; i <= n; i++) {
    const cur = [i];
    for (let j = 1; j <= m; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[m];
}

const pct = (xs, q) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.min(s.length - 1, Math.ceil(q * s.length) - 1)] : NaN;
};

const files = (await readdir(resDir).catch(() => [])).filter((f) => f.startsWith(`${engine}-`) && f.endsWith('.json')).sort();
if (!files.length) {
  console.log(`${engine}: skipped (no results in ${path.relative(process.cwd(), resDir) || '.'})`);
  process.exit(0);
}
const manifest = JSON.parse(await readFile(path.join(docsDir, 'manifest.json'), 'utf8'));
const byId = new Map(manifest.documents.map((d) => [d.id, d]));

const rows = [];
for (const f of files) {
  const r = JSON.parse(await readFile(path.join(resDir, f), 'utf8'));
  const cfg = f.replace(/\.json$/, '');
  for (const p of r.pages) {
    const d = byId.get(p.id);
    const gt = norm(d.groundTruth);
    const hyp = norm(p.text ?? '');
    const gw = gt.split(' ');
    const hw = hyp ? hyp.split(' ') : [];
    const found = d.keyTokens.filter((k) => hyp.includes(norm(k))).length;
    rows.push({
      cfg,
      lang: d.language,
      kind: d.kind,
      quality: d.slice === 'handwriting_font' ? 'handwriting_font' : d.quality,
      cer: lev([...gt], [...hyp]) / [...gt].length,
      wer: lev(gw, hw) / gw.length,
      keyRecall: found / d.keyTokens.length,
      seconds: p.seconds,
    });
  }
}

const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const summarise = (rs) => ({
  n: rs.length,
  cer: mean(rs.map((r) => r.cer)),
  wer: mean(rs.map((r) => r.wer)),
  key: mean(rs.map((r) => r.keyRecall)),
  p50: pct(rs.map((r) => r.seconds), 0.5),
  p90: pct(rs.map((r) => r.seconds), 0.9),
});
const group = (keyFn) => {
  const m = new Map();
  for (const r of rows) {
    const k = keyFn(r);
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(r);
  }
  return [...m].map(([k, rs]) => ({ group: k, ...summarise(rs) }));
};
const fmt = (x) => (Number.isFinite(x) ? x.toFixed(3) : '-');
const table = (title, gs) => {
  console.log(`\n### ${title}\n`);
  console.log('| group | n | CER | WER | key recall | p50 s | p90 s |');
  console.log('| --- | --- | --- | --- | --- | --- | --- |');
  for (const g of gs) console.log(`| ${g.group} | ${g.n} | ${fmt(g.cer)} | ${fmt(g.wer)} | ${fmt(g.key)} | ${g.p50.toFixed(2)} | ${g.p90.toFixed(2)} |`);
};

if (process.argv.includes('--json')) {
  console.log(JSON.stringify(group((r) => `${r.cfg}|${r.lang}|${r.kind}|${r.quality}`)));
} else {
  table('Per configuration', group((r) => r.cfg));
  table('Per configuration and language', group((r) => `${r.cfg} ${r.lang}`));
  table('Per configuration and quality', group((r) => `${r.cfg} ${r.quality}`));
  table('Per configuration and kind', group((r) => `${r.cfg} ${r.kind}`));
}
