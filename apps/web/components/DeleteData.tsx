"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useReturnFocus } from "@/lib/a11y/focusReturn";
import { DELETION_STORES, DeletionRejected, type DeletionPreview, type DeletionScope, type DeletionStore } from "@/lib/db/deletion";
import { StaleSessionError } from "@/lib/session/session";
import { formatTime, sourceLabel } from "./consultation/labels";
import { LABELS } from "./ExportProfile";
import { useProfiles, useSession } from "./ProfileProvider";

const STORE_LABELS: Record<DeletionStore, string> = { profiles: "Profile", meta: "Selected profile setting", ...LABELS };

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

const removedList = (p: DeletionPreview) =>
  DELETION_STORES.filter((s) => p.counts[s] > 0).map((s) => ({ store: s, label: STORE_LABELS[s], n: p.counts[s] }));

const summary = (p: DeletionPreview) => {
  const rows = removedList(p).map((r) => `${r.label}: ${r.n}`);
  return rows.length > 0 ? rows.join(", ") : "no saved records";
};

const keptText = (p: DeletionPreview) =>
  p.keptInstructions > 0
    ? `${plural(p.keptInstructions, "verified instruction")} from this consultation ${p.keptInstructions === 1 ? "stays" : "stay"} in the care plan with ${p.keptInstructions === 1 ? "its" : "their"} quoted words.`
    : "No verified instructions came from this consultation.";

function title(p: DeletionPreview): { confirm: string; question: string; done: string } {
  if (p.scope.kind === "reset")
    return {
      confirm: "Reset sample data",
      question: "Reset the sample data?",
      done: `Sample data reset. Removed ${summary(p)}. Meera and Arjun are back with no records, and Meera is selected.`,
    };
  const name = p.profileName ?? "this profile";
  if (p.scope.kind === "profile")
    return {
      confirm: `Delete ${name}'s data`,
      question: `Delete ${name}'s data?`,
      done: `Deleted ${name}'s data. Removed ${summary(p)}. Other profiles were not changed. Choose a profile at the top of the page.`,
    };
  const when = p.consultation ? formatTime(p.consultation.createdAt) : "";
  return {
    confirm: "Delete this consultation",
    question: `Delete ${name}'s consultation from ${when}?`,
    done: `Deleted the consultation from ${when}. Removed ${summary(p)}. ${keptText(p)}`,
  };
}

function failure(e: unknown): string | null {
  if (e instanceof StaleSessionError) return null;
  if (e instanceof DeletionRejected)
    return e.reason === "changed"
      ? "Records changed since this preview. Nothing was deleted. Open the preview again."
      : "This is no longer the selected profile. Nothing was deleted.";
  return "Couldn't delete. Nothing was removed.";
}

// Opens a preview of exactly what a scope removes and what stays. The preview is
// tied to the session it was built in, so a profile switch closes it, and the
// confirmation runs through `confirmDelete` (session commit, one transaction).
export function DeleteAction({ scope, label, hint }: { scope: DeletionScope; label: string; hint?: string }) {
  const { deletion, session, confirmDelete } = useProfiles();
  const s = useSession();
  const [preview, setPreview] = useState<{ sid: string; data: DeletionPreview } | null>(null);
  const [msg, setMsg] = useState<{ sid: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const startRef = useRef<HTMLButtonElement>(null);
  useReturnFocus(preview?.sid === s.id, startRef);
  if (!deletion) return null;
  const open = preview && preview.sid === s.id ? preview.data : null;
  const note = msg && msg.sid === s.id ? msg.text : null;

  const start = () => {
    const cur = session.current();
    setBusy(true);
    setMsg(null);
    session.guard(cur, deletion.preview(scope)).then(
      (data) => {
        setBusy(false);
        setPreview({ sid: cur.id, data });
      },
      (e: unknown) => {
        setBusy(false);
        if (session.isCurrent(cur)) setMsg({ sid: cur.id, text: e instanceof DeletionRejected ? "This record is no longer here. Nothing was deleted." : "Couldn't read the records. Nothing was deleted." });
      },
    );
  };

  const confirm = (data: DeletionPreview) => {
    const prepared = session.current();
    if (!preview || preview.sid !== prepared.id) return;
    setBusy(true);
    confirmDelete(prepared, data, title(data).done).then(
      () => setBusy(false),
      (e: unknown) => {
        setBusy(false);
        const text = failure(e);
        if (text) setMsg({ sid: session.current().id, text });
      },
    );
  };

  if (!open)
    return (
      <div className="delete-action">
        {hint && <p className="hint">{hint}</p>}
        <div className="actions">
          <button ref={startRef} type="button" className="button" disabled={busy} onClick={start}>
            {label}
          </button>
        </div>
        {note && (
          <p className="notice" role="alert">
            {note}
          </p>
        )}
      </div>
    );

  const t = title(open);
  const removed = removedList(open);
  const who = open.scope.kind === "reset" ? "every profile" : (open.profileName ?? "this profile");
  return (
    <div className="delete-preview" role="group" aria-label={t.question}>
      <p className="row-title">{t.question}</p>
      {open.consultation && (
        <p className="hint">
          {sourceLabel(open.consultation)} · Revision {open.consultation.latestRevision} · Saved {formatTime(open.consultation.createdAt)}
        </p>
      )}
      <p className="hint">This removes:</p>
      {removed.length > 0 ? (
        <ul className="rows">
          {removed.map((r) => (
            <li key={r.store} className="row">
              <span>
                {r.label}
                {r.store === "candidates" && open.notes > 0 ? ` (${plural(open.notes, "note")})` : ""}
              </span>
              <span className="row-title">{r.n}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty">No saved records.</p>
      )}
      <p className="hint">What stays:</p>
      <ul className="delete-kept">
        {open.scope.kind === "consultation" && (
          <>
            <li>{keptText(open)}</li>
            {open.notes > 0 && <li>Notes from this consultation are removed because they are unverified transcript words.</li>}
            <li>Other consultations and other profiles are not changed.</li>
          </>
        )}
        {open.scope.kind === "profile" && (
          <>
            <li>{open.otherProfiles.length > 0 ? `Other profiles are not changed: ${open.otherProfiles.join(", ")}.` : "There are no other profiles."}</li>
            <li>No profile will be selected afterwards. You choose the next one at the top of the page.</li>
          </>
        )}
        {open.scope.kind === "reset" && <li>Nothing stays. The fictional sample profiles Meera and Arjun are created again with no records, and Meera is selected.</li>}
      </ul>
      <p className="hint">Any recording, upload, read aloud or open preview for {who} stops now, and a transcript that was not kept is discarded.</p>
      <p className="notice">
        <strong>This cannot be undone.</strong> <Link href="/#export-heading">Export first</Link> if you want a copy. Files you already exported and browser or system backups are not affected.
      </p>
      <div className="actions">
        <button type="button" className="button button-danger" disabled={busy} onClick={() => confirm(open)}>
          {t.confirm}
        </button>
        <button type="button" className="button" disabled={busy} onClick={() => setPreview(null)}>
          Cancel
        </button>
      </div>
    </div>
  );
}

// What the last delete or reset removed, in the session it finished in.
export function DeletedNotice() {
  const { deleted } = useProfiles();
  const s = useSession();
  if (!deleted || deleted.sid !== s.id) return null;
  return (
    <p className="hint" role="status">
      {deleted.text}
    </p>
  );
}

export function DeleteAndReset() {
  const { status, profiles, active } = useProfiles();
  if (status !== "ready") return null;
  return (
    <div className="delete-group" aria-labelledby="delete-heading" role="group">
      <h3 id="delete-heading" className="section-heading">
        Delete and reset
      </h3>
      <DeletedNotice />
      {active && (
        <DeleteAction
          key={`profile-${active.id}`}
          scope={{ kind: "profile", profileId: active.id }}
          label="Delete this profile's data"
          hint={`Removes ${active.displayName} and every record saved for this profile on this device. You will see what is removed first.`}
        />
      )}
      {profiles.length > 0 && (
        <DeleteAction
          key="reset"
          scope={{ kind: "reset" }}
          label="Reset sample data"
          hint="Removes every profile and record on this device and starts again with the fictional sample profiles."
        />
      )}
    </div>
  );
}
