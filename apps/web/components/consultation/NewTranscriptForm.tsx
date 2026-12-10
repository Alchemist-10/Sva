"use client";

import { useState } from "react";
import { FIXTURES } from "@/lib/consultation/fixtures";
import type { NewDraft } from "@/lib/consultation/model";
import { newSegment, segmentsFromText } from "@/lib/consultation/segments";
import type { LocaleCode } from "@/lib/db/profiles";
import { useT } from "@/lib/i18n/context";
import { LANG, LOCALE_NAMES } from "./labels";

type Props = {
  profileId: string;
  defaultLocale: LocaleCode;
  onCreate: (input: NewDraft, retain: boolean) => Promise<void>;
};

export function NewTranscriptForm({ profileId, defaultLocale, onCreate }: Props) {
  const [mode, setMode] = useState<"manual" | "fixture">("manual");
  const [text, setText] = useState("");
  const [locale, setLocale] = useState<LocaleCode>(defaultLocale);
  const [fixtureId, setFixtureId] = useState(FIXTURES.find((f) => f.locale === defaultLocale)?.id ?? FIXTURES[0].id);
  const t = useT();
  const [retain, setRetain] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    let input: NewDraft;
    if (mode === "manual") {
      const r = segmentsFromText(text);
      if (!r.ok) return setError(r.error);
      input = { profileId, source: "manual", fixtureId: null, locale, segments: r.segments };
    } else {
      const f = FIXTURES.find((x) => x.id === fixtureId)!;
      input = { profileId, source: "fixture", fixtureId: f.id, locale: f.locale, segments: f.segments.map(newSegment) };
    }
    setBusy(true);
    try {
      await onCreate(input, retain);
      setText("");
      setRetain(false);
    } catch {
      setError(t("consultation.form.addError"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="form" onSubmit={submit} aria-labelledby="new-transcript-heading">
      <h2 id="new-transcript-heading" className="section-heading">
        {t("consultation.enter.toggle")}
      </h2>
      <p className="hint">{t("consultation.form.hint")}</p>
      <fieldset className="field">
        <legend className="field-label">{t("consultation.form.source")}</legend>
        <label className="choice">
          <input type="radio" name="source" checked={mode === "manual"} onChange={() => setMode("manual")} /> {t("consultation.form.sourceTyped")}
        </label>
        <label className="choice">
          <input type="radio" name="source" checked={mode === "fixture"} onChange={() => setMode("fixture")} /> {t("consultation.form.sourceDemo")}
        </label>
      </fieldset>
      {mode === "manual" ? (
        <>
          <div className="field">
            <label htmlFor="transcript-locale" className="field-label">
              {t("consultation.form.language")}
            </label>
            <select id="transcript-locale" className="select" value={locale} onChange={(e) => setLocale(e.target.value as LocaleCode)}>
              {Object.entries(LOCALE_NAMES).map(([code, name]) => (
                <option key={code} value={code} lang={LANG[code as LocaleCode]}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="transcript-text" className="field-label">
              {t("consultation.form.transcript")}
            </label>
            <textarea
              id="transcript-text"
              className="textarea"
              lang={LANG[locale]}
              rows={6}
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-describedby="transcript-text-hint"
            />
            <p id="transcript-text-hint" className="hint">
              {t("consultation.form.transcriptHint")}
            </p>
          </div>
        </>
      ) : (
        <div className="field">
          <label htmlFor="fixture-select" className="field-label">
            {t("consultation.form.demoLabel")}
          </label>
          <select id="fixture-select" className="select" value={fixtureId} onChange={(e) => setFixtureId(e.target.value)}>
            {FIXTURES.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
          <p className="hint">{t("consultation.form.demoHint")}</p>
        </div>
      )}
      <label className="switch-row">
        <span>
          <span className="row-title">{t("consultation.keep.label")}</span>
          <span className="row-meta">
            {retain ? t("consultation.keep.onHint") : t("consultation.keep.offHint")}
          </span>
        </span>
        <input type="checkbox" role="switch" className="switch" checked={retain} onChange={(e) => setRetain(e.target.checked)} />
      </label>
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}
      <div className="actions">
        <button type="submit" className="button button-primary" disabled={busy}>
          {t("consultation.form.submit")}
        </button>
      </div>
    </form>
  );
}
