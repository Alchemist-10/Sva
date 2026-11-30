import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import manifest from "../lib/voice/phrases.manifest.json";
import phrases from "../lib/voice/phrases.json";
import { prerendered, WELCOME } from "../lib/voice/welcome";

describe("pre-rendered Ayu phrases", () => {
  it("every phrase has audio rendered from exactly its current text", () => {
    for (const p of phrases.phrases) {
      const item = manifest.items.find((i) => i.id === p.id && i.locale === p.locale);
      expect(item, `${p.id}.${p.locale}: run scripts/render_phrases.sh`).toBeDefined();
      expect(item!.text).toBe(p.text);
      const m = phrases.models[p.locale as keyof typeof phrases.models];
      expect(item!.engine).toBe(`${m.id}@${m.revision}`);
    }
    expect(manifest.items).toHaveLength(phrases.phrases.length);
  });

  it("audio files exist, match their recorded hashes and are WAV", () => {
    for (const i of manifest.items) {
      const data = readFileSync(join(__dirname, "..", "public", i.file));
      expect(createHash("sha256").update(data).digest("hex")).toBe(i.sha256);
      expect(data.subarray(0, 4).toString()).toBe("RIFF");
      expect(i.synthetic).toBe(true);
      expect(i.license).toBe("CC-BY-NC-4.0");
    }
  });

  it("welcome captions resolve to their audio; edited text does not", () => {
    for (const [locale, w] of Object.entries(WELCOME)) {
      expect(prerendered(w.text, locale)).toBe(`/audio/ayu/welcome.${locale}.wav`);
      expect(prerendered(w.text + " ", locale)).toBeNull();
    }
  });
});
