"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { CirclePerson } from "@sva/contracts";
import type { z } from "zod";
import { fetchCircle } from "@/lib/account/circleView";
import { pillModel, type PillModel } from "@/lib/circle/pill";
import { useLocale, useT } from "@/lib/i18n/context";

const POLL_MS = 60 * 1000;

type Person = z.infer<typeof CirclePerson>;

// Props only: the list above does the fetching, so this view renders the same in tests and in the
// browser. The whole pill is one link; the visible text carries every signal, the dot only adds
// colour to it.
export function StatusPillView({ subjectId, model }: { subjectId: string; model: PillModel }) {
  const dotColour = model.dot === "sos" ? "var(--sva-danger)" : "var(--sva-warning)";
  return (
    <Link
      href={`/person?id=${encodeURIComponent(subjectId)}`}
      className="card glass circle-pill"
      aria-label={model.ariaLabel}
      style={{ display: "block", textDecoration: "none", color: "var(--sva-ink)" }}
    >
      <span style={{ display: "block", fontWeight: 600 }}>{model.title}</span>
      {model.countText !== null && <span style={{ display: "block" }}>{model.countText}</span>}
      <span style={{ display: "block", color: "var(--sva-muted)" }}>{model.ageText}</span>
      {model.staleText !== null && (
        <span style={{ display: "block", color: "var(--sva-warning)" }}>{model.staleText}</span>
      )}
      {model.dot !== null && model.dotText !== null && (
        <span style={{ display: "flex", alignItems: "center", gap: 6, color: dotColour }}>
          <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: "50%", background: dotColour }} />
          {model.dotText}
        </span>
      )}
    </Link>
  );
}

type Loaded = { people: Person[]; now: Date };

// Signed-in only (CircleSlot mounts it). Nothing is cached: state lives in this component and is
// dropped on unmount, so signing out clears it with the component.
export function StatusPillList() {
  const t = useT();
  const locale = useLocale();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [refreshFailed, setRefreshFailed] = useState(false);

  useEffect(() => {
    let controller: AbortController | null = null;

    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      controller?.abort();
      const current = new AbortController();
      controller = current;
      void fetchCircle(current.signal).then((result) => {
        if (current.signal.aborted) return;
        if (result.ok) {
          setLoaded({ people: result.data.people, now: new Date() });
          setRefreshFailed(false);
        } else {
          setRefreshFailed(true);
        }
      });
    };

    refresh();
    const timer = setInterval(refresh, POLL_MS);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      controller?.abort();
    };
  }, []);

  // A first fetch that failed leaves nothing cached, so the slot stays empty instead of showing an error.
  if (loaded === null || loaded.people.length === 0) return null;

  return (
    <section aria-labelledby="circle-pills-heading">
      <h2 id="circle-pills-heading" className="section-heading">
        {t("circleView.title")}
      </h2>
      <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 8 }}>
        {loaded.people.map((person) => (
          <li key={person.subjectId}>
            <StatusPillView
              subjectId={person.subjectId}
              model={pillModel(person, loaded.now, locale)}
            />
          </li>
        ))}
      </ul>
      {refreshFailed && <p className="hint">{t("circleView.refreshFailed")}</p>}
    </section>
  );
}
