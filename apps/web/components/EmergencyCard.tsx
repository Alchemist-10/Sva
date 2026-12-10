"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { MedicationPlan } from "@/lib/db/plans";
import type { LocaleCode, Profile } from "@/lib/db/profiles";
import { commandText } from "@/lib/ayu/ask";
import { useT } from "@/lib/i18n/context";
import type { MessageKey } from "@/lib/i18n/messages";
import { fmtDateLong, localDateIn } from "@/lib/plan/dates";
import { fmtQty } from "@/lib/plan/format";
import { EMPTY_EMERGENCY_CARD, type EmergencyCardDetails } from "@/lib/plan/visitPreparation";
import { useCapability } from "@/lib/status/useCapability";
import { SpeechPlayer, type PlayerState } from "@/lib/voice/player";
import { attachLifecycle, browserDeps, COMMAND, ConsultationRecorder } from "@/lib/voice/recorder";
import { useProfiles, useSession } from "./ProfileProvider";

const fields = [
  { key: "bloodGroup", labelKey: "visit.emergency.field.bloodGroup", max: 20 },
  { key: "allergies", labelKey: "visit.emergency.field.allergies", max: 160 },
  { key: "conditions", labelKey: "visit.emergency.field.conditions", max: 160 },
  { key: "contactName", labelKey: "visit.emergency.field.contactName", max: 60 },
  { key: "contactPhone", labelKey: "visit.emergency.field.contactPhone", max: 40 },
] as const;
type Field = (typeof fields)[number]["key"];
const medLabel = (plan: MedicationPlan) => [plan.nameRaw, fmtQty(plan.strength)].filter(Boolean).join(" ");
const noopSubscribe = () => () => {};

export function EmergencyCardShortcut() {
  const session = useSession();
  return <EmergencyCardDisclosure key={session.id} />;
}

function EmergencyCardDisclosure() {
  const t = useT();
  const [open, setOpen] = useState(false);
  return <details className="visit-disclosure emergency-shortcut" onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary className="visit-disclosure-summary">{t("visit.emergency.shortcut")}</summary>
    {open && <EmergencyCard />}
  </details>;
}

export function EmergencyCard() {
  const t = useT();
  const { active } = useProfiles();
  const session = useSession();
  return <section id="emergency-card" className="card glass" aria-labelledby="emergency-heading">
    <h2 id="emergency-heading" className="section-heading">{t("visit.emergency.heading")}</h2>
    {active && session.profileId === active.id
      ? <EmergencyCardContent key={`${session.id}:${active.locale}`} profile={active} />
      : <p className="hint">{t("visit.emergency.chooseProfile")}</p>}
  </section>;
}

function EmergencyCardContent({ profile }: { profile: Profile }) {
  const t = useT();
  const { plans } = useProfiles();
  const session = useSession();
  const [medicines, setMedicines] = useState<MedicationPlan[] | null>(null);
  const [medicinesFailed, setMedicinesFailed] = useState(false);
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    if (!plans) return;
    let live = true;
    void plans.listActive(profile.id).then(
      (rows) => { if (live && !session.signal.aborted) setMedicines(rows.filter((row) => row.profileId === profile.id)); },
      () => { if (live && !session.signal.aborted) setMedicinesFailed(true); },
    );
    return () => { live = false; };
  }, [plans, profile.id, session, editing]);
  const saved = profile.emergencyCard;
  const rows = saved ? [
    ...(saved.showName ? [{ label: t("visit.emergency.name"), value: profile.displayName }] : []),
    ...fields.flatMap(({ key, labelKey }) => saved[key] ? [{ label: t(labelKey), value: saved[key] }] : []),
    ...(medicines ?? []).filter((med) => saved.medicationIds.includes(med.id))
      .map((med) => ({ label: t("visit.emergency.medicine"), value: medLabel(med) })),
  ] : [];

  return editing ? <EmergencyCardEditor profile={profile} medicines={medicines} onClose={() => setEditing(false)} /> : (
    <>
      {saved && rows.length ? <EmergencyReadout rows={rows} locale={profile.locale} /> :
        <p className="hint">{t("visit.emergency.chooseDetails")}</p>}
      {medicinesFailed && !!saved?.medicationIds.length && <p role="status">{t("visit.emergency.medicinesFailed")}</p>}
      {saved && <p className="row-meta">{t("visit.emergency.reviewed", { date: fmtDateLong(localDateIn(saved.reviewedAt, profile.timezone)) })}</p>}
      <button type="button" className="button" onClick={() => setEditing(true)}>{saved ? t("visit.emergency.edit") : t("visit.emergency.setup")}</button>
    </>
  );
}

function EmergencyCardEditor({ profile, medicines, onClose }: {
  profile: Profile; medicines: MedicationPlan[] | null; onClose: () => void;
}) {
  const t = useT();
  const { saveEmergencyCard } = useProfiles();
  const session = useSession();
  const [draft, setDraft] = useState<EmergencyCardDetails>(() => {
    const saved = profile.emergencyCard;
    if (!saved) return EMPTY_EMERGENCY_CARD;
    return {
      showName: saved.showName, bloodGroup: saved.bloodGroup, allergies: saved.allergies,
      conditions: saved.conditions, contactName: saved.contactName, contactPhone: saved.contactPhone,
      medicationIds: saved.medicationIds,
    };
  });
  const [field, setField] = useState<Field>("allergies");
  const [recording, setRecording] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<MessageKey | "">("");
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving || recording) return;
    setSaving(true);
    setError("");
    try {
      await saveEmergencyCard(session, draft);
      if (!session.signal.aborted) onClose();
    } catch {
      if (!session.signal.aborted) setError("visit.emergency.saveError");
    } finally {
      if (!session.signal.aborted) setSaving(false);
    }
  };
  return <form className="form" onSubmit={save}>
    <label className="choice">
      <input type="checkbox" checked={draft.showName} onChange={(event) => setDraft({ ...draft, showName: event.target.checked })} />
      {t("visit.emergency.showName", { name: profile.displayName })}
    </label>
    <label htmlFor="emergency-voice-field" className="field-label">{t("visit.emergency.dictateField")}</label>
    <select id="emergency-voice-field" className="select" disabled={recording || saving} value={field}
      onChange={(event) => setField(event.target.value as Field)}>
      {fields.map(({ key, labelKey }) => <option key={key} value={key}>{t(labelKey)}</option>)}
    </select>
    <EmergencyDictation locale={profile.locale} disabled={saving} onActive={setRecording}
      onText={(text) => {
        const max = fields.find((item) => item.key === field)!.max;
        if (text.length > max) {
          setError("visit.emergency.tooLong");
          return;
        }
        setDraft((current) => ({ ...current, [field]: text }));
        setError("");
      }} />
    <p className="hint">{t("visit.emergency.checkValue")}</p>
    {fields.map(({ key, labelKey, max }) => <div key={key} className="field">
      <label className="field-label" htmlFor={`emergency-${key}`}>{t(labelKey)}</label>
      <input id={`emergency-${key}`} className="input" type={key === "contactPhone" ? "tel" : "text"}
        disabled={recording} maxLength={max} value={draft[key]} onChange={(event) => setDraft({ ...draft, [key]: event.target.value })} />
    </div>)}
    <fieldset className="field">
      <legend className="field-label">{t("visit.emergency.medicinesLegend")}</legend>
      {!medicines?.length && <p className="hint">{t("visit.emergency.noMedicines")}</p>}
      {medicines?.map((med) => <label key={med.id} className="choice">
        <input type="checkbox" checked={draft.medicationIds.includes(med.id)}
          disabled={draft.medicationIds.length >= 20 && !draft.medicationIds.includes(med.id)}
          onChange={(event) => setDraft({ ...draft, medicationIds: event.target.checked
            ? [...draft.medicationIds, med.id] : draft.medicationIds.filter((id) => id !== med.id) })} />
        {medLabel(med)}
      </label>)}
    </fieldset>
    {error && <p className="notice" role="alert">{t(error)}</p>}
    <div className="actions">
      <button className="button button-primary" type="submit" disabled={saving || recording}>{t("visit.emergency.save")}</button>
      <button className="button" type="button" disabled={saving} onClick={onClose}>{t("visit.emergency.cancel")}</button>
    </div>
  </form>;
}

function EmergencyDictation({ locale, disabled, onActive, onText }: {
  locale: LocaleCode; disabled: boolean; onActive: (active: boolean) => void; onText: (text: string) => void;
}) {
  const t = useT();
  const { session: manager } = useProfiles();
  const session = useSession();
  const capability = useCapability();
  const [recorder] = useState(() => {
    const deps = browserDeps();
    return deps && new ConsultationRecorder(session, (s) => manager.isCurrent(s), locale, deps, COMMAND);
  });
  const snap = useSyncExternalStore(recorder?.subscribe ?? noopSubscribe, () => recorder?.snapshot() ?? null, () => null);
  useEffect(() => recorder ? attachLifecycle(recorder, window, document) : undefined, [recorder]);
  useEffect(() => recorder?.subscribe((state) => {
    if (session.signal.aborted) return;
    if (state.phase === "done" && state.result) {
      onText(commandText(state.result).trim());
      recorder.reset();
    }
    if (["done", "cancelled", "error", "idle"].includes(state.phase)) onActive(false);
  }), [onActive, onText, recorder, session]);
  const phase = snap?.phase;
  const active = phase === "requesting" || phase === "listening" || phase === "paused" || phase === "stopping" || phase === "transcribing";

  return <div className="actions">
    {!active && <button type="button" className="button" disabled={!recorder || !capability.stt || disabled}
      onClick={() => { onActive(true); recorder?.begin(); void recorder?.start(); }}>{t("visit.emergency.dictate")}</button>}
    {(phase === "listening" || phase === "paused") && <button type="button" className="button button-primary"
      onClick={() => recorder?.stop()}>{t("visit.emergency.stopTranscribe")}</button>}
    {active && <button type="button" className="button" onClick={() => recorder?.cancel()}>{t("visit.emergency.discard")}</button>}
    <p role="status" className="hint">
      {phase === "listening" ? t("visit.emergency.recording")
        : phase === "error" ? t("visit.emergency.transcribeError")
          : active ? t("visit.emergency.preparing") : !capability.stt ? t("visit.emergency.needSpeech") : ""}
    </p>
  </div>;
}

function EmergencyReadout({ rows, locale }: { rows: { label: string; value: string }[]; locale: LocaleCode }) {
  const t = useT();
  const session = useSession();
  const [state, setState] = useState<PlayerState>("idle");
  const [deviceSpeech, setDeviceSpeech] = useState(false);
  const [player] = useState(() => new SpeechPlayer({
    fetch: (...args) => fetch(...args), createAudio: () => new Audio(),
    createUrl: (blob) => URL.createObjectURL(blob), revokeUrl: (url) => URL.revokeObjectURL(url), onState: setState,
  }));
  useEffect(() => {
    const stop = () => {
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
      player.stop();
    };
    session.signal.addEventListener("abort", stop);
    return () => { session.signal.removeEventListener("abort", stop); stop(); };
  }, [player, session]);

  const play = (text: string) => {
    if (session.signal.aborted) return;
    const synth = "speechSynthesis" in window ? window.speechSynthesis : null;
    const voice = synth?.getVoices().find((item) => item.localService && item.lang.split("-")[0] === locale.split("-")[0]);
    if (synth && voice) {
      player.stop();
      synth.cancel();
      const speech = new SpeechSynthesisUtterance(text);
      speech.voice = voice;
      speech.lang = locale;
      speech.onend = () => setDeviceSpeech(false);
      speech.onerror = () => { setDeviceSpeech(false); setState("error"); };
      setState("idle");
      setDeviceSpeech(true);
      synth.speak(speech);
    } else {
      void player.speak(text, locale, session.signal);
    }
  };
  return <>
    <dl className="emergency-details">{rows.map(({ label, value }, index) => (
      <div key={`${label}:${index}`}>
        <dt className="row-meta">{label}</dt>
        <dd className="emergency-caption" lang={locale}>{value}</dd>
        <dd className="emergency-play"><button type="button" className="link-button"
          disabled={deviceSpeech || state === "playing" || state === "loading" || state === "blocked"}
          aria-label={t("visit.emergency.readAloudAria", { label })} onClick={() => play(`${label}. ${value}`)}>{t("visit.emergency.readAloud")}</button></dd>
      </div>
    ))}</dl>
    {state === "blocked" && <button type="button" className="button" onClick={() => void player.resume()}>{t("visit.emergency.playAudio")}</button>}
    {(deviceSpeech || state === "playing" || state === "loading") && <button type="button" className="button"
      onClick={() => {
        if (deviceSpeech) window.speechSynthesis.cancel();
        setDeviceSpeech(false);
        player.stop();
      }}>{t("visit.emergency.stopAudio")}</button>}
    {state === "error" && <p role="status">{t("visit.emergency.audioUnavailable")}</p>}
  </>;
}
