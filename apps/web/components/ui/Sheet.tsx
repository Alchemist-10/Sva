"use client";

import { X } from "lucide-react";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useReturnFocus } from "@/lib/a11y/focusReturn";
import { useT } from "@/lib/i18n/context";

type Props = {
  title: string;
  icon?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
};

// Bottom sheet on phones, centered dialog on wider screens. Portaled to <body> because a
// `.glass` ancestor's backdrop-filter would otherwise contain the fixed overlay.
export function Sheet({ title, icon, onClose, children }: Props) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  // Declared before the focus effect so it records the opening control first; restores it on close.
  useReturnFocus(true);
  // Runs once on open: focus the first control and close on Escape.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    window.addEventListener("keydown", onKey);
    ref.current?.querySelector<HTMLElement>("input, textarea, select, .sheet-body button")?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return createPortal(
    <div className="sheet-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} className="sheet glass-strong" role="dialog" aria-modal="true" aria-label={title}>
        <button
          type="button"
          className="icon-button sheet-close"
          aria-label={t("today.sheet.close")}
          onClick={onClose}
        >
          <X size={18} strokeWidth={1.75} aria-hidden="true" />
        </button>
        <h3 className="sheet-heading sheet-title">
          {icon && (
            <span className="sheet-icon" aria-hidden="true">
              {icon}
            </span>
          )}
          {title}
        </h3>
        <div className="sheet-body">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

export function Steps({ at, of }: { at: number; of: number }) {
  const t = useT();
  return (
    <div
      className="steps"
      aria-label={t("today.sheet.step", { at, of })}
      role="progressbar"
      aria-valuemin={1}
      aria-valuemax={of}
      aria-valuenow={at}
    >
      {Array.from({ length: of }, (_, i) => (
        <span key={i} className={i < at ? "step-dot step-dot-on" : "step-dot"} />
      ))}
    </div>
  );
}

export function IconInput({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <span className="input-wrap">
      <span className="input-icon" aria-hidden="true">
        {icon}
      </span>
      {children}
    </span>
  );
}
