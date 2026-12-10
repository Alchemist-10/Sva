# OCR bake-off: Tesseract.js and Azure Document Intelligence on synthetic documents

Measured 2026-12-10 for #164 (SPEC F-DOC-2, ADR 0008). Input for #166 (M3-03). Numbers only; product policy is decided there.

## Summary

- **Azure: not run.** No `AZURE_DOCINTEL_ENDPOINT` / `AZURE_DOCINTEL_KEY` was configured, and creating a resource was out of scope for this ticket. Every Azure column below is "not run". Decision (e) is therefore open.
- On clean and low-light pages, Tesseract.js with `eng+<script>` and page segmentation mode 3 reads every key token (recall 1.000 with `tessdata_fast`), CER 0.045.
- On the simulated phone photos, Tesseract.js returned **empty text on 6 of 12 pages** (key recall 0.500). The failures are whole-page and all-or-nothing, not gradual; the pages are easily readable by eye. See "Phone photo failure".
- Loading `eng` with the script language is essential: key-token recall on Malayalam pages goes from 0.380 to 0.833 and on Hindi pages from 0.118 to 0.912 (`fast`, psm 3), because the drug names, strengths and `Rs.` are Latin.
- Median 0.78 s per page, 90th percentile 1.10 s, max 1.26 s (`fast`, combined, psm 3) on a laptop CPU in Node. Far under 15 s, but Android WebView was not measured.

## Method

- **Documents**: 42 synthetic pages from `scripts/ocr-bakeoff/generate.py` (seed 164, Pillow 13.0.0 with Raqm 0.11.0, numpy 2.5.5), byte-identical on rerun. For en, ml and hi, four kinds (prescription, bill, lab report, discharge summary) times three qualities: `clean` (flat render, PNG), `phone_photo` (1 to 3 degree rotation, perspective warp up to 40 px per corner, Gaussian blur 0.8 to 1.4, lighting gradient, noise sigma 7, JPEG q85), `low_light` (contrast 0.35 to 0.45, darkened, noise sigma 5, JPEG q85). Plus 6 `handwriting_font` pages (en and hi; prescription, bill, discharge summary) in Kalam, a handwriting-style font. A4 at 150 dpi (1240 x 1754 px).
- **Content**: fictional people (Meera Nair, Arjun Verma, Ammachi) and facilities marked "(fictional)". ml and hi pages mix native script with Latin drug names, `mg`, `Rs.` and Arabic digits, as Kerala and north Indian prescriptions do. Malayalam conjunct shaping was checked by eye on `ml-prescription-clean`, `hi-bill-phone_photo` and `en-bill-phone_photo`.
- **Fonts**: Noto Sans 2.015, Noto Sans Malayalam 2.104, Noto Sans Devanagari 2.007 (notofonts release zips), Kalam Regular (google/fonts at `32a897a`), all OFL, SHA-256 checked, downloaded at run time.
- **Engine**: `tesseract.js` 7.0.0, resolved `tesseract.js-core` 7.0.0, Node 24.14.1. One worker per configuration and language set, `createWorker(langs, 1, { langPath, gzip: false, cacheMethod: "none", workerBlobURL: false })`, `recognize(file, {}, { text: true, blocks: true })`. No image pre-processing beyond Tesseract's own.
- **Configurations**: model variant (`fast`, `best_int`) x language (`single` = `eng`/`mal`/`hin`; `combined` = `eng`, `eng+mal`, `eng+hin`) x psm (3 auto, 6 single block). For en pages single and combined are the same configuration.
- **Scoring** (`score.mjs`): NFC, whitespace collapsed on both sides; CER and WER by Levenshtein; key-token recall = share of `keyTokens` (drug names, strengths, dates `DD/MM/YYYY`, rupee amounts, lab values) found as exact substrings. Means per group; seconds are wall time of `recognize` per page.
- **Hardware**: Linux x86_64, 13th Gen Intel Core i7-1355U (12 threads), 15 GB RAM, Node 24.14.1. Single run, other work on the machine at the same time.

## Model files

| Variant | Source | eng | mal | hin |
| --- | --- | --- | --- | --- |
| `fast` | `tesseract-ocr/tessdata_fast` @ `87416418657359cb625c412a48b6e1d6d41c29bd` | 4,113,088 B | 5,275,996 B | 1,122,751 B |
| `best_int` | `@tesseract.js-data/<lang>@1.0.0`, `4.0.0_best_int` (tessdata_best converted to integer) | 5,199,098 B | 5,953,545 B | 1,651,097 B |
| `best` (float) | `tesseract-ocr/tessdata_best` @ `e12c65a915945e4c28e237a9b52bc4a8f39a0cec` | 15,400,601 B | 12,524,967 B | 11,895,564 B |

Float `tessdata_best` aborts in tesseract.js-core 7.0.0 (`RuntimeError: Aborted(missing function: _ZN9tesseract13DotProductSSEEPKfS1_i)`) on the first page, so `best` has no scores. `best_int` stands in for it, as tesseract.js itself does.

## Results

Azure columns: **not run** (no credentials). Full tables, including per kind, are printed by `node score.mjs --engine tesseract`.

### Tesseract.js: Per configuration

| group | n | CER | WER | key recall | p50 s | p90 s |
| --- | --- | --- | --- | --- | --- | --- |
| tesseract-best_int-combined-psm3 | 42 | 0.177 | 0.260 | 0.831 | 0.92 | 1.59 |
| tesseract-best_int-combined-psm6 | 42 | 0.541 | 1.245 | 0.868 | 1.17 | 8.80 |
| tesseract-best_int-single-psm3 | 42 | 0.304 | 0.438 | 0.443 | 0.69 | 0.96 |
| tesseract-best_int-single-psm6 | 42 | 0.631 | 1.383 | 0.469 | 0.76 | 6.63 |
| tesseract-fast-combined-psm3 | 42 | 0.184 | 0.267 | 0.836 | 0.78 | 1.10 |
| tesseract-fast-combined-psm6 | 42 | 0.673 | 1.414 | 0.883 | 0.88 | 6.07 |
| tesseract-fast-single-psm3 | 42 | 0.305 | 0.435 | 0.423 | 0.54 | 0.83 |
| tesseract-fast-single-psm6 | 42 | 0.727 | 1.492 | 0.458 | 0.63 | 4.89 |

### Tesseract.js: Per configuration and language

| group | n | CER | WER | key recall | p50 s | p90 s |
| --- | --- | --- | --- | --- | --- | --- |
| tesseract-best_int-combined-psm3 en | 15 | 0.202 | 0.215 | 0.764 | 0.66 | 0.85 |
| tesseract-best_int-combined-psm3 ml | 12 | 0.242 | 0.422 | 0.821 | 1.04 | 1.61 |
| tesseract-best_int-combined-psm3 hi | 15 | 0.100 | 0.177 | 0.906 | 1.25 | 1.65 |
| tesseract-best_int-combined-psm6 en | 15 | 0.664 | 1.543 | 0.811 | 0.68 | 8.80 |
| tesseract-best_int-combined-psm6 ml | 12 | 0.598 | 1.487 | 0.870 | 1.32 | 14.09 |
| tesseract-best_int-combined-psm6 hi | 15 | 0.372 | 0.752 | 0.924 | 1.34 | 1.63 |
| tesseract-best_int-single-psm3 en | 15 | 0.202 | 0.215 | 0.764 | 0.68 | 0.84 |
| tesseract-best_int-single-psm3 ml | 12 | 0.405 | 0.624 | 0.437 | 0.57 | 0.79 |
| tesseract-best_int-single-psm3 hi | 15 | 0.326 | 0.512 | 0.126 | 0.86 | 1.06 |
| tesseract-best_int-single-psm6 en | 15 | 0.664 | 1.543 | 0.811 | 0.68 | 8.71 |
| tesseract-best_int-single-psm6 ml | 12 | 0.665 | 1.621 | 0.462 | 0.64 | 6.63 |
| tesseract-best_int-single-psm6 hi | 15 | 0.573 | 1.031 | 0.132 | 0.84 | 1.01 |
| tesseract-fast-combined-psm3 en | 15 | 0.204 | 0.229 | 0.761 | 0.50 | 0.65 |
| tesseract-fast-combined-psm3 ml | 12 | 0.266 | 0.465 | 0.833 | 0.80 | 1.09 |
| tesseract-fast-combined-psm3 hi | 15 | 0.098 | 0.147 | 0.912 | 0.95 | 1.22 |
| tesseract-fast-combined-psm6 en | 15 | 0.872 | 1.875 | 0.814 | 0.51 | 6.07 |
| tesseract-fast-combined-psm6 ml | 12 | 0.670 | 1.557 | 0.905 | 0.92 | 9.64 |
| tesseract-fast-combined-psm6 hi | 15 | 0.475 | 0.838 | 0.936 | 0.97 | 1.23 |
| tesseract-fast-single-psm3 en | 15 | 0.204 | 0.229 | 0.761 | 0.51 | 0.75 |
| tesseract-fast-single-psm3 ml | 12 | 0.422 | 0.681 | 0.380 | 0.47 | 0.66 |
| tesseract-fast-single-psm3 hi | 15 | 0.312 | 0.445 | 0.118 | 0.73 | 0.90 |
| tesseract-fast-single-psm6 en | 15 | 0.872 | 1.875 | 0.814 | 0.52 | 5.92 |
| tesseract-fast-single-psm6 ml | 12 | 0.617 | 1.490 | 0.429 | 0.54 | 4.89 |
| tesseract-fast-single-psm6 hi | 15 | 0.670 | 1.110 | 0.124 | 0.74 | 0.89 |

### Tesseract.js: Per configuration and quality

| group | n | CER | WER | key recall | p50 s | p90 s |
| --- | --- | --- | --- | --- | --- | --- |
| tesseract-best_int-combined-psm3 clean | 12 | 0.031 | 0.116 | 0.988 | 0.92 | 1.47 |
| tesseract-best_int-combined-psm3 phone_photo | 12 | 0.523 | 0.585 | 0.500 | 0.51 | 1.38 |
| tesseract-best_int-combined-psm3 low_light | 12 | 0.035 | 0.121 | 1.000 | 0.98 | 1.61 |
| tesseract-best_int-combined-psm3 handwriting_font | 6 | 0.059 | 0.179 | 0.841 | 0.70 | 1.73 |
| tesseract-best_int-combined-psm6 clean | 12 | 0.037 | 0.120 | 0.988 | 0.92 | 1.44 |
| tesseract-best_int-combined-psm6 phone_photo | 12 | 1.787 | 4.026 | 0.630 | 1.39 | 14.55 |
| tesseract-best_int-combined-psm6 low_light | 12 | 0.041 | 0.125 | 1.000 | 0.97 | 1.55 |
| tesseract-best_int-combined-psm6 handwriting_font | 6 | 0.057 | 0.170 | 0.841 | 0.66 | 1.63 |
| tesseract-best_int-single-psm3 clean | 12 | 0.185 | 0.329 | 0.543 | 0.69 | 0.97 |
| tesseract-best_int-single-psm3 phone_photo | 12 | 0.609 | 0.705 | 0.250 | 0.50 | 0.86 |
| tesseract-best_int-single-psm3 low_light | 12 | 0.178 | 0.326 | 0.544 | 0.77 | 0.87 |
| tesseract-best_int-single-psm3 handwriting_font | 6 | 0.183 | 0.343 | 0.425 | 0.71 | 1.06 |
| tesseract-best_int-single-psm6 clean | 12 | 0.190 | 0.326 | 0.543 | 0.64 | 0.86 |
| tesseract-best_int-single-psm6 phone_photo | 12 | 1.745 | 4.022 | 0.341 | 0.87 | 10.11 |
| tesseract-best_int-single-psm6 low_light | 12 | 0.184 | 0.320 | 0.544 | 0.75 | 0.84 |
| tesseract-best_int-single-psm6 handwriting_font | 6 | 0.183 | 0.343 | 0.425 | 0.67 | 1.01 |
| tesseract-fast-combined-psm3 clean | 12 | 0.045 | 0.133 | 1.000 | 0.80 | 1.09 |
| tesseract-fast-combined-psm3 phone_photo | 12 | 0.526 | 0.586 | 0.500 | 0.51 | 0.91 |
| tesseract-fast-combined-psm3 low_light | 12 | 0.046 | 0.133 | 1.000 | 0.83 | 1.14 |
| tesseract-fast-combined-psm3 handwriting_font | 6 | 0.054 | 0.167 | 0.849 | 0.53 | 1.10 |
| tesseract-fast-combined-psm6 clean | 12 | 0.052 | 0.136 | 1.000 | 0.69 | 0.99 |
| tesseract-fast-combined-psm6 phone_photo | 12 | 2.232 | 4.603 | 0.660 | 1.18 | 9.99 |
| tesseract-fast-combined-psm6 low_light | 12 | 0.043 | 0.126 | 1.000 | 0.80 | 1.04 |
| tesseract-fast-combined-psm6 handwriting_font | 6 | 0.055 | 0.167 | 0.864 | 0.49 | 1.06 |
| tesseract-fast-single-psm3 clean | 12 | 0.187 | 0.337 | 0.507 | 0.53 | 0.83 |
| tesseract-fast-single-psm3 phone_photo | 12 | 0.612 | 0.700 | 0.250 | 0.44 | 0.75 |
| tesseract-fast-single-psm3 low_light | 12 | 0.179 | 0.330 | 0.506 | 0.65 | 0.80 |
| tesseract-fast-single-psm3 handwriting_font | 6 | 0.178 | 0.312 | 0.434 | 0.54 | 0.85 |
| tesseract-fast-single-psm6 clean | 12 | 0.193 | 0.334 | 0.519 | 0.49 | 0.66 |
| tesseract-fast-single-psm6 phone_photo | 12 | 2.080 | 4.404 | 0.341 | 0.79 | 6.93 |
| tesseract-fast-single-psm6 low_light | 12 | 0.184 | 0.328 | 0.518 | 0.57 | 0.75 |
| tesseract-fast-single-psm6 handwriting_font | 6 | 0.179 | 0.312 | 0.449 | 0.51 | 0.80 |

### Tesseract.js: Per configuration and kind

| group | n | CER | WER | key recall | p50 s | p90 s |
| --- | --- | --- | --- | --- | --- | --- |
| tesseract-best_int-combined-psm3 prescription | 11 | 0.115 | 0.178 | 0.870 | 1.45 | 1.65 |
| tesseract-best_int-combined-psm3 bill | 11 | 0.214 | 0.278 | 0.769 | 1.04 | 1.20 |
| tesseract-best_int-combined-psm3 lab_report | 9 | 0.159 | 0.307 | 0.889 | 0.84 | 0.98 |
| tesseract-best_int-combined-psm3 discharge_summary | 11 | 0.215 | 0.287 | 0.807 | 1.24 | 1.46 |
| tesseract-best_int-combined-psm6 prescription | 11 | 0.276 | 0.672 | 0.909 | 1.44 | 1.63 |
| tesseract-best_int-combined-psm6 bill | 11 | 0.761 | 1.505 | 0.831 | 1.16 | 8.80 |
| tesseract-best_int-combined-psm6 lab_report | 9 | 0.652 | 1.571 | 0.911 | 0.92 | 10.27 |
| tesseract-best_int-combined-psm6 discharge_summary | 11 | 0.495 | 1.290 | 0.830 | 1.34 | 6.32 |
| tesseract-best_int-single-psm3 prescription | 11 | 0.230 | 0.300 | 0.405 | 0.84 | 1.06 |
| tesseract-best_int-single-psm3 bill | 11 | 0.369 | 0.507 | 0.413 | 0.62 | 0.80 |
| tesseract-best_int-single-psm3 lab_report | 9 | 0.275 | 0.516 | 0.667 | 0.56 | 0.64 |
| tesseract-best_int-single-psm3 discharge_summary | 11 | 0.337 | 0.443 | 0.326 | 0.77 | 0.87 |
| tesseract-best_int-single-psm6 prescription | 11 | 0.349 | 0.769 | 0.418 | 0.86 | 1.01 |
| tesseract-best_int-single-psm6 bill | 11 | 0.872 | 1.668 | 0.459 | 0.70 | 8.71 |
| tesseract-best_int-single-psm6 lab_report | 9 | 0.763 | 1.747 | 0.689 | 0.55 | 10.11 |
| tesseract-best_int-single-psm6 discharge_summary | 11 | 0.566 | 1.413 | 0.349 | 0.76 | 6.42 |
| tesseract-fast-combined-psm3 prescription | 11 | 0.120 | 0.173 | 0.896 | 1.09 | 1.22 |
| tesseract-fast-combined-psm3 bill | 11 | 0.219 | 0.303 | 0.760 | 0.80 | 0.95 |
| tesseract-fast-combined-psm3 lab_report | 9 | 0.178 | 0.323 | 0.889 | 0.65 | 0.83 |
| tesseract-fast-combined-psm3 discharge_summary | 11 | 0.218 | 0.280 | 0.807 | 0.84 | 0.99 |
| tesseract-fast-combined-psm6 prescription | 11 | 0.300 | 0.649 | 0.948 | 1.03 | 1.23 |
| tesseract-fast-combined-psm6 bill | 11 | 0.948 | 1.741 | 0.839 | 0.88 | 6.07 |
| tesseract-fast-combined-psm6 lab_report | 9 | 0.868 | 1.899 | 0.911 | 0.76 | 6.94 |
| tesseract-fast-combined-psm6 discharge_summary | 11 | 0.610 | 1.455 | 0.841 | 0.88 | 4.30 |
| tesseract-fast-single-psm3 prescription | 11 | 0.230 | 0.295 | 0.403 | 0.77 | 0.90 |
| tesseract-fast-single-psm3 bill | 11 | 0.375 | 0.516 | 0.397 | 0.53 | 0.72 |
| tesseract-fast-single-psm3 lab_report | 9 | 0.272 | 0.505 | 0.644 | 0.46 | 0.67 |
| tesseract-fast-single-psm3 discharge_summary | 11 | 0.337 | 0.438 | 0.287 | 0.61 | 0.79 |
| tesseract-fast-single-psm6 prescription | 11 | 0.318 | 0.664 | 0.416 | 0.66 | 0.89 |
| tesseract-fast-single-psm6 bill | 11 | 1.073 | 1.907 | 0.450 | 0.57 | 5.92 |
| tesseract-fast-single-psm6 lab_report | 9 | 0.972 | 2.101 | 0.667 | 0.46 | 6.93 |
| tesseract-fast-single-psm6 discharge_summary | 11 | 0.591 | 1.407 | 0.336 | 0.65 | 4.31 |

### Azure prebuilt-read

Not run. `node run-azure.mjs` printed `azure: skipped (no credentials)` and `node score.mjs --engine azure` printed `azure: skipped (no results in results)`, both exit 0. Response shape is coded against the documented 2024-11-30 REST contract (`POST .../prebuilt-read:analyze`, 202 with `Operation-Location`, poll until `status` is `succeeded`/`failed`, lines at `analyzeResult.pages[0].lines[].content` and `.polygon`); it was not observed, so it is unverified.

## Phone photo failure

With `fast`, combined, psm 3, these phone photos gave empty text: en bill, en lab report, en discharge summary, ml prescription, ml discharge summary, hi bill. The other six read with CER 0.00 to 0.18. `best_int` fails on the same six. The same layouts read perfectly in `clean` and `low_light`, so the cause is the lighting gradient plus grey border from the warp defeating Tesseract's global binarisation, not the fonts. psm 6 returns text on these pages but mostly noise (phone photo CER 2.232, p90 time 9.99 s). Image pre-processing was out of scope here; #166 should treat an empty result as "nothing read" with a retake prompt, and a follow-up can test adaptive thresholding or cropping before OCR.

## Decisions for #166 (M3-03)

a. **Model data: `tessdata_fast`** for eng, mal and hin. `best_int` improves mean CER only from 0.184 to 0.177 and key recall does not improve (0.836 vs 0.831), at 18 percent slower median time (0.92 s vs 0.78 s) and 1.1 to 1.5 times the download per language. Sizes: `eng+mal` fast 9.4 MB, `eng+hin` fast 5.2 MB. Float `tessdata_best` does not run in tesseract.js 7.
b. **Languages: always `eng` plus the script language**: `eng` for en, `eng+mal` for ml, `eng+hin` for hi. Script-only key recall is 0.380 (ml) and 0.118 (hi) versus 0.833 and 0.912 combined.
c. **Page segmentation: mode 3 (auto)**. psm 6 has slightly higher key recall (0.883 vs 0.836) only because it emits some text on the failed photos, at CER 0.673 vs 0.184 and p90 6.07 s vs 1.10 s.
d. **Median time per page is under 15 s: yes on the test CPU**, 0.78 s (p90 1.10 s, max 1.26 s), `fast`, combined, psm 3, Node. Not measured on Android WebView or a low-end phone.
e. **Document kinds where Azure is clearly better: not measured** (Azure not run). On Tesseract alone, bills (key recall 0.760) and discharge summaries (0.807) are weakest, prescriptions strongest (0.896); the gap is driven by the phone photo failures, not the kind.

## Not measured

- Real handwriting. The `handwriting_font` slice (key recall 0.849, CER 0.054) is a neat font, not handwriting; do not quote it as handwriting accuracy.
- Real phone cameras, paper, glare, folds, stamps and letterheads. The phone photo effect is simulated.
- Android WebView and low-end phone speed; browser WASM speed.
- Azure Document Intelligence (no credentials; needs `AZURE_DOCINTEL_ENDPOINT` and `AZURE_DOCINTEL_KEY` of an F0 resource in a region that offers it).
- Malayalam handwriting-style font (none chosen).

Scores on synthetic fonts overstate real-world accuracy. Sample sizes are small (12 to 15 pages per language), single run.

## Reproduce

See `scripts/ocr-bakeoff/README.md`.
