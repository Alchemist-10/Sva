// Runs Tesseract.js over fixtures/documents for every configuration and writes
// results/tesseract-<variant>-<langmode>-psm<n>.json. Model files are fetched
// from tessdata repos pinned by commit and kept in .cache/tessdata (gitignored).
import { createWorker, PSM } from 'tesseract.js';
import { mkdir, readFile, writeFile, stat, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';
import { gunzipSync } from 'node:zlib';

const here = path.dirname(fileURLToPath(import.meta.url));
const docsDir = path.resolve(here, '../../fixtures/documents');
const outDir = path.join(here, 'results');

export const TESSDATA = {
  fast: { repo: 'tesseract-ocr/tessdata_fast', commit: '87416418657359cb625c412a48b6e1d6d41c29bd' },
  best: { repo: 'tesseract-ocr/tessdata_best', commit: 'e12c65a915945e4c28e237a9b52bc4a8f39a0cec' },
  // tessdata_best converted to integer weights, as tesseract.js ships it; the float
  // best models abort in tesseract.js-core 7.0.0 (missing DotProductSSE).
  best_int: { npm: '@tesseract.js-data/<lang>@1.0.0', path: '4.0.0_best_int' },
};
const SCRIPT = { en: 'eng', ml: 'mal', hi: 'hin' };
const LANGMODES = {
  single: (l) => SCRIPT[l],
  combined: (l) => (l === 'en' ? 'eng' : `eng+${SCRIPT[l]}`),
};
const PSMS = { 3: PSM.AUTO, 6: PSM.SINGLE_BLOCK };

const arg = (k) => {
  const i = process.argv.indexOf(k);
  return i > 0 ? process.argv[i + 1] : undefined;
};

async function ensureModel(variant, code) {
  const dir = path.join(here, '.cache', 'tessdata', variant);
  const file = path.join(dir, `${code}.traineddata`);
  try {
    await access(file);
  } catch {
    const t = TESSDATA[variant];
    const url = t.npm
      ? `https://cdn.jsdelivr.net/npm/${t.npm.replace('<lang>', code)}/${t.path}/${code}.traineddata.gz`
      : `https://raw.githubusercontent.com/${t.repo}/${t.commit}/${code}.traineddata`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`model ${variant}/${code}: HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    await mkdir(dir, { recursive: true });
    await writeFile(file, t.npm ? gunzipSync(buf) : buf);
  }
  return { dir, bytes: (await stat(file)).size };
}

const manifest = JSON.parse(await readFile(path.join(docsDir, 'manifest.json'), 'utf8'));
const variants = (arg('--variants') ?? 'fast,best_int').split(',');
const langmodes = (arg('--langmodes') ?? 'single,combined').split(',');
const psms = (arg('--psm') ?? '3,6').split(',');
await mkdir(outDir, { recursive: true });

const models = {};
for (const v of variants) {
  for (const code of Object.values(SCRIPT)) models[`${v}/${code}`] = (await ensureModel(v, code)).bytes;
}

for (const v of variants) {
  const langPath = path.join(here, '.cache', 'tessdata', v);
  for (const lm of langmodes) {
    for (const p of psms) {
      const pages = [];
      const groups = new Map();
      for (const d of manifest.documents) {
        const langs = LANGMODES[lm](d.language);
        if (!groups.has(langs)) groups.set(langs, []);
        groups.get(langs).push(d);
      }
      for (const [langs, docs] of groups) {
        // cacheMethod none: always read the model from langPath, never a stale cache.
        const worker = await createWorker(langs, 1, { langPath, gzip: false, cacheMethod: 'none', workerBlobURL: false });
        await worker.setParameters({ tessedit_pageseg_mode: PSMS[p] });
        for (const d of docs) {
          const t0 = performance.now();
          const { data } = await worker.recognize(path.join(docsDir, d.file), {}, { text: true, blocks: true });
          const seconds = (performance.now() - t0) / 1000;
          const lines = (data.blocks ?? []).flatMap((b) =>
            b.paragraphs.flatMap((pa) => pa.lines.map((l) => ({ text: l.text, bbox: l.bbox, confidence: l.confidence }))),
          );
          pages.push({ id: d.id, langs, seconds, text: data.text, lines });
        }
        await worker.terminate();
      }
      const name = `tesseract-${v}-${lm}-psm${p}`;
      const out = {
        engine: 'tesseract',
        config: { variant: v, langmode: lm, psm: Number(p), tessdata: TESSDATA[v] },
        models,
        host: { cpu: os.cpus()[0]?.model, cores: os.cpus().length, ramGB: Math.round(os.totalmem() / 2 ** 30), node: process.version },
        pages,
      };
      await writeFile(path.join(outDir, `${name}.json`), JSON.stringify(out, null, 1));
      console.log(`${name}: ${pages.length} pages`);
    }
  }
}
