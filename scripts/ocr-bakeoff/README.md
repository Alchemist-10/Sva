# OCR bake-off harness

Compares Tesseract.js (on-device tier) and Azure Document Intelligence `prebuilt-read` (consented external tier) on synthetic documents in `fixtures/documents/`. Report: `docs/research/ocr-bakeoff.md`. Not a workspace member; it has its own `package.json` and lockfile.

## Commands

Run from this directory. Node 24, Python 3.12 and `uv`.

```sh
npm ci && uv venv && uv pip install -r requirements.txt
.venv/bin/python generate.py                 # 42 pages + manifest, byte-identical for seed 164
node run-tesseract.mjs                       # fast and best_int, single and combined langs, psm 3 and 6
node score.mjs --engine tesseract            # markdown tables; add --json for raw groups
node run-azure.mjs && node score.mjs --engine azure   # needs AZURE_DOCINTEL_ENDPOINT and AZURE_DOCINTEL_KEY
```

`run-tesseract.mjs` takes `--variants fast,best_int,best`, `--langmodes single,combined` and `--psm 3,6`. `--variants best` (float `tessdata_best`) aborts in tesseract.js-core 7.0.0; it is kept only to reproduce that.

## What gets downloaded (never committed)

- Fonts into `.cache/fonts/`, from the pinned URLs in `generate.py`, checked by SHA-256: Noto Sans 2.015, Noto Sans Malayalam 2.104, Noto Sans Devanagari 2.007 (release zips), Kalam Regular from `google/fonts` at a pinned commit (handwriting-style slice). All SIL OFL 1.1.
- Models into `.cache/tessdata/`: `tessdata_fast` and `tessdata_best` by commit (see `TESSDATA` in `run-tesseract.mjs`), `best_int` from `@tesseract.js-data/<lang>@1.0.0`.
- Results go to `results/` (gitignored).

Pillow must have Raqm (`python -c "from PIL import features; print(features.check('raqm'))"` prints `True`; the pinned wheel bundles it). Without it Malayalam and Devanagari conjuncts render wrong and every score is meaningless, so `generate.py` exits.

## Azure

`run-azure.mjs` prints status codes and page ids only, never the key or endpoint. Without both env vars it prints `azure: skipped (no credentials)` and exits 0. It sends at most 60 pages per run, 3 s apart, and stops on the first non-202 instead of retrying. Only synthetic pages from this folder may be sent.
