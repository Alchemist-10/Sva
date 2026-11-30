"use client";

import type { Evidence, TranscriptRevision } from "@sva/contracts";
import { useEffect, useState } from "react";
import { type NoteRecord, NoteRejected } from "@/lib/db/notes";
import { rebaseEvidence } from "@/lib/plan/medication";
import { buildNote, explainNote, NOTE_KINDS, type NoteKind, noteBlockers, noteRecord } from "@/lib/plan/note";
import { StaleSessionError } from "@/lib/session/session";
import { speakerLabel } from "../consultation/labels";
import { useProfiles, useSession } from "../ProfileProvider";
import { selectionIn } from "./selection";

type Props = { transcript: TranscriptRevision; retained: boolean; lang: string; hidden?: boolean; onKept?: () => void };

const SAFE = "Notes never change the care plan. They don't schedule a medicine, set a reminder or record a dose.";

export function NoteReceipt({ transcript, retained, lang, hidden = false, onKept }: Props) {
  const { active, notes, session: manager } = useProfiles();
  const session = useSession();
  const [id, setId] = useState(() => crypto.randomUUID());
  const [kind, setKind] = useState<NoteKind | "">("");
  const [evidence, setEvidence] = useState<Evidence | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const link = () => {
    const e = selectionIn(transcript);
    if (!e) return setHint("Select words inside one paragraph of the transcript above, then press the button again.");
    setHint(null);
    setEvidence(e);
    setResult(null);
  };

  const linked = evidence ? (rebaseEvidence({ q: evidence }, transcript).q ?? null) : null;
  const seg = linked ? transcript.segments.find((s) => s.id === linked.segmentId) : undefined;
  const problems = noteBlockers(transcript, kind, linked);
  const parsed = linked && kind && seg && problems.length === 0 ? buildNote(id, kind, linked, seg.speaker) : null;
  const proposal = parsed?.success ? parsed.data : null;

  const keep = async () => {
    if (!proposal || !notes || !active) return;
    setBusy(true);
    try {
      const r = await manager.commit(session, (pid) => notes.keep({ activeProfileId: pid, record: noteRecord(transcript, proposal), transcript: retained ? null : transcript }));
      setResult(r.created ? "Note kept for review. Nothing was added to the care plan." : "This note was already kept. Nothing was saved twice.");
      setId(crypto.randomUUID());
      setEvidence(null);
      setKind("");
      onKept?.();
    } catch (e) {
      if (e instanceof StaleSessionError) return;
      setResult(e instanceof NoteRejected ? explainNote(e.reason) : "Couldn't save. Nothing was kept.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="section receipt" aria-labelledby="note-heading" hidden={hidden}>
      <h3 id="note-heading" className="section-heading">
        Keep a note from this transcript
      </h3>
      <p className="hint">
        For lifestyle advice, something the patient said, or an instruction that is unclear. The note keeps the exact words you select. {SAFE}
      </p>

      <div className="form">
        <div className="field">
          <span className="field-label">Words from the transcript</span>
          <div className="evidence-row">
            <button type="button" className="button" onClick={link} aria-label="Use selected words for the note">
              Use selected words
            </button>
            {linked && (
              <>
                <q className="evidence-quote" lang={lang}>
                  {linked.quote}
                </q>
                <button type="button" className="link-button" onClick={() => setEvidence(null)} aria-label="Remove words for the note">
                  Remove
                </button>
              </>
            )}
          </div>
        </div>
        <fieldset className="field">
          <legend className="field-label">What kind of note is this?</legend>
          {(Object.keys(NOTE_KINDS) as NoteKind[]).map((k) => (
            <label key={k} className="choice">
              <input type="radio" name="note-kind" checked={kind === k} onChange={() => { setKind(k); setResult(null); }} /> {NOTE_KINDS[k]}
            </label>
          ))}
        </fieldset>
      </div>
      {hint && (
        <p className="hint" role="alert">
          {hint}
        </p>
      )}

      {linked && seg && (
        <div className="receipt-card">
          <h3 className="section-heading">Note</h3>
          <p className="row-meta">
            {kind ? NOTE_KINDS[kind] : "Kind not chosen"} · <span className="state state-pending">Kept for review, not added to the care plan</span>
          </p>
          <blockquote className="evidence" lang={lang}>
            “{linked.quote}”
            <footer className="row-meta">
              Revision {linked.revision} · {speakerLabel(seg)}
            </footer>
          </blockquote>
        </div>
      )}

      {problems.length > 0 && (
        <ul className="problems" aria-live="polite">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      <div className="actions">
        <button type="button" className="button button-primary" disabled={!proposal || busy} onClick={() => void keep()}>
          Keep note
        </button>
      </div>
      {result && (
        <p className="notice" role="status">
          {result}
        </p>
      )}
    </section>
  );
}

type KeptProps = { transcript: TranscriptRevision; lang: string; version: number; hidden?: boolean };

// Notes kept for this consultation, in transcript order.
export function KeptNotes({ transcript, lang, version, hidden = false }: KeptProps) {
  const { active, notes } = useProfiles();
  const [list, setList] = useState<{ key: string; items: NoteRecord[] } | null>(null);
  const key = `${active?.id}:${transcript.consultationId}`;

  useEffect(() => {
    if (!notes || !active || active.id !== transcript.profileId) return;
    let live = true;
    const k = `${active.id}:${transcript.consultationId}`;
    notes.list(active.id, transcript.consultationId).then(
      (items) => live && setList({ key: k, items }),
      () => live && setList({ key: k, items: [] }),
    );
    return () => {
      live = false;
    };
  }, [notes, active, transcript.profileId, transcript.consultationId, version]);

  const order = new Map(transcript.segments.map((s, i) => [s.id, i]));
  const pos = (n: NoteRecord) => order.get(n.proposal.evidence.segmentId) ?? order.size;
  const items = list && list.key === key ? [...list.items].sort((a, b) => pos(a) - pos(b) || a.proposal.evidence.startChar - b.proposal.evidence.startChar) : [];
  if (items.length === 0) return null;
  return (
    <section className="section" aria-labelledby="kept-notes-heading" hidden={hidden}>
      <h3 id="kept-notes-heading" className="section-heading">
        Notes kept for review
      </h3>
      <p className="hint">{SAFE}</p>
      <ul className="rows">
        {items.map((n) => (
          <li key={n.proposal.id} className="row">
            <span className="row-title">{NOTE_KINDS[n.proposal.noteKind]}</span>
            <span className="state state-pending">Kept for review</span>
            <blockquote className="evidence" lang={lang}>
              “{n.proposal.text}”
              <footer className="row-meta">
                Revision {n.proposal.evidence.revision} · {speakerLabel({ speaker: n.attribution, attributionSource: n.attributionSource })}
              </footer>
            </blockquote>
          </li>
        ))}
      </ul>
    </section>
  );
}
