"""Pre-render fixed Ayu phrases with Meta MMS-TTS (pinned revisions).

Reads apps/web/lib/voice/phrases.json, writes 16 kHz mono WAV files to
apps/web/public/audio/ayu/ and phrases.manifest.json next to the source.
Each sentence is synthesized separately (seed 0, one thread) and joined
with a short pause, because MMS ignores punctuation. Fails if a phrase
contains characters the model cannot say, so audio always matches text.
"""

import hashlib
import json
import pathlib
import re
import sys
import wave

import numpy as np
import torch
import transformers
from transformers import AutoTokenizer, VitsModel

ROOT = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ".").resolve()
SRC = ROOT / "apps/web/lib/voice/phrases.json"
OUT = ROOT / "apps/web/public/audio/ayu"
PAUSE_MS = 350
STRIP = str.maketrans("", "", ",.?!;:।॥\"")


def sentences(text):
    return [s for s in re.split(r"(?<=[.?!।])\s+", text.strip()) if s]


def check_vocab(tok, text, pid):
    vocab = tok.get_vocab()
    bad = sorted({c for c in text.translate(STRIP) if c != " " and c not in vocab and c.lower() not in vocab})
    if bad:
        raise SystemExit(f"{pid}: model cannot say {bad}; spell them out in phrases.json")


def render(model, tok, text):
    rate = model.config.sampling_rate
    out = []
    for i, s in enumerate(sentences(text)):
        torch.manual_seed(0)
        with torch.no_grad():
            w = model(**tok(s.translate(STRIP), return_tensors="pt")).waveform[0].numpy()
        if i:
            out.append(np.zeros(rate * PAUSE_MS // 1000, dtype=np.float32))
        out.append(w)
    pcm = (np.clip(np.concatenate(out), -1, 1) * 32767).astype("<i2")
    return pcm, rate


def main():
    torch.set_num_threads(1)
    src = json.loads(SRC.read_text(encoding="utf-8"))
    OUT.mkdir(parents=True, exist_ok=True)
    loaded, items = {}, []
    for p in src["phrases"]:
        m = src["models"][p["locale"]]
        if p["locale"] not in loaded:
            loaded[p["locale"]] = (AutoTokenizer.from_pretrained(m["id"], revision=m["revision"]),
                                   VitsModel.from_pretrained(m["id"], revision=m["revision"]).eval())
        tok, model = loaded[p["locale"]]
        pid = f"{p['id']}.{p['locale']}"
        check_vocab(tok, p["text"], pid)
        pcm, rate = render(model, tok, p["text"])
        dest = OUT / f"{pid}.wav"
        with wave.open(str(dest), "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(rate)
            w.writeframes(pcm.tobytes())
        data = dest.read_bytes()
        items.append({"id": p["id"], "locale": p["locale"], "text": p["text"], "file": f"/audio/ayu/{dest.name}",
                      "sha256": hashlib.sha256(data).hexdigest(), "bytes": len(data), "durationMs": len(pcm) * 1000 // rate,
                      "engine": f"{m['id']}@{m['revision']}", "license": "CC-BY-NC-4.0", "synthetic": True})
    manifest = {"generator": "scripts/render_phrases.py",
                "runtime": f"torch {torch.__version__}, transformers {transformers.__version__}, seed 0, 1 thread, {PAUSE_MS} ms sentence pause",
                "items": items}
    (SRC.parent / "phrases.manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"rendered {len(items)} phrases")


if __name__ == "__main__":
    main()
