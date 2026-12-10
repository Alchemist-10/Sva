"use client";

import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n/context";
import { toPlainError } from "@/lib/ux/plainError";

type EmptyProps = {
  icon?: React.ReactNode;
  title: string;
  body: string;
  // One concrete next step, for example a button that opens the add sheet.
  action?: React.ReactNode;
};

export function EmptyState({ icon, title, body, action }: EmptyProps) {
  return (
    <section className="state-view state-view-empty">
      {icon && (
        <span className="state-view-icon" aria-hidden="true">
          {icon}
        </span>
      )}
      <h3 className="state-view-title">{title}</h3>
      <p className="state-view-body">{body}</p>
      {action && <div className="state-view-action">{action}</div>}
    </section>
  );
}

// Skeleton lines carry the layout; the text appears only after 400 ms so fast loads show no flicker.
export function LoadingState({ lines = 3 }: { lines?: number }) {
  const t = useT();
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setSlow(true), 400);
    return () => window.clearTimeout(id);
  }, []);
  return (
    <div className="state-view state-view-loading" aria-busy="true">
      {Array.from({ length: lines }, (_, i) => (
        <span key={i} className="skeleton state-view-line" aria-hidden="true" />
      ))}
      <p className="state-view-status" role="status">
        {slow ? t("ux.state.loading") : ""}
      </p>
    </div>
  );
}

type OfflineProps = {
  // Plain names of what still works without a connection.
  works: readonly string[];
  onRetry?: () => void;
};

export function OfflineState({ works, onRetry }: OfflineProps) {
  const t = useT();
  return (
    <section className="state-view state-view-offline" role="status">
      <h3 className="state-view-title">{t("ux.offline.title")}</h3>
      <p className="state-view-body">{t("ux.offline.body")}</p>
      {works.length > 0 && (
        <div className="state-view-works">
          <p className="state-view-label">{t("ux.offline.works")}</p>
          <ul>
            {works.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}
      {onRetry && (
        <button type="button" className="state-view-retry" onClick={onRetry}>
          {t("ux.offline.retry")}
        </button>
      )}
    </section>
  );
}

type ErrorProps = {
  error?: unknown;
  onRetry?: () => void;
};

// Raw codes and stacks never reach the screen: toPlainError swaps them for the fallback sentence.
export function ErrorState({ error, onRetry }: ErrorProps) {
  const t = useT();
  return (
    <section className="state-view state-view-error" role="alert">
      <h3 className="state-view-title">{t("ux.error.title")}</h3>
      <p className="state-view-label">{t("ux.error.whatLabel")}</p>
      <p className="state-view-body">{toPlainError(error, t("ux.error.what"))}</p>
      <p className="state-view-label">{t("ux.error.todoLabel")}</p>
      <p className="state-view-body">{t("ux.error.todo")}</p>
      {onRetry && (
        <button type="button" className="state-view-retry" onClick={onRetry}>
          {t("ux.error.retry")}
        </button>
      )}
    </section>
  );
}
