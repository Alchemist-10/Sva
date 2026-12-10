"use client";

import type { Evidence, TranscriptRevision } from "@sva/contracts";
import { ArrowRight, CalendarDays, Check, ChevronDown, Clock, FileText, PencilLine, Pill, Wand } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { type Checked, ExtractUnavailable, type Suggestion, suggestMedications } from "@/lib/consultation/extract";
import { ApplyRejected } from "@/lib/db/plans";
import { useT } from "@/lib/i18n/context";
import { fieldValue } from "@/lib/plan/format";
import { StaleSessionError } from "@/lib/session/session";
import type { MessageKey } from "@/lib/i18n/messages";
import { useCapability } from "@/lib/status/useCapability";
import {
  blockers,
  buildProposal,
  candidateRecord,
  EMPTY_FORM,
  rebaseEvidence,
  explain,
  fieldLabel,
  type MedField,
  MED_FIELDS,
  type MedForm,
  type Method,
} from "@/lib/plan/medication";
import { speakerLabel } from "../consultation/labels";
import { useProfiles, useSession } from "../ProfileProvider";
import { AyuAvatar } from "../ayu/AyuAvatar";
import { IconInput } from "../ui/Sheet";
import { ReadAloudButton } from "./ReadAloud";
import { selectionIn } from "./selection";

// Static keys so the message extractor and the i18n check can see every weekday key.
const WEEKDAY_KEYS: Record<Exclude<MedForm["weekday"], "">, MessageKey> = {
  mon: "receipt.weekday.mon",
  tue: "receipt.weekday.tue",
  wed: "receipt.weekday.wed",
  thu: "receipt.weekday.thu",
  fri: "receipt.weekday.fri",
  sat: "receipt.weekday.sat",
  sun: "receipt.weekday.sun",
};

const splitMarker = (s: string): [string, string] => {
  const [before, after] = s.split("\u0000");
  return [before, after ?? ""];
};

type Props = {
  transcript: TranscriptRevision;
  retained: boolean;
  lang: string;
  consultationAt: string;
  hidden?: boolean;
  overview: boolean;
  onReview: () => void;
  onShowTranscript: () => void;
  onPendingChange: (revision: number, pending: boolean) => void;
};

function MedicationChoices<V extends string>({ label, current, onChange, options }: {
  label: string;
  current: V;
  onChange: (value: V) => void;
  options: [V, string][];
}) {
  return (
    <div className="chip-row" role="radiogroup" aria-label={label}>
      {options.map(([value, text]) => (
        <button key={value || "none"} type="button" role="radio" aria-checked={current === value} className="chip" onClick={() => onChange(value)}>
          {text}
        </button>
      ))}
    </div>
  );
}

export function MedicationReceipt({ transcript, retained, lang, consultationAt, hidden = false, overview, onReview, onShowTranscript, onPendingChange }: Props) {
  const { active, plans, session: manager } = useProfiles();
  const session = useSession();
  const t = useT();
  const [id] = useState(() => crypto.randomUUID());
  const [form, setForm] = useState<MedForm>(EMPTY_FORM);
  const [evidence, setEvidence] = useState<Partial<Record<MedField, Evidence>>>({});
  const [method, setMethod] = useState<Method | "">("");
  const [checks, setChecks] = useState<{ revision: number; fields: Set<MedField> }>({ revision: 0, fields: new Set() });
  // Field checks belong to one transcript revision; a new revision clears them.
  const attested = checks.revision === transcript.revision ? checks.fields : new Set<MedField>();
  const setAttested = (fields: Set<MedField>) => setChecks({ revision: transcript.revision, fields });
  const [hint, setHint] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editingFields, setEditingFields] = useState(false);
  // Version stored for this candidate once applied; a correction saves the next version.
  const [applied, setApplied] = useState<number | null>(null);
  const [correcting, setCorrecting] = useState(false);
  // Suggestions from the transcript (#13): values and evidence only, never a method or checks.
  const [extracted, setExtracted] = useState<{ revision: number; result: Checked } | null>(null);
  const found = extracted?.revision === transcript.revision ? extracted.result : null;
  const [suggesting, setSuggesting] = useState(false);
  const canSuggest = useCapability().extraction;
  const [suggestError, setSuggestError] = useState<string | null>(null);
  const [filled, setFilled] = useState<Suggestion | null>(null);
  const edits = useRef(0);
  const reviewedRevision = useRef<number | null>(null);
  const suggestionRequest = useRef<AbortController | null>(null);
  const prefilled = useRef(false);

  // Any change to values or evidence invalidates earlier field checks.
  const change = (patch: Partial<MedForm>) => {
    edits.current++;
    setForm((f) => ({ ...f, ...patch }));
    setAttested(new Set());
    setResult(null);
  };
  const link = (k: MedField) => {
    const e = selectionIn(transcript);
    if (!e) return setHint(t("receipt.common.selectInParagraph"));
    setHint(null);
    edits.current++;
    setEvidence((ev) => ({ ...ev, [k]: e }));
    setAttested(new Set());
    setResult(null);
  };
  const unlink = (k: MedField) => {
    edits.current++;
    setEvidence((ev) => Object.fromEntries(Object.entries(ev).filter(([f]) => f !== k)));
    setAttested(new Set());
  };

  const fill = (sug: Suggestion | null) => {
    setForm(sug?.form ?? EMPTY_FORM);
    setEvidence(sug?.evidence ?? {});
    setMethod("");
    setAttested(new Set());
    setResult(null);
    setFilled(sug);
  };
  const suggest = async (automatic: boolean) => {
    if (automatic && (edits.current || applied !== null || reviewedRevision.current === transcript.revision
      || (suggestionRequest.current && !suggestionRequest.current.signal.aborted))) return;
    const previousEdits = edits.current;
    const s = session;
    const controller = new AbortController();
    suggestionRequest.current?.abort();
    suggestionRequest.current = controller;
    const signal = AbortSignal.any([s.signal, controller.signal]);
    setSuggesting(true);
    setSuggestError(null);
    try {
      const r = await manager.guard(
        s,
        suggestMedications(transcript, {
          sessionId: crypto.randomUUID(),
          consultationAt,
          timezone: active?.timezone ?? "Asia/Kolkata",
          signal,
        }),
      );
      if (signal.aborted) return;
      reviewedRevision.current = transcript.revision;
      setExtracted({ revision: transcript.revision, result: r });
      if (edits.current !== previousEdits) return;
      if (r.suggestions.length === 1) {
        fill(r.suggestions[0]);
        prefilled.current = true;
      } else if (prefilled.current && !edits.current) {
        fill(null);
        prefilled.current = false;
      }
    } catch (e) {
      if (signal.aborted || !manager.isCurrent(s)) return;
      setExtracted(null);
      setSuggestError(e instanceof ExtractUnavailable ? e.message : t("receipt.common.suggestUnavailable"));
    } finally {
      if (suggestionRequest.current === controller) {
        suggestionRequest.current = null;
        if (manager.isCurrent(s)) setSuggesting(false);
      }
    }
  };
  const prefillFromTranscript = useEffectEvent(() => { void suggest(true); });

  useEffect(() => {
    if (!canSuggest || hidden) return;
    const start = setTimeout(() => prefillFromTranscript(), 0);
    return () => clearTimeout(start);
  }, [canSuggest, hidden, transcript.revision, session]);

  useEffect(() => () => suggestionRequest.current?.abort(), [transcript.revision, session]);

  const linked = rebaseEvidence(evidence, transcript);
  const parsed = buildProposal(id, form, linked);
  const proposal = parsed.success ? parsed.data : null;
  const verification = method && attested.size === MED_FIELDS.length ? { method, verifiedAt: new Date().toISOString(), attestedFields: [...attested] } : null;
  const problems = proposal ? blockers(transcript, proposal, verification, t) : [t("receipt.med.problemFallback")];
  const ready = !!proposal && !!verification && problems.length === 0;
  const verified = ready || (applied !== null && !correcting);
  const segs = new Map(transcript.segments.map((s) => [s.id, s]));
  const pending = !!found?.suggestions.length && (applied === null || correcting);
  useEffect(() => onPendingChange(transcript.revision, pending), [onPendingChange, transcript.revision, pending]);

  // A correction needs a new method and a new check of every field.
  const startCorrection = () => {
    setCorrecting(true);
    setMethod("");
    setAttested(new Set());
    setResult(null);
  };

  const apply = async () => {
    if (!proposal || !verification || !plans || !active) return;
    setBusy(true);
    try {
      const prev = correcting ? applied : null;
      const version = prev ? prev + 1 : 1;
      const r = await manager.commit(session, (pid) => {
        const input = {
          activeProfileId: pid,
          record: candidateRecord(transcript, proposal, version, verification),
          transcript: retained ? null : transcript,
        };
        return prev ? plans.correctMedication(input) : plans.applyMedication(input);
      });
      if (!r.created) setResult(t("receipt.common.alreadySaved"));
      else if (prev) setResult(t("receipt.med.version", { version, prev }));
      else setResult(t("receipt.med.added", { name: active.displayName }));
      setApplied(version);
      setCorrecting(false);
    } catch (e) {
      if (e instanceof StaleSessionError) return;
      setResult(e instanceof ApplyRejected ? explain(e.reason, t) : t("receipt.common.couldntSave"));
    } finally {
      setBusy(false);
    }
  };

  const evidenceRow = (k: MedField) => {
    const e = linked[k];
    return (
      <div className="evidence-row">
        <button type="button" className="button" onClick={() => link(k)} aria-label={t("receipt.common.useWordsFor", { label: fieldLabel(k, t) })}>
          {t("receipt.common.useWords")}
        </button>
        {e && (
          <>
            <q className="evidence-quote" lang={lang}>
              {e.quote}
            </q>
            <button type="button" className="link-button" onClick={() => unlink(k)} aria-label={t("receipt.common.removeWordsFor", { label: fieldLabel(k, t) })}>
              {t("receipt.common.remove")}
            </button>
          </>
        )}
      </div>
    );
  };


  const missing = [
    !form.name.trim() && t("receipt.missing.name"),
    (!form.doseValue.trim() || !form.doseUnit.trim()) && t("receipt.missing.dose"),
    !form.frequency && t("receipt.missing.frequency"),
    form.frequency === "weekly" && !form.weekday && t("receipt.missing.weekday"),
    !form.times.trim() && (!form.mealRelation || !form.meal) && t("receipt.missing.timing"),
  ].filter(Boolean);

  if (overview) {
    const count = found?.suggestions.length ?? 0;
    return (
      <section className="visit-medicine-summary" aria-labelledby="med-summary-heading" hidden={hidden}>
        <h3 id="med-summary-heading" className="visit-label">{t("receipt.med.heading")}</h3>
        <div className="visit-medicine-row">
          <div className="visit-medicine-copy">
            <span className="visit-medicine-icon"><Pill size={19} aria-hidden="true" /></span>
            <div>
              <p className="row-title">{form.name.trim() || (count > 1 ? t("receipt.med.possible", { count }) : t("receipt.med.section"))}</p>
              <p className="row-meta">
                {applied !== null && !correcting ? t("receipt.med.inCarePlan") : suggesting ? t("receipt.med.checking") : form.name.trim()
                  ? missing.length ? t("receipt.med.stillNeeded", { list: missing.join(", ") }) : t("receipt.state.needsVerification")
                  : count > 1 ? t("receipt.med.chooseOne") : t("receipt.med.reviewOrAdd")}
              </p>
            </div>
          </div>
          <button id="visit-open-medication" type="button" className="link-button visit-secondary-action" onClick={onReview}>
            {found && !count && !form.name.trim() ? t("receipt.med.addMedicine") : t("receipt.med.reviewMedicine")} <ArrowRight size={17} aria-hidden="true" />
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="visit-medicine-detail receipt" aria-labelledby="visit-detail-heading" hidden={hidden}>
          {suggestError && (
            <p className="notice" role="alert">
              {t("receipt.common.selectYourself", { error: suggestError })}
            </p>
          )}
          {found && (
            <div role="status">
              {found.dropped > 0 && (
                <p className="notice">
                  {t("receipt.common.dropped", { count: found.dropped })}
                </p>
              )}
              {found.suggestions.length === 0 ? (
                <p className="hint">{t("receipt.med.noMedication")}</p>
              ) : (
                <p className="notice">
                  {found.suggestions.length > 1 && !filled ? t("receipt.med.chooseToReview") : t("receipt.med.suggestedCheck")}
                </p>
              )}
              {found.suggestions.length > 1 && (
                <div className="actions">
                  {found.suggestions.map((sug, i) => (
                    <button key={sug.id} type="button" className="button" aria-pressed={filled?.id === sug.id} onClick={() => {
                      edits.current++;
                      fill(sug);
                    }}>
                      {sug.form.name || t("receipt.med.unnamed", { n: i + 1 })}
                    </button>
                  ))}
                </div>
              )}
              {found.skipped.length > 0 && (
                <p className="notice">
                  {t("receipt.common.unused", { count: found.skipped.length, list: found.skipped.join(", ") })}
                </p>
              )}
              {filled && filled.ambiguous.length > 0 && (
                <ul className="problems">
                  {filled.ambiguous.map((a) => {
                    const [uLead, uTail] = splitMarker(t("receipt.med.unclear", { field: fieldLabel(a.field, t), quote: "\u0000" }));
                    return (
                      <li key={a.field}>
                        {uLead}<q lang={lang}>{a.quote}</q>{uTail}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

      {(applied === null || correcting) && (
        <details className="visit-disclosure visit-edit-fields" open={editingFields}
          onToggle={(event) => setEditingFields(event.currentTarget.open)}>
          <summary className="visit-disclosure-summary">
            <span className="visit-icon-label"><PencilLine size={16} aria-hidden="true" /> {t("receipt.med.editDetails")}</span>
            <ChevronDown size={17} aria-hidden="true" />
          </summary>
          <div className="visit-disclosure-body">
          <p className="hint">{t("receipt.med.enterMissing")}</p>
          <div className="actions">
            <button type="button" className="button button-glass" disabled={suggesting || !canSuggest || (applied !== null && !correcting)} onClick={() => void suggest(false)}>
              <Wand size={16} strokeWidth={1.75} aria-hidden="true" />
              {suggesting ? t("receipt.common.reading") : t("receipt.common.suggest")}
            </button>
            <button type="button" className="button button-ghost" onClick={onShowTranscript}>
              <FileText size={16} aria-hidden="true" /> {t("receipt.common.openTranscript")}
            </button>
          </div>
          <div className="form">
            <div className="field">
              <label className="field-label" htmlFor="med-name">
                {t("receipt.med.nameLabel")}
              </label>
              <IconInput icon={<Pill size={18} strokeWidth={1.75} />}>
                <input id="med-name" className="input" placeholder={t("receipt.med.namePlaceholder")} value={form.name} onChange={(e) => change({ name: e.target.value })} />
              </IconInput>
              {evidenceRow("name")}
            </div>
            <div className="field-pair">
              <div className="field">
                <span className="field-label" id="med-strength">
                  {t("receipt.field.strength")}
                </span>
                <div className="unit-input">
                  <input aria-label={t("receipt.med.strengthAmount")} className="input" inputMode="decimal" placeholder="500" value={form.strengthValue} onChange={(e) => change({ strengthValue: e.target.value })} />
                  <input aria-label={t("receipt.med.strengthUnit")} className="input" placeholder={t("receipt.med.unitMg")} value={form.strengthUnit} onChange={(e) => change({ strengthUnit: e.target.value })} />
                </div>
                {evidenceRow("strength")}
              </div>
              <div className="field">
                <span className="field-label" id="med-dose">
                  {t("receipt.med.doseEach")}
                </span>
                <div className="unit-input">
                  <input aria-label={t("receipt.med.doseAmount")} className="input" inputMode="decimal" placeholder="1" value={form.doseValue} onChange={(e) => change({ doseValue: e.target.value })} />
                  <input aria-label={t("receipt.med.doseUnit")} className="input" placeholder={t("receipt.med.unitTablet")} value={form.doseUnit} onChange={(e) => change({ doseUnit: e.target.value })} />
                </div>
                {evidenceRow("dose")}
              </div>
            </div>
          </div>
          <div className="form">
            <div className="field">
              <span className="field-label">{t("receipt.field.frequency")}</span>
              <MedicationChoices<MedForm["frequency"]> label={t("receipt.field.frequency")} current={form.frequency} onChange={(value) => change({ frequency: value })} options={[
                ["", t("receipt.common.notSaid")],
                ["daily", t("receipt.freq.daily")],
                ["twice_daily", t("receipt.freq.twice")],
                ["weekly", t("receipt.freq.weekly")],
              ]} />
              {evidenceRow("frequency")}
            </div>
            {form.frequency === "weekly" && (
              <div className="field">
                <span className="field-label">{t("receipt.field.weekday")}</span>
                <MedicationChoices<MedForm["weekday"]> label={t("receipt.field.weekday")} current={form.weekday} onChange={(value) => change({ weekday: value })} options={[
                  ["", t("receipt.common.notSaid")],
                  ...(["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const).map((d) => [d, t(WEEKDAY_KEYS[d])] as [MedForm["weekday"], string]),
                ]} />
                {evidenceRow("weekday")}
              </div>
            )}
            <div className="field">
              <span className="field-label">{t("receipt.med.withMeals")}</span>
              <MedicationChoices<MedForm["mealRelation"]> label={t("receipt.med.mealTimingAria")} current={form.mealRelation} onChange={(value) => change({ mealRelation: value })} options={[
                ["", t("receipt.common.notSaid")],
                ["before", t("receipt.timing.before")],
                ["after", t("receipt.timing.after")],
                ["with", t("receipt.timing.with")],
              ]} />
              {form.mealRelation &&
                <MedicationChoices<MedForm["meal"]> label={t("receipt.med.mealAria")} current={form.meal} onChange={(value) => change({ meal: value })} options={[
                  ["breakfast", t("receipt.meal.breakfast")],
                  ["lunch", t("receipt.meal.lunch")],
                  ["dinner", t("receipt.meal.dinner")],
                  ["food", t("receipt.meal.food")],
                ]} />}
              {evidenceRow("mealTiming")}
            </div>
            <div className="field-pair">
              <div className="field">
                <label className="field-label" htmlFor="med-times">
                  {t("receipt.med.clockTimes")}
                </label>
                <IconInput icon={<Clock size={18} strokeWidth={1.75} />}>
                  <input id="med-times" className="input" placeholder="08:00, 20:00" value={form.times} onChange={(e) => change({ times: e.target.value })} />
                </IconInput>
                {evidenceRow("explicitTimes")}
              </div>
              <div className="field">
                <label className="field-label" htmlFor="med-start">
                  {t("receipt.med.startDate")}
                </label>
                <IconInput icon={<CalendarDays size={18} strokeWidth={1.75} />}>
                  <input id="med-start" type="date" className="input" value={form.startDate} onChange={(e) => change({ startDate: e.target.value })} />
                </IconInput>
                {evidenceRow("startDate")}
              </div>
            </div>
          </div>

            {hint && <p className="hint" role="alert">{hint}</p>}
          </div>
        </details>
      )}
      {proposal && (
        <>
          {applied !== null && !correcting && (
            <div className="applied-banner" role="status">
              <AyuAvatar state="happy" size={64} />
              <span>
                <span className="row-title">{active ? t("receipt.med.inPlan", { name: active.displayName }) : t("receipt.med.inThisProfile")}</span>
                <span className="row-meta">{t("receipt.med.appearsNow")}</span>
              </span>
            </div>
          )}
          <div className={verified ? "visit-verification visit-verified" : "visit-verification"} aria-labelledby="receipt-heading">
            <div className="card-head">
              <h3 id="receipt-heading" className="section-heading">
                {t("receipt.common.checkEachField")}
              </h3>
              <span className={verified ? "state state-ready" : "state state-pending"}>
                {applied !== null && !correcting ? t("receipt.med.versionLine", { version: applied }) : ready ? t("receipt.state.readyToSave") : t("receipt.state.needsVerification")}
              </span>
            </div>
            <p className="hint">{t("receipt.med.tickNote")}</p>
            <ReadAloudButton proposal={proposal} revision={transcript.revision} locale={transcript.locale} guard={(s, w) => manager.guard(s, w)} />
            <ul className="verify-list visit-verify-list" aria-label={t("receipt.common.checkEachField")}>
              {MED_FIELDS.map((k) => {
                const v = fieldValue(proposal, k);
                const e = proposal[k].evidence;
                const on = attested.has(k);
                return (
                  <li key={k}>
                    <label className={on ? "verify-item verify-on" : "verify-item"}>
                      <input
                        type="checkbox"
                        className="check"
                        checked={on}
                        disabled={applied !== null && !correcting}
                        onChange={(ev) => {
                          const next = new Set(attested);
                          if (ev.target.checked) next.add(k);
                          else next.delete(k);
                          setAttested(next);
                          setResult(null);
                        }}
                      />
                      <span className="verify-text">
                        <span className="row-meta">{fieldLabel(k, t)}</span>
                        <span className="row-title">{v ?? <span className="muted">{t("receipt.med.notStated")}</span>}</span>
                        {e && (
                          <span className="evidence" lang={lang}>
                            “{e.quote}”
                            <span className="row-meta">
                              {" "}
                              {t("receipt.common.revision", { rev: e.revision, speaker: speakerLabel(segs.get(e.segmentId)!) })}
                              {segs.get(e.segmentId)?.speaker === "unknown" && <span className="visit-attribution">{t("receipt.common.confirmSpeaker")}</span>}
                            </span>
                          </span>
                        )}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
            <fieldset className="field" disabled={applied !== null && !correcting}>
              <legend className="field-label">{t("receipt.method.legendVerify")}</legend>
              <MedicationChoices<Method | ""> label={t("receipt.method.legendVerify")} current={method} onChange={(value) => {
                setMethod(value);
                setResult(null);
              }} options={[
                ["prescription_checked", t("receipt.method.prescriptionShort")],
                ["clinician_confirmed", t("receipt.method.clinician")],
              ]} />
            </fieldset>
          </div>


        </>
      )}
      <div className="visit-medicine-footer">
          {missing.length > 0 && (applied === null || correcting) && (
            <p className="visit-missing">{t("receipt.med.stillNeededFooter", { list: missing.join(", ") })}</p>
          )}
          {problems.length > 0 && (applied === null || correcting) && (
            <ul className="problems" aria-live="polite">
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
          {proposal && !verification && (applied === null || correcting) && (
            <p className="hint">{t("receipt.med.confirmFirst")}</p>
          )}
          {correcting && applied && (
            <p className="notice">
              {t("receipt.med.correctionWarn", { next: applied + 1, applied })}
            </p>
          )}
          <div className="actions">
            {(applied === null || correcting) && (
              <button type="button" className="button button-primary button-large" disabled={!ready || busy} onClick={() => void apply()}>
                <Check size={18} strokeWidth={2} aria-hidden="true" />
                {correcting && applied ? t("receipt.med.saveCorrection", { version: applied + 1 }) : active ? t("receipt.med.addToPlan", { name: active.displayName }) : t("receipt.med.addToThisPlan")}
              </button>
            )}
            {applied !== null && !correcting && (
              <button
                type="button"
                className="button"
                disabled={busy}
                onClick={() => {
                  startCorrection();
                  setEditingFields(true);
                }}
              >
                <PencilLine size={18} strokeWidth={1.75} aria-hidden="true" />
                {t("receipt.med.correctThis")}
              </button>
            )}
          </div>
          {result && (
            <p className="notice" role="status">
              {result}
            </p>
          )}

      </div>
    </section>
  );
}
