"""Generate the synthetic OCR bake-off document set.

Writes fixtures/documents/pages/*.png and fixtures/documents/manifest.json.
Fonts are downloaded from pinned release URLs and checked by SHA-256 into
.cache/fonts (gitignored). Output is byte-identical for a fixed SEED.
"""

import hashlib
import io
import json
import sys
import urllib.request
import zipfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont, features

SEED = 164
HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
OUT = ROOT / "fixtures" / "documents"
PAGES = OUT / "pages"
CACHE = HERE / ".cache" / "fonts"
W, H = 1240, 1754

FONTS = {
    "latin": {
        "url": "https://github.com/notofonts/latin-greek-cyrillic/releases/download/NotoSans-v2.015/NotoSans-v2.015.zip",
        "sha256": "0c34df072a3fa7efbb7cbf34950e1f971a4447cffe365d3a359e2d4089b958f5",
        "member": "NotoSans/unhinted/ttf/NotoSans-Regular.ttf",
        "name": "Noto Sans 2.015",
    },
    "ml": {
        "url": "https://github.com/notofonts/malayalam/releases/download/NotoSansMalayalam-v2.104/NotoSansMalayalam-v2.104.zip",
        "sha256": "2ebd31e79f2893025d659def7784e0ec3557e7ff9ac105adcc82d35782913bf2",
        "member": "NotoSansMalayalam/unhinted/ttf/NotoSansMalayalam-Regular.ttf",
        "name": "Noto Sans Malayalam 2.104",
    },
    "hi": {
        "url": "https://github.com/notofonts/devanagari/releases/download/NotoSansDevanagari-v2.007/NotoSansDevanagari-v2.007.zip",
        "sha256": "820c7da45b1e63562cb41c0a8cac5d9a4202312043a3a040ed1325857ef469b1",
        "member": "NotoSansDevanagari/unhinted/ttf/NotoSansDevanagari-Regular.ttf",
        "name": "Noto Sans Devanagari 2.007",
    },
    "hand": {
        "url": "https://raw.githubusercontent.com/google/fonts/32a897a0689a38fc9377868423efe7a8ab355447/ofl/kalam/Kalam-Regular.ttf",
        "sha256": "57cecb63d4608019371954274ae1d8c397764debd5b19d4a33c1efa4dc923c0b",
        "member": None,
        "name": "Kalam Regular 2.001 (handwriting style)",
    },
}

MEDS = [
    ("Metformin", "500 mg"),
    ("Amlodipine", "5 mg"),
    ("Atorvastatin", "10 mg"),
    ("Pantoprazole", "40 mg"),
    ("Paracetamol", "650 mg"),
    ("Telmisartan", "40 mg"),
]

PEOPLE = {"en": "Meera Nair", "ml": "Ammachi", "hi": "Arjun Verma"}

L = {
    "en": {
        "clinic": "Lotus Valley Family Clinic (fictional)",
        "rx": "Prescription",
        "patient": "Patient",
        "date": "Date",
        "dose": "{n} tablet {t}",
        "times": ["after breakfast", "after dinner", "at night"],
        "days": "for {d} days",
        "doctor": "Dr. Kavya Menon (fictional)",
        "bill": "Pharmacy bill",
        "qty": "Qty",
        "total": "Total",
        "lab": "Laboratory report",
        "test": ["Fasting glucose", "HbA1c", "Haemoglobin", "Creatinine"],
        "dis": "Discharge summary",
        "adm": "Admitted",
        "dsc": "Discharged",
        "adv": "Medicines at discharge",
        "rev": "Review after {d} days",
    },
    "ml": {
        "clinic": "താമര ക്ലിനിക് (സാങ്കൽപ്പികം)",
        "rx": "കുറിപ്പടി",
        "patient": "രോഗി",
        "date": "തീയതി",
        "dose": "{n} ഗുളിക {t}",
        "times": ["പ്രാതലിന് ശേഷം", "അത്താഴത്തിന് ശേഷം", "രാത്രി"],
        "days": "{d} ദിവസം",
        "doctor": "ഡോ. കാവ്യ മേനോൻ (സാങ്കൽപ്പികം)",
        "bill": "ഫാർമസി ബിൽ",
        "qty": "എണ്ണം",
        "total": "ആകെ",
        "lab": "ലാബ് റിപ്പോർട്ട്",
        "test": ["ഫാസ്റ്റിംഗ് ഗ്ലൂക്കോസ്", "HbA1c", "ഹീമോഗ്ലോബിൻ", "ക്രിയാറ്റിനിൻ"],
        "dis": "ഡിസ്ചാർജ് സംഗ്രഹം",
        "adm": "പ്രവേശിച്ചത്",
        "dsc": "ഡിസ്ചാർജ്",
        "adv": "ഡിസ്ചാർജ് സമയത്തെ മരുന്നുകൾ",
        "rev": "{d} ദിവസത്തിന് ശേഷം വീണ്ടും കാണുക",
    },
    "hi": {
        "clinic": "कमल परिवार क्लिनिक (काल्पनिक)",
        "rx": "पर्चा",
        "patient": "मरीज़",
        "date": "तारीख",
        "dose": "{n} गोली {t}",
        "times": ["नाश्ते के बाद", "रात के खाने के बाद", "रात को"],
        "days": "{d} दिन तक",
        "doctor": "डॉ. काव्या मेनन (काल्पनिक)",
        "bill": "दवा बिल",
        "qty": "मात्रा",
        "total": "कुल",
        "lab": "लैब रिपोर्ट",
        "test": ["खाली पेट ग्लूकोज़", "HbA1c", "हीमोग्लोबिन", "क्रिएटिनिन"],
        "dis": "डिस्चार्ज सारांश",
        "adm": "भर्ती",
        "dsc": "छुट्टी",
        "adv": "छुट्टी के समय दवाइयाँ",
        "rev": "{d} दिन बाद फिर दिखाएँ",
    },
}

KINDS = ["prescription", "bill", "lab_report", "discharge_summary"]
QUALITIES = ["clean", "phone_photo", "low_light"]


def font_path(key: str) -> Path:
    spec = FONTS[key]
    CACHE.mkdir(parents=True, exist_ok=True)
    dst = CACHE / f"{key}.ttf"
    if dst.exists():
        return dst
    with urllib.request.urlopen(spec["url"], timeout=120) as r:
        data = r.read()
    got = hashlib.sha256(data).hexdigest()
    if got != spec["sha256"]:
        sys.exit(f"font {key}: sha256 mismatch {got}")
    if spec["member"]:
        data = zipfile.ZipFile(io.BytesIO(data)).read(spec["member"])
    dst.write_bytes(data)
    return dst


def date(rng: np.random.Generator) -> str:
    return f"{int(rng.integers(1, 29)):02d}/{int(rng.integers(1, 13)):02d}/2026"


def build_lines(kind: str, lang: str, rng: np.random.Generator) -> tuple[list[str], list[str]]:
    t = L[lang]
    d = date(rng)
    idx = rng.permutation(len(MEDS))[:3]
    meds = [MEDS[i] for i in idx]
    keys: list[str] = [d]
    lines: list[str] = []
    if kind == "prescription":
        lines += [t["clinic"], t["rx"], f"{t['patient']}: {PEOPLE[lang]}", f"{t['date']}: {d}"]
        for i, (m, s) in enumerate(meds):
            n = int(rng.integers(1, 3))
            days = int(rng.choice([5, 7, 14, 30]))
            lines.append(f"{i + 1}. {m} {s}")
            lines.append(f"   {t['dose'].format(n=n, t=t['times'][i])}, {t['days'].format(d=days)}")
            keys += [m, s]
        lines.append(t["doctor"])
    elif kind == "bill":
        lines += [t["clinic"], t["bill"], f"{t['date']}: {d}", f"{t['patient']}: {PEOPLE[lang]}"]
        tot = 0.0
        for m, s in meds:
            q = int(rng.integers(10, 31))
            amt = round(q * float(rng.integers(2, 15)) + 0.5, 2)
            tot += amt
            lines.append(f"{m} {s}  {t['qty']} {q}  Rs. {amt:.2f}")
            keys += [m, s, f"{amt:.2f}"]
        lines.append(f"{t['total']}: Rs. {tot:.2f}")
        keys.append(f"{tot:.2f}")
    elif kind == "lab_report":
        lines += [t["clinic"], t["lab"], f"{t['patient']}: {PEOPLE[lang]}", f"{t['date']}: {d}"]
        vals = [
            (t["test"][0], f"{int(rng.integers(80, 160))}", "mg/dL"),
            (t["test"][1], f"{rng.integers(50, 90) / 10:.1f}", "%"),
            (t["test"][2], f"{rng.integers(100, 160) / 10:.1f}", "g/dL"),
            (t["test"][3], f"{rng.integers(6, 14) / 10:.1f}", "mg/dL"),
        ]
        for name, v, u in vals:
            lines.append(f"{name}: {v} {u}")
            keys.append(v)
    else:
        d2 = date(rng)
        days = int(rng.choice([7, 14, 30]))
        lines += [
            t["clinic"],
            t["dis"],
            f"{t['patient']}: {PEOPLE[lang]}",
            f"{t['adm']}: {d}",
            f"{t['dsc']}: {d2}",
            t["adv"],
        ]
        keys.append(d2)
        for m, s in meds:
            lines.append(f"- {m} {s}")
            keys += [m, s]
        lines.append(t["rev"].format(d=days))
        lines.append(t["doctor"])
    return lines, keys


def is_latin_run(ch: str) -> bool:
    return ord(ch) < 0x0900


def draw_mixed(dr: ImageDraw.ImageDraw, xy: tuple[int, int], s: str, script: ImageFont.FreeTypeFont, latin: ImageFont.FreeTypeFont) -> None:
    # Script fonts lack some Latin glyphs, so draw Latin runs with the Latin face.
    x, y = xy
    run = ""
    cur = None
    for ch in s + "\0":
        kind = None if ch == "\0" else (cur if ch == " " and cur is not None else is_latin_run(ch))
        if kind != cur and run:
            f = latin if cur else script
            dr.text((x, y), run, font=f, fill=(20, 20, 30))
            x += int(dr.textlength(run, font=f))
            run = ""
        cur = kind
        if ch != "\0":
            run += ch


def render(lines: list[str], lang: str, hand: bool) -> Image.Image:
    img = Image.new("RGB", (W, H), (252, 251, 247))
    dr = ImageDraw.Draw(img)
    size = 40 if hand else 34
    latin = ImageFont.truetype(str(font_path("hand" if hand else "latin")), size)
    script_key = "hand" if hand else ("latin" if lang == "en" else lang)
    script = ImageFont.truetype(str(font_path(script_key)), size, layout_engine=ImageFont.Layout.RAQM)
    y = 110
    for i, s in enumerate(lines):
        draw_mixed(dr, (100, y), s, script, latin)
        y += 78 if i < 2 else 66
        if i == 1:
            dr.line([(100, y - 14), (W - 100, y - 14)], fill=(90, 90, 100), width=2)
    return img


def phone_photo(img: Image.Image, rng: np.random.Generator) -> Image.Image:
    ang = float(rng.uniform(1, 3)) * (1 if rng.random() < 0.5 else -1)
    img = img.rotate(ang, resample=Image.Resampling.BICUBIC, expand=False, fillcolor=(120, 115, 105))
    j = [float(rng.uniform(0, 40)) for _ in range(8)]
    quad = (j[0], j[1], j[2], H - j[3], W - j[4], H - j[5], W - j[6], j[7])
    img = img.transform((W, H), Image.Transform.QUAD, quad, resample=Image.Resampling.BICUBIC)
    img = img.filter(ImageFilter.GaussianBlur(float(rng.uniform(0.8, 1.4))))
    a = np.asarray(img).astype(np.float32)
    gx = np.linspace(float(rng.uniform(0.75, 0.9)), 1.05, W, dtype=np.float32)
    gy = np.linspace(1.0, float(rng.uniform(0.8, 0.95)), H, dtype=np.float32)
    a *= (gy[:, None] * gx[None, :])[..., None]
    a += rng.normal(0, 7, a.shape).astype(np.float32)
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))


def low_light(img: Image.Image, rng: np.random.Generator) -> Image.Image:
    a = np.asarray(img).astype(np.float32)
    a = 60 + (a - 128) * float(rng.uniform(0.35, 0.45)) + 30
    a += rng.normal(0, 5, a.shape).astype(np.float32)
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))


def main() -> None:
    if not features.check("raqm"):
        sys.exit("Pillow lacks Raqm; complex scripts would render wrong")
    rng = np.random.default_rng(SEED)
    PAGES.mkdir(parents=True, exist_ok=True)
    for p in [*PAGES.glob("*.png"), *PAGES.glob("*.jpg")]:
        p.unlink()
    docs = []
    jobs = [(lang, kind, q, False) for lang in ["en", "ml", "hi"] for kind in KINDS for q in QUALITIES]
    jobs += [(lang, kind, "clean", True) for lang in ["en", "hi"] for kind in ["prescription", "bill", "discharge_summary"]]
    for lang, kind, q, hand in jobs:
        lines, keys = build_lines(kind, lang, rng)
        img = render(lines, lang, hand)
        if q == "phone_photo":
            img = phone_photo(img, rng)
        elif q == "low_light":
            img = low_light(img, rng)
        doc_id = f"{lang}-{kind}-{'handwriting_font' if hand else q}"
        # Noisy pages as JPEG, like a phone camera; PNG of noise would bloat the repo.
        if q == "clean":
            name = f"pages/{doc_id}.png"
            img.save(OUT / name, format="PNG", optimize=False, compress_level=6)
        else:
            name = f"pages/{doc_id}.jpg"
            img.save(OUT / name, format="JPEG", quality=85, subsampling=0)
        font = FONTS["hand"]["name"] if hand else (FONTS["latin"]["name"] if lang == "en" else f"{FONTS[lang]['name']} + {FONTS['latin']['name']}")
        docs.append(
            {
                "id": doc_id,
                "file": name,
                "kind": kind,
                "language": lang,
                "quality": q,
                "slice": "handwriting_font" if hand else "printed",
                "groundTruth": "\n".join(lines),
                "keyTokens": list(dict.fromkeys(keys)),
                "synthetic": True,
                "provenance": f"generated by scripts/ocr-bakeoff/generate.py seed {SEED}; fictional people and facilities",
                "font": font,
            }
        )
    manifest = {"seed": SEED, "pillow": Image.__version__, "documents": docs}
    (OUT / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"{len(docs)} documents written to {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
